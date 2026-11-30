// Tabel ("İş vaxtından istifadənin uçotu cədvəli"): şöbənin əməkdaşları × seçilən günlər. Qayda (HR, 30.11.2026):
//   - xana: işlədiyi saat tam saata yuvarlanır (7:30 → 8), nahar çıxılmır; gün içində binadan kənar vaxt çıxılır;
//   - i — istirahət (şənbə, bazar), B — bayram, q — iş günü gəlməyib; istirahət/bayramda işləyibsə, saat yazılır;
//   - çıxış görünməyibsə çıxış vaxtı qrafikin sonu, giriş görünməyibsə gəliş vaxtı qrafikin əvvəli götürülür; bu
//     mümkün deyilsə xana boşdur. Belə xanaların `isare`-si var — paneldə rənglənir, HR yoxlayır.
//   - iş günü rəsmi məzuniyyət/ezamiyyət varsa kodu yazılır (M, ÖM, E); bu aralıqda kamerada görünsə də kod (istirahət
//     və bayramda i/B) qalır, xana işarələnir. Ezamiyyət "işə çıxdığı gün" sayılır.
// "q" yalnız əmin olanda yazılır: gələcək gün, bu gün, əməkdaş sistemə düşməmişdən əvvəl / çıxandan sonra və heç kimin
// keçidi gəlməyən gün (kamera sistemi işləməyib) boş qalır. Yalnız paneldən əlavə olunan kadrı (menbe 'el') kamera
// tanımır — ona da "q" yazılmır.
import { bayramCemi } from './bayram.js';
import { gunHesabla, gunler, isGunudur, saniye } from './davamiyyet.js';
import { buGun } from './db.js';
import { eyniXeritesi } from './eyniSexs.js';
import { AZ, SorguXetasi, emekdasSec, hadiseXeritesi } from './hesabat.js';
import { MEZUNIYYET_NOVLERI, mezuniyyetXeritesi } from './mezuniyyet.js';
import { qrafikXeritesi } from './qrafik.js';
import { sobeXeritesi } from './sobe.js';

const AYLAR = ['Yanvar', 'Fevral', 'Mart', 'Aprel', 'May', 'İyun', 'İyul', 'Avqust', 'Sentyabr', 'Oktyabr', 'Noyabr', 'Dekabr'];

/** Bir günün işlənən vaxtı: {san (null — hesablana bilmir), isare} */
export function islenenVaxt(hadiseler, q, bitmeyib = false) {
  const sirali = [...hadiseler].sort((a, b) => saniye(a.saat) - saniye(b.saat));
  const g = gunHesabla(sirali, { isBaslama: q.isBaslama, isBitme: q.isBitme });
  if (bitmeyib && !g.cixis) return { san: null, isare: 'gün hələ bitməyib' };
  const [baslama, bitme] = [saniye(q.isBaslama), saniye(q.isBitme)];
  const qeydler = [...g.qeydler];
  let bas = saniye(g.gelis);
  let son = g.cixis ? saniye(g.cixis) : null;
  if (sirali[0].istiqamet === 'cixis') {
    if (bas <= baslama) return { san: null, isare: 'giriş qeydə alınmayıb, saat hesablana bilmir' };
    bas = baslama;
    qeydler.push(`gəliş ${q.isBaslama} götürülüb`);
  }
  if (son === null) {
    if (saniye(g.gelis) >= bitme) return { san: null, isare: 'çıxış qeydə alınmayıb, saat hesablana bilmir' };
    son = bitme;
    qeydler.push(`çıxış ${q.isBitme} götürülüb`);
  }
  // kənarda olduğu vaxtın yalnız sayılan aralığa düşən hissəsi çıxılır (qrafikdən sonrakı çıxıb-qayıtma yox)
  const kenar = g.bosluqlar.reduce((c, x) => c + Math.max(0, Math.min(son, saniye(x.qayitma)) - Math.max(bas, saniye(x.cixis))), 0);
  return { san: Math.max(0, son - bas - kenar), isare: qeydler.join('; ') };
}

