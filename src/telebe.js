// Tələbə əməkdaş siyahısına düşməsin. Kamera sistemindəki aztu_uz/hesabat.py kateqoriya() ilə EYNİ qayda və siyahılar
// (dəyişəndə ikisi birlikdə dəyişməlidir, testlərdə eyni nümunələr var). Tələbədir:
//   - vəzifədə (kameranın "qrup" sahəsi) rəqəm varsa;
//   - vəzifədə tələbə statusu (TELEBE, ECNEBI, HAZIRLIQ, PHD ...) və ya MBA proqramı yazılıbsa;
//   - vəzifə yerinə ixtisas adı yazılıbsa (KOMP-ELMLERI, KIMYA-MUHENDISLIYI);
//   - şöbə (kameranın "ixtisas" sahəsi) tam qrup koduna oxşayırsa (5226a, M225A4): sütunlar yerini dəyişib.
// Vəzifədə real vəzifə və ya iş yeri sözü varsa (müəllim, müdir, şöbə ...), ikinci və üçüncü qayda işləmir.
// Kamera artıq tələbəni göndərmir. Bu yoxlama köhnə versiyalı kamera üçün və serverdə əvvəl yığılmış qeydləri
// təmizləmək üçündür. Tələbənin adı HR serverində olmamalıdır.

import { emeliyyat } from './db.js';

const TELEBE_SOZLERI = ['TELEBE', 'TALEBE', 'STUDENT', 'MAGISTR', 'BAKALAVR', 'DOKTORANT', 'ECNEBI', 'ECNABI', 'HAZIRLIQ',
  'STAROSTA', 'PRAKTIKANT'];
const TELEBE_TAM = ['PHD', 'HAZ'];          // yalnız tam söz kimi
const VEZIFE_SOZLERI = ['MUELLIM', 'DOSENT', 'PROFES', 'SISTENT', 'MUTEXES', 'MUTXES', 'MUDIR', 'MENECER', 'KOORDINATOR',
  'REHBER', 'DEKAN', 'DIREKTOR', 'KATIB', 'MESLEHETCI', 'TYUTOR', 'OPERATOR', 'LABORANT', 'INSPEKT',
  'REFEREN', 'MUHASIB', 'PROQRAMCI', 'METODIST', 'NUMAYENDE', 'MUSAVIR', 'ELMI ISCI', 'INZIBATCI',
  'KARGUZAR', 'REKTOR', 'MUAVIN', 'KOMEKCI', 'TEXNIK ', 'USTA ', 'SOBE', 'KAFEDRA', 'SEKTOR', 'DEPARTAMENT'];
// KIMYA-MUHENDISLIYI ixtisasdır, MUHENDIS və APARICI-MUHENDIS isə vəzifədir
const IXTISAS_BASI = ['IQTISADIYYAT', 'MENECMENT', 'INFORMASIYA TEXNOLOGIYALARI', 'BIZNESIN TESKILI', 'BIZNESIN IDARE'];
const IXTISAS = /\bMUHENDISLI[KY]|\bELMLERI$/;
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
  if (!vezifedir(v)) {
    if (telebeSozu(v) || v.startsWith('MBA') || s.split(' ').some((x) => x.startsWith('MBA'))) return true;
    if ((IXTISAS.test(v) || IXTISAS_BASI.some((x) => v.startsWith(x))) && !vezifedir(s)) return true;
  }
  return QRUP_KODU.test(boyuk(sobe));
}

/** Serverdəki əməkdaş siyahısında tələbəyə oxşayanlar: [{id, ad, soyad, sobe, vezife, aktiv, hadise}] */
export function telebeleriTap(db) {
  const say = db.prepare('SELECT COUNT(*) AS n FROM hadiseler WHERE emekdas_id = ?');
  // paneldən əlavə olunan kadr kamera sinxronundan gəlmir — tələbə ola bilməz ("1-ci dərəcəli mühəndis" rəqəmə görə tutulmasın)
  return db.prepare("SELECT id, ad, soyad, sobe, vezife, aktiv FROM emekdaslar WHERE menbe = 'kamera'").all()
    .filter((e) => telebedir(e.sobe, e.vezife))
    .map((e) => ({ ...e, hadise: say.get(e.id).n }));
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
  let emekdas = 0;
  let hadise = 0;
  emeliyyat(db, () => {
    for (const id of idler) {
      hadise += Number(adsiz.run(id).changes);
      for (const b of bagli) b.run(id);
      emekdas += Number(sil.run(id).changes);
    }
  });
  return { emekdas, hadise };
}
