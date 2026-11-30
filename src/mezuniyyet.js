// Məzuniyyət, ödənişli məzuniyyət və ezamiyyət: HR paneldən yazır (əməkdaş + tarix aralığı). Qayda (HR, 30.11.2026):
//   - aralıqdakı iş günləri "gəlməyib" sayılmır; tabeldə kod (M, ÖM, E), şənbə-bazar və bayram i/B qalır;
//   - həmin günlərdə kamerada görünsə də rəsmi qeyd əsasdır (tabeldə xana işarələnir), gecikmə/erkən çıxış sayılmır;
//   - ezamiyyət günü tabeldə "işə çıxdığı gün" sayılır.
// Təsdiqlənmiş təkrar qeydlər (eyniSexs.js) bir adamdır: birinə yazılan məzuniyyət hamısına aiddir.
import { gunler } from './davamiyyet.js';
import { bayramCemi, isGunuSayilir } from './bayram.js';
import { buGun, emeliyyat, indiYaz } from './db.js';
import { eyniXeritesi } from './eyniSexs.js';
import { AZ, SorguXetasi, araliq } from './hesabat.js';

export const MEZUNIYYET_NOVLERI = {
  mezuniyyet: { ad: 'Məzuniyyət', kod: 'M' },
  odenisli: { ad: 'Ödənişli məzuniyyət', kod: 'ÖM' },
  ezamiyyet: { ad: 'Ezamiyyət', kod: 'E' },
};

const tarixYaz = (t) => `${t.slice(8, 10)}.${t.slice(5, 7)}.${t.slice(0, 4)}`;

/** (emekdasId, tarix) → {id, nov, ad, kod} və ya null. İstirahət gününü nəzərə almır — bunu çağıran yoxlayır. */
export function mezuniyyetXeritesi(db, bas, son) {
  const eyni = eyniXeritesi(db);
  const adam = (id) => eyni.get(id) ?? id;
  const xerite = new Map();
  for (const m of db.prepare(`SELECT id, emekdas_id, nov, bas, son FROM mezuniyyetler
    WHERE bas <= ? AND son >= ? ORDER BY bas, id`).iterate(son, bas)) {
    const acar = adam(m.emekdas_id);
    if (!xerite.has(acar)) xerite.set(acar, []);
    xerite.get(acar).push({ ...m, ...MEZUNIYYET_NOVLERI[m.nov] });
  }
  return (emekdasId, tarix) => {
    const m = xerite.get(adam(emekdasId))?.find((x) => x.bas <= tarix && tarix <= x.son);
    return m ? { id: m.id, nov: m.nov, ad: m.ad, kod: m.kod } : null;
  };
}

/** Formanı yoxlayır; eyni adamın (bütün təsdiqlənmiş qeydləri) başqa məzuniyyəti ilə kəsişə bilməz */
function yoxla(db, emekdasId, govde, ozu = 0) {
  const nov = typeof govde?.nov === 'string' ? govde.nov : '';
  if (!Object.hasOwn(MEZUNIYYET_NOVLERI, nov)) throw new SorguXetasi('Növü seçin');
  if (typeof govde.bas !== 'string' || typeof govde.son !== 'string' || !govde.bas || !govde.son) {
    throw new SorguXetasi('Başlanğıc və son tarixi seçin');
  }
  const { bas, son } = araliq({ bas: govde.bas, son: govde.son });
  const qeyd = typeof govde.qeyd === 'string' ? govde.qeyd.trim() : '';
  if (qeyd.length > 300) throw new SorguXetasi('Qeyd: ən çox 300 simvol');
  const eyni = eyniXeritesi(db);
  const acar = eyni.get(emekdasId) ?? emekdasId;
  const kesisen = db.prepare('SELECT id, emekdas_id, nov, bas, son FROM mezuniyyetler WHERE bas <= ? AND son >= ? AND id <> ?')
    .all(son, bas, ozu).find((m) => (eyni.get(m.emekdas_id) ?? m.emekdas_id) === acar);
  if (kesisen) {
    throw new SorguXetasi(`Bu tarixlərdə artıq var: ${MEZUNIYYET_NOVLERI[kesisen.nov].ad}, `
      + `${tarixYaz(kesisen.bas)}–${tarixYaz(kesisen.son)}`);
  }
  return { nov, bas, son, qeyd };
}

