// Əməkdaş × gün cədvəli və əməkdaş üzrə xülasə: panelin "Əməkdaş" kartı, "Hesabat" səhifəsi və Excel eyni funksiyanı
// işlədir — ekranda görünən rəqəmlə Excel-dəki rəqəm həmişə eynidir.
import { sozler } from './axtaris.js';
import { bayramCemi, isGunuSayilir } from './bayram.js';
import { buGun, indiYaz } from './db.js';
import { gunHesabla, gunler, saatYaz, saniye } from './davamiyyet.js';
import { mezuniyyetXeritesi } from './mezuniyyet.js';
import { qrafikXeritesi } from './qrafik.js';
import { TEYINSIZ, sobeAl, sobeXeritesi } from './sobe.js';

const TARIX = /^\d{4}-\d{2}-\d{2}$/;
export const HEFTE = ['Bazar', 'Bazar ertəsi', 'Çərşənbə axşamı', 'Çərşənbə', 'Cümə axşamı', 'Cümə', 'Şənbə'];
export const hefteGunu = (t) => HEFTE[new Date(`${t}T00:00:00Z`).getUTCDay()];

export class SorguXetasi extends Error {}

/** ?bas=&son= → yoxlanmış aralıq (standart: bu gün); ən çox 366 gün */
export function araliq(q) {
  const bugun = buGun();
  const bas = q.bas || bugun;
  const son = q.son || bas;
  // format və həqiqi tarix (2026-13-01, 2026-02-30 kimi günlər yoxdur)
  const duzdur = (t) => {
    const d = new Date(`${t}T00:00:00Z`);
    return TARIX.test(t) && !Number.isNaN(d.getTime()) && d.toISOString().slice(0, 10) === t;
  };
  if (!duzdur(bas) || !duzdur(son)) throw new SorguXetasi('Tarix YYYY-MM-DD şəklində olmalıdır');
  if (bas > son) throw new SorguXetasi('Başlanğıc tarixi sondan sonra ola bilməz');
  if ((new Date(son) - new Date(bas)) / 86400_000 > 366) throw new SorguXetasi('Aralıq ən çox 1 il ola bilər');
  return { bas, son };
}

/**
 * Əməkdaşları süzür: q (ad, soyad, ata adı, şöbə, vəzifə — diakritiksiz), şöbə, vəzifə, id. Şöbə — rəsmi bölmənin id-si
 * (sobe.js, Şöbələr səhifəsi və tabel ilə eyni qayda): kamerada fərqli yazılan ("YTI", "Yuksek tehsil inistutu") bir yerdədir.
 */
export function emekdasSec(db, { q = '', sobe = '', vezife = '', emekdas = '', hamisi = false, araliq: dovr = null } = {}) {
  if (sobe && sobe !== TEYINSIZ && !sobeAl(sobe)) throw new SorguXetasi('Şöbə tapılmadı');
  const bolme = sobe ? sobeXeritesi(db) : null;
  const sert = ['telebe = 0'];        // tələbə heç bir süzgəclə (id ilə də, hamısı ilə də) çıxmır
  const par = [];
  // hesabat dövrü verilibsə: silinmiş/deaktiv əməkdaş həmin dövrdə keçidi varsa hesabatda qalır (keçmiş itməsin)
  if (!hamisi && !emekdas && dovr) {
    sert.push(`(aktiv = 1 OR EXISTS (SELECT 1 FROM hadiseler h WHERE h.emekdas_id = emekdaslar.id
      AND h.kateqoriya = 'emekdas' AND h.tarix BETWEEN ? AND ?))`);
    par.push(dovr.bas, dovr.son);
  } else if (!hamisi && !emekdas) sert.push('aktiv = 1');
  if (emekdas) { sert.push('id = ?'); par.push(emekdas); }
  if (vezife) { sert.push('vezife = ?'); par.push(vezife); }
  for (const s of sozler(q).slice(0, 8)) { sert.push("axtaris LIKE ? ESCAPE '\\'"); par.push(`%${s.replace(/[\\%_]/g, '\\$&')}%`); }
  const where = sert.length ? `WHERE ${sert.join(' AND ')}` : '';
  // SQLite "Ə", "İ", "Ş"-ni Z-dən sonra qoyur — sıralama Azərbaycan əlifbası ilə JS-də
  return db.prepare(`SELECT id, ad, soyad, ata, sobe, vezife, aktiv, menbe, hr_duzelib, silinib,
                     (hr_sekil IS NOT NULL OR sekil IS NOT NULL) AS sekil_var, yaradilib
                     FROM emekdaslar ${where}`).all(...par)
    .filter((e) => !bolme || (bolme(e).sobe?.id ?? TEYINSIZ) === sobe)
    .sort((a, b) => AZ.compare(a.soyad, b.soyad) || AZ.compare(a.ad, b.ad) || AZ.compare(a.ata, b.ata));
}

export const AZ = new Intl.Collator('az', { sensitivity: 'base' });

