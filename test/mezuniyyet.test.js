// Məzuniyyət, ödənişli məzuniyyət, ezamiyyət (30.11) + bir neçə kamera serveri ilə paneldən əlavə olunan kadr. Adlar uydurmadır.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { randomBytes } from 'node:crypto';
import ExcelJS from 'exceljs';
import { appQur } from '../src/app.js';
import { istifadeciYaz } from '../src/auth.js';
import { bazaAc, buGun } from '../src/db.js';
import { emekdasElave, emekdasSil } from '../src/emekdasIdare.js';
import { eyniTesdiq } from '../src/eyniSexs.js';
import { excelYaz } from '../src/excel.js';
import { SorguXetasi, emekdasSec, gunSetri, hesabatQur } from '../src/hesabat.js';
import { mezuniyyetDeyis, mezuniyyetSil, mezuniyyetSiyahisi, mezuniyyetXeritesi, mezuniyyetYarat } from '../src/mezuniyyet.js';
import { SOBELER } from '../src/sobe.js';
import { tabelQur } from '../src/tabel.js';
import { tabelExcel } from '../src/tabelExcel.js';

const k = { isBaslama: '09:00', isBitme: '17:30' };
const BUGUN = '2026-11-30';
const TEDRIS = SOBELER.find((s) => s.ad === 'Tədris şöbəsi');
const sakit = { info() {}, warn() {}, error() {} };

function baza(idler = ['a', 'b'], hadiseler = []) {
  const db = bazaAc(':memory:');
  const yaz = db.prepare(`INSERT INTO emekdaslar (id, ad, soyad, sobe, vezife, aktiv, axtaris, yaradilib, yenilenib)
    VALUES (?, 'Ad', ?, 'Tedris sobesi', '', 1, '', '2026-11-04 00:00:00', '')`);
  for (const id of idler) yaz.run(id, id);
  const h = db.prepare(`INSERT INTO hadiseler (id, tarix, saat, kamera, istiqamet, kateqoriya, emekdas_id, alindi)
    VALUES (?, ?, ?, 'T1', ?, 'emekdas', ?, '')`);
  hadiseler.forEach(([eid, tarix, saat, istiqamet], i) => h.run(String(i), tarix, `${saat}:00`, istiqamet, eid));
  return db;
}
const yarat = (db, emekdas_id, nov, bas, son, qeyd) => mezuniyyetYarat(db, { emekdas_id, nov, bas, son, qeyd }, 'hr');

test('yoxlama: əməkdaş, növ, tarix, qeyd; kəsişən məzuniyyət olmur', () => {
  const db = baza();
  for (const g of [undefined, {}, { emekdas_id: 'yoxdur', nov: 'mezuniyyet', bas: '2026-11-02', son: '2026-11-03' },
    { emekdas_id: 'a', nov: 'toString', bas: '2026-11-02', son: '2026-11-03' }, { emekdas_id: 'a', nov: 'mezuniyyet', bas: '2026-11-02' },
    { emekdas_id: 'a', nov: 'mezuniyyet', bas: '2026-11-05', son: '2026-11-02' },
    { emekdas_id: 'a', nov: 'mezuniyyet', bas: '2026-02-30', son: '2026-03-02' },
    { emekdas_id: 'a', nov: 'mezuniyyet', bas: '2026-11-02', son: '2026-11-03', qeyd: 'x'.repeat(301) }]) {
    assert.throws(() => mezuniyyetYarat(db, g, 'hr'), SorguXetasi, JSON.stringify(g));
  }
  const id = yarat(db, 'a', 'mezuniyyet', '2026-11-02', '2026-11-06');
  assert.throws(() => yarat(db, 'a', 'ezamiyyet', '2026-11-06', '2026-11-08'), /Məzuniyyət, 02\.11\.2026–06\.11\.2026/);
  yarat(db, 'a', 'ezamiyyet', '2026-11-07', '2026-11-08');
  yarat(db, 'b', 'odenisli', '2026-11-02', '2026-11-06');                       // başqa adam
  // özü ilə kəsişmir, başqası ilə kəsişir
  assert.equal(mezuniyyetDeyis(db, id, { nov: 'odenisli', bas: '2026-11-03', son: '2026-11-06' }, 'hr2'), true);
  assert.throws(() => mezuniyyetDeyis(db, id, { nov: 'odenisli', bas: '2026-11-03', son: '2026-11-07' }, 'hr'), SorguXetasi);
  assert.equal(mezuniyyetDeyis(db, 999, { nov: 'odenisli', bas: '2026-11-03', son: '2026-11-07' }, 'hr'), false);
  assert.deepEqual([mezuniyyetSil(db, id), mezuniyyetSil(db, id)], [true, false]);
});

