// Tələbə əməkdaş siyahısına düşməsin. Kamera sistemindəki aztu_uz/hesabat.py kateqoriya() ilə EYNİ qayda və siyahılar
// (dəyişəndə ikisi birlikdə dəyişməlidir, testlərdə eyni nümunələr var). Tələbədir:
//   - vəzifədə (kameranın "qrup" sahəsi) rəqəm varsa;
//   - vəzifədə tələbə statusu (TELEBE, ECNEBI, HAZIRLIQ, PHD ...) və ya MBA proqramı yazılıbsa;
//   - vəzifə yerinə ixtisas adı yazılıbsa (KOMP-ELMLERI, KIMYA-MUHENDISLIYI);
//   - şöbə (kameranın "ixtisas" sahəsi) tam qrup koduna oxşayırsa (5226a, M225A4): sütunlar yerini dəyişib.
// Vəzifədə real vəzifə və ya iş yeri sözü varsa (müəllim, müdir, şöbə ...), ikinci və üçüncü qayda işləmir.
// Kamera artıq tələbəni göndərmir. Bu yoxlama köhnə versiyalı kamera üçün və serverdə əvvəl yığılmış qeydləri
// təmizləmək üçündür. Tələbənin adı HR serverində olmamalıdır.

import { createHash } from 'node:crypto';
import { emeliyyat } from './db.js';

const TELEBE_SOZLERI = ['TELEBE', 'TALEBE', 'STUDENT', 'MAGISTR', 'BAKALAVR', 'DOKTORANT', 'ECNEBI', 'ECNABI', 'HAZIRLIQ',
  'STAROSTA', 'PRAKTIKANT'];
const TELEBE_TAM = ['PHD', 'HAZ'];          // yalnız tam söz kimi
const VEZIFE_SOZLERI = ['MUELLIM', 'DOSENT', 'PROFES', 'SISTENT', 'MUTEXES', 'MUTXES', 'MUDIR', 'MENECER', 'KOORDINATOR',
  'REHBER', 'DEKAN', 'DIREKTOR', 'KATIB', 'MESLEHETCI', 'TYUTOR', 'OPERATOR', 'LABORANT', 'INSPEKT',
  'REFEREN', 'MUHASIB', 'PROQRAMCI', 'METODIST', 'NUMAYENDE', 'MUSAVIR', 'ELMI ISCI', 'INZIBATCI',
  'KARGUZAR', 'REKTOR', 'MUAVIN', 'KOMEKCI', 'TEXNIK ', 'USTA ', 'SOBE', 'KAFEDRA', 'SEKTOR', 'DEPARTAMENT'];
// KIMYA-MUHENDISLIYI ixtisasdır, MUHENDIS və APARICI-MUHENDIS isə vəzifədir
const IXTISAS_BASI = ['IQTISADIYYAT', 'MENECMENT', 'INFORMASIYA TEXNOLOGIYALARI', 'BIZNES', 'SENAYENIN TESKILI',
  'MARKETIN', 'MALIYYE', 'LOGISTIKA', 'KIBERTEHLUKESIZLI', 'KIBER TEHLUKESIZLI', 'INFORMASIYA TEHLUKESIZLI', 'ENERGETIKA',
  'MEXATRONIKA', 'ROBOT', 'TELEKOMMUNIKASIYA', 'METALLURGIYA', 'EKOLOGIYA', 'STATISTIKA', 'KOMPUTER', 'SUNI INTELLEKT'];
const IXTISAS = /\bMUHENDISLI[KY]|\bELMLERI$|\bENGINEERING\b|\bANALYTICS\b/;
// "REKTORUNKI", "Muelliminki" — yiyəlik şəkilçisi vəzifədə olmur (qeydiyyatda zarafat yazılıb)
const YIYELIK = /(INKI|UNKI)\b/;
const QRUP_KODU = /^[A-ZƏÖÜĞIİŞÇ]{0,3}-?\d{2,4}[A-ZƏÖÜĞIİŞÇ]{0,2}\d?$/u;
// toUpperCase "i"-ni "I" edir (Python ilə eyni); tr/az locale lazım deyil
const boyuk = (s) => String(s ?? '').trim().toUpperCase();