/** ?kecidMin=&kecidMax= → {min, max} (boş — həddsiz). Mənfi və ya kəsr say qəbul edilmir. */
export function kecidHeddi(q) {
  const oxu = (v) => {
    if (v === undefined || v === null || v === '') return null;
    const n = Number(v);
    if (!Number.isInteger(n) || n < 0) throw new SorguXetasi('Keçid sayı 0 və ya müsbət tam ədəd olmalıdır');
    return n;
  };
  const h = { min: oxu(q.kecidMin), max: oxu(q.kecidMax) };
  if (h.min !== null && h.max !== null && h.min > h.max) throw new SorguXetasi('Keçid sayı: "ən az" "ən çox"dan böyük ola bilməz');
  return h;
}

/** Xülasə sətirləri keçid sayına görə süzülür (ekran da, Excel də eyni süzgəclə). */
export const kecideGore = (xulase, { min, max }) => xulase.filter((x) => (min === null || x.kecidSay >= min) && (max === null || x.kecidSay <= max));

/**
 * "Ən çox keçid" səhifəsi: əməkdaşlar keçid sayına görə (çoxdan aza). Bir SQL sorğusu ilə sayılır — davamiyyət hesabı
 * (hesabatQur) lazım deyil, ona görə 1 illik aralıqda da tezdir. siralama: kecid | giris | cixis.
 */
export function kecidReytinqi(db, emekdaslar, bas, son, { min = null, max = null, siralama = 'kecid', limit = 50 } = {}) {
  const say = new Map(db.prepare(`SELECT emekdas_id, SUM(istiqamet = 'giris') AS giris, SUM(istiqamet = 'cixis') AS cixis,
      COUNT(DISTINCT tarix) AS gun FROM hadiseler WHERE kateqoriya = 'emekdas' AND tarix BETWEEN ? AND ? GROUP BY emekdas_id`)
    .all(bas, son).map((r) => [r.emekdas_id, r]));
  const acar = { giris: 'girisSay', cixis: 'cixisSay' }[siralama] ?? 'kecidSay';
  const siyahi = [];
  for (const e of emekdaslar) {
    const s = say.get(e.id);
    const girisSay = s?.giris ?? 0;
    const cixisSay = s?.cixis ?? 0;
    const x = { id: e.id, ad: e.ad, soyad: e.soyad, ata: e.ata, sobe: e.sobe, vezife: e.vezife, sekil_var: e.sekil_var,
      girisSay, cixisSay, kecidSay: girisSay + cixisSay, gun: s?.gun ?? 0 };
    if ((min === null || x.kecidSay >= min) && (max === null || x.kecidSay <= max)) siyahi.push(x);
  }
  siyahi.sort((a, b) => b[acar] - a[acar] || b.kecidSay - a.kecidSay || AZ.compare(a.soyad, b.soyad) || AZ.compare(a.ad, b.ad));
  return { cem: siyahi.length, siyahi: limit ? siyahi.slice(0, limit) : siyahi };
}

/** {emekdas_id: {tarix: [hadisə]}} — bir sorğu ilə (hər əməkdaş üçün ayrıca sorğu yox) */
export function hadiseXeritesi(db, ids, bas, son) {
  const x = new Map(ids.map((id) => [id, new Map()]));
  if (!ids.length) return x;
  const sorgu = db.prepare(`SELECT emekdas_id, tarix, saat, istiqamet, kamera FROM hadiseler
                            WHERE kateqoriya = 'emekdas' AND tarix BETWEEN ? AND ? ORDER BY tarix, saat`);
  for (const h of sorgu.iterate(bas, son)) {
    const gunlerX = x.get(h.emekdas_id);
    if (!gunlerX) continue;
    if (!gunlerX.has(h.tarix)) gunlerX.set(h.tarix, []);
    gunlerX.get(h.tarix).push(h);
  }
  return x;
}

/**
 * Bir əməkdaşın bir günü: gəliş, çıxış, işdə olma/olmama, gecikmə və vəziyyət.
 * q — əməkdaşın həmin günkü qrafiki {isBaslama, isBitme, ad} (qrafik.js); .env konfiqi də bu formadadır.
 * bayramlar — bayram tarixləri (bayram.js): bayramda gəlməyən "istirahət"dədir.
 * mezuniyyet — əməkdaşın həmin günkü məzuniyyəti/ezamiyyəti (mezuniyyet.js) və ya null: iş günü gəlməyibsə
 * "gəlməyib" deyil; gəlibsə gecikmə və erkən çıxış sayılmır. İstirahət günündə nəzərə alınmır.
 */