/** "İşə çıxdığı günlərin sayı"na düşən xana: saat və ya ezamiyyət */
const isGunuXanasi = (x) => (typeof x.deyer === 'number' ? x.deyer > 0 : x.deyer === MEZUNIYYET_NOVLERI.ezamiyyet.kod);

/** Bir xana: {deyer: saat | 'i' | 'B' | 'q' | 'M' | 'ÖM' | 'E' | '', isare} */
function xana(tarix, hadiseler, q, m, mezuniyyet) {
  const herf = m.bayramlar.has(tarix) ? 'B' : isGunudur(tarix) ? '' : 'i';
  if (mezuniyyet) {
    const saatlar = hadiseler.map((h) => h.saat).sort();
    return { deyer: herf || mezuniyyet.kod, isare: saatlar.length
      ? `${mezuniyyet.ad} vaxtı kamerada görünüb: ${[...new Set([saatlar[0], saatlar.at(-1)].map((s) => s.slice(0, 5)))].join('–')}` : '' };
  }
  if (!hadiseler.length) {
    if (herf) return { deyer: herf, isare: '' };
    const bilinir = !m.kamerasiz && tarix < m.bugun && tarix >= m.ilkGun && tarix <= m.sonGun && m.sistemGunleri.has(tarix);
    return { deyer: bilinir ? 'q' : '', isare: '' };
  }
  const { san, isare } = islenenVaxt(hadiseler, q, tarix === m.bugun);
  if (san === null) return { deyer: herf, isare };
  const saat = Math.round(san / 3600);
  if (saat) return { deyer: saat, isare };
  // yarım saatdan az: istirahət günü keçib-getmə iş sayılmır, iş günü isə HR baxsın
  return { deyer: herf || 0, isare: isare || 'yarım saatdan az görünüb' };
}

/** "BAS-MUELLIM" → "Bas muellim" (kamera bazasında vəzifə böyük hərflə və defislədir) */
export function vezifeYaz(v) {
  const s = String(v ?? '').replace(/[-_]+/g, ' ').replace(/\s+/g, ' ').trim();
  if (!s || s !== s.toUpperCase()) return s;
  return s[0] + s.slice(1).replace(/İ/g, 'i').toLowerCase();
}

/**
 * Şöbənin sətirləri üçün adamlar. Təsdiqlənmiş təkrar qeydlər bir adamdır. Aktiv qeydi olan adamın şöbəsini yalnız
 * aktiv qeydlər deyir; aktiv qeydi olmayan (aralıqda işdən çıxan) yalnız həmin aralıqda keçidi varsa düşür.
 */
function adamlar(db, sobeId, bas, son) {
  const sobe = sobeXeritesi(db);
  const eyni = eyniXeritesi(db);
  const gorunen = new Set(db.prepare(`SELECT DISTINCT emekdas_id AS id FROM hadiseler
    WHERE kateqoriya = 'emekdas' AND tarix BETWEEN ? AND ?`).all(bas, son).map((x) => x.id));
  const qruplar = new Map();
  for (const e of emekdasSec(db, { hamisi: true })) {
    const acar = eyni.get(e.id) ?? e.id;
    if (!qruplar.has(acar)) qruplar.set(acar, []);
    qruplar.get(acar).push(e);
  }
  const netice = [];
  for (const qeydler of qruplar.values()) {
    const aktiv = qeydler.filter((e) => e.aktiv);
    const sayilan = aktiv.length ? aktiv : qeydler.filter((e) => gorunen.has(e.id));
    const burada = sayilan.filter((e) => sobe(e).sobe?.id === sobeId);
    if (burada.length) netice.push({ esas: burada[0], burada, qeydler, aktiv: aktiv.length > 0 });
  }
  return netice.sort((a, b) => AZ.compare(a.esas.soyad, b.esas.soyad) || AZ.compare(a.esas.ad, b.esas.ad));
}

