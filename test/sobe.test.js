// Şöbələr (30.11): rəsmi bölmələr, yazılış uyğunluğu, HR təyini, bayram təqvimi, təkrar qeydlər, API. Adlar uydurmadır.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { randomBytes } from 'node:crypto';
import ExcelJS from 'exceljs';
import { appQur } from '../src/app.js';
import { istifadeciYaz } from '../src/auth.js';
import { bayramCemi, bayramSil, bayramYaz, ilkinBayramlar } from '../src/bayram.js';
import { gunler } from '../src/davamiyyet.js';
import { bazaAc } from '../src/db.js';
import { eyniAyir, eyniRedd, eyniSiyahi, eyniTesdiq, eyniXeritesi } from '../src/eyniSexs.js';
import { SorguXetasi, emekdasSec, hesabatQur } from '../src/hesabat.js';
import { SOBELER, TEYINSIZ, mesafe, sobeSuzgeci, sobeTamAd, sobeTap, sobeXeritesi, sobeYaz } from '../src/sobe.js';
import { BOLMELER, QEYRI_MUEYYEN } from '../src/sobeSiyahisi.js';

const k = { isBaslama: '09:00', isBitme: '17:30' };
const id = (ad, ana) => SOBELER.find((s) => s.ad === ad && (ana === undefined || s.ana === ana)).id;

function baza(adamlar) {
  const db = bazaAc(':memory:');
  const yaz = db.prepare(`INSERT INTO emekdaslar (id, ad, soyad, sobe, vezife, aktiv, axtaris, yaradilib, yenilenib)
    VALUES (?, ?, ?, ?, ?, ?, '', '2026-10-01 00:00:00', '2026-10-01 00:00:00')`);
  for (const [eid, ad, soyad, sobe = '', vezife = '', aktiv = 1] of adamlar) yaz.run(eid, ad, soyad, sobe, vezife, aktiv);
  return db;
}

test('rəsmi siyahı: id-lər təkrarlanmır, hər bölmə öz adı ilə tapılır, təkliflər mövcud bölmədir', () => {
  assert.equal(new Set(SOBELER.map((s) => s.id)).size, SOBELER.length);
  BOLMELER.forEach((b, i) => {
    if (!b.elle) assert.equal(sobeTap(b.ad).sobe?.id, SOBELER[i].id, b.ad);
    for (const y of b.yazilislar) assert.equal(sobeTap(y).sobe?.id, SOBELER[i].id, `${b.ad} ← ${y}`);
  });
  for (const ad of Object.values(QEYRI_MUEYYEN)) if (ad) assert.ok(SOBELER.some((s) => s.ad === ad), ad);
});

test('yazılış: hərf səhvi, boşluq, növ sözü və qısaltma', () => {
  for (const [yazilis, ad] of [
    ['Xarici diller kaffedrasi', 'Xarici dillər'], ['Kiber tehlukesizlik', 'Kibertəhlükəsizlik'],
    ['Mexsniks ve masin dizayni kafedrasi', 'Mexanika və maşın dizaynı'], ['Tedris obesi', 'Tədris şöbəsi'],
    ['Muhendis riyazoyyati ve Suni intellekt kafedrasi', 'Mühəndis riyaziyyatı və süni intellekt'],
    ['Senedler ve muracietlerle is sovbesi', 'Sənədlər və müraciətlərlə iş şöbəsi'], ['YTI', 'Yüksək təhsil institutu'],
    ['Yuksek tehsil inistutu', 'Yüksək təhsil institutu'], ['NEQLIYYAT DEKANLIGI', 'Nəqliyyat və logistika fakültəsi'],
    ['Melumat ve destek xidmeti', 'Bir pəncərə xidmət şöbəsi'], ['Mətbuat Xidməti'.normalize('NFD'), 'Mətbuat xidməti'],
  ]) assert.equal(sobeTap(yazilis).sobe?.ad, ad, yazilis);
});