const LATIN = { ə: 'E', Ə: 'E', ı: 'I', İ: 'I', ö: 'O', Ö: 'O', ü: 'U', Ü: 'U', ş: 'S', Ş: 'S', ç: 'C', Ç: 'C', ğ: 'G', Ğ: 'G' };
/** "Kompüter-elmləri" → "KOMPUTER ELMLERI" */
const sade = (s) => [...String(s ?? '').normalize('NFC')].map((c) => LATIN[c] ?? c).join('').toUpperCase()
  .replace(/[^A-Z0-9]+/g, ' ').trim();

const vezifedir = (s) => VEZIFE_SOZLERI.some((v) => `${s} `.includes(v));

// Tələbə statusu: ən çoxu 2 söz, biri tələbə sözü ilə başlayır (TELEBE, STUDENTS, ECNEBI-TELEBE). Söz uzun vəzifə
// adının içindədirsə ("TEHSIL-TELEBE-KREDIT-MUTEXESSISI") — tələbələrlə işləyən əməkdaşdır.
function telebeSozu(v) {
  const sozler = v.split(' ');
  return sozler.length <= 2 && sozler.some((s) => TELEBE_TAM.includes(s) || TELEBE_SOZLERI.some((t) => s.startsWith(t)));
}

export function telebedir(sobe, vezife) {
  const xam = boyuk(vezife);
  if (!xam || xam === '—' || xam === '-') return false;     // vəzifə boşdur — bilinmir, kamera onsuz da göndərmir
  if (/\d/.test(xam)) return true;
  const [v, s] = [sade(vezife), sade(sobe)];
  if (YIYELIK.test(v)) return true;
  if (!vezifedir(v)) {
    if (telebeSozu(v) || v.startsWith('MBA') || s.split(' ').some((x) => x.startsWith('MBA'))) return true;
    if ((IXTISAS.test(v) || IXTISAS_BASI.some((x) => v.startsWith(x))) && !vezifedir(s)) return true;
  }
  return QRUP_KODU.test(boyuk(sobe));
}

// ---------------------------------------------------------------- tanınan vəzifələr
// telebedir() məlum tələbə yazılışlarını tutur, amma ixtisas adları yüzlərlədir və hərf səhvləri ilə yazılır — heç bir
// siyahı hamısını tutmaz. Ona görə HR-da yalnız vəzifəsi TANINAN adam görünür. Tanınmayan rədd edilmir və silinmir:
// gizli "yoxlanmalı" siyahısına düşür, qərarı HR verir. Söz bu köklərdən biri ilə başlamalıdır (səhv yazılışlar da var).
const VEZIFE_KOKLERI = ('MUELLI MUELLL DOSENT DOSSENT DASENT DOKTORANTMUELLI PROF POFES ROFES ASSIS ASSIT ASISTENT ASISS '
  + 'MUTEXES MUTXES MUDIR MUDUR MENECER KOORDINATOR REHBER DEKAN DIREKTOR KATIB MESLEHETCI TYUTOR OPERATOR LABORANT INSPEK '
  + 'REFEREN MUHASIB PROQRAMC METODIST NUMAYENDE MUSAVIR INZIBATCI KARGUZAR KERGUZAR REKTOR PROREKTOR MUAVIN KOMEKCI '
  + 'XADIM FEHLE SURUCU DALANDAR BAGBAN LIFTCI GOZETCI KOMENDANT ANBARDAR AMBARDAR ARXIVCI CILDCI KITABXANACI DIZAYNER '
  + 'REDAKTOR FOTOQRAF VIDEOQRAF VIDEOGRAF HELPDESK QEYDIYYATCI TECHIZATCI ICRACI MUHAFIZECI MUHAFIZCI NEZARETCI TEDQIQATCI TETQIQATCI '
  + 'TEQIQATCI HEKIM PSIXOLOQ HUQUQSUNAS IQTISADCI AUDITOR TERCUMECI BIBLIOQRAF KASSIR SANTEXNIK QAYNAQCI DULGER BOYAQCI '
  + 'QARAVUL ASPAZ TELIMCI TELIMATCI MESQCI TRENER JURNALIST KURATOR EKSPERT MUFETTIS').split(' ');
