// Əməkdaşın rəsmi şöbəsi. Ardıcıllıq: HR-in paneldəki təyini (sobe_teyinat) → kameradakı yazılış (sobeTap) → təyinsiz.
// Yazılış uyğunluğu yalnız hərf fərqlərini bağışlayır; məna üzrə təxmin edilmir — aydın olmayan HR-ə qalır.
import { indiYaz } from './db.js';
import { SorguXetasi } from './hesabat.js';
import { BOLMELER, NOVLER, QEYRI_MUEYYEN } from './sobeSiyahisi.js';

export const TEYINSIZ = 'teyinsiz';

const HERF = { ə: 'e', Ə: 'e', ı: 'i', I: 'i', İ: 'i', ö: 'o', Ö: 'o', ü: 'u', Ü: 'u', ş: 's', Ş: 's', ç: 'c', Ç: 'c', ğ: 'g', Ğ: 'g' };

/** "Kimya texnologiya, təkrar emal" → "kimya texnologiya tekrar emal" (NFD ilə yazılan hərflər də) */
export const normal = (s) => [...String(s ?? '').normalize('NFC')].map((c) => HERF[c] ?? c).join('')
  .toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();

/** Levenshtein məsafəsi; `hedd`-dən böyükdürsə hedd + 1 */
export function mesafe(a, b, hedd = Infinity) {
  if (Math.abs(a.length - b.length) > hedd) return hedd + 1;
  let evvel = Array.from({ length: b.length + 1 }, (_, i) => i);
  for (let i = 1; i <= a.length; i += 1) {
    const indi = [i];
    for (let j = 1; j <= b.length; j += 1) {
      indi.push(Math.min(evvel[j] + 1, indi[j - 1] + 1, evvel[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1)));
    }
    evvel = indi;
  }
  return evvel[b.length];
}

// bölmənin növünü deyən sözlər: müqayisədə adın özündən ayrılır ("Xarici diller kaffedrasi" = "Xarici dillər")
const NOV_SOZLERI = [['kafedra', ['kafedra', 'kafedrasi']], ['fakulte', ['fakulte', 'fakultesi', 'dekanliq', 'dekanligi']],
  ['sobe', ['sobe', 'sobesi', 'shobesi']], ['departament', ['departament', 'departamenti']],
  ['institut', ['institut', 'institutu', 'instutu', 'inistutu']], ['merkez', ['merkez', 'merkezi']]];

function novSozu(soz) {
  for (const [nov, sozler] of NOV_SOZLERI) {
    // qısa sözdə 1, uzunda 2 hərf səhvi: "sovbesi", "obesi", "kafesrasi", "kaferda", "inistutu"
    if (sozler.some((s) => s === soz || (soz.length >= 5 && mesafe(s, soz, s.length >= 7 ? 2 : 1) <= (s.length >= 7 ? 2 : 1)))) return nov;
  }
  return null;
}

/** Yazılış → {tam, oz, nov}: oz — növ sözü olmadan və boşluqsuz ("Kiber tehlukesizlik" = "Kibertehlukesizlik") */
function ayir(metn) {
  const sozler = normal(metn).split(' ').filter(Boolean);
  let nov = null;
  // növ sözü yalnız sondadır: "Sənədlər və müraciətlərlə iş şöbəsi"; "Xüsusi şöbə" kimi tək sözlü ad da işləyir
  if (sozler.length > 1 && (nov = novSozu(sozler.at(-1)))) sozler.pop();
  return { tam: sozler.join('') + (nov ?? ''), oz: sozler.join(''), nov };
}

const acarYaz = (x) => normal(`${x.ana} ${x.ad}`).replace(/ /g, '-');
export const SOBELER = BOLMELER.map((x) => ({ id: acarYaz(x), ad: x.ad, nov: x.nov, ana: x.ana }));
const XERITE = new Map(SOBELER.map((s) => [s.id, s]));
export const sobeAl = (id) => XERITE.get(id) ?? null;
/** "Magistratura şöbəsi — Yüksək təhsil institutu": eyni adlı bölmələr qarışmasın */
export const sobeTamAd = (id) => {
  const x = sobeAl(id);
  return id === TEYINSIZ ? 'Təyin olunmayıb' : x ? `${x.ad}${x.ana ? ` — ${x.ana}` : ''}` : '';
};

// axtarış cədvəli: hər bölmənin adı və tanınan yazılışları
const ADLAR = BOLMELER.flatMap((x, i) => (x.elle ? [] : [x.ad, ...x.yazilislar].map((metn) => {
  const a = ayir(metn);
  // rəsmi adda növ sözü olmaya bilər ("Xarici dillər" kafedradır) — siyahıdakı növü götürülür
  return { ...a, nov: a.nov ?? (['kafedra', 'fakulte'].includes(x.nov) ? x.nov : null), sobe: SOBELER[i] };
})));
const TAM = new Map();
for (const a of ADLAR) if (!TAM.has(a.tam)) TAM.set(a.tam, a.sobe);
const AD_UZRE = new Map(BOLMELER.map((x, i) => [x.elle ? null : x.ad, SOBELER[i]]));
const SUBHELI = Object.entries(QEYRI_MUEYYEN).map(([metn, ad]) => ({ ...ayir(metn), teklif: ad ? AD_UZRE.get(ad) : null }));