export function gunSetri(tarix, hadiseler, q, bugun = buGun(), indiSaat = indiYaz().slice(11),
  { bayramlar = new Set(), mezuniyyet = null } = {}) {
  const g = gunHesabla(hadiseler, { isBaslama: q.isBaslama, isBitme: q.isBitme, indi: tarix === bugun ? indiSaat : null });
  let veziyyet = 'geldi';
  const isGunu = isGunuSayilir(tarix, bayramlar);
  const m = isGunu ? mezuniyyet : null;
  if (!hadiseler.length) {
    if (!isGunu) veziyyet = 'istirahet';
    else if (m) veziyyet = 'mezuniyyet';
    else veziyyet = tarix === bugun ? 'gozlenilir' : 'gelmeyib';
  }
  return { tarix, hefte: hefteGunu(tarix), veziyyet, ...g, ...(m ? { gecikmeSan: 0, erkenCixisSan: 0 } : {}),
    mezuniyyet: m, qrafik: qrafikQisa(q) };
}

export const qrafikQisa = (q) => ({ ad: q.ad ?? 'Standart', baslama: q.isBaslama, bitme: q.isBitme });

/**
 * Əməkdaşlar × günlər. Hadisəsi olmayan iş günü "gəlməyib" sətri olur (əməkdaş sistemə düşəndən sonrakı keçmiş
 * günlər üçün); hadisəsiz şənbə-bazar və bayram göstərilmir.
 */
export function hesabatQur(db, k, emekdaslar, bas, son) {
  const bugun = buGun();
  const indiSaat = indiYaz().slice(11);
  const ids = emekdaslar.map((e) => e.id);
  const xerite = hadiseXeritesi(db, ids, bas, son);
  const qrafik = qrafikXeritesi(db, k, ids, bas, son);
  const bayramlar = bayramCemi(db, bas, son);
  const mezuniyyet = mezuniyyetXeritesi(db, bas, son);
  const setirler = [];
  const xulase = [];
  const butunGunler = gunler(bas, son);
  for (const e of emekdaslar) {
    const gunX = xerite.get(e.id);
    // "gəlməyib" yalnız əməkdaşı sistem tanıyandan sonra: siyahıya düşdüyü gün və ya ilk hadisəsi (hansı əvvəldirsə)
    const ilkHadise = gunX.keys().next().value;
    const yaradilib = (e.yaradilib || '').slice(0, 10);
    const ilkGun = ilkHadise && ilkHadise < yaradilib ? ilkHadise : yaradilib;
    const x = {
      id: e.id, ad: e.ad, soyad: e.soyad, ata: e.ata, sobe: e.sobe, vezife: e.vezife, aktiv: e.aktiv,
      gelenGun: 0, gelmeyenGun: 0, isdeSan: 0, olmamaSan: 0, gecikmeSayi: 0, gecikmeSan: 0, natamamGun: 0,
      ortaGelis: null, qrafik: qrafikQisa(qrafik(e.id, son)),
      // rəsmi məzuniyyət (ödənişli də) və ezamiyyət iş günləri; həmin gün gəlsə də sayılır
      mezuniyyetGun: 0, ezamiyyetGun: 0,
      // keçid sayı (27.11): müddətdəki bütün girişlər və çıxışlar, istirahət günləri də — "ən çox girib-çıxanlar"
      girisSay: 0, cixisSay: 0, kecidSay: 0,
    };
    for (const hs of gunX.values()) {
      for (const h of hs) {
        if (h.istiqamet === 'giris') x.girisSay += 1; else x.cixisSay += 1;
      }
    }
    x.kecidSay = x.girisSay + x.cixisSay;
    let gelisCem = 0;
    for (const tarix of butunGunler) {
      const hadiseler = gunX.get(tarix) ?? [];
      const m = mezuniyyet(e.id, tarix);
      // məzuniyyət rəsmi qeyddir: əməkdaş sistemə düşməmişdən əvvəlki gün də göstərilir
      if (!hadiseler.length && (!isGunuSayilir(tarix, bayramlar) || tarix > bugun || (tarix < ilkGun && !m))) continue;
      const s = gunSetri(tarix, hadiseler, qrafik(e.id, tarix), bugun, indiSaat, { bayramlar, mezuniyyet: m });
      if (s.veziyyet === 'gozlenilir') continue;    // bu gün, hələ gəlməyib — "gəlməyib" demək tezdir
      setirler.push({ emekdas: e.id, ad: e.ad, soyad: e.soyad, ata: e.ata, sobe: e.sobe, vezife: e.vezife, ...s });
      if (s.mezuniyyet) x[s.mezuniyyet.nov === 'ezamiyyet' ? 'ezamiyyetGun' : 'mezuniyyetGun'] += 1;
      if (s.veziyyet === 'mezuniyyet') continue;
      if (s.veziyyet === 'gelmeyib') { x.gelmeyenGun += 1; continue; }
      x.gelenGun += 1;
      gelisCem += saniye(s.gelis);
      x.isdeSan += s.isdeSan ?? 0;
      x.olmamaSan += s.olmamaSan;
      if (s.gecikmeSan > 0) { x.gecikmeSayi += 1; x.gecikmeSan += s.gecikmeSan; }
      if (s.qeydler.length) x.natamamGun += 1;
    }
    if (x.gelenGun) x.ortaGelis = saatYaz(gelisCem / x.gelenGun).slice(0, 5);
    xulase.push(x);
  }
  return { setirler, xulase };
}