export function tabelQur(db, k, sobe, bas, son, bugun = buGun()) {
  if (bas > bugun) throw new SorguXetasi('Başlanğıc tarixi gələcəkdə ola bilməz');
  const siyahi = adamlar(db, sobe.id, bas, son);
  const ids = siyahi.flatMap((a) => a.qeydler.map((e) => e.id));
  const xerite = hadiseXeritesi(db, ids, bas, son);
  const qrafik = qrafikXeritesi(db, k, ids, bas, son);
  const bayramlar = bayramCemi(db, bas, son);
  const mezuniyyet = mezuniyyetXeritesi(db, bas, son);
  const sistemGunleri = new Set(db.prepare(`SELECT DISTINCT tarix FROM hadiseler
    WHERE kateqoriya = 'emekdas' AND tarix BETWEEN ? AND ?`).all(bas, son).map((x) => x.tarix));
  const butunGunler = gunler(bas, son);

  const setirler = siyahi.map((a) => {
    const gunX = new Map();
    for (const e of a.qeydler) {
      for (const [t, hs] of xerite.get(e.id)) gunX.set(t, [...(gunX.get(t) ?? []), ...hs]);
    }
    const ilkGun = [...a.qeydler.map((e) => (e.yaradilib || '').slice(0, 10)), ...gunX.keys()].sort()[0];
    // işdən çıxanın son günü — son keçidi (sonrakı günlər "q" deyil)
    const sonGun = a.aktiv ? '9999-12-31' : [...gunX.keys()].sort().at(-1);
    const kamerasiz = a.qeydler.every((e) => e.menbe === 'el') && !gunX.size;
    const m = { bugun, bayramlar, sistemGunleri, ilkGun, sonGun, kamerasiz };
    // qrafik təyin edilmiş qeydin qrafiki, heç birində yoxdursa ümumi saat
    const gunQrafiki = (t) => a.qeydler.map((e) => qrafik(e.id, t)).find((q) => q.menbe) ?? qrafik(a.esas.id, t);
    return {
      id: a.esas.id, ad: a.esas.ad, soyad: a.esas.soyad, aktiv: a.aktiv, kamerasiz, qeydSayi: a.qeydler.length,
      vezife: [...new Set(a.burada.map((e) => vezifeYaz(e.vezife)).filter(Boolean))].join(', '),
      gunler: new Map(butunGunler.map((t) => [t, xana(t, gunX.get(t) ?? [], gunQrafiki(t), m, mezuniyyet(a.esas.id, t))])),
    };
  });

  // hər təqvim ayı ayrıca cədvəldir (nümunədəki kimi)
  const aylar = [];
  for (const t of butunGunler) {
    const ay = t.slice(0, 7);
    if (aylar.at(-1)?.ay !== ay) aylar.push({ ay, basliq: `${t.slice(0, 4)}, ${AYLAR[Number(t.slice(5, 7)) - 1]}`, gunler: [] });
    aylar.at(-1).gunler.push(t);
  }
  for (const ay of aylar) {
    ay.setirler = setirler.map(({ gunler: x, ...s }) => {
      const xanalar = ay.gunler.map((t) => x.get(t));
      return { ...s, xanalar, isGunu: xanalar.filter(isGunuXanasi).length };
    });
  }
  return {
    sobe, bas, son, aylar, adam: setirler.length,
    isareli: aylar.reduce((c, ay) => c + ay.setirler.reduce((n, s) => n + s.xanalar.filter((x) => x.isare).length, 0), 0),
    // keçmiş iş günü, amma heç bir əməkdaşın keçidi yoxdur: kamera sistemi işləməyib və ya bayram təqvimdə yoxdur
    melumatsiz: butunGunler.filter((t) => t < bugun && isGunudur(t) && !bayramlar.has(t) && !sistemGunleri.has(t)),
  };
}
