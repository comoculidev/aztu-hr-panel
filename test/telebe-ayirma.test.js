// Tələbə HR-da əməkdaş kimi görünməsin (30.11): köhnə kamera onu və keçidini "əməkdaş" kimi göndərsə də, əvvəldən
// yığılmış olsa da. Ayırma geri qaytarılandır, HR-in qərarı qaydadan üstündür. Adlar uydurmadır.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { randomBytes } from 'node:crypto';
import { appQur } from '../src/app.js';
import { istifadeciYaz } from '../src/auth.js';
import { bazaAc, buGun } from '../src/db.js';
import { telebeleriSil, telebeleriTap } from '../src/telebe.js';

const sakit = { info() {}, warn() {}, error() {} };
const T = 'tural|qasimov|rasim|kompelmleri|d';
const E = 'ali|veliyev||dosent|tedrissobesi';
const TELEBE = { id: T, ad: 'Tural', soyad: 'Qasımov', sobe: 'D', vezife: 'KOMP-ELMLERI' };
const EMEKDAS = { id: E, ad: 'Əli', soyad: 'Vəliyev', sobe: 'Tedris sobesi', vezife: 'DOSENT' };
const bugun = buGun();

/** Yeni qaydadan əvvəlki baza: tələbə aktiv əməkdaşdır, iki server onu göndərib, keçidi "emekdas"dır */
function kohneMelumat(db) {
  for (const x of [TELEBE, EMEKDAS]) {
    db.prepare(`INSERT INTO emekdaslar (id, ad, soyad, sobe, vezife, aktiv, axtaris, yaradilib, yenilenib)
      VALUES (?, ?, ?, ?, ?, 1, ?, '2026-11-01 00:00:00', '')`).run(x.id, x.ad, x.soyad, x.sobe, x.vezife, `${x.ad} ${x.soyad}`.toLowerCase());
    for (const m of ['192.0.2.7', '192.0.2.8']) db.prepare('INSERT INTO emekdas_menbe (emekdas_id, menbe) VALUES (?, ?)').run(x.id, m);
    db.prepare(`INSERT INTO hadiseler (id, tarix, saat, kamera, istiqamet, kateqoriya, emekdas_id, oxsarliq, alindi)
      VALUES (?, ?, '09:00:00', 'T1', 'giris', 'emekdas', ?, 0.6, '')`).run(`kohne-${x.id}`, bugun, x.id);
  }
}

async function serverle(db, f) {
  const [parol, acar] = [randomBytes(12).toString('base64url'), randomBytes(24).toString('base64url')];
  istifadeciYaz(db, 'hr.sinaq', parol, 'hr');
  const k = { ingestAcar: acar, ingestIp: [], isBaslama: '09:00', isBitme: '18:00', sessiyaSaat: 8, tehlukesizKuki: false };
  const server = appQur(db, k, sakit).listen(0, '127.0.0.1');
  await new Promise((ok) => server.once('listening', ok));
  const url = `http://127.0.0.1:${server.address().port}/api`;
  const json = { 'Content-Type': 'application/json' };
  try {
    const g = await fetch(`${url}/giris`, { method: 'POST', headers: json, body: JSON.stringify({ ad: 'hr.sinaq', parol }) });
    const Cookie = g.headers.get('set-cookie').split(';')[0];
    const al = async (yol) => { const c = await fetch(`${url}/${yol}`, { headers: { Cookie } }); return c.ok ? c.json() : c.status; };
    await f({
      al, url,
      yaz: async (yol, govde, basliq = { 'X-Aztu': '1' }) => (await fetch(`${url}/${yol}`, { method: 'POST',
        headers: { ...json, Cookie, ...basliq }, body: JSON.stringify(govde) })).status,
      deyis: async (id, govde) => (await fetch(`${url}/emekdaslar/${encodeURIComponent(id)}`, { method: 'PUT',
        headers: { ...json, Cookie, 'X-Aztu': '1' }, body: JSON.stringify(govde) })).status,
      ingest: async (yol, govde) => (await fetch(`${url}/v1/ingest/${yol}`, { method: 'POST',
        headers: { ...json, Authorization: `Bearer ${acar}` }, body: JSON.stringify(govde) })).json(),
      kecid: (id, emekdas_id, saat = '10:00:00') => ({ hadiseler: [{ id, tarix: bugun, saat, kamera: 'T1', istiqamet: 'giris',
        kateqoriya: 'emekdas', emekdas_id, oxsarliq: 0.7 }] }),
      // HR-in gördüyü bütün yerlər: tələbə görünən səhifələrin siyahısı
      gorunen: async (id) => {
        const a = `bas=${bugun}&son=${bugun}`;
        const u = await al(`umumi?${a}`);
        const var_ = (s) => s.some((x) => (x.emekdas_id ?? x.id) === id);
        return Object.entries({
          emekdaslar: var_(await al('emekdaslar')), hesabat: var_((await al(`hesabat?${a}`)).xulase),
          reyting: var_((await al(`kecid-reytinqi?${a}&limit=0`)).siyahi), hadiseler: var_(await al(`hadiseler?${a}`)),
          umumi: Object.values(u.bugun.siyahi).some(var_), kart: (await al(`emekdaslar/${encodeURIComponent(id)}`)) !== 404,
          tarixce: (await al(`emekdaslar/${encodeURIComponent(id)}/tarixce?${a}`)) !== 404,
          sobe: (await al('sobeler/teyinsiz')).emekdaslar.some((x) => x.id === id),
        }).filter(([, v]) => v).map(([ad]) => ad);
      },
    });
  } finally {
    server.close();
  }
}