/** Yeni məzuniyyət; id qaytarır */
export function mezuniyyetYarat(db, govde, kim) {
  const emekdasId = typeof govde?.emekdas_id === 'string' ? govde.emekdas_id : '';
  if (!emekdasId) throw new SorguXetasi('Əməkdaşı seçin');
  if (!db.prepare('SELECT 1 FROM emekdaslar WHERE id = ? AND aktiv = 1').get(emekdasId)) throw new SorguXetasi('Əməkdaş tapılmadı');
  return emeliyyat(db, () => {
    const m = yoxla(db, emekdasId, govde);
    return Number(db.prepare(`INSERT INTO mezuniyyetler (emekdas_id, nov, bas, son, qeyd, kim, yaradilib, yenilenib)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?)`).run(emekdasId, m.nov, m.bas, m.son, m.qeyd, kim, indiYaz(), indiYaz()).lastInsertRowid);
  });
}

/** Növ, tarix və qeyd dəyişir (məsələn, əməkdaş tez qayıdıb); əməkdaş dəyişmir. Tapılmasa false. */
export function mezuniyyetDeyis(db, id, govde, kim) {
  return emeliyyat(db, () => {
    const kohne = db.prepare('SELECT emekdas_id FROM mezuniyyetler WHERE id = ?').get(id);
    if (!kohne) return false;
    const m = yoxla(db, kohne.emekdas_id, govde, id);
    db.prepare('UPDATE mezuniyyetler SET nov = ?, bas = ?, son = ?, qeyd = ?, kim = ?, yenilenib = ? WHERE id = ?')
      .run(m.nov, m.bas, m.son, m.qeyd, kim, indiYaz(), id);
    return true;
  });
}

export const mezuniyyetSil = (db, id) => db.prepare('DELETE FROM mezuniyyetler WHERE id = ?').run(id).changes === 1;

/**
 * Siyahı (yenidən köhnəyə): gün və iş günü sayı, vəziyyət (indi | gelecek | bitib). emekdas verilibsə, yalnız həmin
 * adamın (təsdiqlənmiş təkrar qeydləri ilə birlikdə) məzuniyyətləri.
 */
export function mezuniyyetSiyahisi(db, { emekdas = '', bugun = buGun() } = {}) {
  const eyni = eyniXeritesi(db);
  const adam = (id) => eyni.get(id) ?? id;
  const setirler = db.prepare(`SELECT m.id, m.emekdas_id, m.nov, m.bas, m.son, m.qeyd, m.kim, m.yenilenib,
      e.ad, e.soyad, e.sobe, e.vezife, e.aktiv, (e.hr_sekil IS NOT NULL OR e.sekil IS NOT NULL) AS sekil_var
    FROM mezuniyyetler m JOIN emekdaslar e ON e.id = m.emekdas_id WHERE e.telebe = 0`).all()
    .filter((m) => !emekdas || adam(m.emekdas_id) === adam(emekdas));
  if (!setirler.length) return [];
  const bayramlar = bayramCemi(db, '0000-01-01', '9999-12-31');
  return setirler.map((m) => {
    const g = gunler(m.bas, m.son);
    return { ...m, novAd: MEZUNIYYET_NOVLERI[m.nov].ad, kod: MEZUNIYYET_NOVLERI[m.nov].kod, gun: g.length,
      isGunu: g.filter((t) => isGunuSayilir(t, bayramlar)).length,
      veziyyet: m.son < bugun ? 'bitib' : m.bas > bugun ? 'gelecek' : 'indi' };
  }).sort((a, b) => b.bas.localeCompare(a.bas) || AZ.compare(a.soyad, b.soyad) || AZ.compare(a.ad, b.ad));
}