const VEZIFE_TAM = new Set(['DOS', 'ISCI', 'USTA', 'USTASI', 'TEXNIK', 'ALIM', 'MEXANIK', 'HELP']);   // yalnız tam söz
// "MUHENDIS", "BAS-MUHENDISI", "APARICI-MUHENDIS" vəzifədir; "Cihaz muhendisi" çox vaxt ixtisasdır — HR baxsın
const MUHENDIS = /^MUHENDISI?( (MEXANIK|ELEKTRIK|PROQRAMCI|TEXNOLOQ|ENERGETIK))?$|\b(BAS|APARICI|BOYUK|KICIK) MUHENDISI?\b/;
const IS_YERI = /\b(SOBE|SOBESI|KAFEDRA|KAFEDRASI|SEKTOR|SEKTORU|DEPARTAMENT|DEPARTAMENTI)\b/;

/** Vəzifə tanınır (və ya şöbə sahəsində aydın iş yeri var). Boş vəzifə — bilinmir, kamera onu onsuz da göndərmir. */
export function vezifeTaninir(sobe, vezife) {
  const [v, s] = [sade(vezife), sade(sobe)];
  if (!v) return true;
  // "…mütəxəssisliyi" ixtisasdır; "MUHAFIZE" təkdirsə vəzifədir, "ətraf mühitin mühafizəsi" isə ixtisasdır
  return v.split(' ').some((x) => VEZIFE_TAM.has(x) || (!x.endsWith('LIYI') && VEZIFE_KOKLERI.some((k) => x.startsWith(k))))
    || v === 'ELEKTRIK' || v === 'MUHAFIZE' || (v === 'IT' && s === 'IT') || MUHENDIS.test(v) || IS_YERI.test(s);
}

/** Əməkdaş səhifələrində görünməməlidir: tələbədir və ya vəzifəsi tanınmır (HR baxmalıdır) */
export const gizlenmelidir = (sobe, vezife) => telebedir(sobe, vezife) || !vezifeTaninir(sobe, vezife);

// ---------------------------------------------------------------- ayırma (geri qaytarılan)
/** Bazadakı qeyd gizlidirmi: HR-in qərarı, yoxdursa qayda (yalnız kameradan gələn qeydlər üçün) */
export const gizliSayilir = (e) => (e.telebe_qerar ? e.telebe_qerar === 'telebe'
  : e.menbe === 'kamera' && gizlenmelidir(e.sobe, e.vezife));
/** Dəqiq tələbədir (həmişəlik silinə bilər); "yoxlanmalı" qeyd buraya düşmür */
const deqiqTelebe = (e) => (e.telebe_qerar ? e.telebe_qerar === 'telebe' : e.menbe === 'kamera' && telebedir(e.sobe, e.vezife));

/**
 * Bütün qeydləri yenidən yoxlayır. Tələbə və vəzifəsi tanınmayan: telebe = 1, aktiv = 0, keçidləri "telebe" — heç bir səhifədə və sayda əməkdaş
 * kimi görünmür. Heç nə silinmir (emekdas_id qalır): qayda dəyişəndə və ya HR "əməkdaşdır" deyəndə keçidlər də qayıdır.
 * Təkrar çağırmaq təhlükəsizdir. Çağıran əməliyyatın (BEGIN) içində olmalıdır — bax telebeleriAyir.
 */
export function telebeleriAyirIci(db) {
  const bayraq = db.prepare('UPDATE emekdaslar SET telebe = ? WHERE id = ?');
  // əməkdaşlığa qayıdan: silinməyibsə və hələ kameradan gəlirsə (və ya paneldən əlavə olunubsa) aktivdir
  const qaytar = db.prepare(`UPDATE emekdaslar SET aktiv = 1 WHERE id = ? AND silinib = 0
    AND (menbe = 'el' OR EXISTS (SELECT 1 FROM emekdas_menbe m WHERE m.emekdas_id = emekdaslar.id))`);
  const kecidler = db.prepare("UPDATE hadiseler SET kateqoriya = 'emekdas' WHERE kateqoriya = 'telebe' AND emekdas_id = ?");
  for (const e of db.prepare('SELECT id, sobe, vezife, menbe, telebe, telebe_qerar FROM emekdaslar').all()) {
    const telebe = Number(gizliSayilir(e));
    if (telebe === e.telebe) continue;
    bayraq.run(telebe, e.id);
    if (!telebe) {
      qaytar.run(e.id);
      kecidler.run(e.id);
    }
  }
  db.exec('UPDATE emekdaslar SET aktiv = 0 WHERE telebe = 1 AND aktiv = 1');
  db.exec(`UPDATE hadiseler SET kateqoriya = 'telebe' WHERE kateqoriya = 'emekdas'
    AND emekdas_id IN (SELECT id FROM emekdaslar WHERE telebe = 1)`);
}

