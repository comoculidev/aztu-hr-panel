// Tabel (30.11): saatın hesabı, i / B / q, görünməyən giriş-çıxış, təkrar qeydlər, işdən çıxan. Adlar uydurmadır.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { bazaAc } from '../src/db.js';
import { eyniTesdiq } from '../src/eyniSexs.js';
import { SorguXetasi } from '../src/hesabat.js';
import { SOBELER, sobeYaz } from '../src/sobe.js';
import { islenenVaxt, tabelQur, vezifeYaz } from '../src/tabel.js';

const k = { isBaslama: '09:00', isBitme: '17:30' };
const BUGUN = '2026-11-30';
const TEDRIS = SOBELER.find((s) => s.ad === 'Tədris şöbəsi');
const IDMAN = SOBELER.find((s) => s.ad === 'İdman sarayı');

function baza(adamlar, hadiseler = []) {
  const db = bazaAc(':memory:');
  const yaz = db.prepare(`INSERT INTO emekdaslar (id, ad, soyad, sobe, vezife, aktiv, axtaris, yaradilib, yenilenib)
    VALUES (?, ?, ?, ?, ?, ?, '', ?, '')`);
  for (const a of adamlar) yaz.run(a.id, a.ad ?? 'Ad', a.soyad ?? a.id, a.sobe ?? 'Tedris sobesi', a.vezife ?? '', a.aktiv ?? 1, a.bas ?? '2026-10-01');
  const h = db.prepare(`INSERT INTO hadiseler (id, tarix, saat, kamera, istiqamet, kateqoriya, emekdas_id, alindi)
    VALUES (?, ?, ?, 'T1', ?, 'emekdas', ?, '')`);
  hadiseler.forEach(([eid, tarix, saat, istiqamet], i) => h.run(String(i), tarix, saat, istiqamet, eid));
  return db;
}
const g = (...x) => x.map(([istiqamet, saat]) => ({ istiqamet, saat: `${saat}:00` }));
const saat = (...x) => islenenVaxt(g(...x), k).san / 3600;
const deyerler = (t, i = 0) => t.aylar.flatMap((a) => a.setirler[i].xanalar.map((x) => x.deyer));

test('işlənən vaxt: nahar çıxılmır, kənarda olduğu vaxt çıxılır', () => {
  assert.equal(saat(['giris', '09:00'], ['cixis', '17:30']), 8.5);
  assert.equal(saat(['giris', '09:00'], ['cixis', '13:00'], ['giris', '14:00'], ['cixis', '18:00']), 8);
});

test('çıxış görünməyibsə qrafikin sonu, giriş görünməyibsə qrafikin əvvəli götürülür və işarələnir', () => {
  const c = islenenVaxt(g(['giris', '09:30']), k);
  assert.equal(c.san / 3600, 8);
  assert.match(c.isare, /çıxış qeydə alınmayıb; çıxış 17:30 götürülüb/);
  const b = islenenVaxt(g(['cixis', '17:00']), k);
  assert.equal(b.san / 3600, 8);
  assert.match(b.isare, /gəliş 09:00 götürülüb/);
  // qrafikdən sonra çıxıb-qayıdıb, son çıxış görünməyib: qrafikdən sonrakı boşluq çıxılmır
  assert.equal(saat(['giris', '09:00'], ['cixis', '17:30'], ['giris', '18:30']), 8.5);
  // qrafikin sonundan sonra gəlib / əvvəlindən qabaq çıxıb — təxmin edilmir
  for (const x of [['giris', '20:00'], ['cixis', '08:00']]) assert.equal(islenenVaxt(g(x), k).san, null, x.join());
  // bu gün hələ binadadır
  assert.deepEqual(islenenVaxt(g(['giris', '09:00']), k, true), { san: null, isare: 'gün hələ bitməyib' });
});

test('xanalar: yuvarlama, i, B, q, istirahətdə iş, qısa görünmə', () => {
  const db = baza([{ id: 'a' }, { id: 'b' }], [
    ['a', '2026-11-05', '09:00:00', 'giris'], ['a', '2026-11-05', '16:30:00', 'cixis'],   // 7:30 → 8
    ['a', '2026-11-06', '09:00:00', 'giris'], ['a', '2026-11-06', '16:20:00', 'cixis'],   // 7:20 → 7
    ['a', '2026-11-07', '10:00:00', 'giris'], ['a', '2026-11-07', '14:00:00', 'cixis'],   // şənbə işləyib
    ['a', '2026-11-08', '10:00:00', 'giris'], ['a', '2026-11-08', '10:10:00', 'cixis'],   // bazar keçib-gedib
    ['a', '2026-11-10', '09:00:00', 'giris'], ['a', '2026-11-10', '12:00:00', 'cixis'],   // bayramda işləyib
    ['b', '2026-11-11', '09:00:00', 'giris'], ['b', '2026-11-11', '09:10:00', 'cixis'],   // iş günü 10 dəqiqə
  ]);
  const t = tabelQur(db, k, TEDRIS, '2026-11-05', '2026-11-12', BUGUN);
  //                                5  6  7  8    9    10 11   12 (12-də heç kimin keçidi yoxdur → boş, "q" yox)
  assert.deepEqual(deyerler(t, 0), [8, 7, 4, 'i', 'B', 3, 'q', '']);
  assert.deepEqual(deyerler(t, 1), ['q', 'q', 'i', 'i', 'B', 'B', 0, '']);
  assert.deepEqual(t.aylar[0].setirler.map((s) => s.isGunu), [4, 0]);
  assert.deepEqual(t.melumatsiz, ['2026-11-12']);
  assert.equal(t.isareli, 2);                                                             // 8 və 11 noyabr
});