test('siyahı: gün və iş günü sayı (bayramsız), vəziyyət, yalnız bir adam', () => {
  const db = baza();
  yarat(db, 'a', 'odenisli', '2026-11-06', '2026-11-11', ' Əmr 12 ');           // 9 və 10 bayram, 7–8 istirahət
  yarat(db, 'a', 'mezuniyyet', '2026-11-30', '2026-12-02');
  yarat(db, 'b', 'ezamiyyet', '2026-12-07', '2026-12-08');
  const s = mezuniyyetSiyahisi(db, { bugun: BUGUN });
  assert.deepEqual(s.map((m) => [m.soyad, m.kod, m.gun, m.isGunu, m.veziyyet]),
    [['b', 'E', 2, 2, 'gelecek'], ['a', 'M', 3, 3, 'indi'], ['a', 'ÖM', 6, 2, 'bitib']]);
  assert.equal(s[2].qeyd, 'Əmr 12');
  assert.equal(mezuniyyetSiyahisi(db, { emekdas: 'a' }).length, 2);
});

test('gün: məzuniyyətdə gəlməyən "gəlməyib" deyil; gələnin gecikməsi və erkən çıxışı sayılmır; istirahət günü dəyişmir', () => {
  const mezuniyyet = { id: 1, nov: 'ezamiyyet', ad: 'Ezamiyyət', kod: 'E' };
  const q = { ...k, ad: 'Standart' };
  assert.equal(gunSetri('2026-11-05', [], q, BUGUN, '12:00:00', { mezuniyyet }).veziyyet, 'mezuniyyet');
  assert.equal(gunSetri(BUGUN, [], q, BUGUN, '12:00:00', { mezuniyyet }).veziyyet, 'mezuniyyet');
  const sen = gunSetri('2026-11-07', [], q, BUGUN, '12:00:00', { mezuniyyet });
  assert.deepEqual([sen.veziyyet, sen.mezuniyyet], ['istirahet', null]);
  const g = gunSetri('2026-11-05', [{ saat: '11:00:00', istiqamet: 'giris' }, { saat: '13:00:00', istiqamet: 'cixis' }], q, BUGUN,
    '12:00:00', { mezuniyyet });
  assert.deepEqual([g.veziyyet, g.gecikmeSan, g.erkenCixisSan, g.isdeSan, g.mezuniyyet.kod], ['geldi', 0, 0, 7200, 'E']);
});

test('Hesabat: məzuniyyət və ezamiyyət ayrıca sayılır, "gəlməyib"ə düşmür; Excel-də növün adı yazılır', async () => {
  const db = baza(['a'], [['a', '2026-11-05', '11:00', 'giris'], ['a', '2026-11-05', '17:30', 'cixis']]);
  yarat(db, 'a', 'mezuniyyet', '2026-11-03', '2026-11-03');                      // sistemə düşməmişdən əvvəl (04.11)
  yarat(db, 'a', 'ezamiyyet', '2026-11-05', '2026-11-08');
  yarat(db, 'a', 'odenisli', '2026-11-11', '2026-11-12');
  const h = hesabatQur(db, k, emekdasSec(db), '2026-11-02', '2026-11-13');
  assert.deepEqual(h.setirler.map((s) => [s.tarix.slice(8), s.veziyyet, s.mezuniyyet?.kod]), [
    ['03', 'mezuniyyet', 'M'], ['04', 'gelmeyib', undefined], ['05', 'geldi', 'E'], ['06', 'mezuniyyet', 'E'],
    ['11', 'mezuniyyet', 'ÖM'], ['12', 'mezuniyyet', 'ÖM'], ['13', 'gelmeyib', undefined]]);
  const x = h.xulase[0];
  assert.deepEqual([x.gelenGun, x.gelmeyenGun, x.mezuniyyetGun, x.ezamiyyetGun, x.gecikmeSayi], [1, 2, 3, 2, 0]);
  const wb = new ExcelJS.Workbook();
  await wb.xlsx.load(await excelYaz(h, { bas: '2026-11-02', son: '2026-11-13', filtr: '', istifadeci: 'hr', k }));
  const g = wb.getWorksheet('Gündəlik');
  assert.deepEqual([2, 4, 6].map((r) => g.getRow(r).getCell(9).value), ['Məzuniyyət', 'Gəlib', 'Ödənişli məzuniyyət']);
  assert.match(g.getRow(4).getCell(19).value, /^Ezamiyyət günü gəlib/);
});

