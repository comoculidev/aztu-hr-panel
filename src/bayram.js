// Bayram və köçürülən istirahət günləri: HR paneldən yazır. Tabeldə "B"; Hesabatda həmin gün gəlməyən "gəlməyib" sayılmır.
import { isGunudur } from './davamiyyet.js';
import { emeliyyat, indiYaz } from './db.js';
import { SorguXetasi, araliq } from './hesabat.js';

// nümunə tabeldəki günlər; yalnız bir dəfə yazılır — HR silsə, server yenidən başlayanda geri qayıtmır
const ILKIN = ['2026-11-09', '2026-11-10'];

export function ilkinBayramlar(db) {
  if (db.prepare("SELECT 1 FROM sistem WHERE acar = 'bayram_ilkin'").get()) return;
  emeliyyat(db, () => {
    for (const t of ILKIN) {
      db.prepare("INSERT OR IGNORE INTO bayramlar (tarix, ad, kim, yaradilib) VALUES (?, 'Bayram', 'sistem', ?)").run(t, indiYaz());
    }
    db.prepare("INSERT INTO sistem (acar, deyer) VALUES ('bayram_ilkin', '1')").run();
  });
}

export const bayramSiyahisi = (db) => db.prepare('SELECT tarix, ad, kim FROM bayramlar ORDER BY tarix DESC').all();

export const bayramCemi = (db, bas, son) => new Set(db.prepare('SELECT tarix FROM bayramlar WHERE tarix BETWEEN ? AND ?')
  .all(bas, son).map((x) => x.tarix));

/** İş günüdürmü: bazar ertəsi – cümə və bayram deyil */
export const isGunuSayilir = (tarix, bayramlar) => isGunudur(tarix) && !bayramlar.has(tarix);

/** bas..son (daxil) günlərini bayram kimi yazır; neçə gün yazıldığını qaytarır */
export function bayramYaz(db, { bas, son, ad, kim }, gunler) {
  if (!bas) throw new SorguXetasi('Tarix seçin');
  const a = araliq({ bas, son });
  const siyahi = gunler(a.bas, a.son);
  if (siyahi.length > 31) throw new SorguXetasi('Bir dəfəyə ən çox 31 gün yazmaq olar');
  const yaz = db.prepare(`INSERT INTO bayramlar (tarix, ad, kim, yaradilib) VALUES (?, ?, ?, ?)
    ON CONFLICT(tarix) DO UPDATE SET ad = excluded.ad, kim = excluded.kim, yaradilib = excluded.yaradilib`);
  emeliyyat(db, () => { for (const t of siyahi) yaz.run(t, ad || 'Bayram', kim, indiYaz()); });
  return siyahi.length;
}

export const bayramSil = (db, tarix) => Number(db.prepare('DELETE FROM bayramlar WHERE tarix = ?').run(tarix).changes);