test('oxşar adlı fərqli bölmələr qarışmır, birmənalı olmayan təxmin edilmir', () => {
  assert.equal(sobeTap('Energetika').sobe.nov, 'fakulte');
  assert.equal(sobeTap('Energetika ve dayaniqli enerji texnologiyalari').sobe.nov, 'kafedra');
  assert.equal(sobeTap('Xususi texnika ve texnologiya').sobe.nov, 'fakulte');
  assert.equal(sobeTap('Xususi texnologiya ve avadanliqlar').sobe.nov, 'kafedra');
  assert.equal(sobeTap('Tedqiqat ve inkisaf departamenti').sobe.ad, 'Tədqiqat və inkişaf departamenti');
  assert.equal(sobeTap('Tedqiqat inkisaf ve reputasiya departamenti').sobe.ad, 'Tədqiqat, inkişaf və reputasiya departamenti');
  for (const y of ['IT', 'Kafedra KT', 'Usta', 'I korpus', 'Biznes', '', null]) assert.equal(sobeTap(y).sobe, null, String(y));
  const f = sobeTap('Kibertehlukesizlik fakultesi');       // belə fakültə yoxdur, kafedra var
  assert.deepEqual([f.sobe, f.teklif.ad], [null, 'Kibertəhlükəsizlik']);
});

test('mesafe: Levenshtein, hədd', () => {
  assert.equal(mesafe('kafedra', 'kaferda'), 2);
  assert.equal(mesafe('abc', 'abc'), 0);
  assert.ok(mesafe('abc', 'abcdefgh', 2) > 2);
});

test('HR təyini kameradakı yazılışdan üstündür, siyahı yenilənəndə qalır, silinəndə avtomatik qayıdır', () => {
  const db = baza([['a', 'Əli', 'Vəliyev', 'Tedris sobesi']]);
  const bax = () => { const t = sobeXeritesi(db)(emekdasSec(db)[0]); return [t.sobe?.ad, t.menbe]; };
  assert.deepEqual(bax(), ['Tədris şöbəsi', 'kamera']);
  sobeYaz(db, { emekdasId: 'a', sobe: id('İdman sarayı'), kim: 'hr' });
  db.prepare("UPDATE emekdaslar SET sobe = 'Usta' WHERE id = 'a'").run();
  assert.deepEqual(bax(), ['İdman sarayı', 'el']);
  sobeYaz(db, { emekdasId: 'a', sobe: '', kim: 'hr' });
  assert.deepEqual(bax(), [undefined, null]);
  assert.throws(() => sobeYaz(db, { emekdasId: 'a', sobe: 'yoxdur', kim: 'hr' }), SorguXetasi);
});

test('bayram: ilkin günlər bir dəfə yazılır, aralıq yazmaq, silmək; Hesabatda "gəlməyib" sayılmır', () => {
  const db = baza([['a', 'Əli', 'Vəliyev']]);
  assert.deepEqual([...bayramCemi(db, '2026-11-01', '2026-11-30')].sort(), ['2026-11-09', '2026-11-10']);
  bayramSil(db, '2026-11-10');
  ilkinBayramlar(db);                                      // server yenidən başladı — silinən geri qayıtmır
  assert.deepEqual([...bayramCemi(db, '2026-11-01', '2026-11-30')], ['2026-11-09']);
  assert.equal(bayramYaz(db, { bas: '2026-10-28', son: '2026-10-29', ad: '', kim: 'hr' }, gunler), 2);
  assert.throws(() => bayramYaz(db, { bas: '', ad: '', kim: 'hr' }, gunler), SorguXetasi);
  assert.throws(() => bayramYaz(db, { bas: '2026-01-01', son: '2026-06-01', kim: 'hr' }, gunler), SorguXetasi);
  const { setirler } = hesabatQur(db, k, emekdasSec(db), '2026-10-27', '2026-10-30');
  assert.deepEqual(setirler.map((s) => s.tarix), ['2026-10-27', '2026-10-30']);
});

test('təkrar qeydlər: təklif, təsdiq, qrupların birləşməsi, ayırma və rədd', () => {
  const db = baza([['a1', 'Həsən', 'Əliyev'], ['a2', 'Hasan', 'Aliyev'], ['a3', 'Hesen', 'Eliyev', '', '', 0],
    ['b', 'Leyla', 'Məmmədova'], ['c1', 'Rəşad', 'Şirinov', '', '', 0], ['c2', 'Reshad', 'Shirinov', '', '', 0]]);
  const idler = (q) => q.map((e) => e.id).sort();
  assert.deepEqual(eyniSiyahi(db).teklif.map(idler), [['a1', 'a2', 'a3']]);      // c: aktiv qeydi yoxdur
  eyniTesdiq(db, ['a1', 'a2'], 'hr');
  assert.equal(eyniSiyahi(db).teklif.length, 1);                                // a3 hələ qalıb
  assert.equal(eyniTesdiq(db, ['a2', 'a3'], 'hr'), 3);
  assert.equal(new Set(eyniXeritesi(db).values()).size, 1);
  const { teklif, tesdiq } = eyniSiyahi(db);
  assert.deepEqual([teklif.length, tesdiq.length], [0, 1]);
  assert.equal(eyniAyir(db, tesdiq[0].esas), 3);
  eyniRedd(db, ['a3', 'a1', 'a2'], 'hr');
  assert.deepEqual(eyniSiyahi(db), { teklif: [], tesdiq: [] });
  for (const sehv of [[], ['a1'], ['a1', 'a1'], ['a1', 'yoxdur'], 'a1', undefined]) {
    assert.throws(() => eyniTesdiq(db, sehv, 'hr'), SorguXetasi);
  }
});

