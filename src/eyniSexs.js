// Eyni adamın bir neçə qeydi (vəzifəsi və ya adı fərqli yazılıb, iki şöbədə işləyir): keçidləri qeydlər arasında
// bölünür. Panel adı və soyadı eyni olanları TƏKLİF edir, yalnız HR-in təsdiqlədikləri tabeldə bir adam sayılır.
import { emeliyyat, indiYaz } from './db.js';
import { SorguXetasi, emekdasSec } from './hesabat.js';
import { qatla } from './kadr.js';

const reddAcari = (idler) => JSON.stringify([...idler].sort());

/** emekdas_id → qrupun açarı (esas_id); təsdiqlənməyən qeydlər xəritədə yoxdur */
export const eyniXeritesi = (db) => new Map(db.prepare('SELECT emekdas_id, esas_id FROM eyni_sexs').all()
  .map((x) => [x.emekdas_id, x.esas_id]));

function idleriYoxla(db, idler) {
  const t = [...new Set(Array.isArray(idler) ? idler.filter((x) => typeof x === 'string') : [])];
  if (t.length < 2 || t.length > 20) throw new SorguXetasi('Ən azı 2 (ən çox 20) qeyd seçin');
  const tap = db.prepare('SELECT 1 FROM emekdaslar WHERE id = ?');
  if (t.some((id) => !tap.get(id))) throw new SorguXetasi('Əməkdaş tapılmadı');
  return t;
}

/** {teklif: [[qeyd]], tesdiq: [{esas, qeydler}]} — təklifdə ən azı bir aktiv qeyd olur */
export function eyniSiyahi(db) {
  const xerite = eyniXeritesi(db);
  const redd = new Set(db.prepare('SELECT acar FROM eyni_sexs_redd').all().map((x) => x.acar));
  const adUzre = new Map();
  const tesdiq = new Map();
  for (const e of emekdasSec(db, { hamisi: true })) {
    const esas = xerite.get(e.id);
    if (esas) {
      if (!tesdiq.has(esas)) tesdiq.set(esas, []);
      tesdiq.get(esas).push(e);
    }
    if (!e.soyad) continue;
    const acar = `${qatla(e.ad)}|${qatla(e.soyad)}`;
    if (!adUzre.has(acar)) adUzre.set(acar, []);
    adUzre.get(acar).push(e);
  }
  const teklif = [...adUzre.values()].filter((q) => {
    if (q.length < 2 || !q.some((e) => e.aktiv) || redd.has(reddAcari(q.map((e) => e.id)))) return false;
    return new Set(q.map((e) => xerite.get(e.id) ?? e.id)).size > 1;   // hamısı artıq bir adamdırsa, təklif lazım deyil
  });
  return { teklif, tesdiq: [...tesdiq].map(([esas, qeydler]) => ({ esas, qeydler })) };
}

/** Seçilən qeydlər bir adamdır. Biri əvvəldən başqa qrupdadırsa, o qrup da birləşir. */
export function eyniTesdiq(db, idler, kim) {
  const t = idleriYoxla(db, idler);
  const xerite = eyniXeritesi(db);
  const qruplar = new Set(t.map((id) => xerite.get(id)).filter(Boolean));
  const hamisi = new Set([...t, ...[...xerite].filter(([, esas]) => qruplar.has(esas)).map(([id]) => id)]);
  const yaz = db.prepare(`INSERT INTO eyni_sexs (emekdas_id, esas_id, kim, yaradilib) VALUES (?, ?, ?, ?)
    ON CONFLICT(emekdas_id) DO UPDATE SET esas_id = excluded.esas_id, kim = excluded.kim, yaradilib = excluded.yaradilib`);
  const esas = [...qruplar][0] ?? t[0];
  emeliyyat(db, () => { for (const id of hamisi) yaz.run(id, esas, kim, indiYaz()); });
  return hamisi.size;
}

/** "Bunlar ayrı adamlardır": eyni qeydlər bir daha təklif olunmur (yeni qeyd əlavə olunsa, yenidən soruşulur) */
export function eyniRedd(db, idler, kim) {
  const t = idleriYoxla(db, idler);
  db.prepare('INSERT OR REPLACE INTO eyni_sexs_redd (acar, kim, yaradilib) VALUES (?, ?, ?)').run(reddAcari(t), kim, indiYaz());
}

/** Təsdiqin ləğvi: qrupdakı qeydlər yenə ayrı sayılır */
export const eyniAyir = (db, esas) => Number(db.prepare('DELETE FROM eyni_sexs WHERE esas_id = ?').run(esas).changes);
