// Kamera sistemindən gələn məlumat (aztu_uz/hr_server.py): hadisələr, əməkdaş siyahısı, şəkillər, siqnal.
// Yalnız Bearer açarı düz olan və icazəli IP-dən (INGEST_IP) gələn sorğu qəbul edilir.
import { timingSafeEqual } from 'node:crypto';
import express from 'express';
import { formalar } from './axtaris.js';
import { emeliyyat, indiYaz } from './db.js';
import { gizlenmelidir, idHash, telebeleriAyirIci, telebedir } from './telebe.js';

const TARIX = /^\d{4}-\d{2}-\d{2}$/;
const SAAT = /^\d{2}:\d{2}:\d{2}$/;
const KATEQORIYA = new Set(['emekdas', 'telebe', 'taninmayan', 'diger']);
const metn = (v, maks = 200) => (typeof v === 'string' ? v.trim().slice(0, maks) : '');

export const ipNormal = (ip) => String(ip || '').replace(/^::ffff:/, '');

export const SIQNAL = 'siqnal:';                 // sistem cədvəlində: siqnal:<IP> — hər kamera serveri üçün bir qeyd
const SIQNAL_ONLAYN_MS = 3 * 60_000;              // kamera hər 60 san siqnal verir; 3 dəq yoxdursa — oflayn
const SIQNAL_UNUT_MS = 7 * 24 * 3600_000;         // INGEST_IP boşdursa: 7 gündür susan server siyahıdan çıxır

/** Kamera serverlərinin son siqnalları (IP-yə görə), hər birində `onlayn`. INGEST_IP verilibsə yalnız o IP-lər
 *  (çıxarılan server "oflayn" kimi qalmasın), verilməyibsə son 7 gündə siqnal verənlər. Köhnə versiyanın tək
 *  'siqnal' qeydi də oxunur (yeniləmədən sonra ilk siqnala qədər). */
export function siqnallariOxu(db, k, indiMs = Date.now()) {
  const setirler = db.prepare(`SELECT acar, deyer FROM sistem WHERE acar = 'siqnal' OR acar LIKE '${SIQNAL}%'`).all();
  const ipye = new Map();
  for (const { acar, deyer } of setirler) {
    let s;
    try { s = JSON.parse(deyer); } catch { continue; }
    const ip = acar === 'siqnal' ? (s.ip || '?') : acar.slice(SIQNAL.length);
    if (ipye.has(ip) && acar === 'siqnal') continue;
    ipye.set(ip, { ...s, ip });
  }
  const icaze = k?.ingestIp ?? [];
  return [...ipye.values()]
    .filter((s) => (icaze.length ? icaze.includes(s.ip) : indiMs - (s.alindiMs ?? 0) < SIQNAL_UNUT_MS))
    .map((s) => ({ ...s, onlayn: indiMs - (s.alindiMs ?? 0) < SIQNAL_ONLAYN_MS }))
    .sort((a, b) => a.ip.localeCompare(b.ip, 'en', { numeric: true }));
}

/** Bütün serverlərin cəmi (panelin yan menyusu və köhnə `siqnal` sahəsi üçün): hamısı onlayndırsa onlayn. */
export function siqnalCemi(siqnallar) {
  if (!siqnallar.length) return null;
  const son = siqnallar.reduce((a, b) => ((b.alindiMs ?? 0) > (a.alindiMs ?? 0) ? b : a));
  const sekil = siqnallar.map((s) => s.taninmayanSekli);
  return {
    onlayn: siqnallar.every((s) => s.onlayn),
    onlaynSay: siqnallar.filter((s) => s.onlayn).length,
    serverSay: siqnallar.length,
    alindi: son.alindi, alindiMs: son.alindiMs,
    ip: siqnallar.map((s) => s.ip).join(', '),
    versiya: [...new Set(siqnallar.map((s) => s.versiya).filter(Boolean))].join(', '),
    novbe: siqnallar.reduce((a, s) => a + (Number(s.novbe) || 0), 0),
    kameralar: siqnallar.flatMap((s) => s.kameralar || []),
    // "şəkil yoxdur"un səbəbi: hər hansı server şəkli söndürübsə false, biri göndərirsə true, heç biri bilmirsə null
    taninmayanSekli: sekil.includes(false) ? false : sekil.includes(true) ? true : null,
  };
}

/** base64 → JPEG (yalnız FF D8 ilə başlayan və ağlabatan ölçüdə; başqa fayl brauzerə şəkil kimi verilməsin) */
export function jpegOxu(b64, maks = 500_000) {
  if (typeof b64 !== 'string' || !b64 || b64.length > maks * 1.4) return null;
  const b = Buffer.from(b64, 'base64');
  return b.length >= 100 && b.length <= maks && b[0] === 0xff && b[1] === 0xd8 ? b : null;
}