test('şöbə süzgəci: kamerada fərqli yazılan eyni bölmə birləşir, HR-in təyini nəzərə alınır', () => {
  const yti = id('Yüksək təhsil institutu');
  const magistr = id('Magistratura şöbəsi');
  const db = baza([['a', 'Əli', 'Vəliyev', 'YTI'], ['b', 'Leyla', 'Məmmədova', 'YTI'], ['c', 'Nigar', 'Əliyeva', 'YTI'],
    ['d', 'Orxan', 'Həsənov', 'Yuksek tehsil inistutu'], ['e', 'Aysel', 'Quliyeva', 'Magistr sobesi'],
    ['f', 'Tural', 'Nümunəli', 'Usta'], ['g', 'Rəşad', 'Sınaqov', 'YTI', '', 0]]);
  const idler = (sobe, elave = {}) => emekdasSec(db, { sobe, ...elave }).map((e) => e.id).sort();
  assert.deepEqual(idler(yti), ['a', 'b', 'c', 'd']);                 // deaktiv "g" əvvəlki kimi görünmür
  assert.deepEqual(idler(yti, { hamisi: true }), ['a', 'b', 'c', 'd', 'g']);
  assert.deepEqual([idler(magistr), idler(TEYINSIZ), idler('')], [['e'], ['f'], ['a', 'b', 'c', 'd', 'e', 'f']]);
  assert.throws(() => idler('YTI'), SorguXetasi);
  sobeYaz(db, { emekdasId: 'f', sobe: yti, kim: 'hr' });
  assert.deepEqual([idler(yti), idler(TEYINSIZ)], [['a', 'b', 'c', 'd', 'f'], []]);
  // siyahıda yalnız işçisi olan bölmələr; süzgəclərin cəmi bütün işçilərdir (heç kim süzgəcdən kənarda qalmır)
  const siyahi = sobeSuzgeci(db, emekdasSec(db)).flatMap((q) => q.sobeler);
  assert.deepEqual(siyahi.map((x) => x.id).sort(), [magistr, yti].sort());
  assert.equal(siyahi.find((x) => x.id === magistr).ad, 'Magistratura şöbəsi — Yüksək təhsil institutu');
  assert.equal(siyahi.flatMap((x) => idler(x.id)).length, emekdasSec(db).length);
  assert.deepEqual([sobeTamAd(TEYINSIZ), sobeTamAd('yoxdur')], ['Təyin olunmayıb', '']);
});