/** Uzunluğa görə icazəli hərf fərqi: qısa adlarda heç biri (Tədris ≠ Tədbir), uzunlarda ən çoxu 4 */
const icaze = (n) => (n < 8 ? 0 : Math.min(4, Math.floor(n / 7)));

/** Ən yaxın bölmə; iki fərqli bölmə eyni dərəcədə yaxındırsa null (təxmin edilmir) */
function enYaxin(oz, siyahi, hedd) {
  let en = hedd + 1;
  let tapilan = null;
  for (const a of siyahi) {
    const m = mesafe(oz, a.oz, hedd);
    if (m < en) { en = m; tapilan = a.sobe; } else if (m === en && m <= hedd && tapilan !== a.sobe) tapilan = null;
  }
  return en <= hedd ? { sobe: tapilan, ferq: en } : null;
}

/**
 * Kameradakı yazılış → {sobe, nece, teklif}. nece: 'eyni' | 'herf' (hərf və ya növ sözü fərqi) | null (təyinsiz).
 * Yazılışda növ varsa ("… fakültəsi"), başqa növlü eyni adlı bölməyə ("… kafedrası") düşmür.
 */
export function sobeTap(metn) {
  const a = ayir(metn);
  if (!a.oz) return { sobe: null, nece: null, teklif: null };
  const subheli = SUBHELI.find((s) => s.nov === a.nov && mesafe(s.oz, a.oz, icaze(s.oz.length)) <= icaze(s.oz.length));
  const tam = TAM.get(a.tam);
  if (tam && subheli?.tam !== a.tam) return { sobe: tam, nece: 'eyni', teklif: null };
  if (subheli && !ADLAR.some((x) => x.oz === a.oz && x.nov === a.nov)) return { sobe: null, nece: null, teklif: subheli.teklif };
  const uygun = ADLAR.filter((x) => !a.nov || !x.nov || x.nov === a.nov);
  const y = enYaxin(a.oz, uygun, icaze(a.oz.length));
  if (y?.sobe) return { sobe: y.sobe, nece: 'herf', teklif: null };
  return { sobe: null, nece: null, teklif: enYaxin(a.oz, ADLAR, icaze(a.oz.length) + 1)?.sobe ?? null };
}

const KES = new Map();       // yazılış sayı azdır (yüzlərlə), hər sorğuda yenidən hesablanmasın
function sobeTapKes(metn) {
  if (!KES.has(metn)) {
    if (KES.size > 5000) KES.clear();
    KES.set(metn, sobeTap(metn));
  }
  return KES.get(metn);
}

/** Əməkdaş → {sobe, menbe: 'el' | 'kamera' | null, teklif}. HR-in təyini kameradakı yazılışdan üstündür. */
export function sobeXeritesi(db) {
  const el = new Map(db.prepare('SELECT emekdas_id, sobe FROM sobe_teyinat').all().map((t) => [t.emekdas_id, t.sobe]));
  return (e) => {
    const t = sobeAl(el.get(e.id));          // siyahıdan çıxan bölmənin təyini nəzərə alınmır
    if (t) return { sobe: t, menbe: 'el', teklif: null };
    const x = sobeTapKes(e.sobe);
    return { sobe: x.sobe, menbe: x.sobe ? 'kamera' : null, teklif: x.teklif };
  };
}

/** HR-in təyini; sobe = '' — təyin silinir, yenə kameradakı yazılış işləyir */
export function sobeYaz(db, { emekdasId, sobe, kim }) {
  if (!sobe) {
    db.prepare('DELETE FROM sobe_teyinat WHERE emekdas_id = ?').run(emekdasId);
    return;
  }
  if (!sobeAl(sobe)) throw new SorguXetasi('Şöbə tapılmadı');
  db.prepare(`INSERT INTO sobe_teyinat (emekdas_id, sobe, kim, yaradilib) VALUES (?, ?, ?, ?)
    ON CONFLICT(emekdas_id) DO UPDATE SET sobe = excluded.sobe, kim = excluded.kim, yaradilib = excluded.yaradilib`)
    .run(emekdasId, sobe, kim, indiYaz());
}

/** Bölmələr növlərinə görə, `say(id)` — işçi sayı */
export const sobeQruplari = (say) => NOVLER.map(([nov, ad]) => ({
  nov, ad, sobeler: SOBELER.filter((s) => s.nov === nov).map((s) => ({ ...s, say: say(s.id) })),
}));

/** Şöbə süzgəcinin siyahısı: yalnız işçisi olan rəsmi bölmələr, qruplarla; sonda "Təyin olunmayıb" */
export function sobeSuzgeci(db, emekdaslar) {
  const tap = sobeXeritesi(db);
  const var_ = new Set(emekdaslar.map((e) => tap(e).sobe?.id ?? TEYINSIZ));
  const qruplar = NOVLER.map(([nov, ad]) => ({
    ad, sobeler: SOBELER.filter((x) => x.nov === nov && var_.has(x.id)).map((x) => ({ id: x.id, ad: sobeTamAd(x.id) })),
  })).filter((q) => q.sobeler.length);
  if (var_.has(TEYINSIZ)) qruplar.push({ ad: 'Digər', sobeler: [{ id: TEYINSIZ, ad: sobeTamAd(TEYINSIZ) }] });
  return qruplar;
}