test('server açılanda əvvəl yığılmış tələbə hər yerdən ayrılır, heç nə silinmir, əməkdaşa toxunulmur', async () => {
  const qovluq = mkdtempSync(path.join(tmpdir(), 'hr-telebe-'));
  const yol = path.join(qovluq, 'hr.db');
  let db = bazaAc(yol);
  kohneMelumat(db);
  db.close();
  db = bazaAc(yol);                                                // yeni kodla yenidən başlama
  try {
    await serverle(db, async ({ al, gorunen }) => {
      assert.deepEqual(await gorunen(T), []);
      const e = await gorunen(E);
      for (const s of ['emekdaslar', 'hesabat', 'reyting', 'hadiseler', 'kart', 'tarixce']) assert.ok(e.includes(s), s);
      const u = await al(`umumi?bas=${bugun}&son=${bugun}`);
      assert.deepEqual([u.aktivEmekdas, u.say.emekdas, u.say.emekdasUnikal, u.say.telebe, u.bugun.gelen], [1, 1, 1, 1, 1]);
      // hadisə adsız tələbə keçidi kimi görünür: nə ad, nə də adın yazıldığı id
      assert.ok(!JSON.stringify(await al(`hadiseler?bas=${bugun}&son=${bugun}`)).toLowerCase().includes('qas'));
    });
    assert.equal(db.prepare('SELECT COUNT(*) AS n FROM emekdaslar').get().n, 2);
    assert.equal(db.prepare('SELECT COUNT(*) AS n FROM hadiseler').get().n, 2);
  } finally {
    db.close();
    rmSync(qovluq, { recursive: true, force: true });
  }
});

test('köhnə kamera: tələbəni və keçidini "əməkdaş" göndərir — başqa serverin köhnə qeydi də onu aktiv saxlamır', async () => {
  const db = bazaAc(':memory:');
  kohneMelumat(db);
  await serverle(db, async ({ ingest, kecid, gorunen }) => {
    const c = await ingest('emekdaslar', { emekdaslar: [TELEBE, EMEKDAS] });
    assert.equal(c.telebe, 1);
    assert.deepEqual(await gorunen(T), []);
    await ingest('hadiseler', kecid('yeni-1', T));
    await ingest('hadiseler', kecid('yeni-2', E));
    assert.deepEqual(await gorunen(T), []);
    assert.equal(db.prepare("SELECT kateqoriya FROM hadiseler WHERE id = 'yeni-1'").get().kateqoriya, 'telebe');
    assert.equal(db.prepare("SELECT kateqoriya FROM hadiseler WHERE id = 'yeni-2'").get().kateqoriya, 'emekdas');
  });
  db.close();
});