export const telebeleriAyir = (db) => emeliyyat(db, () => telebeleriAyirIci(db));

/** HR-in qərarı: 'telebe' | 'emekdas'. Kamera siyahısı onu dəyişmir. Tapılmasa false. */
export function kateqoriyaQerari(db, id, qerar) {
  return emeliyyat(db, () => {
    if (db.prepare('UPDATE emekdaslar SET telebe_qerar = ? WHERE id = ?').run(qerar, String(id)).changes !== 1) return false;
    telebeleriAyirIci(db);
    return true;
  });
}

/** Gizlədilənlər (yoxlamaq və səhvi qaytarmaq üçün). yoxla: true — vəzifəsi tanınmır, HR-in qərarı gözlənilir */
export const telebeSiyahisi = (db) => db.prepare(`SELECT id, ad, soyad, sobe, vezife, telebe_qerar AS qerar FROM emekdaslar
  WHERE telebe = 1 AND silinib = 0`).all().map((e) => ({ ...e, yoxla: !e.qerar && !telebedir(e.sobe, e.vezife) }));

export const idHash = (id) => createHash('sha256').update(String(id)).digest('hex');

/** Serverdəki tələbələr (həmişəlik silmək üçün): [{id, ad, soyad, sobe, vezife, aktiv, hadise}] */
export function telebeleriTap(db) {
  const say = db.prepare('SELECT COUNT(*) AS n FROM hadiseler WHERE emekdas_id = ?');
  // paneldən əlavə olunan kadr yalnız HR özü "tələbədir" desə tutulur ("1-ci dərəcəli mühəndis" rəqəmə görə yox)
  return db.prepare('SELECT id, ad, soyad, sobe, vezife, aktiv, menbe, telebe_qerar FROM emekdaslar').all()
    .filter(deqiqTelebe)
    .map(({ menbe, telebe_qerar, ...e }) => ({ ...e, hadise: say.get(e.id).n }));
}

/**
 * Tələbələrin adı, şəkli silinir. Keçidləri qalır, amma adsız "tələbə" keçidi olur (kamera tələbəni elə də göndərir):
 * ümumi saylar dəyişmir. Qaytarır: { emekdas, hadise } — silinən adam və adsızlaşdırılan keçid sayı.
 */
export function telebeleriSil(db, idler) {
  const adsiz = db.prepare(`UPDATE hadiseler SET kateqoriya = 'telebe', emekdas_id = NULL, oxsarliq = NULL
    WHERE emekdas_id = ?`);
  // əməkdaşa bağlı qeydlər əvvəl silinir: onlar qalsa, baza (foreign key) əməkdaşı silməyə icazə vermir
  const bagli = ['emekdas_qrafik', 'kadr_melumati', 'kadr_esleme', 'sekil_linkleri', 'emekdas_menbe']
    .map((c) => db.prepare(`DELETE FROM ${c} WHERE emekdas_id = ?`));
  const sil = db.prepare('DELETE FROM emekdaslar WHERE id = ?');
  // silinəndən sonra da kamera onun keçidini göndərə bilər — id-nin heşi qalır ki, adı yenidən düşməsin
  const hesYaz = db.prepare(`INSERT INTO telebe_idler (hash, el) VALUES (?, ?)
    ON CONFLICT(hash) DO UPDATE SET el = MAX(el, excluded.el)`);
  const qerar = db.prepare('SELECT telebe_qerar FROM emekdaslar WHERE id = ?');
  let emekdas = 0;
  let hadise = 0;
  emeliyyat(db, () => {
    for (const id of idler) {
      hesYaz.run(idHash(id), Number(qerar.get(id)?.telebe_qerar === 'telebe'));
      hadise += Number(adsiz.run(id).changes);
      for (const b of bagli) b.run(id);
      emekdas += Number(sil.run(id).changes);
    }
  });
  return { emekdas, hadise };
}