test('tabel: M, ÖM, E; istirahət və bayram qalır; gəlibsə kod qalır və işarələnir; ezamiyyət iş günüdür', async () => {
  const db = baza(['a'], [['a', '2026-11-04', '09:00', 'giris'], ['a', '2026-11-04', '17:00', 'cixis'],
    ['a', '2026-11-06', '10:00', 'giris'], ['a', '2026-11-06', '12:00', 'cixis'],
    ['a', '2026-11-07', '10:00', 'giris'], ['a', '2026-11-07', '15:00', 'cixis']]);
  yarat(db, 'a', 'ezamiyyet', '2026-11-05', '2026-11-09');
  yarat(db, 'a', 'odenisli', '2026-11-11', '2026-11-11');
  yarat(db, 'a', 'mezuniyyet', '2026-11-30', '2026-12-01');                      // bu gün və gələcək gün də yazılır
  const bax = (bas, son) => tabelQur(db, k, TEDRIS, bas, son, BUGUN);
  const t = bax('2026-11-04', '2026-11-12');
  const s = t.aylar[0].setirler[0];
  //                                             4   5    6    7    8    9    10   11    12
  assert.deepEqual(s.xanalar.map((x) => x.deyer), [8, 'E', 'E', 'i', 'i', 'B', 'B', 'ÖM', '']);
  assert.equal(s.isGunu, 3);
  assert.equal(s.xanalar[2].isare, 'Ezamiyyət vaxtı kamerada görünüb: 10:00–12:00');
  assert.match(s.xanalar[3].isare, /10:00–15:00/);
  assert.equal(t.isareli, 2);
  assert.deepEqual(bax('2026-11-30', '2026-12-02').aylar.map((a) => a.setirler[0].xanalar.map((x) => x.deyer)), [['M'], ['M', '']]);
  const wb = new ExcelJS.Workbook();
  await wb.xlsx.load(await tabelExcel(t, { istifadeci: 'hr' }));
  const ws = wb.worksheets[0];
  assert.deepEqual([ws.getCell('E8').value, ws.getCell('K8').value, ws.getCell('M8').value.result], ['E', 'ÖM', 3]);
});

test('təsdiqlənmiş təkrar qeydlər bir adamdır: məzuniyyət hamısına aiddir və kəsişmə birlikdə yoxlanır', () => {
  const db = baza(['a', 'b', 'c']);
  yarat(db, 'a', 'mezuniyyet', '2026-11-04', '2026-11-05');
  eyniTesdiq(db, ['a', 'b'], 'hr');
  const tap = mezuniyyetXeritesi(db, '2026-11-01', '2026-11-30');
  assert.deepEqual(['a', 'b', 'c'].map((id) => tap(id, '2026-11-05')?.kod), ['M', 'M', undefined]);
  assert.equal(tap('a', '2026-11-06'), null);
  assert.throws(() => yarat(db, 'b', 'ezamiyyet', '2026-11-05', '2026-11-06'), SorguXetasi);
  assert.equal(mezuniyyetSiyahisi(db, { emekdas: 'b' }).length, 1);
});

test('tabel: yalnız paneldən əlavə olunan kadrı kamera tanımır — "q" yazılmır; kamera qeydi ilə birləşəndə yazılır', () => {
  const db = baza(['a', 'b'], [['b', '2026-11-05', '09:00', 'giris'], ['b', '2026-11-06', '09:00', 'giris']]);
  const el = emekdasElave(db, { ad: 'Panel', soyad: 'zz', sobe: 'Tədris şöbəsi' });
  db.prepare("UPDATE emekdaslar SET yaradilib = '2026-11-04 00:00:00' WHERE id = ?").run(el);
  yarat(db, el, 'ezamiyyet', '2026-11-06', '2026-11-06');
  const bax = () => tabelQur(db, k, TEDRIS, '2026-11-05', '2026-11-07', BUGUN).aylar[0].setirler
    .map((s) => [s.soyad, s.kamerasiz, s.xanalar.map((x) => x.deyer).join()]);
  // b: çıxışı görünməyib, 09:00–17:30 götürülür (8,5 → 9)
  assert.deepEqual(bax(), [['a', false, 'q,q,i'], ['b', false, '9,9,i'], ['zz', true, ',E,i']]);
  eyniTesdiq(db, ['a', el], 'hr');
  assert.deepEqual(bax()[0], ['a', false, 'q,E,i']);
});