test('HR-da olmayan tələbə: siyahıdan sonra da, əvvəl də gələn keçidində adı (id) saxlanmır', async () => {
  const db = bazaAc(':memory:');
  await serverle(db, async ({ ingest, kecid, gorunen }) => {
    await ingest('hadiseler', kecid('evvel', T));
    await ingest('emekdaslar', { emekdaslar: [TELEBE, EMEKDAS] });
    await ingest('hadiseler', kecid('sonra', T, '11:00:00'));
    const h = db.prepare('SELECT id, kateqoriya, emekdas_id, oxsarliq FROM hadiseler ORDER BY saat').all().map((x) => ({ ...x }));
    assert.deepEqual(h, ['evvel', 'sonra'].map((id) => ({ id, kateqoriya: 'telebe', emekdas_id: null, oxsarliq: null })));
    assert.deepEqual(await gorunen(T), []);
    assert.equal(db.prepare('SELECT COUNT(*) AS n FROM emekdaslar WHERE id = ?').get(T).n, 0);
    assert.ok(!JSON.stringify(db.prepare('SELECT * FROM telebe_idler').all()).includes('tural'));     // yalnız heş
  });
  db.close();
});

test('HR-in qərarı qaydadan üstündür, kamera onu dəyişmir və keçidlər geri qayıdır', async () => {
  const db = bazaAc(':memory:');
  kohneMelumat(db);
  await serverle(db, async ({ al, yaz, ingest, kecid, gorunen }) => {
    const siyahi = { emekdaslar: [TELEBE, EMEKDAS] };
    await ingest('emekdaslar', siyahi);
    const yol = (id) => `emekdaslar/${encodeURIComponent(id)}/kateqoriya`;
    assert.deepEqual((await al('telebeler')).map((x) => [x.id, x.qerar, x.yoxla]), [[T, null, false]]);
    assert.equal(await yaz(yol(T), { kateqoriya: 'emekdas' }, {}), 403);
    assert.equal(await yaz(yol(T), { kateqoriya: 'basqa' }), 400);
    assert.equal(await yaz(yol('yoxdur'), { kateqoriya: 'emekdas' }), 404);
    // qayda səhv edib: "Əməkdaşdır" — özü və bütün keçidləri qayıdır
    assert.equal(await yaz(yol(T), { kateqoriya: 'emekdas' }), 200);
    await ingest('emekdaslar', siyahi);
    await ingest('hadiseler', kecid('q1', T));
    for (const s of ['emekdaslar', 'hesabat', 'hadiseler', 'kart']) assert.ok((await gorunen(T)).includes(s), s);
    assert.equal(db.prepare("SELECT COUNT(*) AS n FROM hadiseler WHERE emekdas_id = ? AND kateqoriya = 'emekdas'").get(T).n, 2);
    // qayda tapmır: "Tələbədir" — kamera yenə göndərsə də gizli qalır
    assert.equal(await yaz(yol(E), { kateqoriya: 'telebe' }), 200);
    await ingest('emekdaslar', siyahi);
    await ingest('hadiseler', kecid('q2', E));
    assert.deepEqual(await gorunen(E), []);
    assert.deepEqual((await al('telebeler')).map((x) => [x.id, x.qerar]), [[E, 'telebe']]);
    assert.equal(await yaz(yol(E), { kateqoriya: 'emekdas' }), 200);
    assert.ok((await gorunen(E)).includes('emekdaslar'));
  });
  db.close();
});

test('"Əməkdaşdır" silinmiş və kameradan çıxmış adamı aktiv etmir', async () => {
  const db = bazaAc(':memory:');
  kohneMelumat(db);
  await serverle(db, async ({ yaz, ingest }) => {
    await ingest('emekdaslar', { emekdaslar: [TELEBE, EMEKDAS] });
    const aktiv = () => db.prepare('SELECT aktiv FROM emekdaslar WHERE id = ?').get(T).aktiv;
    db.prepare('DELETE FROM emekdas_menbe WHERE emekdas_id = ?').run(T);
    await yaz(`emekdaslar/${encodeURIComponent(T)}/kateqoriya`, { kateqoriya: 'emekdas' });
    assert.equal(aktiv(), 0);
    db.prepare("INSERT INTO emekdas_menbe (emekdas_id, menbe) VALUES (?, '192.0.2.7')").run(T);
    db.prepare('UPDATE emekdaslar SET silinib = 1 WHERE id = ?').run(T);
    await yaz(`emekdaslar/${encodeURIComponent(T)}/kateqoriya`, { kateqoriya: 'telebe' });
    await yaz(`emekdaslar/${encodeURIComponent(T)}/kateqoriya`, { kateqoriya: 'emekdas' });
    assert.equal(aktiv(), 0);
  });
  db.close();
});

