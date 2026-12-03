// Keçid sayı (27.11): hesabatda giriş/çıxış/cəmi, say süzgəci və "Ən çox keçid" reytinqi. Adlar uydurmadır.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { bazaAc, indiYaz } from '../src/db.js';
import { SorguXetasi, emekdasSec, hesabatQur, kecidHeddi, kecideGore, kecidReytinqi } from '../src/hesabat.js';
import { TEYINSIZ, sobeTap } from '../src/sobe.js';

const k = { isBaslama: '09:00', isBitme: '18:00' };

function baza() {
  const db = bazaAc(':memory:');
  const yaz = db.prepare(`INSERT INTO emekdaslar (id, ad, soyad, sobe, axtaris, yaradilib, yenilenib) VALUES (?, ?, ?, ?, '', ?, ?)`);
  yaz.run('a', 'Əli', 'Vəliyev', 'Kibertəhlükəsizlik', indiYaz(), indiYaz());
  yaz.run('b', 'Leyla', 'Məmmədova', 'Mühasibatlıq', indiYaz(), indiYaz());
  yaz.run('c', 'Nigar', 'Əliyeva', 'Mühasibatlıq', indiYaz(), indiYaz());
  const h = db.prepare(`INSERT INTO hadiseler (id, tarix, saat, kamera, istiqamet, kateqoriya, emekdas_id, alindi)
                        VALUES (?, ?, ?, 'T1', ?, ?, ?, '')`);
  let n = 0;
  const kec = (emekdas, tarix, saat, istiqamet, kat = 'emekdas') => h.run(String(++n), tarix, saat, istiqamet, kat, emekdas);
  // a: 2 gündə 6 keçid (4 giriş, 2 çıxış — gün içində çıxıb-qayıdır), b: 2 keçid, c: heç yox
  for (const t of ['2026-10-26', '2026-10-27']) {
    kec('a', t, '09:00:00', 'giris');
    kec('a', t, '13:00:00', 'giris');
    kec('a', t, '18:00:00', 'cixis');
  }
  kec('b', '2026-10-26', '09:10:00', 'giris');
  kec('b', '2026-10-26', '17:50:00', 'cixis');
  kec(null, '2026-10-26', '10:00:00', 'giris', 'telebe');          // tələbə sayılmır
  kec('a', '2026-10-30', '09:00:00', 'giris');                      // aralıqdan kənar
  return db;
}

test('hesabat xülasəsində giriş, çıxış və cəmi keçid sayı', () => {
  const db = baza();
  const { xulase } = hesabatQur(db, k, emekdasSec(db), '2026-10-26', '2026-10-27');
  const x = Object.fromEntries(xulase.map((s) => [s.id, [s.girisSay, s.cixisSay, s.kecidSay]]));
  assert.deepEqual(x, { a: [4, 2, 6], b: [1, 1, 2], c: [0, 0, 0] });
});

test('keçid sayı süzgəci: ən az / ən çox, yoxlama', () => {
  const db = baza();
  const { xulase } = hesabatQur(db, k, emekdasSec(db), '2026-10-26', '2026-10-27');
  const ids = (h) => kecideGore(xulase, kecidHeddi(h)).map((x) => x.id).sort();
  assert.deepEqual(ids({ kecidMin: '3' }), ['a']);
  assert.deepEqual(ids({ kecidMax: '2' }), ['b', 'c']);
  assert.deepEqual(ids({ kecidMin: '1', kecidMax: '5' }), ['b']);
  assert.deepEqual(ids({}), ['a', 'b', 'c']);
  for (const sehv of [{ kecidMin: '-1' }, { kecidMax: '2.5' }, { kecidMin: 'x' }, { kecidMin: '5', kecidMax: '2' }]) {
    assert.throws(() => kecidHeddi(sehv), SorguXetasi, JSON.stringify(sehv));
  }
});

test('ən çox keçid reytinqi: çoxdan aza, giriş/çıxışa görə, limit və süzgəc', () => {
  const db = baza();
  const r = kecidReytinqi(db, emekdasSec(db), '2026-10-26', '2026-10-27');
  assert.deepEqual(r.siyahi.map((x) => [x.id, x.kecidSay, x.gun]), [['a', 6, 2], ['b', 2, 1], ['c', 0, 0]]);
  assert.equal(r.cem, 3);
  assert.deepEqual(kecidReytinqi(db, emekdasSec(db), '2026-10-26', '2026-10-27', { siralama: 'cixis' }).siyahi.map((x) => x.id), ['a', 'b', 'c']);
  assert.deepEqual(kecidReytinqi(db, emekdasSec(db), '2026-10-26', '2026-10-27', { limit: 1 }), {
    cem: 3, siyahi: [r.siyahi[0]] });
  assert.deepEqual(kecidReytinqi(db, emekdasSec(db), '2026-10-26', '2026-10-27', { min: 1 }).siyahi.map((x) => x.id), ['a', 'b']);
  assert.deepEqual(kecidReytinqi(db, emekdasSec(db, { sobe: sobeTap('Mühasibatlıq').sobe?.id ?? TEYINSIZ }), '2026-10-26', '2026-10-27').siyahi.map((x) => x.id), ['b', 'c']);
});