async function serverle(db, k_, f) {
  const parol = randomBytes(12).toString('base64url');
  istifadeciYaz(db, 'hr.sinaq', parol, 'hr');
  const server = appQur(db, { ...k, sessiyaSaat: 8, tehlukesizKuki: false, ...k_ }, sakit).listen(0, '127.0.0.1');
  await new Promise((ok) => server.once('listening', ok));
  const url = `http://127.0.0.1:${server.address().port}/api`;
  const json = { 'Content-Type': 'application/json' };
  try {
    const g = await fetch(`${url}/giris`, { method: 'POST', headers: json, body: JSON.stringify({ ad: 'hr.sinaq', parol }) });
    const Cookie = g.headers.get('set-cookie').split(';')[0];
    await f(url, (yol, method = 'GET', govde, basliq = { 'X-Aztu': '1' }) => fetch(`${url}/${yol}`, { method,
      headers: { ...json, Cookie, ...basliq }, body: govde ? JSON.stringify(govde) : undefined }));
  } finally {
    server.close();
    db.close();
  }
}

test('API: giriş və CSRF, yaratmaq, dəyişmək, silmək; bu günün siyahıları', async () => {
  const db = baza(['a', 'b']);
  await serverle(db, { ingestAcar: '', ingestIp: [] }, async (url, sorgu) => {
    assert.equal((await fetch(`${url}/mezuniyyetler`)).status, 401);
    const m = { emekdas_id: 'a', nov: 'odenisli', bas: buGun(), son: buGun(), qeyd: '' };
    assert.equal((await sorgu('mezuniyyetler', 'POST', m, {})).status, 403);
    const r = await sorgu('mezuniyyetler', 'POST', m);
    assert.equal(r.status, 201);
    const { id } = await r.json();
    assert.equal((await sorgu('mezuniyyetler', 'POST', m)).status, 400);         // kəsişir
    assert.equal((await (await sorgu('mezuniyyetler?emekdas=b')).json()).length, 0);
    const u = (await (await sorgu(`umumi?bas=${buGun()}&son=${buGun()}`)).json()).bugun;
    const e = await (await sorgu('emekdaslar')).json();
    const kart = await (await sorgu('emekdaslar/a')).json();
    if (u.isGunu) {                                                             // test istirahət günü də işləməlidir
      assert.deepEqual(u.siyahi.mezuniyyet.map((x) => [x.id, x.mezuniyyet.kod, x.gelib]), [['a', 'ÖM', false]]);
      assert.deepEqual(u.siyahi.gelmeyen.map((x) => x.id), ['b']);
      assert.deepEqual(e.map((x) => x.mezuniyyet?.kod ?? null), ['ÖM', null]);
      assert.equal(kart.bugun.veziyyet, 'mezuniyyet');
    } else assert.deepEqual([u.siyahi.mezuniyyet.length, e[0].mezuniyyet], [0, null]);
    assert.equal((await sorgu(`mezuniyyetler/${id}`, 'PUT', { ...m, nov: 'ezamiyyet' })).status, 200);
    assert.equal((await (await sorgu('mezuniyyetler')).json())[0].kod, 'E');
    for (const yox of ['999', 'abc']) assert.equal((await sorgu(`mezuniyyetler/${yox}`, 'DELETE')).status, 404);
    assert.equal((await sorgu(`mezuniyyetler/${id}`, 'DELETE')).status, 200);
  });
});

test('birləşmə: bir neçə kamera serveri paneldən əlavə olunan kadrı deaktiv etmir, silinəni qaytarmır', async () => {
  const db = baza([]);
  const acar = randomBytes(24).toString('base64url');
  const el = emekdasElave(db, { ad: 'Panel', soyad: 'Kadrı' });
  await serverle(db, { ingestAcar: acar, ingestIp: [] }, async (url) => {
    const gonder = async (...idler) => (await fetch(`${url}/v1/ingest/emekdaslar`, { method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${acar}` },
      body: JSON.stringify({ emekdaslar: idler.map((id) => ({ id, ad: 'Ad', soyad: id, vezife: 'Dosent' })) }) })).json();
    const aktiv = () => db.prepare('SELECT id FROM emekdaslar WHERE aktiv = 1 ORDER BY id').all().map((x) => x.id);
    await gonder('x', 'y', 'z');
    // y-ni başqa server də göndərir
    db.prepare("INSERT INTO emekdas_menbe (emekdas_id, menbe) VALUES ('y', '192.0.2.9')").run();
    emekdasSil(db, 'x');
    const c = await gonder('x');
    assert.equal(c.deaktiv, 1);                                                 // yalnız z
    assert.deepEqual(aktiv(), [el, 'y'].sort());
  });
});