test('HR əməkdaşın vəzifəsini ixtisasa oxşar yazsa, əməkdaş itmir', async () => {
  const db = bazaAc(':memory:');
  kohneMelumat(db);
  await serverle(db, async ({ deyis, ingest, gorunen }) => {
    assert.equal(await deyis(E, { ad: 'Əli', soyad: 'Vəliyev', sobe: 'ITT', vezife: 'İqtisadiyyat' }), 200);
    await ingest('emekdaslar', { emekdaslar: [EMEKDAS] });
    assert.ok((await gorunen(E)).includes('emekdaslar'));
  });
  db.close();
});

test('vəzifəsi tanınmayan: gizli və "yoxlanmalı"dır, həmişəlik silinmir, HR təsdiqləyəndə keçidləri ilə görünür', async () => {
  const db = bazaAc(':memory:');
  const N = { id: 'nigar|hesenova|fazil|neqliyyatdaservis|fazil', ad: 'Nigar', soyad: 'Həsənova', sobe: 'Fazil',
    vezife: 'Neqliyyatda-servis', sekil_hash: 'x1' };
  await serverle(db, async ({ al, yaz, ingest, kecid, gorunen }) => {
    const c = await ingest('emekdaslar', { emekdaslar: [N, { ...EMEKDAS, sekil_hash: 'x2' }] });
    assert.deepEqual([c.telebe, c.sekil_lazim], [0, [E]]);                       // təsdiqə qədər şəkli istənmir
    await ingest('hadiseler', kecid('n1', N.id));
    assert.deepEqual(await gorunen(N.id), []);
    assert.ok(!JSON.stringify(await al(`hadiseler?bas=${bugun}&son=${bugun}`)).toLowerCase().includes('nigar'));
    assert.deepEqual((await al('telebeler')).map((x) => [x.id, x.yoxla]), [[N.id, true]]);
    assert.deepEqual(telebeleriTap(db), []);
    await yaz(`emekdaslar/${encodeURIComponent(N.id)}/kateqoriya`, { kateqoriya: 'emekdas' });
    assert.deepEqual((await ingest('emekdaslar', { emekdaslar: [N, EMEKDAS] })).sekil_lazim, [N.id]);
    for (const s of ['emekdaslar', 'hesabat', 'hadiseler', 'kart']) assert.ok((await gorunen(N.id)).includes(s), s);
    assert.deepEqual(await al('telebeler'), []);
  });
  db.close();
});

test('həmişəlik silmə: HR-in "tələbədir" dediyi də silinir, sonra köhnə kameranın keçidi adsız qalır', async () => {
  const db = bazaAc(':memory:');
  kohneMelumat(db);
  await serverle(db, async ({ yaz, ingest, kecid, gorunen }) => {
    await ingest('emekdaslar', { emekdaslar: [TELEBE, EMEKDAS] });
    await yaz(`emekdaslar/${encodeURIComponent(E)}/kateqoriya`, { kateqoriya: 'telebe' });
    assert.deepEqual(telebeleriTap(db).map((x) => [x.id, x.hadise]).sort(), [[E, 1], [T, 1]]);
    assert.deepEqual(telebeleriSil(db, [T, E]), { emekdas: 2, hadise: 2 });
    for (const [i, id] of [T, E].entries()) await ingest('hadiseler', kecid(`silinenden-sonra-${i}`, id));
    assert.equal(db.prepare('SELECT COUNT(*) AS n FROM hadiseler WHERE emekdas_id IS NOT NULL').get().n, 0);
    // E-ni yalnız HR tələbə saymışdı: silinəndən sonra da siyahı onu geri qaytarmır
    await ingest('emekdaslar', { emekdaslar: [TELEBE, EMEKDAS] });
    for (const id of [T, E]) assert.deepEqual(await gorunen(id), [], id);
  });
  db.close();
});