test('API: giriş tələb olunur, şöbə siyahısı, təyin, tabel və Excel', async () => {
  const db = baza([['a', 'Əli', 'Vəliyev', 'Tedris sobesi', 'BAS-MUTEXESSIS'], ['b', 'Leyla', 'Məmmədova', 'Usta', 'USTA']]);
  db.prepare(`INSERT INTO hadiseler (id, tarix, saat, kamera, istiqamet, kateqoriya, emekdas_id, alindi)
    VALUES ('1', '2026-11-02', '09:00:00', 'T1', 'giris', 'emekdas', 'a', ''), ('2', '2026-11-02', '17:00:00', 'T1', 'cixis', 'emekdas', 'a', '')`).run();
  const parol = randomBytes(12).toString('base64url');
  istifadeciYaz(db, 'hr.sinaq', parol, 'hr');
  const sakit = { info() {}, warn() {}, error() {} };
  const server = appQur(db, { ...k, ingestAcar: '', ingestIp: [], sessiyaSaat: 8, tehlukesizKuki: false }, sakit).listen(0, '127.0.0.1');
  await new Promise((ok) => server.once('listening', ok));
  const url = `http://127.0.0.1:${server.address().port}/api`;
  const json = { 'Content-Type': 'application/json' };
  try {
    for (const yol of ['sobeler', 'bayramlar', 'eyni-sexs', `sobeler/${id('Tədris şöbəsi')}/tabel/excel`]) {
      assert.equal((await fetch(`${url}/${yol}`)).status, 401, yol);
    }
    const g = await fetch(`${url}/giris`, { method: 'POST', headers: json, body: JSON.stringify({ ad: 'hr.sinaq', parol }) });
    const Cookie = g.headers.get('set-cookie').split(';')[0];
    const al = async (yol) => (await fetch(`${url}/${yol}`, { headers: { Cookie } }));
    const gonder = (yol, govde, basliq = { 'X-Aztu': '1' }) => fetch(`${url}/${yol}`, { method: 'POST',
      headers: { ...json, Cookie, ...basliq }, body: JSON.stringify(govde) });

    const s = await (await al('sobeler')).json();
    const tedris = s.qruplar.flatMap((q) => q.sobeler).find((x) => x.ad === 'Tədris şöbəsi');
    assert.deepEqual([tedris.say, s.teyinsiz, s.qruplar.length], [1, 1, 5]);
    assert.deepEqual((await (await al('sobeler/teyinsiz')).json()).emekdaslar.map((e) => e.id), ['b']);
    assert.equal((await al('sobeler/yoxdur')).status, 404);
    assert.equal((await al('sobeler/teyinsiz/tabel')).status, 404);

    assert.equal((await gonder('emekdaslar/b/sobe', { sobe: tedris.id }, {})).status, 403);       // CSRF başlığı yoxdur
    assert.equal((await gonder('emekdaslar/b/sobe', { sobe: 'yoxdur' })).status, 400);
    assert.equal((await gonder('emekdaslar/b/sobe', { sobe: tedris.id })).status, 200);
    const d = await (await al(`sobeler/${tedris.id}`)).json();
    assert.deepEqual(d.emekdaslar.map((e) => [e.id, e.sobeMenbe]), [['b', 'el'], ['a', 'kamera']]);

    const t = await (await al(`sobeler/${tedris.id}/tabel?bas=2026-11-01&son=2026-11-30`)).json();
    assert.deepEqual(t.aylar[0].setirler.map((x) => [x.soyad, x.vezife, x.isGunu]),
      [['Məmmədova', 'Usta', 0], ['Vəliyev', 'Bas mutexessis', 1]]);
    assert.equal((await al(`sobeler/${tedris.id}/tabel?bas=2026-11-30&son=2026-11-01`)).status, 400);

    const x = await al(`sobeler/${tedris.id}/tabel/excel?bas=2026-11-01&son=2026-11-30`);
    assert.match(x.headers.get('content-disposition'), /tabel_tedris-sobesi_2026-11-01_2026-11-30\.xlsx/);
    const wb = new ExcelJS.Workbook();
    await wb.xlsx.load(await x.arrayBuffer());
    const ws = wb.getWorksheet('2026 Noyabr');
    assert.equal(ws.getCell('A1').value, 'Tədris şöbəsi');
    assert.equal(ws.getCell('A5').value, '2026, Noyabr');
    assert.deepEqual([ws.getCell('D7').value, ws.getCell('AG7').value], [1, 30]);
    assert.deepEqual(['B9', 'C9', 'D9', 'E9', 'L9'].map((c) => ws.getCell(c).value), ['Vəliyev Əli', 'Bas mutexessis', 'i', 8, 'B']);
    assert.deepEqual([ws.getCell('AH9').value.formula, ws.getCell('AH9').value.result], ['COUNTIF(D9:AG9,">0")+COUNTIF(D9:AG9,"E")', 1]);

    assert.equal((await gonder('bayramlar', { bas: '2026-12-31', ad: 'Sınaq' })).status, 200);
    assert.equal((await (await al('bayramlar')).json())[0].tarix, '2026-12-31');
    assert.equal((await fetch(`${url}/bayramlar/2026-12-31`, { method: 'DELETE', headers: { Cookie, 'X-Aztu': '1' } })).status, 200);
    assert.equal((await gonder('eyni-sexs', { idler: ['a', 'b'] })).status, 200);
    const esas = (await (await al('eyni-sexs')).json()).tesdiq[0].esas;
    assert.equal((await gonder('eyni-sexs/ayir', { esas })).status, 200);
    assert.equal((await gonder('eyni-sexs/ayir', { esas })).status, 404);
  } finally {
    server.close();
    db.close();
  }
});