test('"q" yazılmır: sistemə düşməmişdən əvvəl, bu gün və gələcək; gələcəkdən başlayan tabel olmur', () => {
  const db = baza([{ id: 'a', bas: '2026-11-25' }, { id: 'b', soyad: 'z' }],
    ['24', '25', '26', '27', '30'].map((gun) => ['b', `2026-11-${gun}`, '09:00:00', 'giris']));
  const t = tabelQur(db, k, TEDRIS, '2026-11-24', '2026-12-01', BUGUN);
  assert.deepEqual(deyerler(t, 0), ['', 'q', 'q', 'q', 'i', 'i', '', '']);
  assert.throws(() => tabelQur(db, k, TEDRIS, '2026-12-01', '2026-12-02', BUGUN), SorguXetasi);
});

test('hər ay ayrı cədvəldir, gün sayı hər ay üçün ayrıca', () => {
  const db = baza([{ id: 'a' }], [['a', '2026-10-30', '09:00:00', 'giris'], ['a', '2026-10-30', '17:00:00', 'cixis'],
    ['a', '2026-11-02', '09:00:00', 'giris'], ['a', '2026-11-02', '17:00:00', 'cixis']]);
  const { aylar } = tabelQur(db, k, TEDRIS, '2026-10-30', '2026-11-02', BUGUN);
  assert.deepEqual(aylar.map((a) => [a.basliq, a.gunler.length, a.setirler[0].isGunu]), [['2026, Oktyabr', 2, 1], ['2026, Noyabr', 2, 1]]);
});

test('təsdiqlənmiş təkrar qeydlər: eyni şöbədə bir sətir, ayrı şöbələrdə hər tabeldə ümumi saat', () => {
  const hadiseler = [['a1', '2026-11-05', '09:00:00', 'giris'], ['a2', '2026-11-05', '17:00:00', 'cixis']];
  const db = baza([{ id: 'a1', soyad: 'A', vezife: 'DOSENT' }, { id: 'a2', soyad: 'A', vezife: 'MUTEXESSIS' }], hadiseler);
  assert.equal(tabelQur(db, k, TEDRIS, '2026-11-05', '2026-11-05', BUGUN).adam, 2);
  eyniTesdiq(db, ['a1', 'a2'], 'hr');
  const t = tabelQur(db, k, TEDRIS, '2026-11-05', '2026-11-05', BUGUN);
  assert.deepEqual([t.adam, t.aylar[0].setirler[0].vezife, deyerler(t)], [1, 'Dosent, Mutexessis', [8]]);
  sobeYaz(db, { emekdasId: 'a2', sobe: IDMAN.id, kim: 'hr' });
  for (const [sobe, vezife] of [[TEDRIS, 'Dosent'], [IDMAN, 'Mutexessis']]) {
    const x = tabelQur(db, k, sobe, '2026-11-05', '2026-11-05', BUGUN);
    assert.deepEqual([x.adam, x.aylar[0].setirler[0].vezife, deyerler(x)], [1, vezife, [8]], sobe.ad);
  }
});

test('işdən çıxan: keçidi olan aralıqda görünür, son keçidindən sonra "q" yoxdur; köhnə qeydin şöbəsi sayılmır', () => {
  const db = baza([{ id: 'a', soyad: 'A', aktiv: 0 }, { id: 'b', soyad: 'B' }, { id: 'c', soyad: 'C', aktiv: 0 }],
    [['a', '2026-11-03', '09:00:00', 'giris'], ['a', '2026-11-03', '17:00:00', 'cixis'],
      ['b', '2026-11-04', '09:00:00', 'giris'], ['b', '2026-11-04', '17:00:00', 'cixis']]);
  const t = tabelQur(db, k, TEDRIS, '2026-11-03', '2026-11-04', BUGUN);
  assert.deepEqual(t.aylar[0].setirler.map((s) => [s.soyad, s.aktiv]), [['A', false], ['B', true]]);      // C görünməyib
  assert.deepEqual(deyerler(t, 0), [8, '']);
  // A və B bir adamdır, B başqa şöbədədir: köhnə (deaktiv) qeydin şöbəsində sətir qalmır, saatı isə itmir
  eyniTesdiq(db, ['a', 'b'], 'hr');
  sobeYaz(db, { emekdasId: 'b', sobe: IDMAN.id, kim: 'hr' });
  assert.equal(tabelQur(db, k, TEDRIS, '2026-11-03', '2026-11-04', BUGUN).adam, 0);
  assert.deepEqual(deyerler(tabelQur(db, k, IDMAN, '2026-11-03', '2026-11-04', BUGUN)), [8, 8]);
});

test('vəzifənin yazılışı', () => {
  assert.deepEqual(['BAS-MUELLIM', 'Koordinator', 'IT_Mütəxəssis', '', null].map(vezifeYaz),
    ['Bas muellim', 'Koordinator', 'IT Mütəxəssis', '', '']);
});