function eyniAcar(a, b) {
  const x = Buffer.from(String(a));
  const y = Buffer.from(String(b));
  return x.length === y.length && timingSafeEqual(x, y);
}

export function ingestRouter(db, k, log = console) {
  const r = express.Router();
  r.use(express.json({ limit: '25mb' }));

  r.use((req, res, next) => {
    if (!k.ingestAcar) return res.status(503).json({ xeta: 'INGEST_ACAR təyin edilməyib' });
    const ip = ipNormal(req.ip);
    if (k.ingestIp.length && !k.ingestIp.includes(ip)) {
      log.warn(`ingest: icazəsiz IP ${ip}`);
      return res.status(403).json({ xeta: 'IP icazəli deyil' });
    }
    const m = /^Bearer (.+)$/.exec(req.headers.authorization || '');
    if (!m || !eyniAcar(m[1], k.ingestAcar)) {
      log.warn(`ingest: səhv açar (${ip})`);
      return res.status(401).json({ xeta: 'açar səhvdir' });
    }
    next();
  });

  const hadiseYaz = db.prepare(`INSERT OR IGNORE INTO hadiseler
    (id, tarix, saat, kamera, istiqamet, kateqoriya, emekdas_id, oxsarliq, adam_no, sekil, alindi)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`);

  // köhnə versiyalı kamera tələbənin keçidini də "emekdas" göndərir — kimin əməkdaş olduğunu server özü yoxlayır
  const telebeQeydi = db.prepare('SELECT telebe FROM emekdaslar WHERE id = ?');
  const telebeHesi = db.prepare('SELECT el FROM telebe_idler WHERE hash = ?');

  r.post('/hadiseler', (req, res) => {
    const siyahi = req.body?.hadiseler;
    if (!Array.isArray(siyahi) || siyahi.length > 500) return res.status(400).json({ xeta: 'hadiseler: 1-500 elementli siyahı' });
    const alindi = indiYaz();
    let qebul = 0;
    let pozuq = 0;
    emeliyyat(db, () => {
      for (const h of siyahi) {
        const id = metn(h?.id, 64);
        if (!id || !TARIX.test(h.tarix) || !SAAT.test(h.saat) || !['giris', 'cixis'].includes(h.istiqamet)
            || !KATEQORIYA.has(h.kateqoriya)) {
          pozuq += 1;
          continue;
        }
        let { kateqoriya } = h;
        let emekdasId = kateqoriya === 'emekdas' ? metn(h.emekdas_id, 300) || null : null;
        let oxs = typeof h.oxsarliq === 'number' && Number.isFinite(h.oxsarliq) ? h.oxsarliq : null;
        if (emekdasId) {
          const qeyd = telebeQeydi.get(emekdasId);
          if (qeyd?.telebe) kateqoriya = 'telebe';          // id qalır: HR "əməkdaşdır" desə, keçid də qayıtsın
          else if (!qeyd && telebeHesi.get(idHash(emekdasId))) [kateqoriya, emekdasId, oxs] = ['telebe', null, null];
        }
        // üz şəkli yalnız tanınmayan üçün saxlanır (HR "Son hadisələr"); əməkdaş/tələbə şəkli gəlsə də yazılmır
        const taninmayan = h.kateqoriya === 'taninmayan';
        qebul += Number(hadiseYaz.run(id, h.tarix, h.saat, metn(h.kamera, 32) || '?', h.istiqamet, kateqoriya,
          emekdasId, oxs, taninmayan ? metn(h.adam_no, 16) || null : null, taninmayan ? jpegOxu(h.sekil) : null,
          alindi).changes);
      }
    });
    // pozuq hadisə təkrar göndərilsə də düzəlməyəcək — 200 qaytarılır ki, kamera növbəsi ilişib qalmasın
    if (pozuq) log.warn(`ingest: ${pozuq} pozuq hadisə atıldı`);
    res.json({ qebul, tekrar: siyahi.length - qebul - pozuq, pozuq });
  });

  r.post('/emekdaslar', (req, res) => {
    const siyahi = req.body?.emekdaslar;
    if (!Array.isArray(siyahi)) return res.status(400).json({ xeta: 'emekdaslar siyahı olmalıdır' });
    const indi = indiYaz();
    const menbe = ipNormal(req.ip);
    const movcud = new Map(db.prepare(`SELECT id, sekil_hash, aktiv, menbe, sobe, vezife, hr_duzelib,
      telebe_qerar FROM emekdaslar`).all().map((e) => [e.id, e]));
    const yaz = db.prepare(`INSERT INTO emekdaslar (id, ad, soyad, ata, sobe, vezife, aktiv, gozlenen_hash, axtaris, yaradilib, yenilenib)
      VALUES (?, ?, ?, ?, ?, ?, 1, ?, ?, ?, ?)
      ON CONFLICT(id) DO UPDATE SET ad = CASE WHEN emekdaslar.hr_duzelib = 1 THEN emekdaslar.ad ELSE excluded.ad END, soyad = CASE WHEN emekdaslar.hr_duzelib = 1 THEN emekdaslar.soyad ELSE excluded.soyad END,
        ata = CASE WHEN emekdaslar.hr_duzelib = 1 THEN emekdaslar.ata ELSE excluded.ata END, sobe = CASE WHEN emekdaslar.hr_duzelib = 1 THEN emekdaslar.sobe ELSE excluded.sobe END,
        vezife = CASE WHEN emekdaslar.hr_duzelib = 1 THEN emekdaslar.vezife ELSE excluded.vezife END, axtaris = CASE WHEN emekdaslar.hr_duzelib = 1 THEN emekdaslar.axtaris ELSE excluded.axtaris END,
        aktiv = CASE WHEN emekdaslar.silinib = 1 THEN 0 ELSE 1 END, gozlenen_hash = excluded.gozlenen_hash,
        yenilenib = excluded.yenilenib`);
    // HR-in redaktə etdiyi sahələri və sildiyi əməkdaşı kamera siyahısı geri qaytarmır (HR düzəlişi üstündür)
    const gelen = new Set();
    const telebeGelen = new Set();       // bazada qeydi olan tələbələr: gizlidir, amma hansı serverin göndərdiyi bilinir
    const hesYaz = db.prepare('INSERT OR IGNORE INTO telebe_idler (hash) VALUES (?)');
    const hesSil = db.prepare('DELETE FROM telebe_idler WHERE hash = ?');
    const adsizEt = db.prepare(`UPDATE hadiseler SET kateqoriya = 'telebe', emekdas_id = NULL, oxsarliq = NULL
      WHERE emekdas_id = ?`);
    const sekilLazim = [];
    const sahe = db.prepare('UPDATE emekdaslar SET sobe = ?, vezife = ? WHERE id = ?');
    let yeni = 0;
    let telebe = 0;
    let yoxlanmali = 0;
    let deaktiv = 0;
    emeliyyat(db, () => {
      for (const e of siyahi) {
        const id = metn(e?.id, 300);
        const ad = metn(e?.ad, 100);
        if (!id || !ad || gelen.has(id) || telebeGelen.has(id)) continue;
        const [soyad, ata, sobe, vezife] = [metn(e.soyad, 100), metn(e.ata, 100), metn(e.sobe), metn(e.vezife)];
        const kohne = movcud.get(id);
        // Köhnə versiyalı kamera tələbəni də göndərə bilər. HR-in qərarı qaydadan üstündür; HR vəzifəni düzəldibsə, qayda
        // onun yazdığına baxır. Yeni tələbə qəbul edilmir (adı yazılmır), əvvəldən olan isə aşağıda gizlədilir.
        const hes = kohne ? null : telebeHesi.get(idHash(id));
        const tel = kohne?.telebe_qerar ? kohne.telebe_qerar === 'telebe'
          : hes?.el || (kohne?.hr_duzelib ? telebedir(kohne.sobe, kohne.vezife) : telebedir(sobe, vezife));
        if (tel) {
          telebe += 1;
          if (kohne) {
            telebeGelen.add(id);
            if (!kohne.telebe_qerar && !kohne.hr_duzelib) sahe.run(sobe, vezife, id);
          } else {
            hesYaz.run(idHash(id));
            adsizEt.run(id);                // siyahıdan əvvəl gələn keçidində adı (id) qalmasın
          }
          continue;
        }
        if (hes) hesSil.run(idHash(id));    // qayda dəyişib: indi əməkdaşdır
        gelen.add(id);
        const hash = metn(e.sekil_hash, 80);
        yaz.run(id, ad, soyad, ata, sobe, vezife, hash, formalar(ad, soyad, ata, sobe, vezife), indi, indi);
        if (!kohne) yeni += 1;
        // vəzifəsi tanınmayan gizli qalır (telebeleriAyirIci) — HR təsdiqləməyincə şəkli istənmir
        const gizli = !kohne?.telebe_qerar && !kohne?.hr_duzelib && gizlenmelidir(sobe, vezife);
        if (gizli) yoxlanmali += 1;
        else if (hash && (!kohne || kohne.sekil_hash !== hash)) sekilLazim.push(id);
      }
      // Bu serverin siyahısı yenilənir. INGEST_IP-də artıq olmayan serverlərin köhnə siyahısı silinir: IP-si dəyişən və
      // ya çıxarılan server əməkdaşları əbədi aktiv saxlamasın.
      db.prepare('DELETE FROM emekdas_menbe WHERE menbe = ?').run(menbe);
      if (k.ingestIp.length) {
        db.prepare(`DELETE FROM emekdas_menbe WHERE menbe NOT IN (${k.ingestIp.map(() => '?').join(',')})`).run(...k.ingestIp);
      }
      const menbeYaz = db.prepare('INSERT OR IGNORE INTO emekdas_menbe (emekdas_id, menbe) VALUES (?, ?)');
      for (const id of [...gelen, ...telebeGelen]) menbeYaz.run(id, menbe);
      // Siyahıda olmayan əməkdaş başqa server onu göndərirsə aktiv qalır; heç biri göndərmirsə kamera bazasından
      // çıxıb: silinmir (keçmiş hadisələri hesabatda qalsın), deaktiv olur.
      // Paneldən əlavə olunan kadr (menbe 'el') kamera siyahısında heç vaxt olmur — ona toxunulmur.
      const basqaMenbe = db.prepare('SELECT 1 FROM emekdas_menbe WHERE emekdas_id = ? LIMIT 1');
      const deaktivEt = db.prepare('UPDATE emekdaslar SET aktiv = 0, yenilenib = ? WHERE id = ?');
      for (const [id, e] of movcud) {
        if (!gelen.has(id) && e.aktiv && e.menbe === 'kamera' && (telebeGelen.has(id) || !basqaMenbe.get(id))) {
          deaktivEt.run(indi, id);
          deaktiv += 1;
        }
      }
      telebeleriAyirIci(db);          // tələbəni başqa serverin köhnə siyahısı da aktiv saxlaya bilməz
    });
    log.info(`ingest: əməkdaş siyahısı (${menbe}) — ${gelen.size} nəfər, ${yeni} yeni, ${deaktiv} deaktiv, ${sekilLazim.length} şəkil lazım`
      + (telebe ? `, ${telebe} tələbə qəbul edilmədi (kamera yenilənməlidir)` : '')
      + (yoxlanmali ? `, ${yoxlanmali} nəfərin vəzifəsi tanınmır (Əməkdaşlar → Tələbə və yoxlanmalı)` : ''));
    res.json({ yeni, yenilenen: gelen.size - yeni, deaktiv, telebe, sekil_lazim: sekilLazim });
  });

  r.post('/sekiller', (req, res) => {
    const siyahi = req.body?.sekiller;
    if (!Array.isArray(siyahi) || siyahi.length > 50) return res.status(400).json({ xeta: 'sekiller: ən çox 50' });
    const yaz = db.prepare('UPDATE emekdaslar SET sekil = ?, sekil_hash = gozlenen_hash WHERE id = ?');
    let qebul = 0;
    emeliyyat(db, () => {
      for (const s of siyahi) {
        const jpeg = Buffer.from(metn(s?.jpeg, 2_000_000), 'base64');
        // yalnız JPEG (FF D8) və ağlabatan ölçü — başqa fayl brauzerə şəkil kimi verilməsin
        if (jpeg.length < 100 || jpeg.length > 1_000_000 || jpeg[0] !== 0xff || jpeg[1] !== 0xd8) continue;
        qebul += Number(yaz.run(jpeg, metn(s.id, 300)).changes);
      }
    });
    res.json({ qebul });
  });

  r.post('/siqnal', (req, res) => {
    const b = req.body || {};
    const deyer = {
      alindi: indiYaz(), alindiMs: Date.now(), ip: ipNormal(req.ip), vaxt: metn(b.vaxt, 40), novbe: Number(b.novbe) || 0,
      versiya: metn(b.versiya, 40),
      // tanınmayanın şəklini göndərirmi: true / false (konfiqdə söndürülüb) / null (köhnə kamera — sahə yoxdur)
      taninmayanSekli: typeof b.taninmayan_sekli === 'boolean' ? b.taninmayan_sekli : null,
      kameralar: Array.isArray(b.kameralar)
        ? b.kameralar.slice(0, 100).map((c) => ({ ad: metn(c?.ad, 32), istiqamet: metn(c?.istiqamet, 10) })) : [],
    };
    // hər server (mənbə IP) öz siqnalını saxlayır — əvvəl tək 'siqnal' qeydi idi və hər server o birininkini silirdi
    emeliyyat(db, () => {
      db.prepare('INSERT INTO sistem (acar, deyer) VALUES (?, ?) ON CONFLICT(acar) DO UPDATE SET deyer = excluded.deyer')
        .run(`${SIQNAL}${deyer.ip}`, JSON.stringify(deyer));
      db.prepare("DELETE FROM sistem WHERE acar = 'siqnal'").run();      // köhnə versiyanın tək qeydi
    });
    res.json({ ok: true });
  });

  return r;
}
