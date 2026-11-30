// AzTU HR paneli — brauzer tərəfi (çərçivəsiz). Kadr əlavə/redaktə/silmə və QR şəkil linki: bölmə 6, şöbələr və tabel: bölmə 7, məzuniyyət: 8.
// Səhifələr: #/umumi, #/emekdaslar, #/emekdas/<id>, #/hesabat, #/kecidler, #/qrafikler, #/sobeler, #/sobe/<id>, #/mezuniyyetler.
// Təhlükəsizlik: serverdən gələn hər mətn esc() ilə və ya textContent ilə yazılır. CSP daxili style atributunu
// qadağan edir — mövqe/en dəyərləri data-x / data-w atributlarından JS ilə (el.style) qoyulur.

const $ = (s, el = document) => el.querySelector(s);
const $$ = (s, el = document) => [...el.querySelectorAll(s)];
const ESC = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' };
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ESC[c]);
const sehife = $('#sehife');

let MEN = null;
let taymer = null;

// ================================================================ server
async function api(yol, opt = {}) {
  const c = await fetch(yol, { ...opt, headers: { 'X-Aztu': '1', ...(opt.headers || {}) } });
  if (c.status === 401) {
    location.replace('/giris');
    throw new Error('Sessiya bitib');
  }
  const j = await c.json().catch(() => ({}));
  if (!c.ok) throw new Error(j.xeta || `Xəta (${c.status})`);
  return j;
}

async function excelEndir(parametrler, dugme, yol = '/api/hesabat/excel') {
  const kohne = dugme.innerHTML;
  dugme.disabled = true;
  dugme.textContent = 'Hazırlanır…';
  try {
    const c = await fetch(`${yol}?${parametrler}`, { headers: { 'X-Aztu': '1' } });
    if (c.status === 401) { location.replace('/giris'); return; }
    if (!c.ok) throw new Error((await c.json().catch(() => ({}))).xeta || 'Excel hazırlanmadı');
    const ad = /filename="([^"]+)"/.exec(c.headers.get('content-disposition') || '')?.[1] || 'davamiyyet.xlsx';
    const url = URL.createObjectURL(await c.blob());
    const a = Object.assign(document.createElement('a'), { href: url, download: ad });
    document.body.append(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 10_000);
  } catch (e) {
    alert(e.message);
  } finally {
    dugme.disabled = false;
    dugme.innerHTML = kohne;
  }
}

// ================================================================ formatlar
const pad = (x) => String(x).padStart(2, '0');
const tarixObj = (t) => new Date(`${t}T00:00:00Z`);
const tarixStr = (d) => d.toISOString().slice(0, 10);
const gunEkle = (t, n) => { const d = tarixObj(t); d.setUTCDate(d.getUTCDate() + n); return tarixStr(d); };
const ayBasi = (t) => `${t.slice(0, 7)}-01`;
const ayinSonu = (ay) => { const d = tarixObj(`${ay}-01`); d.setUTCMonth(d.getUTCMonth() + 1); d.setUTCDate(0); return tarixStr(d); };
const AYLAR = ['yanvar', 'fevral', 'mart', 'aprel', 'may', 'iyun', 'iyul', 'avqust', 'sentyabr', 'oktyabr', 'noyabr', 'dekabr'];
const HEFTE_QISA = ['B.', 'B.e.', 'Ç.a.', 'Ç.', 'C.a.', 'C.', 'Ş.'];
const tarixYaz = (t) => (t ? `${t.slice(8, 10)}.${t.slice(5, 7)}.${t.slice(0, 4)}` : '—');
const tarixUzun = (t) => `${Number(t.slice(8, 10))} ${AYLAR[Number(t.slice(5, 7)) - 1]} ${t.slice(0, 4)}`;
const hefteQisa = (t) => HEFTE_QISA[tarixObj(t).getUTCDay()];
const isGunu = (t) => ![0, 6].includes(tarixObj(t).getUTCDay()) && !MEN?.bayramlar?.includes(t);
const saatQisa = (s) => (s ? s.slice(0, 5) : '—');
const sn = (s) => { const [h, m, x = 0] = String(s).split(':').map(Number); return h * 3600 + m * 60 + x; };
const reqem = (n) => Number(n || 0).toLocaleString('az-AZ');
const indiSaat = () => { const d = new Date(); return `${pad(d.getHours())}:${pad(d.getMinutes())}:${pad(d.getSeconds())}`; };

/** "42 dəq", "1 saat 30 dəq", "2 saat" — serverdəki davamiyyet.muddetSoz ilə eyni */
function muddetSoz(san) {
  if (san === null || san === undefined) return '—';
  if (san > 0 && san < 30) return '1 dəq-dən az';
  const deq = Math.round(san / 60);
  const s = Math.floor(deq / 60);
  const d = deq % 60;
  if (!s) return `${d} dəq`;
  return d ? `${s} saat ${d} dəq` : `${s} saat`;
}
const aralikYaz = (b) => `${saatQisa(b.cixis)}–${saatQisa(b.qayitma)}`;

const basHerf = (e) => `${(e.ad || '?')[0]}${(e.soyad || '')[0] || ''}`.toUpperCase();
const sekilUrl = (id) => `/api/emekdaslar/${encodeURIComponent(id)}/sekil`;
const avatar = (e, sinif = 'avatar') => (e.sekil_var
  ? `<img class="${sinif}" src="${sekilUrl(e.id)}" alt="" loading="lazy">`
  : `<div class="${sinif}" aria-hidden="true">${esc(basHerf(e))}</div>`);
const tamAd = (e) => `${e.ad ?? ''} ${e.soyad ?? ''}`.trim();
const kartUrl = (id) => `#/emekdas/${encodeURIComponent(id)}`;

const IKON = {
  excel: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M14 3H6a1.5 1.5 0 0 0-1.5 1.5v15A1.5 1.5 0 0 0 6 21h12a1.5 1.5 0 0 0 1.5-1.5V8.5z"/><path d="M14 3v5.5h5.5M9 12l5 6M14 12l-5 6"/></svg>',
  axtar: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><circle cx="11" cy="11" r="7"/><path d="m20 20-3.5-3.5"/></svg>',
  giris: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M5 12h14M13 6l6 6-6 6"/></svg>',
  cixis: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M19 12H5M11 6l-6 6 6 6"/></svg>',
  geri: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M15 18l-6-6 6-6"/></svg>',
  yenile: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M21 12a9 9 0 1 1-2.6-6.4M21 4v5h-5"/></svg>',
  bagla: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><path d="M18 6 6 18M6 6l12 12"/></svg>',
  gun: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><circle cx="12" cy="12" r="4"/><path d="M12 2v2M12 20v2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M2 12h2M20 12h2M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4"/></svg>',
  ay: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M21 12.8A9 9 0 1 1 11.2 3a7 7 0 0 0 9.8 9.8z"/></svg>',
  avto: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><circle cx="12" cy="12" r="9"/><path d="M12 3v18" /><path d="M12 3a9 9 0 0 1 0 18z" fill="currentColor"/></svg>',
  karta: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M7 17 17 7M8 7h9v9"/></svg>',
};
const yon = (i) => (i === 'cixis'
  ? `<span class="yon cixis">${IKON.cixis}Çıxış</span>` : `<span class="yon giris">${IKON.giris}Giriş</span>`);
const KATEQORIYA = {
  emekdas: '<span class="nisan info">Əməkdaş</span>', telebe: '<span class="nisan boz">Tələbə</span>',
  taninmayan: '<span class="nisan warn">Tanınmayan</span>', diger: '<span class="nisan boz">Digər</span>',
};

function debounce(f, ms = 250) {
  let t;
  return (...a) => { clearTimeout(t); t = setTimeout(() => f(...a), ms); };
}
const xetaHtml = (e) => `<div class="xeta-qutu">${esc(e.message || e)}</div>`;

/** data-x / data-w (faiz) → el.style (CSP daxili style atributuna icazə vermir) */
function yerlesdir(kok) {
  for (const el of $$('[data-x], [data-w]', kok)) {
    if (el.dataset.x !== undefined) el.style.left = `${el.dataset.x}%`;
    if (el.dataset.w !== undefined) el.style.width = `${el.dataset.w}%`;
  }
}

function yenilenib(id = 'yenilenib') {
  const el = $(`#${id}`);
  if (el) el.textContent = `Yenilənib ${indiSaat()}`;
}

// ================================================================ tema
const TEMALAR = ['auto', 'light', 'dark'];
const TEMA_ADI = { auto: 'Tema: avtomatik', light: 'Tema: açıq', dark: 'Tema: tünd' };
function temaQur() {
  const d = $('#tema');
  let t = 'auto';
  try { t = localStorage.getItem('aztu-tema') || 'auto'; } catch { /* yaddaş yoxdur */ }
  const ciz = () => {
    d.innerHTML = { auto: IKON.avto, light: IKON.gun, dark: IKON.ay }[t];
    d.title = TEMA_ADI[t];
    d.setAttribute('aria-label', TEMA_ADI[t]);
    if (t === 'auto') delete document.documentElement.dataset.theme;
    else document.documentElement.dataset.theme = t;
  };
  d.addEventListener('click', () => {
    t = TEMALAR[(TEMALAR.indexOf(t) + 1) % 3];
    try { localStorage.setItem('aztu-tema', t); } catch { /* yaddaş yoxdur */ }
    ciz();
    if ($('#u-qrafik')) qrafikYeniden();
  });
  ciz();
}

// ================================================================ ipucu (tooltip)
const ipucu = $('#ipucu');
function ipucuGoster(x, y, qur) {
  ipucu.replaceChildren();
  qur(ipucu);
  ipucu.classList.remove('gizli');
  const r = ipucu.getBoundingClientRect();
  ipucu.style.left = `${Math.min(window.innerWidth - r.width - 8, x + 14)}px`;
  ipucu.style.top = `${Math.max(8, y - r.height - 12)}px`;
}
const ipucuGizle = () => ipucu.classList.add('gizli');
const el = (tag, sinif, metn) => { const e = document.createElement(tag); if (sinif) e.className = sinif; if (metn !== undefined) e.textContent = metn; return e; };

// ================================================================ müddət seçicisi
const MUDDET_ADLARI = { bugun: 'Bu gün', dunen: 'Dünən', son7: 'Son 7 gün', son30: 'Son 30 gün', buay: 'Bu ay', kecenay: 'Keçən ay', gun: 'Gün', ay: 'Ay', araliq: 'Aralıq' };

function muddetHesabla(m) {
  const b = MEN.bugun;
  switch (m.nov) {
    case 'bugun': return Object.assign(m, { bas: b, son: b });
    case 'dunen': { const d = gunEkle(b, -1); return Object.assign(m, { bas: d, son: d }); }
    case 'son7': return Object.assign(m, { bas: gunEkle(b, -6), son: b });
    case 'son30': return Object.assign(m, { bas: gunEkle(b, -29), son: b });
    case 'buay': return Object.assign(m, { bas: ayBasi(b), son: b });
    case 'kecenay': { const s = gunEkle(ayBasi(b), -1); return Object.assign(m, { bas: ayBasi(s), son: s }); }
    case 'gun': { const g = m.gun || b; return Object.assign(m, { gun: g, bas: g, son: g }); }
    case 'ay': {
      const ay = m.ay || b.slice(0, 7);
      const son = ayinSonu(ay);
      return Object.assign(m, { ay, bas: `${ay}-01`, son: son > b ? b : son });
    }
    default: {
      const bas = m.araliqBas || gunEkle(b, -6);
      const son = m.araliqSon || b;
      return Object.assign(m, { araliqBas: bas, araliqSon: son, bas: bas <= son ? bas : son, son: bas <= son ? son : bas });
    }
  }
}

function muddetQur(qab, m, secimler, deyisdi) {
  const ciz = () => {
    muddetHesabla(m);
    let elave = '';
    if (m.nov === 'gun') elave = `<input type="date" data-m="gun" value="${m.gun}" max="${MEN.bugun}"${m.min ? ` min="${m.min}"` : ''} aria-label="Gün">`;
    if (m.nov === 'ay') elave = `<input type="month" data-m="ay" value="${m.ay}" max="${MEN.bugun.slice(0, 7)}" aria-label="Ay">`;
    if (m.nov === 'araliq') {
      elave = `<input type="date" data-m="araliqBas" value="${m.araliqBas}" max="${MEN.bugun}" aria-label="Başlanğıc tarixi">
        <span class="alt-metn">—</span><input type="date" data-m="araliqSon" value="${m.araliqSon}" max="${MEN.bugun}" aria-label="Son tarix">`;
    }
    qab.innerHTML = `<div class="seq" role="group" aria-label="Müddət">${secimler.map((n) => `<button type="button"
      data-muddet="${n}" class="${m.nov === n ? 'aktiv' : ''}" aria-pressed="${m.nov === n}">${MUDDET_ADLARI[n]}</button>`).join('')}</div>${elave}`;
    for (const d of $$('[data-muddet]', qab)) d.addEventListener('click', () => { m.nov = d.dataset.muddet; ciz(); deyisdi(); });
    for (const i of $$('[data-m]', qab)) {
      i.addEventListener('change', () => { if (i.value) { m[i.dataset.m] = i.value; muddetHesabla(m); deyisdi(); } });
    }
  };
  ciz();
}
const muddetMetni = (m) => (m.bas === m.son ? tarixUzun(m.bas) : `${tarixYaz(m.bas)} — ${tarixYaz(m.son)}`);

// ================================================================ günün zaman xətti
/** Binada olduğu (mavi) və kənarda olduğu (zolaqlı) hissələr; iş qrafiki fon kimi */
function xettParcalari(s, indi) {
  if (!s.gelis) return null;
  const bas = sn(s.gelis);
  let son;
  let natamam = false;
  if (s.cixis) son = sn(s.cixis);
  else if (s.binadadir && indi) son = Math.max(bas, sn(indi));
  else { son = sn(s.sonGorunme || s.gelis); natamam = true; }
  const ic = [];
  const kenar = [];
  let t = bas;
  for (const b of s.bosluqlar || []) {
    if (sn(b.cixis) > t) ic.push([t, sn(b.cixis)]);
    kenar.push([sn(b.cixis), sn(b.qayitma), b]);
    t = sn(b.qayitma);
  }
  if (son > t) ic.push([t, son]);
  return { bas, son, ic, kenar, natamam };
}

function gunXetti(s, { kicik = false, indi = null, aBas = 6, aSon = 22 } = {}) {
  const p = xettParcalari(s, indi);
  let A = aBas * 3600;
  let B = aSon * 3600;
  if (p && !kicik) {
    A = Math.min(A, Math.floor(p.bas / 3600) * 3600);
    B = Math.max(B, Math.ceil(p.son / 3600) * 3600);
  }
  const x = (t) => Math.max(0, Math.min(100, ((t - A) / (B - A)) * 100)).toFixed(2);
  const w = (a, b) => Math.max(0.4, ((b - a) / (B - A)) * 100).toFixed(2);
  const q = s.qrafik ?? { baslama: MEN.isBaslama, bitme: MEN.isBitme };      // əməkdaşın həmin günkü qrafiki
  const [pb, ps] = [sn(`${q.baslama}:00`), sn(`${q.bitme}:00`)];
  let ic = `<div class="plan" data-x="${x(pb)}" data-w="${w(pb, ps)}" title="İş qrafiki ${esc(q.baslama)}–${esc(q.bitme)}"></div>`;
  if (p) {
    for (const [a, b] of p.ic) {
      ic += `<div class="ic${p.natamam ? ' natamam' : ''}" data-x="${x(a)}" data-w="${w(a, b)}" title="Binada: ${saatQisa(saatYaz(a))}–${saatQisa(saatYaz(b))} (${muddetSoz(b - a)})"></div>`;
    }
    for (const [a, b, g] of p.kenar) {
      ic += `<div class="kenar" data-x="${x(a)}" data-w="${w(a, b)}" title="Kənarda: ${aralikYaz(g)} (${muddetSoz(g.san)})"></div>`;
    }
  }
  if (indi && !kicik && s.tarix === MEN.bugun) ic += `<div class="indi" data-x="${x(sn(indi))}" title="İndi ${saatQisa(indi)}"></div>`;
  const etiket = p ? `Binada ${saatQisa(s.gelis)}-dan ${s.cixis ? `${saatQisa(s.cixis)}-dək` : ''}, kənarda ${muddetSoz(s.olmamaSan)}` : 'Keçid yoxdur';
  let oxu = '';
  if (!kicik) {
    const addim = (B - A) / 3600 > 14 ? 2 : 1;
    for (let h = A / 3600; h <= B / 3600; h += addim) oxu += `<span data-x="${x(h * 3600)}">${pad(h)}:00</span>`;
    oxu = `<div class="xett-oxu" aria-hidden="true">${oxu}</div>`;
  }
  return `<div class="xett${kicik ? ' kicik' : ''}" role="img" aria-label="${esc(etiket)}">${ic}</div>${oxu}`;
}
const saatYaz = (t) => `${pad(Math.floor(t / 3600))}:${pad(Math.floor((t % 3600) / 60))}:${pad(Math.round(t % 60) % 60)}`;

/** Kənarda olduğu vaxtlar: hər aralıq və müddəti, sonda cəmi */
function kenarHucre(s) {
  if (!s.bosluqlar?.length) return s.gelis ? '<span class="alt-metn">çıxmayıb</span>' : '';
  return `<div class="kenar-metn"><b>${muddetSoz(s.olmamaSan)}</b><span class="alt-metn">${s.bosluqlar.map((b) => `${aralikYaz(b)} · ${muddetSoz(b.san)}`).join('<br>')}</span></div>`;
}

// ================================================================ qrafik (SVG, kitabxanasız; dataviz qaydaları)
let QRAFIK = null;     // {seriya, m} — tema/ölçü dəyişəndə yenidən çəkmək üçün
const SERIYALAR = [['s1', 'Əməkdaş'], ['s2', 'Tələbə'], ['s3', 'Tanınmayan']];
const seriyaNo = (k) => (k === 'emekdas' ? 0 : k === 'telebe' ? 1 : 2);

function yuvarlaqUst(x, y, w, h, r) {
  const rr = Math.min(r, h, w / 2);
  return `M${x},${y + h}V${y + rr}Q${x},${y} ${x + rr},${y}H${x + w - rr}Q${x + w},${y} ${x + w},${y + rr}V${y + h}Z`;
}

function qrafikCiz(qab, seriya, m) {
  QRAFIK = { seriya, m };
  const saatlar = seriya.nov === 'saat';
  const acarlar = saatlar ? Array.from({ length: 24 }, (_, i) => pad(i)) : [];
  if (!saatlar) for (let t = m.bas; t <= m.son; t = gunEkle(t, 1)) acarlar.push(t);
  const veri = new Map(acarlar.map((a) => [a, [0, 0, 0]]));
  for (const s of seriya.setirler) {
    const v = veri.get(s.acar);
    if (v) v[seriyaNo(s.kateqoriya)] += s.n;
  }
  const W = Math.max(320, qab.clientWidth - 28 || 800);
  const H = 240;
  const [sol, alt, ust] = [34, 24, 10];
  const maks = Math.max(1, ...[...veri.values()].map((v) => v[0] + v[1] + v[2]));
  const addim = [1, 2, 5, 10, 20, 25, 50, 100, 200, 250, 500, 1000, 2000, 5000].find((a) => a * 4 >= maks) || Math.ceil(maks / 4);
  const tavan = addim * 4;
  const yer = (W - sol - 6) / acarlar.length;
  const bw = Math.max(3, Math.min(24, yer * 0.62));
  const y = (v) => ust + (H - ust - alt) * (1 - v / tavan);
  let svg = '';
  for (let i = 0; i <= 4; i += 1) {
    const v = addim * i;
    svg += `<line class="${i ? 'xett' : 'baz'}" x1="${sol}" x2="${W - 4}" y1="${y(v)}" y2="${y(v)}" stroke-width="1"/>`
      + `<text x="${sol - 8}" y="${y(v) + 4}" text-anchor="end">${v >= 1000 ? `${v / 1000}K` : v}</text>`;
  }
  const hersi = Math.max(1, Math.ceil(acarlar.length / Math.floor((W - sol) / 44)));
  acarlar.forEach((a, i) => {
    const v = veri.get(a);
    const x0 = sol + i * yer + (yer - bw) / 2;
    let g = `<rect class="hedef" x="${sol + i * yer}" y="${ust}" width="${yer}" height="${H - ust - alt}"/>`;
    let alt0 = 0;
    const ustSeriya = v[2] ? 2 : v[1] ? 1 : 0;
    v.forEach((n, k) => {
      if (!n) return;
      const y1 = y(alt0);
      const y2 = y(alt0 + n);
      const bosluq = alt0 > 0 ? 2 : 0;                 // seqmentlər arası 2px səth boşluğu
      const h = Math.max(1, y1 - y2 - bosluq);
      g += k === ustSeriya
        ? `<path class="${SERIYALAR[k][0]}" d="${yuvarlaqUst(x0, y2, bw, h, 4)}"/>`
        : `<rect class="${SERIYALAR[k][0]}" x="${x0}" y="${y2}" width="${bw}" height="${h}"/>`;
      alt0 += n;
    });
    svg += `<g class="sutun" tabindex="0" data-i="${i}" role="img" aria-label="${esc(saatlar ? `${a}:00` : tarixYaz(a))}: ${v[0] + v[1] + v[2]} keçid">${g}</g>`;
    if (i % hersi === 0) {
      svg += `<text x="${sol + i * yer + yer / 2}" y="${H - 6}" text-anchor="middle">${saatlar ? a : `${a.slice(8)}.${a.slice(5, 7)}`}</text>`;
    }
  });
  qab.innerHTML = `<svg viewBox="0 0 ${W} ${H}" aria-label="Keçidlərin paylanması">${svg}</svg>`;
  const goster = (g, ev) => {
    const a = acarlar[Number(g.dataset.i)];
    const v = veri.get(a);
    const r = g.getBoundingClientRect();
    ipucuGoster(ev?.clientX ?? r.right, ev?.clientY ?? r.top + 20, (k) => {
      k.append(el('div', 'bas', saatlar ? `${a}:00 – ${a}:59` : `${tarixYaz(a)}, ${hefteQisa(a)}`));
      SERIYALAR.forEach(([sinif, ad], i) => {
        const s = el('div', 's');
        const xett = el('i');
        xett.style.background = `var(--${sinif})`;
        s.append(xett, el('b', '', String(v[i])), el('span', '', ad));
        k.append(s);
      });
      const c = el('div', 's');
      c.append(el('i'), el('b', '', String(v[0] + v[1] + v[2])), el('span', '', 'cəmi'));
      k.append(c);
    });
  };
  for (const g of $$('.sutun', qab)) {
    g.addEventListener('pointermove', (ev) => goster(g, ev));
    g.addEventListener('pointerleave', ipucuGizle);
    g.addEventListener('focus', () => goster(g));
    g.addEventListener('blur', ipucuGizle);
  }
  // cədvəl görünüşü (açıq rejimdə aqua 3:1-dən aşağıdır — rəqəmlər rəngsiz də oxunsun)
  const cedvel = $('#u-qrafik-cedvel');
  if (cedvel) {
    cedvel.innerHTML = `<table><thead><tr><th>${saatlar ? 'Saat' : 'Tarix'}</th>${SERIYALAR.map(([, ad]) => `<th class="r">${ad}</th>`).join('')}<th class="r">Cəmi</th></tr></thead>
      <tbody>${acarlar.filter((a) => veri.get(a).some(Boolean)).map((a) => { const v = veri.get(a); return `<tr><td class="t">${saatlar ? `${a}:00` : tarixYaz(a)}</td>${v.map((n) => `<td class="r">${n}</td>`).join('')}<td class="r"><b>${v[0] + v[1] + v[2]}</b></td></tr>`; }).join('')}</tbody></table>`;
  }
}
function qrafikYeniden() {
  const q = $('#u-qrafik');
  if (q && QRAFIK) qrafikCiz(q, QRAFIK.seriya, QRAFIK.m);
}

// ================================================================ yan menyu: kamera sistemi və say
function sistemYaz(siqnal, aktiv, siqnallar = []) {
  const s = $('#sistem');
  if (aktiv !== undefined) $('#nav-say').textContent = aktiv ? reqem(aktiv) : '';
  if (!siqnal) {
    s.innerHTML = '<b><i class="nokte bad"></i>Kamera sistemi</b><span>hələ siqnal gəlməyib</span>';
    s.title = '';
    return;
  }
  // bir neçə kamera serveri: hamısı onlayndırsa yaşıl; biri susubsa qırmızı və hansı olduğu yazılır
  const cox = (siqnal.serverSay ?? 1) > 1;
  const basliq = siqnal.onlayn ? 'Kameralar onlayn'
    : cox && siqnal.onlaynSay ? `${siqnal.onlaynSay}/${siqnal.serverSay} server onlayn` : 'Kameralar oflayn';
  const susan = siqnallar.filter((x) => !x.onlayn).map((x) => x.ip);
  s.innerHTML = `<b><i class="nokte ${siqnal.onlayn ? 'ok' : 'bad'}"></i>${esc(basliq)}</b>
    <span>${esc(siqnal.kameralar?.map((k) => k.ad).join(', ') || '—')} · son siqnal ${esc(siqnal.alindi.slice(11, 16))}${siqnal.novbe ? ` · növbədə ${reqem(siqnal.novbe)}` : ''}${cox && susan.length ? ` · cavab vermir: ${esc(susan.join(', '))}` : ''}</span>`;
  s.title = siqnallar.length
    ? siqnallar.map((x) => `IP ${x.ip} · ${x.onlayn ? 'onlayn' : 'oflayn'} · ${(x.kameralar || []).map((k) => k.ad).join(', ') || '—'}`
      + ` · son siqnal ${String(x.alindi || '').slice(11, 16)} · versiya ${x.versiya || '—'}`).join('\n')
    : `IP ${siqnal.ip} · versiya ${siqnal.versiya || '—'}`;
}

// ================================================================ 1. ÜMUMİ GÖRÜNÜŞ
const U = { m: { nov: 'bugun' }, kamera: '', kat: '', hadiseler: [], kursor: null, tab: 'geciken', cedvel: false };

async function umumiSehife() {
  sehife.innerHTML = `
    <div class="sehife-bas"><div><h1>Ümumi görünüş</h1><p id="u-alt">&nbsp;</p></div>
      <div class="sag"><span class="yenilenib" id="yenilenib"></span>
        <button class="ikon-d" type="button" id="u-yenile" title="Yenilə" aria-label="Yenilə">${IKON.yenile}</button></div></div>
    <div class="filtr-setri" id="u-muddet"></div>
    <div id="u-xeta"></div>
    <div class="cerceve" id="u-cerceve">
      <div class="hero-setka"><section class="kart hero" id="u-hero"></section><div class="gostericiler" id="u-gostericiler"></div></div>
      <div class="esas-setka" id="u-orta">
        <section class="kart">
          <div class="kart-bas"><h2 id="u-qrafik-bas">Keçidlər</h2>
            <div class="sag"><div class="legend">${SERIYALAR.map(([s, ad]) => `<span><i class="acar ${s}"></i>${ad}</span>`).join('')}</div>
              <button class="dugme" type="button" id="u-cedvel-d">Cədvəl</button></div></div>
          <div class="qrafik" id="u-qrafik"></div>
          <div class="cedvel-qab gizli" id="u-qrafik-cedvel"></div>
        </section>
        <section class="kart" id="u-diqqet"></section>
      </div>
      <section class="kart">
        <div class="kart-bas"><h2>Son hadisələr</h2>
          <div class="sag">
            <select id="u-kamera" aria-label="Kamera"><option value="">Bütün kameralar</option></select>
            <select id="u-kat" aria-label="Növ"><option value="">Bütün keçidlər</option><option value="emekdas">Əməkdaşlar</option>
              <option value="telebe">Tələbələr</option><option value="taninmayan">Tanınmayanlar</option></select>
          </div></div>
        <div class="cedvel-qab" id="u-hadiseler"></div>
        <div class="daha gizli" id="u-daha"><button class="dugme" type="button">Daha çox göstər</button></div>
      </section>
    </div>`;
  muddetQur($('#u-muddet'), U.m, ['bugun', 'dunen', 'son7', 'buay', 'araliq'], () => umumiYukle());
  $('#u-yenile').addEventListener('click', () => umumiYukle());
  $('#u-cedvel-d').addEventListener('click', () => {
    U.cedvel = !U.cedvel;
    $('#u-qrafik').classList.toggle('gizli', U.cedvel);
    $('#u-qrafik-cedvel').classList.toggle('gizli', !U.cedvel);
    $('#u-cedvel-d').textContent = U.cedvel ? 'Qrafik' : 'Cədvəl';
  });
  if (U.cedvel) { U.cedvel = false; $('#u-cedvel-d').click(); }
  const kam = $('#u-kamera');
  const kat = $('#u-kat');
  kat.value = U.kat;
  kam.addEventListener('change', () => { U.kamera = kam.value; hadiseYukle(true); });
  kat.addEventListener('change', () => { U.kat = kat.value; hadiseYukle(true); });
  $('#u-daha button').addEventListener('click', () => hadiseYukle(false));
  filtrlerAl().then((f) => {
    kam.insertAdjacentHTML('beforeend', f.kameralar.map((k) => `<option>${esc(k)}</option>`).join(''));
    kam.value = U.kamera;
  }).catch(() => {});
  await umumiYukle();
  taymer = setInterval(() => { if (!document.hidden && U.m.son >= MEN.bugun) umumiYukle(true); }, 15_000);
}

async function umumiYukle(sessiz = false) {
  const m = U.m;
  const cerceve = $('#u-cerceve');
  if (!cerceve) return;
  cerceve.classList.add('gozle');            // yenidən yükləmə: köhnə görüntü solğun qalır, sıçrayış yoxdur
  try {
    const u = await api(`/api/umumi?bas=${m.bas}&son=${m.son}`);
    if (!cerceve.isConnected) return;
    $('#u-xeta').innerHTML = '';
    $('#u-alt').textContent = muddetMetni(m);
    sistemYaz(u.siqnal, u.aktivEmekdas, u.siqnallar);
    heroYaz(u);
    const gost = [
      ['Ümumi keçid', u.say.cemi, 'bütün kameralar', ''],
      ['Əməkdaş keçidi', u.say.emekdas, `${reqem(u.say.emekdasUnikal)} nəfər`, 's1'],
      ['Tələbə keçidi', u.say.telebe, 'adsız sayılır', 's2'],
      ['Tanınmayan', u.say.taninmayan + u.say.diger, 'bazada olmayan və ya aydın görünməyən', 's3'],
    ];
    $('#u-gostericiler').innerHTML = gost.map(([ad, n, alt, s]) => `<div class="kart gosterici">
      <div class="etiket">${s ? `<i class="acar ${s}"></i>` : ''}${ad}</div><div class="reqem">${reqem(n)}</div>
      <div class="alt">${esc(alt)}</div></div>`).join('');
    $('#u-qrafik-bas').textContent = u.seriya.nov === 'saat' ? 'Keçidlər — saatlara görə' : 'Keçidlər — günlərə görə';
    qrafikCiz($('#u-qrafik'), u.seriya, m);
    diqqetYaz(u.bugun);
    await hadiseYukle(true, sessiz);
    yenilenib();
  } catch (e) {
    $('#u-xeta').innerHTML = xetaHtml(e);
  } finally {
    cerceve.classList.remove('gozle');
  }
}

function heroYaz(u) {
  const b = u.bugun;
  const qab = $('#u-hero');
  if (!b) {          // keçmiş müddət: əsas rəqəm — işə gələn əməkdaş
    qab.innerHTML = `<div class="etiket">İşə gələn əməkdaş</div>
      <div class="reqem">${reqem(u.say.emekdasUnikal)}<small>/ ${reqem(u.aktivEmekdas)}</small></div>
      <div class="alt">${esc(muddetMetni(U.m))} ərzində ən azı bir dəfə keçən</div>`;
    return;
  }
  const faiz = u.aktivEmekdas ? Math.round((b.gelen / u.aktivEmekdas) * 100) : 0;
  qab.innerHTML = `<div class="etiket"><i class="nokte ok"></i>Hazırda binada</div>
    <div class="reqem">${reqem(b.binada)}<small>əməkdaş</small></div>
    <div class="olcu"><div class="olcu-bas"><span>Bu gün gəlib: <b>${reqem(b.gelen)}</b> / ${reqem(u.aktivEmekdas)}</span><b>${faiz}%</b></div>
      <div class="zolaq" role="meter" aria-valuemin="0" aria-valuemax="100" aria-valuenow="${faiz}" aria-label="Bu günkü davamiyyət"><i data-w="${Math.min(100, faiz)}"></i></div></div>
    <div class="mini-setir"><span><b>${reqem(b.geciken)}</b>gecikib</span>
      ${b.isGunu ? `<span><b>${reqem(b.siyahi.gelmeyen.length)}</b>hələ gəlməyib</span><span><b>${reqem(b.siyahi.mezuniyyet.length)}</b>məzuniyyət / ezamiyyət</span>` : '<span>bu gün iş günü deyil</span>'}</div>`;
  yerlesdir(qab);
}

function diqqetYaz(b) {
  const qab = $('#u-diqqet');
  $('#u-orta').classList.toggle('yan-yox', !b);
  if (!b) {
    qab.innerHTML = `<div class="kart-bas"><h2>Bu gün</h2></div><div class="bos"><b>Seçilmiş müddət bu günü əhatə etmir</b>
      Gecikən və gəlməyənlər "Bu gün" seçiləndə görünür.</div>`;
    return;
  }
  const tablar = [['geciken', 'Gecikənlər'], ...(b.isGunu ? [['gelmeyen', 'Gəlməyənlər'], ['mezuniyyet', 'Məzuniyyət']] : []), ['binada', 'Binada']];
  if (!tablar.some(([t]) => t === U.tab)) U.tab = 'geciken';
  const siyahi = b.siyahi[U.tab];
  const deyer = (e) => {
    if (U.tab === 'geciken') return `<span class="nisan warn yox">+${muddetSoz(e.gecikmeSan)}</span><small>${saatQisa(e.gelis)}</small>`;
    if (U.tab === 'binada') return `${saatQisa(e.gelis)}-dan<small>${e.olmamaSan ? `kənarda ${muddetSoz(e.olmamaSan)}` : 'çıxmayıb'}</small>`;
    if (U.tab === 'mezuniyyet') return `${mezNisan(e.mezuniyyet)}${e.gelib ? '<small>bu gün gəlib</small>' : ''}`;
    return '<span class="nisan bad yox">gəlməyib</span>';
  };
  qab.innerHTML = `<div class="kart-bas"><h2>Bu gün diqqət</h2><span class="alt-metn">${tarixUzun(MEN.bugun)}</span></div>
    <div class="tablar" role="tablist">${tablar.map(([t, ad]) => `<button type="button" role="tab" data-tab="${t}" aria-selected="${t === U.tab}"
      class="${t === U.tab ? 'aktiv' : ''}">${ad}<span class="n">${b.siyahi[t].length}</span></button>`).join('')}</div>
    ${siyahi.length ? `<ul class="siyahi">${siyahi.map((e) => `<li><a href="${kartUrl(e.id)}">${avatar(e, 'avatar kicik')}
      <span class="ad"><b>${esc(tamAd(e))}</b><small>${esc([e.vezife, e.sobe].filter(Boolean).join(' · '))}</small></span>
      <span class="deyer">${deyer(e)}</span></a></li>`).join('')}</ul>`
    : `<div class="bos">${{ geciken: 'Bu gün gecikən yoxdur.', gelmeyen: 'Hamı gəlib.', mezuniyyet: 'Bu gün məzuniyyətdə və ezamiyyətdə olan yoxdur.', binada: 'Hazırda binada əməkdaş yoxdur.' }[U.tab]}</div>`}`;
  for (const d of $$('[data-tab]', qab)) d.addEventListener('click', () => { U.tab = d.dataset.tab; diqqetYaz(b); });
}

async function hadiseYukle(sifirla, sessiz = false) {
  const m = U.m;
  if (sifirla) U.kursor = null;
  const p = new URLSearchParams({ bas: m.bas, son: m.son, limit: '40' });
  if (U.kamera) p.set('kamera', U.kamera);
  if (U.kat) p.set('kateqoriya', U.kat);
  if (!sifirla && U.kursor) p.set('evvel', U.kursor);
  const qab = $('#u-hadiseler');
  if (!qab) return;
  if (sifirla && !sessiz) qab.innerHTML = '<div class="yuklenir">Yüklənir…</div>';
  try {
    const siyahi = await api(`/api/hadiseler?${p}`);
    U.hadiseler = sifirla ? siyahi : [...U.hadiseler, ...siyahi];
    const son = U.hadiseler.at(-1);
    U.kursor = son ? `${son.tarix}|${son.saat}|${son.no}` : null;
    const coxGun = m.bas !== m.son;
    qab.innerHTML = U.hadiseler.length ? `<table><thead><tr><th>Vaxt</th><th>Şəxs</th><th>İstiqamət</th><th>Kamera</th><th>Şöbə / vəzifə</th></tr></thead>
      <tbody>${U.hadiseler.map((h) => {
        const sexs = h.kateqoriya === 'emekdas' && h.ad
          ? `<a class="adam" href="${kartUrl(h.emekdas_id)}">${avatar({ ...h, id: h.emekdas_id }, 'avatar kicik')}<b>${esc(tamAd(h))}</b></a>`
          : h.kateqoriya === 'taninmayan' && h.uz_var
            ? `<a class="adam" href="#/hadiseler" title="Hadisələr səhifəsində bax"><img class="avatar kicik uz" src="/api/hadise-sekil/${h.no}" alt="" loading="lazy">${KATEQORIYA.taninmayan}${h.adam_no ? ` <span class="g-no">${esc(h.adam_no)}</span>` : ''}</a>`
            : KATEQORIYA[h.kateqoriya] ?? esc(h.kateqoriya);
        return `<tr><td class="t"><b>${esc(h.saat.slice(0, 5))}</b>${coxGun ? `<div class="alt">${tarixYaz(h.tarix)}</div>` : ''}</td>
          <td>${sexs}</td><td>${yon(h.istiqamet)}</td><td><span class="cip">${esc(h.kamera)}</span></td>
          <td>${h.ad ? `${esc(h.sobe)}<div class="alt">${esc(h.vezife)}</div>` : ''}</td></tr>`;
      }).join('')}</tbody></table>`
      : '<div class="bos"><b>Hadisə yoxdur</b>Bu müddətdə və süzgəcdə keçid qeydə alınmayıb.</div>';
    $('#u-daha').classList.toggle('gizli', siyahi.length < 40);
  } catch (e) {
    qab.innerHTML = xetaHtml(e);
  }
}

// ================================================================ 2. ƏMƏKDAŞLAR
// sehife/olcu: siyahı 20-20 göstərilir (1000+ əməkdaş bir cədvəldə həm yavaş açılır, həm axtarmaq çətindir)
const E = { q: '', sobe: '', vezife: '', status: 'hamisi', siyahi: [], sehife: 0, olcu: 20 };
const E_OLCULER = [20, 50, 100];
let FILTR = null;
const filtrlerAl = async () => { if (!FILTR) FILTR = await api('/api/filtrler'); return FILTR; };
const secimler = (siyahi, secili, bos) => `<option value="">${bos}</option>${siyahi.map((v) => `<option${v === secili ? ' selected' : ''}>${esc(v)}</option>`).join('')}`;

const STATUSLAR = [
  ['hamisi', 'Hamısı', () => true],
  ['binada', 'Binadadır', (e) => e.bugun?.binadadir],
  ['cixib', 'Çıxıb', (e) => e.bugun && !e.bugun.binadadir],
  ['gelmeyib', 'Gəlməyib', (e) => !e.bugun && !e.mezuniyyet && isGunu(MEN.bugun)],
  ['mezuniyyet', 'Məzuniyyət / ezamiyyət', (e) => e.mezuniyyet],
  ['gecikib', 'Gecikib', (e) => e.bugun?.gecikmeSan > 0],
];

async function emekdaslarSehife() {
  sehife.innerHTML = `
    <div class="sehife-bas"><div><h1>Əməkdaşlar</h1><p id="e-alt">&nbsp;</p></div>
      <div class="sag"><span class="yenilenib" id="yenilenib"></span><button class="dugme" type="button" id="e-telebe">Tələbə və yoxlanmalı</button>
        <button class="dugme" type="button" id="e-kadr">Kadr siyahısı yüklə</button>
        <button class="dugme esasli" type="button" id="e-elave">${IKON_KADR.elave}Kadr əlavə et</button></div></div>
    <div class="filtr-setri">
      <label class="sahe">${IKON.axtar}<input type="search" id="e-q" placeholder="Ad, soyad, ata adı, şöbə, vəzifə…" value="${esc(E.q)}" aria-label="Axtarış"></label>
      <select id="e-sobe" aria-label="Şöbə"><option value="">Bütün şöbələr</option></select>
      <select id="e-vezife" aria-label="Vəzifə"><option value="">Bütün vəzifələr</option></select>
    </div>
    <div class="filtr-setri" id="e-status"></div>
    <section class="kart"><div class="cedvel-qab cerceve" id="e-siyahi"><div class="yuklenir">Yüklənir…</div></div>
      <div id="e-sehifeleme"></div></section>`;
  $('#e-kadr').addEventListener('click', kadrPencere);
  $('#e-elave').addEventListener('click', () => kadrFormaPencere());
  $('#e-telebe').addEventListener('click', telebelerPencere);
  const q = $('#e-q');
  // süzgəc dəyişəndə birinci səhifədən: köhnə səhifə nömrəsi yeni (qısa) siyahıda boş səhifə göstərməsin
  q.addEventListener('input', debounce(() => { E.q = q.value; E.sehife = 0; emekdaslarYukle(); }));
  q.addEventListener('keydown', (e) => { if (e.key === 'Escape') { q.value = ''; E.q = ''; E.sehife = 0; emekdaslarYukle(); } });
  for (const [id, a] of [['#e-sobe', 'sobe'], ['#e-vezife', 'vezife']]) $(id).addEventListener('change', (e) => { E[a] = e.target.value; E.sehife = 0; emekdaslarYukle(); });
  filtrlerAl().then((f) => {
    $('#e-sobe').innerHTML = secimler(f.sobeler, E.sobe, 'Bütün şöbələr');
    $('#e-vezife').innerHTML = secimler(f.vezifeler, E.vezife, 'Bütün vəzifələr');
  }).catch(() => {});
  telebeSayiYaz();
  await emekdaslarYukle();
  if (!matchMedia('(max-width: 900px)').matches) q.focus();
}

async function emekdaslarYukle() {
  const p = new URLSearchParams();
  for (const k of ['q', 'sobe', 'vezife']) if (E[k]) p.set(k, E[k]);
  const qab = $('#e-siyahi');
  qab.classList.add('gozle');
  try {
    E.siyahi = await api(`/api/emekdaslar?${p}`);
    if (!qab.isConnected) return;
    emekdaslarCiz();
    yenilenib();
  } catch (e) {
    qab.innerHTML = xetaHtml(e);
  } finally {
    qab.classList.remove('gozle');
  }
}

function buGunHucre(e) {
  const b = e.bugun;
  if (e.mezuniyyet) return `${mezNisan(e.mezuniyyet)}${b ? ` <span class="alt-metn">gəlib: ${saatQisa(b.gelis)}</span>` : ''}`;
  if (!b) return isGunu(MEN.bugun) ? '<span class="nisan bad">Gəlməyib</span>' : '<span class="alt-metn">istirahət günü</span>';
  const gec = b.gecikmeSan > 0 ? ` <span class="nisan warn yox">+${muddetSoz(b.gecikmeSan)}</span>` : '';
  if (b.binadadir) return `<span class="nisan ok">Binadadır</span> <span class="alt-metn">${saatQisa(b.gelis)}-dan</span>${gec}`;
  return `<span class="nisan boz">Çıxıb</span> <span class="alt-metn">${saatQisa(b.gelis)}–${saatQisa(b.cixis)}</span>${gec}`;
}

function emekdaslarCiz() {
  const sayi = Object.fromEntries(STATUSLAR.map(([k, , f]) => [k, E.siyahi.filter(f).length]));
  $('#e-status').innerHTML = `<div class="seq" role="group" aria-label="Bu günkü vəziyyət">${STATUSLAR
    .filter(([k]) => !['gelmeyib', 'mezuniyyet'].includes(k) || isGunu(MEN.bugun))
    .map(([k, ad]) => `<button type="button" data-st="${k}" class="${E.status === k ? 'aktiv' : ''}" aria-pressed="${E.status === k}">${ad}<span class="n">${sayi[k]}</span></button>`).join('')}</div>`;
  for (const d of $$('[data-st]')) d.addEventListener('click', () => { E.status = d.dataset.st; E.sehife = 0; emekdaslarCiz(); });
  const f = STATUSLAR.find(([k]) => k === E.status)[2];
  const siyahi = E.siyahi.filter(f);
  // vəziyyət sayları bütün siyahıdan, cədvəldə isə yalnız cari səhifə
  E.sehife = Math.min(E.sehife, Math.max(0, Math.ceil(siyahi.length / E.olcu) - 1));
  const gorunen = siyahi.slice(E.sehife * E.olcu, (E.sehife + 1) * E.olcu);
  $('#e-alt').textContent = `${reqem(E.siyahi.length)} əməkdaş${E.q || E.sobe || E.vezife ? ' (süzülmüş)' : ''} · bu gün binada ${reqem(sayi.binada)}`;
  const qab = $('#e-siyahi');
  qab.innerHTML = siyahi.length ? `<table><thead><tr><th>Əməkdaş</th><th>Şöbə</th><th>Vəzifə</th><th>Qrafik</th><th>Bu gün</th></tr></thead>
    <tbody>${gorunen.map((e) => `<tr class="klik" data-id="${esc(e.id)}" tabindex="0">
      <td><div class="adam">${avatar(e)}<div><b>${esc(tamAd(e))}</b>${e.menbe === 'el' ? ' <span class="nisan info yox mini">Paneldən</span>' : ''}<span class="alt">${esc(e.ata ? `ata adı: ${e.ata}` : '')}</span></div></div></td>
      <td>${esc(e.sobe)}</td><td>${esc(e.vezife)}</td><td><span title="${esc(e.qrafik?.ad ?? '')}">${esc(qrafikMetni(e.qrafik))}</span></td><td>${buGunHucre(e)}</td></tr>`).join('')}</tbody></table>`
    : `<div class="bos">${E.q ? `<b>"${esc(E.q)}" üzrə əməkdaş tapılmadı</b>Yazılışı yoxlayın: "Eli" = "Əli", "huseyn" = "Hüseyn".`
      : E.siyahi.length ? '<b>Bu vəziyyətdə əməkdaş yoxdur</b>' : '<b>Əməkdaş yoxdur</b>Kamera sistemi əməkdaş siyahısını göndərəndən sonra burada görünəcək.'}</div>`;
  sehifelemeQur($('#e-sehifeleme'), siyahi.length, E, () => {
    emekdaslarCiz();
    qab.closest('.kart').scrollIntoView({ block: 'start', behavior: 'smooth' });
  }, E_OLCULER);
  for (const tr of $$('tr[data-id]', qab)) {
    const ac = () => { location.hash = kartUrl(tr.dataset.id); };
    tr.addEventListener('click', ac);
    tr.addEventListener('keydown', (e) => { if (e.key === 'Enter') ac(); });
  }
}

// ---------------------------------------------------------------- əməkdaş kartı
const T = { m: { nov: 'son7' } };

function gunCedveli(setirler, { xett = true } = {}) {
  if (!setirler.length) return '<div class="bos"><b>Qeyd yoxdur</b>Bu müddətdə keçid qeydə alınmayıb.</div>';
  return `<table><thead><tr><th>Tarix</th><th class="r">Gəliş</th><th class="r">Çıxış</th>${xett ? '<th>Günün xətti</th>' : ''}
    <th class="r">İşdə olma</th><th>Kənarda olma</th><th>Qeyd</th></tr></thead>
    <tbody>${setirler.map((s) => {
    const tarix = `<td class="t"><b>${tarixYaz(s.tarix)}</b> <span class="alt">${hefteQisa(s.tarix)}${s.qrafik ? ` · ${esc(qrafikMetni(s.qrafik))}` : ''}</span></td>`;
    if (s.veziyyet === 'gelmeyib') return `<tr>${tarix}<td colspan="${xett ? 6 : 5}"><span class="nisan bad">Gəlməyib</span></td></tr>`;
    if (s.veziyyet === 'mezuniyyet') return `<tr>${tarix}<td colspan="${xett ? 6 : 5}">${mezNisan(s.mezuniyyet)}</td></tr>`;
    if (s.veziyyet === 'istirahet') return `<tr>${tarix}<td colspan="${xett ? 6 : 5}"><span class="nisan boz">İstirahət günü</span></td></tr>`;
    const gec = s.gecikmeSan > 0 ? `<div><span class="nisan warn yox">+${muddetSoz(s.gecikmeSan)}</span></div>` : '';
    const cix = s.cixis ? saatQisa(s.cixis) : s.binadadir ? '<span class="nisan ok">binada</span>' : '<span class="alt-metn">—</span>';
    const qeyd = [s.mezuniyyet ? `${s.mezuniyyet.ad} günü gəlib` : '', ...s.qeydler, s.erkenCixisSan > 0 && s.cixis ? `${muddetSoz(s.erkenCixisSan)} erkən çıxıb` : ''].filter(Boolean);
    return `<tr>${tarix}<td class="r">${saatQisa(s.gelis)}${gec}</td><td class="r">${cix}</td>
      ${xett ? `<td>${gunXetti(s, { kicik: true, indi: s.tarix === MEN.bugun ? indiSaat() : null })}</td>` : ''}
      <td class="r"><b>${muddetSoz(s.isdeSan)}</b></td><td>${kenarHucre(s)}</td>
      <td class="genis"><span class="alt-metn">${qeyd.map(esc).join('; ')}</span></td></tr>`;
  }).join('')}</tbody></table>`;
}

function xulaseSetri(x) {
  return `<div class="gosterici-setri">
    ${[['Gəldiyi gün', reqem(x.gelenGun)], ['Gəlmədiyi iş günü', reqem(x.gelmeyenGun)],
    ['Məzuniyyət', `${reqem(x.mezuniyyetGun)} iş günü`], ['Ezamiyyət', `${reqem(x.ezamiyyetGun)} iş günü`], ['Cəmi işdə', muddetSoz(x.isdeSan)],
    ['Cəmi kənarda', muddetSoz(x.olmamaSan)], ['Gecikmə', x.gecikmeSayi ? `${x.gecikmeSayi} dəfə` : 'yoxdur'], ['Orta gəliş', x.ortaGelis ?? '—']]
    .map(([a, d]) => `<div class="gosterici"><div class="etiket">${a}</div><div class="reqem">${d}</div></div>`).join('')}</div>`;
}

async function emekdasSehife(id) {
  sehife.innerHTML = '<div class="yuklenir">Yüklənir…</div>';
  let e;
  try {
    e = await api(`/api/emekdaslar/${encodeURIComponent(id)}`);
  } catch (x) {
    sehife.innerHTML = `<a class="geri" href="#/emekdaslar">${IKON.geri}Əməkdaşlar</a>${xetaHtml(x)}`;
    return;
  }
  const b = e.bugun;
  const indi = indiSaat();
  const status = b.binadadir ? '<span class="nisan ok">Hazırda binadadır</span>'
    : b.gelis ? `<span class="nisan boz">Çıxıb ${saatQisa(b.cixis || b.sonGorunme)}</span>`
      : b.mezuniyyet ? '' : b.veziyyet === 'istirahet' ? '<span class="nisan boz">İstirahət günü</span>' : '<span class="nisan bad">Bu gün gəlməyib</span>';
  sehife.innerHTML = `
    <a class="geri" href="#/emekdaslar">${IKON.geri}Əməkdaşlar</a>
    <section class="kart">
      <div class="profil">
        ${e.sekil_var ? `<img class="foto" src="${sekilUrl(e.id)}" alt="${esc(tamAd(e))}">` : `<div class="foto" aria-hidden="true">${esc(basHerf(e))}</div>`}
        <div><h2>${esc(tamAd(e))}</h2>
          <div class="vezife">${esc([e.vezife, e.sobe].filter(Boolean).join(' · '))}${e.ata ? ` · ata adı: ${esc(e.ata)}` : ''}</div>
          <div class="nisanlar">${status}${b.mezuniyyet ? mezNisan(b.mezuniyyet) : ''}${b.gecikmeSan > 0 ? `<span class="nisan warn">${muddetSoz(b.gecikmeSan)} gecikib</span>` : ''}
            ${e.aktiv ? '' : `<span class="nisan boz">${e.silinib ? 'silinib' : 'kamera bazasında deyil'}</span>`}
            ${e.menbe === 'el' ? '<span class="nisan info yox">Paneldən əlavə olunub</span>' : e.hr_duzelib ? '<span class="nisan info yox">HR düzəlişi</span>' : ''}</div>
          ${e.silinib ? '' : `<div class="profil-dugmeler">
            <button class="dugme" type="button" id="k-redakte">${IKON_KADR.redakte}Redaktə et</button>
            <button class="dugme" type="button" id="k-sekil">${IKON_KADR.qr}Şəkil linki</button>
            <button class="dugme" type="button" id="k-telebe">Tələbədir</button>
            <button class="dugme tehlukeli-x" type="button" id="k-sil">${IKON_KADR.sil}Sil</button></div>`}</div>
      </div>
      <div class="bugun-setri">
        <div><div class="etiket">Bu gün gəliş</div><div class="deyer">${saatQisa(b.gelis)}</div></div>
        <div><div class="etiket">Çıxış</div><div class="deyer">${b.cixis ? saatQisa(b.cixis) : b.binadadir ? '<small>hələ binadadır</small>' : '—'}</div></div>
        <div><div class="etiket">İşdə olma</div><div class="deyer">${muddetSoz(b.isdeSan)}</div></div>
        <div><div class="etiket">Kənarda olma</div><div class="deyer">${b.gelis ? muddetSoz(b.olmamaSan) : '—'}
          ${b.bosluqlar.length ? `<small>${b.bosluqlar.length} dəfə</small>` : ''}</div></div>
        <div><div class="etiket">İş qrafiki</div><div class="deyer">${esc(qrafikMetni(b.qrafik))}</div></div>
      </div>
    </section>
    <br>
    <div class="yan-yana">
      <section class="kart">
        <div class="kart-bas"><h2>Günün zaman xətti</h2><span class="alt-metn">${tarixUzun(MEN.bugun)}</span></div>
        <div class="xett-qab">${gunXetti({ ...b, tarix: MEN.bugun }, { indi, aBas: 7, aSon: 20 })}</div>
        <div class="xett-legend"><span><i class="l-ic"></i>Binada</span><span><i class="l-kenar"></i>Kənarda</span><span><i class="l-plan"></i>İş qrafiki</span></div>
        ${b.qeydler.length ? `<div class="qeyd-qutu">${b.qeydler.map(esc).join('; ')}</div>` : ''}
      </section>
      <section class="kart">
        <div class="kart-bas"><h2>Kənarda olduğu vaxt</h2><span class="alt-metn">gün ərzində çıxıb-qayıtma</span></div>
        ${b.bosluqlar.length ? `<ul class="kenar-siyahi">${b.bosluqlar.map((x) => `<li><span class="saatlar">${saatQisa(x.cixis)}</span>
          <span class="ox">→</span><span class="saatlar">${saatQisa(x.qayitma)}</span><span class="nisan warn yox muddet">${muddetSoz(x.san)}</span></li>`).join('')}</ul>
          <div class="cem"><span>Cəmi kənarda</span><span>${muddetSoz(b.olmamaSan)}</span></div>`
    : `<div class="bos">${b.gelis ? '<b>Gün ərzində binadan çıxmayıb</b>' : 'Bu gün keçid yoxdur.'}</div>`}
      </section>
    </div>
    <section class="kart">
      <div class="kart-bas"><h2>İş qrafiki</h2></div>
      <div class="kart-ici" id="q-blok"><div class="yuklenir">Yüklənir…</div></div>
    </section>
    <br>
    <section class="kart">
      <div class="kart-bas"><h2>Məzuniyyət və ezamiyyət</h2>${e.aktiv ? `<button class="dugme" type="button" id="k-mez">${IKON_KADR.elave}Məzuniyyət yarat</button>` : ''}</div>
      <div class="cedvel-qab" id="m-blok"><div class="yuklenir">Yüklənir…</div></div>
    </section>
    <br>
    <section class="kart">
      <div class="kart-bas"><h2>Bu günün keçidləri</h2><span class="alt-metn">${b.hadiseler.length} keçid</span></div>
      ${b.hadiseler.length ? `<ul class="kecidler">${b.hadiseler.map((h) => `<li><span class="saat">${esc(h.saat)}</span>${yon(h.istiqamet)}<span class="cip">${esc(h.kamera)}</span></li>`).join('')}</ul>`
    : '<div class="bos">Bu gün keçid yoxdur.</div>'}
    </section>
    <br>
    <section class="kart">
      <div class="kart-bas"><h2>Tarixçə</h2>
        <div class="sag"><div class="sag" id="t-muddet"></div>
          <button class="dugme excel" type="button" id="t-excel">${IKON.excel}Excel</button></div></div>
      <div class="kart-ici" id="t-xulase"></div>
      <div class="cedvel-qab cerceve" id="t-cedvel"></div>
    </section>`;
  yerlesdir(sehife);
  const yukle = async () => {
    const m = T.m;
    const qab = $('#t-cedvel');
    qab.classList.add('gozle');
    try {
      const t = await api(`/api/emekdaslar/${encodeURIComponent(id)}/tarixce?bas=${m.bas}&son=${m.son}`);
      $('#t-xulase').innerHTML = `<div class="alt-metn">${muddetMetni(m)}</div><br>${xulaseSetri(t.xulase)}`;
      qab.innerHTML = gunCedveli(t.setirler);
      yerlesdir(qab);
    } catch (x) {
      qab.innerHTML = xetaHtml(x);
    } finally {
      qab.classList.remove('gozle');
    }
  };
  $('#k-redakte')?.addEventListener('click', () => kadrFormaPencere(e));
  $('#k-sekil')?.addEventListener('click', () => sekilLinkPencere(e.id, tamAd(e)));
  $('#k-sil')?.addEventListener('click', () => kadrSilPencere(e));
  $('#k-telebe')?.addEventListener('click', () => telebedirPencere(e));
  $('#k-mez')?.addEventListener('click', () => mezuniyyetPencere({ emekdas: e, sonra: () => emekdasSehife(id) }));
  mezuniyyetBlokuYukle(e);
  qrafikBlokuYukle(id);
  muddetQur($('#t-muddet'), T.m, ['son7', 'buay', 'kecenay', 'araliq'], yukle);
  $('#t-excel').addEventListener('click', (ev) => excelEndir(new URLSearchParams({ bas: T.m.bas, son: T.m.son, emekdas: id }), ev.currentTarget));
  await yukle();
}

// ================================================================ 3. HESABAT
const H = { m: { nov: 'ay' }, q: '', sobe: '', vezife: '', kecidMin: '', kecidMax: '', sira: 'soyad', artan: true, xulase: [], sehife: 0, olcu: 50 };

function hesabatParam(emekdas) {
  const p = new URLSearchParams({ bas: H.m.bas, son: H.m.son });
  for (const k of ['q', 'sobe', 'vezife']) if (H[k]) p.set(k, H[k]);
  // keçid sayı süzgəci yalnız siyahıya aiddir: seçilmiş əməkdaşın günləri (yan pəncərə) onsuz da onundur
  if (!emekdas) for (const k of ['kecidMin', 'kecidMax']) if (H[k] !== '') p.set(k, H[k]);
  if (emekdas) p.set('emekdas', emekdas);
  return p;
}
const kecidSuzgeci = (prefiks, v) => `<span class="kecid-suzgec" role="group" aria-label="Keçid sayı">Keçid sayı
  <input type="number" min="0" step="1" id="${prefiks}-min" placeholder="ən az" value="${esc(v.kecidMin)}" aria-label="Keçid sayı, ən az">
  <span class="alt-metn">—</span>
  <input type="number" min="0" step="1" id="${prefiks}-max" placeholder="ən çox" value="${esc(v.kecidMax)}" aria-label="Keçid sayı, ən çox"></span>`;
function kecidSuzgeciQosul(prefiks, v, deyisdi) {
  for (const [s, a] of [['min', 'kecidMin'], ['max', 'kecidMax']]) {
    $(`#${prefiks}-${s}`).addEventListener('input', debounce((e) => {
      const d = e.target.value.trim();
      if (d !== '' && !/^\d+$/.test(d)) return;          // yazılarkən yarımçıq dəyər göndərilmir
      v[a] = d;
      deyisdi();
    }, 400));
  }
}
const davamiyyet = (x) => { const c = x.gelenGun + x.gelmeyenGun; return c ? Math.round((x.gelenGun / c) * 100) : null; };

async function hesabatSehife() {
  sehife.innerHTML = `
    <div class="sehife-bas"><div><h1>Hesabat</h1><p>Gəliş, çıxış, işdə və kənarda olma — seçilmiş müddət və süzgəc üzrə.</p></div>
      <div class="sag"><button class="dugme excel" type="button" id="h-excel">${IKON.excel}Excel-ə çıxar</button></div></div>
    <div class="filtr-setri" id="h-muddet"></div>
    <div class="filtr-setri">
      <label class="sahe">${IKON.axtar}<input type="search" id="h-q" placeholder="Əməkdaş axtar…" value="${esc(H.q)}" aria-label="Axtarış"></label>
      <select id="h-sobe" aria-label="Şöbə"><option value="">Bütün şöbələr</option></select>
      <select id="h-vezife" aria-label="Vəzifə"><option value="">Bütün vəzifələr</option></select>
      ${kecidSuzgeci('h', H)}
    </div>
    <div id="h-xulase"></div>
    <section class="kart"><div class="kart-bas"><h2 id="h-bas">Əməkdaşlar üzrə</h2><span class="alt-metn" id="h-izah"></span></div>
      <div class="cedvel-qab cerceve" id="h-cedvel"></div><div id="h-sehifeleme"></div></section>`;
  muddetQur($('#h-muddet'), H.m, ['gun', 'ay', 'son7', 'araliq'], hesabatYukle);
  const q = $('#h-q');
  q.addEventListener('input', debounce(() => { H.q = q.value; hesabatYukle(); }));
  for (const [id, a] of [['#h-sobe', 'sobe'], ['#h-vezife', 'vezife']]) $(id).addEventListener('change', (e) => { H[a] = e.target.value; hesabatYukle(); });
  kecidSuzgeciQosul('h', H, hesabatYukle);
  $('#h-excel').addEventListener('click', (e) => excelEndir(hesabatParam(), e.currentTarget));
  filtrlerAl().then((f) => {
    $('#h-sobe').innerHTML = secimler(f.sobeler, H.sobe, 'Bütün şöbələr');
    $('#h-vezife').innerHTML = secimler(f.vezifeler, H.vezife, 'Bütün vəzifələr');
  }).catch(() => {});
  await hesabatYukle();
}

async function hesabatYukle() {
  const qab = $('#h-cedvel');
  if (!qab) return;
  const hedd = H.kecidMin !== '' && H.kecidMax !== '' ? `${H.kecidMin}–${H.kecidMax}` : H.kecidMin !== '' ? `≥ ${H.kecidMin}` : H.kecidMax !== '' ? `≤ ${H.kecidMax}` : '';
  const f = [H.sobe, H.vezife, H.q && `"${H.q}"`, hedd && `keçid ${hedd}`].filter(Boolean);
  $('#h-izah').textContent = `${muddetMetni(H.m)} · Excel: ${f.length ? f.join(', ') : 'bütün aktiv əməkdaşlar'}`;
  qab.classList.add('gozle');
  try {
    const h = await api(`/api/hesabat?${hesabatParam()}`);
    if (!qab.isConnected) return;
    H.xulase = h.xulase;
    const n = h.xulase.length;
    const faizler = h.xulase.map(davamiyyet).filter((x) => x !== null);
    const cem = (k) => h.xulase.reduce((a, x) => a + (x[k] || 0), 0);
    $('#h-xulase').innerHTML = `<div class="gosterici-setri">${[
      ['Əməkdaş', reqem(n)],
      ['Orta davamiyyət', faizler.length ? `${Math.round(faizler.reduce((a, b) => a + b, 0) / faizler.length)}%` : '—'],
      ['Gəlmədiyi iş günü (cəmi)', reqem(cem('gelmeyenGun'))],
      ['Məzuniyyət / ezamiyyət (iş günü)', `${reqem(cem('mezuniyyetGun'))} / ${reqem(cem('ezamiyyetGun'))}`],
      ['Gecikmə (cəmi)', `${reqem(cem('gecikmeSayi'))} dəfə`],
      ['Kənarda olma (cəmi)', muddetSoz(cem('olmamaSan'))],
      ['Keçid (cəmi)', `${reqem(cem('kecidSay'))}<span class="alt-metn"> · giriş ${reqem(cem('girisSay'))}, çıxış ${reqem(cem('cixisSay'))}</span>`],
    ].map(([a, d]) => `<div class="gosterici kart"><div class="etiket">${a}</div><div class="reqem">${d}</div></div>`).join('')}</div><br>`;
    $('#h-bas').textContent = `Əməkdaşlar üzrə — ${reqem(n)}`;
    H.sehife = 0;                           // süzgəc və ya tarix dəyişdi — birinci səhifədən
    hesabatCedvel();
  } catch (e) {
    qab.innerHTML = xetaHtml(e);
  } finally {
    qab.classList.remove('gozle');
  }
}

const SUTUNLAR = [
  ['soyad', 'Əməkdaş', (x) => `${x.soyad} ${x.ad}`],
  ['sobe', 'Şöbə / vəzifə', (x) => x.sobe],
  ['davamiyyet', 'Davamiyyət', davamiyyet],
  ['isdeSan', 'Cəmi işdə', (x) => x.isdeSan],
  ['olmamaSan', 'Kənarda', (x) => x.olmamaSan],
  ['gecikmeSayi', 'Gecikmə', (x) => x.gecikmeSayi],
  ['ortaGelis', 'Orta gəliş', (x) => x.ortaGelis ?? '99'],
  ['kecidSay', 'Keçid', (x) => x.kecidSay],
];
const AZALAN = ['isdeSan', 'olmamaSan', 'gecikmeSayi', 'kecidSay'];      // ilk klikdə çoxdan aza
const AZ = new Intl.Collator('az', { sensitivity: 'base', numeric: true });

// Səhifələmə: "1–50 / 1 027", ‹ 1 … 4 5 6 … 21 ›, səhifədə neçə sətir. v: { sehife (0-dan), olcu }
const OLCULER = [25, 50, 100, 200];

function sehifeNomreleri(cari, cem) {
  const s = new Set([0, cem - 1, cari - 1, cari, cari + 1]);
  if (cari < 4) for (let i = 0; i < 5; i += 1) s.add(i);              // başda və sonda "…" bir səhifəni gizlətməsin
  if (cari > cem - 5) for (let i = cem - 5; i < cem; i += 1) s.add(i);
  const n = [...s].filter((i) => i >= 0 && i < cem).sort((a, b) => a - b);
  const r = [];
  n.forEach((i, j) => {
    if (j && i - n[j - 1] > 1) r.push(i - n[j - 1] === 2 ? i - 1 : '…');
    r.push(i);
  });
  return r;
}

// olculer: seçim siyahısı (Hesabat 25-dən, Əməkdaşlar 20-dən başlayır); ən kiçikdən az sətir varsa, səhifələmə görünmür
function sehifelemeQur(qab, say, v, deyisdi, olculer = OLCULER) {
  if (!qab) return;
  if (say <= olculer[0]) { qab.innerHTML = ''; return; }
  const cem = Math.ceil(say / v.olcu);
  const bas = v.sehife * v.olcu;
  qab.innerHTML = `<div class="sehifeleme">
    <span class="alt-metn">${reqem(bas + 1)}–${reqem(Math.min(say, bas + v.olcu))} / ${reqem(say)}</span>
    <nav aria-label="Səhifələr">
      <button type="button" data-s="${v.sehife - 1}"${v.sehife === 0 ? ' disabled' : ''} aria-label="Əvvəlki səhifə">‹</button>
      ${sehifeNomreleri(v.sehife, cem).map((i) => (i === '…' ? '<span class="ucnokte">…</span>'
    : `<button type="button" data-s="${i}"${i === v.sehife ? ' aria-current="page"' : ''} aria-label="Səhifə ${i + 1}">${i + 1}</button>`)).join('')}
      <button type="button" data-s="${v.sehife + 1}"${v.sehife >= cem - 1 ? ' disabled' : ''} aria-label="Növbəti səhifə">›</button>
    </nav>
    <label class="olcu-sec">Səhifədə <select aria-label="Səhifədə neçə sətir">${olculer.map((o) => `<option${o === v.olcu ? ' selected' : ''}>${o}</option>`).join('')}</select></label>
  </div>`;
  for (const b of $$('button[data-s]', qab)) b.addEventListener('click', () => { v.sehife = Number(b.dataset.s); deyisdi(); });
  $('select', qab).addEventListener('change', (e) => {
    v.olcu = Number(e.target.value);
    v.sehife = Math.floor(bas / v.olcu);      // baxdığı sətir yeni səhifədə də görünsün
    deyisdi();
  });
}

function hesabatCedvel() {
  const qab = $('#h-cedvel');
  const [, , acar] = SUTUNLAR.find(([k]) => k === H.sira);
  const siyahi = [...H.xulase].sort((a, b) => {
    const [x, y] = [acar(a), acar(b)];
    const f = typeof x === 'number' || typeof y === 'number' ? (x ?? -1) - (y ?? -1) : AZ.compare(String(x), String(y));
    return H.artan ? f : -f;
  });
  // 1000+ əməkdaş bir cədvəldə həm yavaş, həm oxunmaz: sıralama bütün siyahıya, göstərmə səhifə-səhifə
  H.sehife = Math.min(H.sehife, Math.max(0, Math.ceil(siyahi.length / H.olcu) - 1));
  const gorunen = siyahi.slice(H.sehife * H.olcu, (H.sehife + 1) * H.olcu);
  qab.innerHTML = siyahi.length ? `<table class="cedvel-sixi"><thead><tr>${SUTUNLAR.map(([k, ad], i) => `<th class="siralanan${H.sira === k ? ' siralanib' : ''}${i > 1 ? ' r' : ''}"
      data-sira="${k}" tabindex="0" aria-sort="${H.sira === k ? (H.artan ? 'ascending' : 'descending') : 'none'}">${ad}<span class="ox">${H.sira === k && !H.artan ? '↓' : '↑'}</span></th>`).join('')}</tr></thead>
    <tbody>${gorunen.map((x) => {
    const d = davamiyyet(x);
    return `<tr class="klik" data-id="${esc(x.id)}" tabindex="0">
      <td class="metn"><b>${esc(`${x.soyad} ${x.ad}`)}</b><span class="alt">${esc(x.ata)}</span></td>
      <td class="metn">${esc(x.sobe)}<span class="alt">${esc(x.vezife)}</span></td>
      <td class="r">${d === null ? '—' : `<div class="olcu"><div class="olcu-bas"><span>${x.gelenGun} gün</span><b>${d}%</b></div>
        <div class="zolaq"><i data-w="${d}"></i></div>
        ${x.gelmeyenGun ? `<span class="nisan bad yox">${x.gelmeyenGun} gün gəlməyib</span>` : ''}</div>`}
        ${x.mezuniyyetGun || x.ezamiyyetGun ? `<div class="alt">${[x.mezuniyyetGun && `məzuniyyət ${x.mezuniyyetGun}`, x.ezamiyyetGun && `ezamiyyət ${x.ezamiyyetGun}`].filter(Boolean).join(' · ')} gün</div>` : ''}</td>
      <td class="r"><b>${muddetSoz(x.isdeSan)}</b></td>
      <td class="r">${muddetSoz(x.olmamaSan)}</td>
      <td class="r">${x.gecikmeSayi ? `${x.gecikmeSayi} dəfə<div class="alt">${muddetSoz(x.gecikmeSan)}</div>` : '<span class="alt-metn">—</span>'}</td>
      <td class="r">${x.ortaGelis ?? '—'}</td>
      <td class="r" title="giriş ${reqem(x.girisSay)}, çıxış ${reqem(x.cixisSay)}"><b>${reqem(x.kecidSay)}</b><div class="alt">${reqem(x.girisSay)} / ${reqem(x.cixisSay)}</div></td></tr>`;
  }).join('')}</tbody></table>`
    : '<div class="bos"><b>Süzgəcə uyğun əməkdaş yoxdur</b></div>';
  yerlesdir(qab);
  sehifelemeQur($('#h-sehifeleme'), siyahi.length, H, () => {
    hesabatCedvel();
    qab.closest('.kart').scrollIntoView({ block: 'start', behavior: 'smooth' });
  });
  for (const th of $$('th[data-sira]', qab)) {
    const sira = () => {
      if (H.sira === th.dataset.sira) H.artan = !H.artan;
      else { H.sira = th.dataset.sira; H.artan = !AZALAN.includes(H.sira); }
      H.sehife = 0;
      hesabatCedvel();
    };
    th.addEventListener('click', sira);
    th.addEventListener('keydown', (e) => { if (e.key === 'Enter') sira(); });
  }
  for (const tr of $$('tr[data-id]', qab)) {
    const ac = () => cekmeceAc(tr.dataset.id);
    tr.addEventListener('click', ac);
    tr.addEventListener('keydown', (e) => { if (e.key === 'Enter') ac(); });
  }
}

// ================================================================ ƏN ÇOX KEÇİD: əməkdaşlar keçid sayına görə (27.11)
// Yalnız əməkdaşlar (tələbə və tanınmayanlar HR-a adsız gəlir). Sayma serverdə bir sorğu ilədir — 1 illik aralıq da tezdir.
// səhifələmə Hesabat kimi (sehifelemeQur): siyahının hamısı bir dəfə gəlir (~1 000 əməkdaş), səhifələr brauzerdə
const KC = { m: { nov: 'son7' }, q: '', sobe: '', vezife: '', kecidMin: '', kecidMax: '', siralama: 'kecid',
  siyahi: [], acar: 'kecidSay', en: 1, sehife: 0, olcu: 25 };
const KC_SIRALAMA = { kecid: 'Cəmi keçid', giris: 'Giriş', cixis: 'Çıxış' };

function kecidParam() {
  const p = new URLSearchParams({ bas: KC.m.bas, son: KC.m.son, siralama: KC.siralama, limit: '0' });
  for (const k of ['q', 'sobe', 'vezife', 'kecidMin', 'kecidMax']) if (KC[k] !== '') p.set(k, KC[k]);
  return p;
}

async function kecidlerSehife() {
  sehife.innerHTML = `
    <div class="sehife-bas"><div><h1>Ən çox keçid</h1><p>Əməkdaşlar giriş-çıxış sayına görə — kim binaya ən çox girib-çıxıb.</p></div></div>
    <div class="filtr-setri" id="k-muddet"></div>
    <div class="filtr-setri">
      <label class="sahe">${IKON.axtar}<input type="search" id="k-q" placeholder="Əməkdaş axtar…" value="${esc(KC.q)}" aria-label="Axtarış"></label>
      <select id="k-sobe" aria-label="Şöbə"><option value="">Bütün şöbələr</option></select>
      <select id="k-vezife" aria-label="Vəzifə"><option value="">Bütün vəzifələr</option></select>
      ${kecidSuzgeci('k', KC)}
    </div>
    <div class="filtr-setri">
      <div class="seq" role="group" aria-label="Sıralama">${Object.entries(KC_SIRALAMA).map(([a, ad]) => `<button type="button"
        data-kc-sira="${a}" class="${KC.siralama === a ? 'aktiv' : ''}" aria-pressed="${KC.siralama === a}">${ad}</button>`).join('')}</div>
    </div>
    <section class="kart"><div class="kart-bas"><h2 id="k-bas">Əməkdaşlar</h2><span class="alt-metn" id="k-izah"></span></div>
      <div class="cedvel-qab cerceve" id="k-cedvel"></div><div id="k-sehifeleme"></div></section>`;
  muddetQur($('#k-muddet'), KC.m, ['gun', 'ay', 'son7', 'araliq'], kecidlerYukle);
  const q = $('#k-q');
  q.addEventListener('input', debounce(() => { KC.q = q.value; kecidlerYukle(); }));
  for (const [id, a] of [['#k-sobe', 'sobe'], ['#k-vezife', 'vezife']]) $(id).addEventListener('change', (e) => { KC[a] = e.target.value; kecidlerYukle(); });
  kecidSuzgeciQosul('k', KC, kecidlerYukle);
  for (const d of $$('[data-kc-sira]')) {
    d.addEventListener('click', () => {
      KC.siralama = d.dataset.kcSira;
      for (const b of $$('[data-kc-sira]')) { b.classList.toggle('aktiv', b === d); b.setAttribute('aria-pressed', String(b === d)); }
      kecidlerYukle();
    });
  }
  filtrlerAl().then((f) => {
    $('#k-sobe').innerHTML = secimler(f.sobeler, KC.sobe, 'Bütün şöbələr');
    $('#k-vezife').innerHTML = secimler(f.vezifeler, KC.vezife, 'Bütün vəzifələr');
  }).catch(() => {});
  await kecidlerYukle();
}

async function kecidlerYukle() {
  const qab = $('#k-cedvel');
  if (!qab) return;
  $('#k-izah').textContent = muddetMetni(KC.m);
  qab.classList.add('gozle');
  try {
    const r = await api(`/api/kecid-reytinqi?${kecidParam()}`);
    if (!qab.isConnected) return;
    KC.siyahi = r.siyahi;
    KC.acar = { giris: 'girisSay', cixis: 'cixisSay' }[r.siralama] ?? 'kecidSay';
    KC.en = Math.max(1, ...r.siyahi.map((x) => x[KC.acar]));     // zolaq ən çoxa nisbətən (bütün siyahı üzrə, səhifə üzrə yox)
    KC.siralamaAd = KC_SIRALAMA[r.siralama];
    $('#k-bas').textContent = `Əməkdaşlar — ${reqem(r.cem)}`;
    KC.sehife = 0;                          // süzgəc, tarix və ya sıralama dəyişdi — birinci səhifədən
    kecidlerCedvel();
  } catch (e) {
    qab.innerHTML = xetaHtml(e);
    $('#k-sehifeleme').innerHTML = '';
  } finally {
    qab.classList.remove('gozle');
  }
}

function kecidlerCedvel() {
  const qab = $('#k-cedvel');
  if (!qab) return;
  KC.sehife = Math.min(KC.sehife, Math.max(0, Math.ceil(KC.siyahi.length / KC.olcu) - 1));
  const bas = KC.sehife * KC.olcu;
  const gorunen = KC.siyahi.slice(bas, bas + KC.olcu);
  const { acar, en } = KC;
  qab.innerHTML = gorunen.length ? `<table class="cedvel-sixi"><thead><tr><th class="r">#</th><th>Əməkdaş</th><th>Şöbə / vəzifə</th>
      <th class="r">Giriş</th><th class="r">Çıxış</th><th class="r">Cəmi</th><th class="r">Gəldiyi gün</th><th class="kc-zolaq-th">${KC.siralamaAd}</th></tr></thead>
    <tbody>${gorunen.map((x, i) => `<tr class="klik" data-id="${esc(x.id)}" tabindex="0">
      <td class="r alt-metn">${bas + i + 1}</td>
      <td class="metn"><span class="adam">${avatar(x, 'avatar kicik')}<span><b>${esc(`${x.soyad} ${x.ad}`)}</b><span class="alt">${esc(x.ata)}</span></span></span></td>
      <td class="metn">${esc(x.sobe)}<span class="alt">${esc(x.vezife)}</span></td>
      <td class="r">${reqem(x.girisSay)}</td><td class="r">${reqem(x.cixisSay)}</td><td class="r"><b>${reqem(x.kecidSay)}</b></td>
      <td class="r">${reqem(x.gun)}</td>
      <td class="kc-zolaq"><div class="zolaq"><i data-w="${Math.round((x[acar] / en) * 100)}"></i></div></td></tr>`).join('')}</tbody></table>`
    : '<div class="bos"><b>Süzgəcə uyğun əməkdaş yoxdur</b></div>';
  yerlesdir(qab);
  for (const tr of $$('tr[data-id]', qab)) {
    const ac = () => { location.hash = kartUrl(tr.dataset.id); };
    tr.addEventListener('click', ac);
    tr.addEventListener('keydown', (e) => { if (e.key === 'Enter') ac(); });
  }
  sehifelemeQur($('#k-sehifeleme'), KC.siyahi.length, KC, () => {
    kecidlerCedvel();
    qab.closest('.kart').scrollIntoView({ block: 'start', behavior: 'smooth' });
  }, [25, 50, 100, 200]);
}

// ---------------------------------------------------------------- yan pəncərə: seçilmiş əməkdaşın günləri
let cekmeceQaytar = null;
async function cekmeceAc(id) {
  const x = H.xulase.find((e) => e.id === id);
  const c = $('#cekmece');
  const o = $('#ortu');
  cekmeceQaytar = document.activeElement;
  c.innerHTML = `<div class="cekmece-bas">${avatar(x)}<div><h2 id="cekmece-bas">${esc(tamAd(x))}</h2>
      <span class="alt-metn">${esc([x.vezife, x.sobe].filter(Boolean).join(' · '))} · ${muddetMetni(H.m)}</span></div>
    <div class="sag"><a class="dugme" href="${kartUrl(id)}" id="c-kart">${IKON.karta}Kartı aç</a>
      <button class="dugme excel" type="button" id="c-excel">${IKON.excel}Excel</button>
      <button class="ikon-d" type="button" id="c-bagla" aria-label="Bağla">${IKON.bagla}</button></div></div>
    <div class="cekmece-ici">${xulaseSetri(x)}<section class="kart"><div class="cedvel-qab" id="c-cedvel"><div class="yuklenir">Yüklənir…</div></div></section></div>`;
  c.classList.remove('gizli');
  o.classList.remove('gizli');
  requestAnimationFrame(() => { c.classList.add('acik'); o.classList.add('acik'); });
  $('#c-bagla').focus();
  $('#c-bagla').addEventListener('click', cekmeceBagla);
  $('#c-kart').addEventListener('click', () => cekmeceBagla(false));
  $('#c-excel').addEventListener('click', (e) => excelEndir(hesabatParam(id), e.currentTarget));
  try {
    const h = await api(`/api/hesabat?${hesabatParam(id)}`);
    $('#c-cedvel').innerHTML = gunCedveli([...h.setirler].reverse());
    yerlesdir(c);
  } catch (e) {
    $('#c-cedvel').innerHTML = xetaHtml(e);
  }
}
function cekmeceBagla(fokus = true) {
  const c = $('#cekmece');
  const o = $('#ortu');
  if (c.classList.contains('gizli')) return;
  c.classList.remove('acik');
  o.classList.remove('acik');
  setTimeout(() => { c.classList.add('gizli'); o.classList.add('gizli'); }, 220);
  if (fokus !== false && cekmeceQaytar?.isConnected) cekmeceQaytar.focus();
}
$('#ortu').addEventListener('click', cekmeceBagla);
document.addEventListener('keydown', (e) => { if (e.key === 'Escape') cekmeceBagla(); });

// ================================================================ 4. HADİSƏLƏR: tanınmayanların üzləri
// Ayrı-ayrı süzgəc: tarix (son 30 gün — şəkillər daha çox saxlanmır), qapı (kamera), saat aralığı, eyni yad adam (G7).
const HD = { m: { nov: 'bugun' }, kamera: '', saatBas: '', saatSon: '', adam: '', sekilli: false, siyahi: [], kursor: null, say: 0 };
const IKON_SIL = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><path d="M18 6 6 18M6 6l12 12"/></svg>';

async function hadiselerSehife() {
  sehife.innerHTML = `
    <div class="sehife-bas"><div><h1>Hadisələr</h1><p>Tanınmayan keçidlər — kameranın çəkdiyi üz şəkli ilə. Şəkillər 30 gün saxlanır.</p></div>
      <div class="sag"><span class="yenilenib" id="yenilenib"></span>
        <button class="ikon-d" type="button" id="hd-yenile" title="Yenilə" aria-label="Yenilə">${IKON.yenile}</button></div></div>
    <div class="filtr-setri" id="hd-muddet"></div>
    <div class="filtr-setri">
      <select id="hd-kamera" aria-label="Qapı (kamera)"><option value="">Bütün qapılar</option></select>
      <label class="saat-sahe"><span>Saat</span>
        <input type="time" id="hd-saat-bas" value="${esc(HD.saatBas)}" aria-label="Saat — başlanğıc">
        <span>—</span><input type="time" id="hd-saat-son" value="${esc(HD.saatSon)}" aria-label="Saat — son">
        <button type="button" id="hd-saat-sil" title="Saat süzgəcini sil" aria-label="Saat süzgəcini sil">${IKON_SIL}</button></label>
      <label class="secim"><input type="checkbox" id="hd-sekilli"${HD.sekilli ? ' checked' : ''}>Yalnız şəkilli</label>
      <span id="hd-adam"></span>
    </div>
    <div id="hd-xeber"></div>
    <section class="kart">
      <div class="kart-bas"><h2 id="hd-bas">Tanınmayanlar</h2><span class="alt-metn" id="hd-izah"></span></div>
      <div class="cerceve" id="hd-setka"></div>
      <div class="daha gizli" id="hd-daha"><button class="dugme" type="button">Daha çox göstər</button></div>
    </section>
    <dialog class="uz-pencere" id="hd-pencere"></dialog>`;
  HD.m.min = gunEkle(MEN.bugun, -29);
  HD.siyahi = [];
  muddetQur($('#hd-muddet'), HD.m, ['bugun', 'dunen', 'son7', 'son30', 'gun'], () => hadiselerYukle(true));
  const kam = $('#hd-kamera');
  kam.addEventListener('change', () => { HD.kamera = kam.value; hadiselerYukle(true); });
  for (const [id, a] of [['#hd-saat-bas', 'saatBas'], ['#hd-saat-son', 'saatSon']]) {
    $(id).addEventListener('change', (e) => { HD[a] = e.target.value; hadiselerYukle(true); });
  }
  $('#hd-saat-sil').addEventListener('click', () => {
    HD.saatBas = '';
    HD.saatSon = '';
    $('#hd-saat-bas').value = '';
    $('#hd-saat-son').value = '';
    hadiselerYukle(true);
  });
  $('#hd-sekilli').addEventListener('change', (e) => { HD.sekilli = e.target.checked; hadiselerYukle(true); });
  $('#hd-yenile').addEventListener('click', () => hadiselerYukle(true));
  $('#hd-daha button').addEventListener('click', () => hadiselerYukle(false));
  filtrlerAl().then((f) => {
    kam.insertAdjacentHTML('beforeend', f.kameralar.map((k) => `<option>${esc(k)}</option>`).join(''));
    kam.value = HD.kamera;
  }).catch(() => {});
  await hadiselerYukle(true);
  taymer = setInterval(() => {
    if (!document.hidden && HD.m.son >= MEN.bugun && !$('#hd-pencere')?.open && !HD.kursorElave) hadiselerYukle(true, true);
  }, 30_000);
}

function hadiseParam() {
  const p = new URLSearchParams({ bas: HD.m.bas < HD.m.min ? HD.m.min : HD.m.bas, son: HD.m.son, limit: '60' });
  if (HD.kamera) p.set('kamera', HD.kamera);
  if (HD.saatBas) p.set('saatBas', HD.saatBas);
  if (HD.saatSon) p.set('saatSon', HD.saatSon);
  if (HD.adam) p.set('adam', HD.adam);
  if (HD.sekilli) p.set('sekilli', '1');
  return p;
}

async function hadiselerYukle(sifirla, sessiz = false) {
  const qab = $('#hd-setka');
  if (!qab) return;
  if (sifirla) { HD.kursor = null; HD.kursorElave = false; } else HD.kursorElave = true;   // "daha çox"dan sonra avtomatik yeniləmə siyahını qısaltmasın
  $('#hd-adam').innerHTML = HD.adam
    ? `<span class="cip">Eyni adam: ${esc(HD.adam)}&nbsp;<button type="button" class="ikon-d" id="hd-adam-sil" aria-label="Süzgəci sil">${IKON_SIL}</button></span>` : '';
  $('#hd-adam-sil')?.addEventListener('click', () => { HD.adam = ''; hadiselerYukle(true); });
  const p = hadiseParam();
  if (!sifirla && HD.kursor) p.set('evvel', HD.kursor);
  qab.classList.add('gozle');
  if (sifirla && !sessiz && !HD.siyahi.length) qab.innerHTML = '<div class="yuklenir">Yüklənir…</div>';
  try {
    const c = await api(`/api/taninmayanlar?${p}`);
    if (!qab.isConnected) return;
    HD.siyahi = sifirla ? c.siyahi : [...HD.siyahi, ...c.siyahi];
    HD.say = c.say;
    $('#hd-xeber').innerHTML = sekilXeberi(c);
    const son = HD.siyahi.at(-1);
    HD.kursor = son ? `${son.tarix}|${son.saat}|${son.no}` : null;
    const f = [HD.kamera && `qapı ${HD.kamera}`, (HD.saatBas || HD.saatSon) && `saat ${HD.saatBas || '00:00'}–${HD.saatSon || '23:59'}`,
      HD.adam && `adam ${HD.adam}`, HD.sekilli && 'yalnız şəkilli'].filter(Boolean);
    $('#hd-bas').textContent = `Tanınmayanlar — ${reqem(c.say)}`;
    $('#hd-izah').textContent = `${muddetMetni(HD.m)}${f.length ? ` · ${f.join(', ')}` : ''}`;
    qab.innerHTML = HD.siyahi.length ? `<div class="uz-setka">${HD.siyahi.map((h, i) => `
      <button type="button" class="uz-kart" data-i="${i}" aria-label="${esc(`${tarixYaz(h.tarix)} ${h.saat}, ${h.kamera}`)}">
        ${h.sekil_var ? `<img src="/api/hadise-sekil/${h.no}" alt="" loading="lazy">` : '<div class="uz-yox">şəkil yoxdur</div>'}
        <div class="uz-melumat"><span class="saat">${esc(h.saat.slice(0, 5))}</span>
          <span class="tarix">${tarixYaz(h.tarix)}, ${hefteQisa(h.tarix)}</span>
          <span class="setir"><span class="cip">${esc(h.kamera)}</span>${yon(h.istiqamet)}${h.adam_no ? `<span class="g-no">${esc(h.adam_no)}</span>` : ''}</span></div>
      </button>`).join('')}</div>`
      : '<div class="bos"><b>Tanınmayan keçid yoxdur</b>Seçilmiş tarix, qapı və saat üzrə qeyd tapılmadı.</div>';
    $('#hd-daha').classList.toggle('gizli', HD.siyahi.length >= c.say);
    for (const d of $$('.uz-kart', qab)) d.addEventListener('click', () => uzAc(HD.siyahi[Number(d.dataset.i)]));
    yenilenib();
  } catch (e) {
    qab.innerHTML = xetaHtml(e);
  } finally {
    qab.classList.remove('gozle');
  }
}

// Şəkil niyə yoxdur — kameranın son siqnalından (kameraSekil: true / false / null — köhnə versiya)
function sekilXeberi(c) {
  if (c.kameraSekil === false) {
    return `<div class="qeyd-qutu ayri"><b>Kamerada şəkil göndərmə söndürülüb.</b> Kamera kompüterindəki
      <code>konfiq.toml</code>-da <code>taninmayan_sekli = false</code> yazılıb, ona görə yeni hadisələr də şəkilsiz gəlir.</div>`;
  }
  if (c.kameraSekil !== true && c.say > 0 && !c.sekilliSay) {
    return `<div class="qeyd-qutu ayri"><b>Kamera kompüterindəki proqram köhnədir: tanınmayanın şəklini göndərmir.</b>
      Kamera kompüterində <code>git pull</code> edib kamera xidmətini yenidən başladın. Bundan sonrakı hadisələr şəkillə
      gələcək, əvvəlkilərin şəkli olmayacaq.</div>`;
  }
  return '';
}

function uzAc(h) {
  const d = $('#hd-pencere');
  d.innerHTML = `${h.sekil_var ? `<img src="/api/hadise-sekil/${h.no}" alt="Tanınmayan şəxsin üzü">` : ''}
    <div class="ici"><div class="bas"><b>${esc(h.saat)}</b><button class="ikon-d" type="button" id="hd-bagla" aria-label="Bağla">${IKON_SIL}</button></div>
      <div>${tarixUzun(h.tarix)}, ${hefteQisa(h.tarix)}</div>
      <div class="uz-melumat"><span class="setir"><span class="cip">${esc(h.kamera)}</span>${yon(h.istiqamet)}${h.adam_no ? `<span class="g-no">${esc(h.adam_no)}</span>` : ''}</span></div>
      ${h.adam_no ? `<div class="alt-metn">${esc(h.adam_no)} — sistemin bu yad adama verdiyi nömrə: eyni adam başqa qapıda və ya qayıdanda eyni nömrə ilə görünür.</div>` : ''}
      <div class="dugmeler">${h.adam_no ? '<button class="dugme" type="button" id="hd-eyni">Bu adamın bütün keçidləri</button>' : ''}
        <button class="dugme esasli" type="button" id="hd-ok">Bağla</button></div></div>`;
  const bagla = () => d.close();
  $('#hd-bagla', d).addEventListener('click', bagla);
  $('#hd-ok', d).addEventListener('click', bagla);
  $('#hd-eyni', d)?.addEventListener('click', () => {
    // bu adamın BÜTÜN keçidləri: qapı və saat süzgəci götürülür, müddət — son 30 gün
    Object.assign(HD, { adam: h.adam_no, kamera: '', saatBas: '', saatSon: '' });
    HD.m.nov = 'son30';
    d.close();
    hadiselerSehife();
  });
  d.showModal();
}

// ================================================================ 5. İŞ QRAFİKİ (şablonlar, əməkdaşın qrafiki, kadr Excel-i)
const qrafikMetni = (q) => (q ? `${q.baslama}–${q.bitme}` : '—');
const MENBE = { el: 'əl ilə', excel: 'kadr Excel-i' };

/** Ümumi pəncərə (dialog): html qoyulur, [data-bagla] düymələri və Escape bağlayır; dialogun özünü qaytarır */
function pencere(html, { genis = false } = {}) {
  let d = $('#q-pencere');
  if (!d) {
    d = Object.assign(document.createElement('dialog'), { id: 'q-pencere' });
    document.body.append(d);
  }
  d.className = `uz-pencere forma-pencere${genis ? ' genis' : ''}`;
  d.innerHTML = `<div class="ici">${html}</div>`;
  for (const b of $$('[data-bagla]', d)) b.addEventListener('click', () => d.close());
  if (!d.open) d.showModal();
  return d;
}

const pencereBas = (bas) => `<div class="bas"><b>${esc(bas)}</b><button class="ikon-d" type="button" data-bagla aria-label="Bağla">${IKON_SIL}</button></div>`;

/** Düyməni gözləmə vəziyyətinə salıb f-i işlədir; xətanı pəncərədəki .xeta-yer-də göstərir */
async function gozleIsle(dugme, f) {
  const kohne = dugme.innerHTML;
  dugme.disabled = true;
  dugme.textContent = 'Gözləyin…';
  const yer = dugme.closest('dialog')?.querySelector('.xeta-yer');
  if (yer) yer.innerHTML = '';
  try {
    await f();
  } catch (e) {
    if (yer) yer.innerHTML = xetaHtml(e); else alert(e.message);
  } finally {
    if (dugme.isConnected) { dugme.disabled = false; dugme.innerHTML = kohne; }
  }
}

const postJson = (yol, govde) => api(yol, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(govde) });

// ---------------------------------------------------------------- şablonlar səhifəsi
async function qrafiklerSehife() {
  sehife.innerHTML = `
    <div class="sehife-bas"><div><h1>İş qrafiki</h1><p>Şablonun saatı dəyişəndə şablondakı bütün əməkdaşlara seçilən tarixdən tətbiq olunur — keçmiş günlər köhnə saatla qalır.</p></div>
      <div class="sag"><button class="dugme esasli" type="button" id="q-kadr">Kadr siyahısı yüklə</button></div></div>
    <section class="kart"><div class="cedvel-qab cerceve" id="q-cedvel"><div class="yuklenir">Yüklənir…</div></div></section>`;
  $('#q-kadr').addEventListener('click', kadrPencere);
  const qab = $('#q-cedvel');
  try {
    const s = await api('/api/qrafik/sablonlar');
    if (!qab.isConnected) return;
    qab.innerHTML = `<table><thead><tr><th>Şablon</th><th class="r">Bu gün</th><th class="r">Əməkdaş</th><th>Son dəyişiklik</th><th></th></tr></thead>
      <tbody>${s.map((x) => `<tr><td><b>${esc(x.ad)}</b></td><td class="r"><b>${esc(qrafikMetni(x))}</b></td>
        <td class="r">${reqem(x.emekdasSayi)}</td>
        <td><span class="alt-metn">${x.saatlar[0].kim === 'sistem' ? 'ilkin' : `${tarixYaz(x.saatlar[0].bas)}-dən · ${esc(x.saatlar[0].kim)}`}</span></td>
        <td class="r"><button class="dugme" type="button" data-sablon="${x.id}">Saatı dəyiş</button></td></tr>`).join('')}</tbody></table>`;
    for (const b of $$('[data-sablon]', qab)) b.addEventListener('click', () => sablonPencere(s.find((x) => String(x.id) === b.dataset.sablon)));
  } catch (e) {
    qab.innerHTML = xetaHtml(e);
  }
}

function sablonPencere(s) {
  const d = pencere(`${pencereBas(s.ad)}
    <div class="forma">
      <label>Qüvvəyə minir<input type="date" id="sp-bas" value="${MEN.bugun}" required></label>
      <label>Başlama<input type="time" id="sp-baslama" value="${esc(s.baslama)}" required></label>
      <label>Bitmə<input type="time" id="sp-bitme" value="${esc(s.bitme)}" required></label>
    </div>
    <div class="alt-metn">Bu şablondakı ${reqem(s.emekdasSayi)} əməkdaşa təsir edir. Seçilən tarixdən əvvəlki günlər köhnə saatla hesablanır.</div>
    <div class="xeta-yer"></div>
    <div class="dugmeler"><button class="dugme" type="button" data-bagla>Ləğv et</button><button class="dugme esasli" type="button" id="sp-yaz">Yadda saxla</button></div>
    <details><summary>Saat tarixçəsi (${s.saatlar.length})</summary><ul class="tarixce">${s.saatlar.map((x) => `<li><b>${x.kim === 'sistem' ? 'ilkin' : `${tarixYaz(x.bas)}-dən`}</b> ${esc(x.baslama)}–${esc(x.bitme)} <span class="alt-metn">${esc(x.kim)}</span></li>`).join('')}</ul></details>`);
  $('#sp-yaz', d).addEventListener('click', (ev) => gozleIsle(ev.currentTarget, async () => {
    await postJson(`/api/qrafik/sablonlar/${s.id}/saat`, { bas: $('#sp-bas', d).value, baslama: $('#sp-baslama', d).value, bitme: $('#sp-bitme', d).value });
    d.close();
    qrafiklerSehife();
  }));
}

// ---------------------------------------------------------------- əməkdaş kartında "İş qrafiki"
async function qrafikBlokuYukle(id) {
  const qab = $('#q-blok');
  if (!qab) return;
  try {
    const q = await api(`/api/emekdaslar/${encodeURIComponent(id)}/qrafik`);
    if (!qab.isConnected) return;
    const i = q.indiki;
    const kadr = q.kadr.length ? `<table><thead><tr><th>Müəssisə</th><th>Vəzifə</th><th>Tip</th><th class="r">Ştat</th><th>İş vaxtı</th></tr></thead>
      <tbody>${q.kadr.map((k) => `<tr><td>${esc(k.muessise)}</td><td>${esc(k.vezife)}</td><td>${esc(k.tip)}${k.sira === 0 ? ' <span class="nisan ok yox">qrafik buna görə</span>' : ''}</td>
        <td class="r">${esc(k.stat ?? '')}</td><td>${esc(k.is_vaxti)}</td></tr>`).join('')}</tbody></table>`
      : '<div class="alt-metn">Kadr siyahısında tapılmayıb (və ya siyahı hələ yüklənməyib).</div>';
    qab.innerHTML = `
      <div class="qrafik-indi"><div><div class="etiket">İndiki qrafik</div><div class="deyer">${esc(qrafikMetni(i))}</div>
        <div class="alt-metn">${esc(i.ad)}${i.bas ? ` · ${tarixYaz(i.bas)}-dən` : ''}${i.menbe ? ` · ${MENBE[i.menbe] ?? esc(i.menbe)}` : ''}</div></div>
        <button class="dugme" type="button" id="q-deyis">Dəyiş</button></div>
      <h3>Kadr məlumatı</h3><div class="cedvel-qab">${kadr}</div>
      ${q.tarixce.length ? `<h3>Dəyişikliklər</h3><div class="cedvel-qab"><table><thead><tr><th>Tarixdən</th><th>Qrafik</th><th>Mənbə</th><th>Kim</th></tr></thead>
        <tbody>${q.tarixce.map((x) => `<tr><td>${tarixYaz(x.bas)}</td><td><b>${esc(qrafikMetni(x))}</b> <span class="alt-metn">${esc(x.ad)}</span></td>
          <td>${MENBE[x.menbe] ?? esc(x.menbe)}</td><td>${esc(x.kim)}</td></tr>`).join('')}</tbody></table></div>` : ''}`;
    $('#q-deyis').addEventListener('click', () => qrafikDeyisPencere(id, i));
  } catch (e) {
    qab.innerHTML = xetaHtml(e);
  }
}

async function qrafikDeyisPencere(id, indi) {
  const sablonlar = await api('/api/qrafik/sablonlar').catch((e) => { alert(e.message); return null; });
  if (!sablonlar) return;
  const ferdi = !indi.sablonId && indi.menbe;
  const d = pencere(`${pencereBas('İş qrafikini dəyiş')}
    <div class="forma">
      <label>Qüvvəyə minir<input type="date" id="qd-bas" value="${MEN.bugun}" required></label>
      <label>Qrafik<select id="qd-sablon">${sablonlar.map((s) => `<option value="${s.id}"${s.id === indi.sablonId ? ' selected' : ''}>${esc(s.ad)} (${esc(qrafikMetni(s))})</option>`).join('')}
        <option value=""${ferdi ? ' selected' : ''}>Fərdi saat</option></select></label>
      <label class="ferdi">Başlama<input type="time" id="qd-baslama" value="${esc(indi.baslama)}"></label>
      <label class="ferdi">Bitmə<input type="time" id="qd-bitme" value="${esc(indi.bitme)}"></label>
    </div>
    <div class="alt-metn">Seçilən tarixdən əvvəlki günlər köhnə qrafiklə hesablanır. Əl ilə dəyişilən qrafik kadr Excel-i yenidən yüklənəndə dəyişmir.</div>
    <div class="xeta-yer"></div>
    <div class="dugmeler"><button class="dugme" type="button" data-bagla>Ləğv et</button><button class="dugme esasli" type="button" id="qd-yaz">Yadda saxla</button></div>`);
  const sec = $('#qd-sablon', d);
  const goster = () => { for (const l of $$('.ferdi', d)) l.hidden = sec.value !== ''; };
  sec.addEventListener('change', goster);
  goster();
  $('#qd-yaz', d).addEventListener('click', (ev) => gozleIsle(ev.currentTarget, async () => {
    const bas = $('#qd-bas', d).value;
    await postJson(`/api/emekdaslar/${encodeURIComponent(id)}/qrafik`, sec.value
      ? { bas, sablon_id: Number(sec.value) } : { bas, baslama: $('#qd-baslama', d).value, bitme: $('#qd-bitme', d).value });
    d.close();
    emekdasSehife(id);
  }));
}

// ---------------------------------------------------------------- kadr siyahısı (Excel) yükləmə
const sexsAdi = (s) => `${s.soyad} ${s.ad}${s.ata ? ` ${s.ata}` : ''}`;
const sexsIzah = (s) => {
  const e = s.setirler[0];
  return [e.muessise, e.vezife, s.setirler.map((x) => `${x.tip} ${x.stat ?? ''}`.trim()).join(' + ')].filter(Boolean).join(' · ');
};
const namizedAdi = (c) => `${c.soyad} ${c.ad}${c.vezife ? ` — ${c.vezife}` : ''}${c.sobe ? `, ${c.sobe}` : ''}`;

function kadrPencere() {
  const d = pencere(`${pencereBas('Kadr siyahısı yüklə')}
    <div class="alt-metn">Kadr şöbəsinin Excel faylı (.xlsx). Lazım olan sütunlar: Adı, Soyadı, Atasının adı, İşçilərin tipi,
      Ştat vahidi, İş vaxtı. Pin kod, təvəllüd və başqa şəxsi sütunlar oxunmur.</div>
    <div class="forma">
      <label class="uzun">Fayl<input type="file" id="kd-fayl" accept=".xlsx,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"></label>
      <label>Qüvvəyə minir<input type="date" id="kd-bas" value="${MEN.bugun}"></label>
    </div>
    <div class="xeta-yer"></div>
    <div class="dugmeler"><button class="dugme" type="button" data-bagla>Bağla</button><button class="dugme esasli" type="button" id="kd-yukle">Yüklə</button></div>
    <div id="kd-netice"></div>`, { genis: true });
  $('#kd-yukle', d).addEventListener('click', (ev) => gozleIsle(ev.currentTarget, async () => {
    const fayl = $('#kd-fayl', d).files[0];
    if (!fayl) throw new Error('Fayl seçin');
    const bas = $('#kd-bas', d).value;
    const n = await api(`/api/kadr/yukle?bas=${encodeURIComponent(bas)}`, { method: 'POST', headers: { 'Content-Type': 'application/octet-stream' }, body: fayl });
    kadrNeticeCiz($('#kd-netice', d), n);
  }));
}

function kadrNeticeCiz(qab, n) {
  const gosterici = [['Excel-də şəxs', n.cemi], ['Tapılan əməkdaş', n.tapildi], ['Qrafik yazıldı', n.yazildi], ['Dəyişməyib', n.deyismedi],
    ['Əl ilə qorundu', n.qorundu], ['Ehtimal', n.ehtimal.length], ['Çoxmənalı', n.coxmenali.length], ['Sistemdə yoxdur', n.yoxdur.length],
    ['Excel-də yoxdur', n.excelsiz?.length ?? 0]]
    .concat(n.isdenCixib ? [['İşdən çıxıb', n.isdenCixib]] : []);
  const SEBEB = { ata: 'ata adı fərqlidir', yazilis: 'ad və ya soyad 1 hərf fərqlidir' };
  const secimSetri = (x, i, nov) => `<tr data-nov="${nov}" data-i="${i}"><td><b>${esc(sexsAdi(x.sexs))}</b>${SEBEB[x.sebeb] ? ` <span class="nisan">${SEBEB[x.sebeb]}</span>` : ''}<span class="alt">${esc(sexsIzah(x.sexs))}</span></td>
    <td><select aria-label="Sistemdəki əməkdaş">${x.namizedler.map((c) => `<option value="${esc(c.id)}">${esc(namizedAdi(c))}</option>`).join('')}</select></td>
    <td class="r"><button class="dugme" type="button" data-tesdiq>Təsdiqlə</button></td></tr>`;
  const ehtimal = n.ehtimal.map((x, i) => secimSetri(x, i, 'ehtimal')).join('');
  const coxmenali = n.coxmenali.map((x, i) => secimSetri(x, i, 'coxmenali')).join('');
  qab.innerHTML = `
    <div class="gosterici-setri">${gosterici.map(([a, v]) => `<div class="gosterici"><div class="etiket">${a}</div><div class="reqem">${reqem(v)}</div></div>`).join('')}</div>
    ${n.xeberdarliqlar.length ? `<div class="qeyd-qutu">${n.xeberdarliqlar.slice(0, 20).map(esc).join('<br>')}</div>` : ''}
    ${ehtimal ? `<div class="kart-bas"><h3>Ehtimal — yoxlayın (${reqem(n.ehtimal.length)})</h3>
        <button class="dugme" type="button" id="kd-hamisi">Hamısını təsdiqlə</button></div>
      <p class="alt-metn">Eyni adamdırsa "Təsdiqlə" basın — qrafik Excel-ə görə təyin olunur. Təsdiq yadda qalır: növbəti yükləmədə soruşulmayacaq.</p>
      <div class="cedvel-qab"><table><tbody>${ehtimal}</tbody></table></div>` : ''}
    ${coxmenali ? `<h3>Çoxmənalı — eyni adlı bir neçə əməkdaş (${reqem(n.coxmenali.length)})</h3><p class="alt-metn">Siyahıdan doğru əməkdaşı seçib təsdiqləyin.</p>
      <div class="cedvel-qab"><table><tbody>${coxmenali}</tbody></table></div>` : ''}
    ${n.yoxdur.length ? `<div class="kart-bas"><h3>Sistemdə yoxdur (${reqem(n.yoxdur.length)})</h3>
        <button class="dugme excel" type="button" id="kd-excel">${IKON.excel}Excel endir</button></div>
      <p class="alt-metn">Kamera bazasında şəkli olmayanlar: şəkilləri bazaya əlavə ediləndə avtomatik gələcəklər.</p>
      <div class="cedvel-qab"><table><tbody>${n.yoxdur.slice(0, 100).map((s) => `<tr><td><b>${esc(sexsAdi(s))}</b><span class="alt">${esc(sexsIzah(s))}</span></td></tr>`).join('')}
        ${n.yoxdur.length > 100 ? `<tr><td class="alt-metn">… və daha ${reqem(n.yoxdur.length - 100)} nəfər (Excel-də hamısı)</td></tr>` : ''}</tbody></table></div>` : ''}
    ${n.excelsiz?.length ? `<h3>Sistemdə var, kadr siyahısında yoxdur (${reqem(n.excelsiz.length)})</h3>
      <p class="alt-metn">Bunlara standart qrafik tətbiq olunur. Lazımdırsa əməkdaşın kartından qrafiki əl ilə təyin edin.</p>
      <div class="cedvel-qab"><table><tbody>${n.excelsiz.map((e) => `<tr><td><a href="${kartUrl(e.id)}"><b>${esc(`${e.soyad} ${e.ad}`)}</b></a><span class="alt">${esc([e.vezife, e.sobe].filter(Boolean).join(' · '))}</span></td></tr>`).join('')}</tbody></table></div>` : ''}`;
  const tesdiqle = async (tr) => {
    const x = n[tr.dataset.nov][Number(tr.dataset.i)];
    const r = await postJson('/api/kadr/tesdiq', { bas: n.bas, emekdas_id: $('select', tr).value, setirler: x.sexs.setirler });
    tr.innerHTML = `<td colspan="3"><span class="nisan ok">Təsdiqləndi</span> ${esc(sexsAdi(x.sexs))}${r.netice === 'qorundu' ? ' <span class="alt-metn">(əl ilə qoyulmuş qrafik qorundu)</span>' : ''}</td>`;
  };
  for (const b of $$('[data-tesdiq]', qab)) b.addEventListener('click', () => gozleIsle(b, () => tesdiqle(b.closest('tr'))));
  $('#kd-hamisi', qab)?.addEventListener('click', (ev) => {
    if (!confirm(`Ehtimal siyahısındakı ${n.ehtimal.length} nəfərin hamısı seçilmiş əməkdaşla təsdiqlənsin?`)) return;
    gozleIsle(ev.currentTarget, async () => {
      for (const tr of $$('tr[data-nov="ehtimal"]', qab)) await tesdiqle(tr);
    });
  });
  $('#kd-excel', qab)?.addEventListener('click', (ev) => gozleIsle(ev.currentTarget, async () => {
    const c = await fetch('/api/kadr/excel', { method: 'POST', headers: { 'X-Aztu': '1', 'Content-Type': 'application/json' }, body: JSON.stringify({ setirler: n.yoxdur }) });
    if (!c.ok) throw new Error((await c.json().catch(() => ({}))).xeta || 'Excel hazırlanmadı');
    const url = URL.createObjectURL(await c.blob());
    const a = Object.assign(document.createElement('a'), { href: url, download: `sistemde_olmayan_${n.bas}.xlsx` });
    document.body.append(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 10_000);
  }));
}

// ================================================================ 6. KADR İDARƏSİ
// Paneldən kadr əlavə etmə, redaktə, silmə və telefondan şəkil linki (QR). Şəkil yalnız paneldə saxlanır.
const KADR_SAHELERI = [['ad', 'Ad', true, 100], ['soyad', 'Soyad', true, 100], ['ata', 'Ata adı', false, 100],
  ['sobe', 'Şöbə', false, 200], ['vezife', 'Vəzifə', false, 200]];
const IKON_KADR = {
  redakte: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M4 20h4L19 9l-4-4L4 16z"/><path d="m13.5 6.5 4 4"/></svg>',
  qr: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="4" y="4" width="6" height="6"/><rect x="14" y="4" width="6" height="6"/><rect x="4" y="14" width="6" height="6"/><path d="M14 14h2v2h-2zM18 18h2v2h-2zM14 18h2M18 14h2"/></svg>',
  sil: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M4 7h16M10 11v6M14 11v6M6 7l1 13h10l1-13M9 7V4h6v3"/></svg>',
  elave: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" aria-hidden="true"><path d="M12 5v14M5 12h14"/></svg>',
};

/** Şəkli brauzerdə ən çox 1024 px JPEG-ə kiçildir (server yalnız JPEG qəbul edir; böyük foto göndərilmir) */
function sekilKicilt(fayl, maks = 1024) {
  return new Promise((ok, red) => {
    const oxu = new FileReader();
    oxu.onerror = () => red(new Error('Şəkil oxunmadı'));
    oxu.onload = () => {
      const img = new Image();
      img.onerror = () => red(new Error('Bu şəkil formatı oxunmadı (JPEG və ya PNG seçin)'));
      img.onload = () => {
        const k = Math.min(1, maks / Math.max(img.naturalWidth, img.naturalHeight));
        const cv = document.createElement('canvas');
        cv.width = Math.round(img.naturalWidth * k);
        cv.height = Math.round(img.naturalHeight * k);
        cv.getContext('2d').drawImage(img, 0, 0, cv.width, cv.height);
        cv.toBlob((b) => (b ? ok(b) : red(new Error('Şəkil hazırlanmadı'))), 'image/jpeg', 0.85);
      };
      img.src = oxu.result;
    };
    oxu.readAsDataURL(fayl);
  });
}

/** Əlavə (e yoxdur) və ya redaktə pəncərəsi */
async function kadrFormaPencere(e = null) {
  const [sablonlar, bolmeler] = await Promise.all([e ? [] : api('/api/qrafik/sablonlar').catch(() => []),
    api('/api/sobeler').then((s) => [...new Set(s.qruplar.flatMap((g) => g.sobeler.map((x) => x.ad)))]).catch(() => [])]);
  const d = pencere(`${pencereBas(e ? 'Kadrı redaktə et' : 'Kadr əlavə et')}
    <form class="forma kadr-forma" id="kf-forma" novalidate>
      ${KADR_SAHELERI.map(([k, ad, mecburi, maks]) => `<label${k === 'sobe' || k === 'vezife' ? ' class="genis"' : ''}><span>${ad}${mecburi ? ' <span class="mecburi">*</span>' : ''}</span>
        <input type="text" id="kf-${k}" maxlength="${maks}" value="${esc(e?.[k] ?? '')}"${mecburi ? ' required' : ''}${k === 'sobe' ? ' list="kf-sobeler"' : ''} autocomplete="off"></label>`).join('')}
      <datalist id="kf-sobeler">${bolmeler.map((x) => `<option value="${esc(x)}"></option>`).join('')}</datalist>
      ${e ? '' : `<label class="genis">İş qrafiki<select id="kf-sablon">${sablonlar.map((s) => `<option value="${s.id}"${s.acar === 'tam_1' ? ' selected' : ''}>${esc(s.ad)} (${esc(qrafikMetni(s))})</option>`).join('')}
        <option value="">Standart (${esc(MEN.isBaslama)}–${esc(MEN.isBitme)})</option></select></label>`}
    </form>
    ${e?.menbe === 'kamera' ? '<div class="alt-metn">Kamera bazasından gələn əməkdaşdır: dəyişiklik HR düzəlişi kimi saxlanır, kamera siyahısı onu yenidən yazmır.</div>'
    : e ? '' : '<div class="alt-metn">Növbəti addımda telefonla şəkil çəkmək üçün QR kod yaranacaq.</div>'}
    <div class="xeta-yer"></div>
    <div class="dugmeler"><button class="dugme" type="button" data-bagla>Ləğv et</button>
      <button class="dugme esasli" type="submit" form="kf-forma" id="kf-yaz">${e ? 'Yadda saxla' : 'Əlavə et'}</button></div>`);
  $('#kf-ad', d).focus();
  $('#kf-forma', d).addEventListener('submit', (ev) => {
    ev.preventDefault();
    gozleIsle($('#kf-yaz', d), async () => {
      const g = Object.fromEntries(KADR_SAHELERI.map(([k]) => [k, $(`#kf-${k}`, d).value.trim()]));
      if (!g.ad || !g.soyad) throw new Error('Ad və soyad məcburidir');
      if (e) {
        await api(`/api/emekdaslar/${encodeURIComponent(e.id)}`, { method: 'PUT', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(g) });
        d.close();
        emekdasSehife(e.id);
        return;
      }
      const s = $('#kf-sablon', d)?.value;
      const r = await postJson('/api/emekdaslar', { ...g, ...(s ? { sablon_id: Number(s) } : {}) });
      sekilLinkPencere(r.id, `${g.ad} ${g.soyad}`, { yeni: true });
    });
  });
}

/** QR + link; telefondan şəkil gələnə qədər 3 saniyədən bir yoxlayır. Alternativ: kompüterdən yükləmə. */
async function sekilLinkPencere(id, adSoyad, { yeni = false } = {}) {
  const basliq = yeni ? 'Kadr əlavə olundu' : 'Şəkil linki';
  let d = pencere(`${pencereBas(basliq)}<div class="yuklenir">Link hazırlanır…</div>`);
  let l;
  try {
    l = await postJson(`/api/emekdaslar/${encodeURIComponent(id)}/sekil-link`, {});
  } catch (x) {
    d = pencere(`${pencereBas(basliq)}${xetaHtml(x)}`);
    return;
  }
  if (!d.open) return;
  const bitir = new Date(l.bitir);
  d = pencere(`${pencereBas(basliq)}
    <p class="sl-izah"><b>${esc(adSoyad)}</b> — telefonun kamerası ilə QR kodu skan edin. Açılan səhifədə şəkil çəkib
      <b>"Kadrı əlavə et"</b> basın: şəkil kadrın kartına düşəcək.</p>
    ${l.yerli ? `<div class="qeyd-qutu ayri">Panel <b>${esc(location.host)}</b> ünvanı ilə açılıb — telefon bu ünvanı aça bilməz.
      Paneli şəbəkə ünvanı ilə açın (məs. <code>http://192.0.2.50:3000</code>) və ya serverdə <code>PANEL_URL</code> təyin edin.</div>` : ''}
    <div class="sl-qr" id="sl-qr"><img src="${l.qr}" alt="Şəkil linkinin QR kodu" width="232" height="232"></div>
    <div class="sl-link" id="sl-link"><input type="text" readonly value="${esc(l.url)}" id="sl-url" aria-label="Şəkil linki">
      <button class="dugme" type="button" id="sl-kopyala">Kopyala</button></div>
    <div class="alt-metn" id="sl-muddet">Link ${[bitir.getDate(), bitir.getMonth() + 1].map((x) => String(x).padStart(2, '0')).join('.')} ${[bitir.getHours(), bitir.getMinutes()].map((x) => String(x).padStart(2, '0')).join(':')}-dək (24 saat) etibarlıdır və bir dəfə işləyir.</div>
    <div class="sl-veziyyet" id="sl-veziyyet" role="status"><span class="nabiz"></span>Şəkil gözlənilir…</div>
    <div class="xeta-yer"></div>
    <div class="dugmeler">
      <label class="dugme" id="sl-yukle-d">Kompüterdən yüklə<input type="file" accept="image/*" id="sl-fayl" class="gizli"></label>
      <button class="dugme esasli" type="button" id="sl-hazir">Hazırdır</button></div>`);
  const kartaKec = () => {
    d.close();
    if (location.hash === kartUrl(id)) emekdasSehife(id); else location.hash = kartUrl(id);
  };
  const geldi = (metn) => {
    clearInterval(t);
    $('#sl-qr', d).innerHTML = `<img class="sl-foto" src="${sekilUrl(id)}?v=${Date.now()}" alt="${esc(adSoyad)}">`;
    $('#sl-link', d).hidden = true;
    $('#sl-muddet', d).hidden = true;
    $('#sl-veziyyet', d).className = 'sl-veziyyet ok';
    $('#sl-veziyyet', d).textContent = metn;
  };
  const t = setInterval(async () => {
    if (!d.open) { clearInterval(t); return; }
    try {
      const v = await api(`/api/emekdaslar/${encodeURIComponent(id)}/sekil-link`);
      if (v.istifade) geldi('Şəkil telefondan alındı');
      else if (!v.aciq) {
        clearInterval(t);
        $('#sl-veziyyet', d).className = 'sl-veziyyet';
        $('#sl-veziyyet', d).textContent = 'Linkin vaxtı bitib — yeni link yaradın.';
      }
    } catch { /* şəbəkə xətası — növbəti dəfə yenidən */ }
  }, 3000);
  d.addEventListener('close', () => {
    clearInterval(t);
    if (location.hash === '#/emekdaslar') emekdaslarYukle();
  }, { once: true });
  $('#sl-kopyala', d).addEventListener('click', async (ev) => {
    const inp = $('#sl-url', d);
    try { await navigator.clipboard.writeText(inp.value); } catch { inp.select(); document.execCommand('copy'); }
    ev.currentTarget.textContent = 'Kopyalandı';
  });
  $('#sl-fayl', d).addEventListener('change', (ev) => {
    const f = ev.target.files?.[0];
    ev.target.value = '';
    if (f) {
      gozleIsle($('#sl-hazir', d), async () => {
        const b = await sekilKicilt(f);
        await api(`/api/emekdaslar/${encodeURIComponent(id)}/sekil`, { method: 'POST', headers: { 'Content-Type': 'image/jpeg' }, body: b });
        geldi('Şəkil kompüterdən yükləndi');
      });
    }
  });
  $('#sl-hazir', d).addEventListener('click', kartaKec);
}

const kateqoriyaYaz = (id, kateqoriya) => postJson(`/api/emekdaslar/${encodeURIComponent(id)}/kateqoriya`, { kateqoriya });

/** Kartdakı "Tələbədir": adam və keçidləri əməkdaş səhifələrindən gizlədilir (silinmir) */
function telebedirPencere(e) {
  const d = pencere(`${pencereBas('Tələbədir')}
    <p><b>${esc(tamAd(e))}</b> tələbədir, əməkdaş deyil?</p>
    <div class="alt-metn">Adı, keçidləri və hesabatı əməkdaş səhifələrindən gizlədiləcək, kamera onu geri qaytarmayacaq. Heç nə silinmir:
      səhv olsa, Əməkdaşlar → "Tələbə və yoxlanmalı" siyahısından qaytarın.</div>
    <div class="xeta-yer"></div>
    <div class="dugmeler"><button class="dugme" type="button" data-bagla>Ləğv et</button>
      <button class="dugme esasli" type="button" id="tl-he">Bəli, tələbədir</button></div>`);
  $('#tl-he', d).addEventListener('click', (ev) => gozleIsle(ev.currentTarget, async () => {
    await kateqoriyaYaz(e.id, 'telebe');
    d.close();
    location.hash = '#/emekdaslar';
  }));
}

/** Düymədə HR-in qərarını gözləyənlərin sayı görünsün ki, əməkdaş siyahıdan kənarda unudulmasın */
async function telebeSayiYaz() {
  try {
    const n = (await api('/api/telebeler')).filter((e) => e.yoxla).length;
    const b = $('#e-telebe');
    if (b) b.innerHTML = `Tələbə və yoxlanmalı${n ? ` <span class="nisan warn yox">${reqem(n)}</span>` : ''}`;
  } catch { /* say göstərilmir, siyahı düymə ilə açılır */ }
}

/** Gizlədilənlər: HR yoxlanmalıları həll edir, səhv düşəni "Əməkdaşdır" ilə qaytarır */
async function telebelerPencere() {
  const d = pencere(`${pencereBas('Tələbə və yoxlanmalı')}
    <div class="alt-metn">Kameradan əməkdaş kimi gəlmiş, amma tələbə olan və ya vəzifəsi tanınmayan qeydlər. Onlar və keçidləri heç bir
      əməkdaş səhifəsində görünmür. Əməkdaşdırsa, "Əməkdaşdır" seçin: özü və keçidləri qayıdacaq, qərar yadda qalacaq.</div>
    <div class="xeta-yer"></div><div id="tl-siyahi"><div class="yuklenir">Yüklənir…</div></div>`, { genis: true });
  const yukle = async () => {
    const s = await api('/api/telebeler');
    const qab = $('#tl-siyahi', d);
    if (!qab) return;
    const gozleyen = s.filter((e) => e.yoxla).length;
    qab.innerHTML = s.length ? `<p><b>${reqem(s.length)}</b> qeyd${gozleyen ? `, <b>${reqem(gozleyen)}</b> nəfər qərarınızı gözləyir` : ''}</p><div class="cedvel-qab"><table><thead><tr><th>Ad</th><th>Vəzifə yerində</th><th>Şöbə yerində</th><th></th></tr></thead>
      <tbody>${s.map((e, i) => `<tr><td><b>${esc(tamAd(e))}</b>${e.yoxla ? ' <span class="nisan warn yox">yoxlanmalı</span>' : e.qerar ? '<span class="alt">HR-in qərarı</span>' : ''}</td><td>${esc(e.vezife)}</td><td>${esc(e.sobe)}</td>
        <td class="r"><span class="mez-duymeler">${e.yoxla ? `<button class="dugme" type="button" data-qerar="telebe" data-sira="${i}">Tələbədir</button>` : ''}
          <button class="dugme" type="button" data-qerar="emekdas" data-sira="${i}">Əməkdaşdır</button></span></td></tr>`).join('')}</tbody></table></div>`
      : '<div class="bos"><b>Tələbə və yoxlanmalı qeyd yoxdur</b></div>';
    for (const b of $$('[data-qerar]', qab)) {
      b.addEventListener('click', () => gozleIsle(b, async () => {
        await kateqoriyaYaz(s[Number(b.dataset.sira)].id, b.dataset.qerar);
        await yukle();
        // arxadakı siyahı və say dərhal yenilənsin (pəncərənin "close" hadisəsi arxa planda gecikə bilir)
        if (location.hash === '#/emekdaslar') { telebeSayiYaz(); emekdaslarYukle(); }
      }));
    }
  };
  yukle().catch((e) => { const q = $('#tl-siyahi', d); if (q) q.innerHTML = xetaHtml(e); });
}

function kadrSilPencere(e) {
  const d = pencere(`${pencereBas('Kadrı sil')}
    <p><b>${esc(tamAd(e))}</b> əməkdaşlar siyahısından silinsin?</p>
    <div class="alt-metn">Keçmiş giriş-çıxış hadisələri hesabatlarda qalır.${e.menbe === 'kamera' ? ' Kamera siyahısı bu əməkdaşı geri qaytarmayacaq.' : ''}</div>
    <div class="xeta-yer"></div>
    <div class="dugmeler"><button class="dugme" type="button" data-bagla>Ləğv et</button>
      <button class="dugme tehlukeli" type="button" id="ks-sil">${IKON_KADR.sil}Sil</button></div>`);
  $('#ks-sil', d).addEventListener('click', (ev) => gozleIsle(ev.currentTarget, async () => {
    await api(`/api/emekdaslar/${encodeURIComponent(e.id)}`, { method: 'DELETE' });
    d.close();
    location.hash = '#/emekdaslar';
  }));
}

// ================================================================ 7. ŞÖBƏLƏR (rəsmi bölmələr, tabel, bayramlar, təkrar qeydlər)
const TEYINSIZ = 'teyinsiz';
const SB = { q: '' };
const TB = { bas: '', son: '', sorgu: 0 };
const sobeUrl = (id) => `#/sobe/${encodeURIComponent(id)}`;
const sadeAd = (s) => String(s ?? '').replace(/[əƏ]/g, 'e').replace(/[ıIİ]/g, 'i').replace(/[öÖ]/g, 'o').replace(/[üÜ]/g, 'u')
  .replace(/[şŞ]/g, 's').replace(/[çÇ]/g, 'c').replace(/[ğĞ]/g, 'g').toLowerCase();

async function sobelerSehife() {
  sehife.innerHTML = `
    <div class="sehife-bas"><div><h1>Şöbələr</h1><p id="s-alt">&nbsp;</p></div>
      <div class="sag"><button class="dugme" type="button" id="s-bayram">Bayram günləri</button>
        <button class="dugme" type="button" id="s-tekrar">Təkrar qeydlər</button></div></div>
    <div class="filtr-setri"><label class="sahe">${IKON.axtar}<input type="search" id="s-q" placeholder="Şöbə, kafedra, fakültə…" value="${esc(SB.q)}" aria-label="Şöbə axtar"></label></div>
    <div id="s-siyahi"><div class="yuklenir">Yüklənir…</div></div>`;
  $('#s-bayram').addEventListener('click', bayramPencere);
  $('#s-tekrar').addEventListener('click', tekrarPencere);
  const qab = $('#s-siyahi');
  let d;
  try {
    d = await api('/api/sobeler');
  } catch (e) {
    qab.innerHTML = xetaHtml(e);
    return;
  }
  if (!qab.isConnected) return;
  const hamisi = d.qruplar.flatMap((g) => g.sobeler);
  const cem = hamisi.reduce((c, s) => c + s.say, 0) + d.teyinsiz;
  $('#s-alt').textContent = `${reqem(hamisi.length)} bölmə · ${reqem(cem)} əməkdaş qeydi`;
  if (d.tekrarTeklif) $('#s-tekrar').innerHTML = `Təkrar qeydlər <span class="nisan warn yox">${reqem(d.tekrarTeklif)}</span>`;
  const kart = (s) => `<a class="sobe-kart${s.say ? '' : ' bosdur'}" href="${sobeUrl(s.id)}">
    <span><b>${esc(s.ad)}</b>${s.ana ? `<small>${esc(s.ana)}</small>` : ''}</span><span class="say">${reqem(s.say)}</span></a>`;
  const ciz = () => {
    const sozler = sadeAd(SB.q).split(/\s+/).filter(Boolean);
    const uygun = (s) => sozler.every((x) => sadeAd(`${s.ad} ${s.ana}`).includes(x));
    const bloklar = d.qruplar.map((g) => ({ ...g, sobeler: g.sobeler.filter(uygun) })).filter((g) => g.sobeler.length);
    const teyinsiz = d.teyinsiz && !sozler.length ? `<a class="sobe-kart teyinsiz" href="${sobeUrl(TEYINSIZ)}"><span><b>Təyin olunmayıb</b>
      <small>Şöbəsi kameradakı yazılışdan bilinmir — əməkdaşların şöbəsini seçin</small></span><span class="say">${reqem(d.teyinsiz)}</span></a>` : '';
    qab.innerHTML = teyinsiz + (bloklar.map((g) => `<section class="sobe-qrup"><h2>${esc(g.ad)} <span class="alt-metn">${reqem(g.sobeler.length)}</span></h2>
      <div class="sobe-setka">${g.sobeler.map(kart).join('')}</div></section>`).join('')
      || `<div class="bos"><b>"${esc(SB.q)}" üzrə şöbə tapılmadı</b></div>`);
  };
  ciz();
  $('#s-q').addEventListener('input', debounce((e) => { SB.q = e.target.value; ciz(); }, 120));
}

// ---------------------------------------------------------------- bir şöbə: işçilər və funksiyalar
async function sobeSehife(id) {
  sehife.innerHTML = `<a class="geri" href="#/sobeler">${IKON.geri}Şöbələr</a><div id="sb"><div class="yuklenir">Yüklənir…</div></div>`;
  const qab = $('#sb');
  let d;
  let hamisi;
  try {
    [d, hamisi] = await Promise.all([api(`/api/sobeler/${encodeURIComponent(id)}`), api('/api/sobeler')]);
  } catch (e) {
    qab.innerHTML = xetaHtml(e);
    return;
  }
  if (!qab.isConnected) return;
  const teyinsiz = id === TEYINSIZ;
  qab.innerHTML = `
    <div class="sehife-bas"><div><h1>${esc(d.sobe.ad)}</h1><p>${d.sobe.ana ? `${esc(d.sobe.ana)} · ` : ''}${reqem(d.emekdaslar.length)} əməkdaş qeydi</p></div>
      <div class="sag">${teyinsiz ? '' : '<button class="dugme" type="button" id="sb-mez">Məzuniyyət yarat</button><button class="dugme esasli" type="button" id="sb-tabel" aria-expanded="false" aria-controls="sb-tabel-yer">Tabel yarat</button>'}</div></div>
    <div id="sb-tabel-yer"></div>
    <section class="kart"><div class="kart-bas"><h2>Əməkdaşlar</h2></div><div class="cedvel-qab">${d.emekdaslar.length ? `<table>
      <thead><tr><th>Əməkdaş</th><th>Vəzifə</th><th>Kameradakı yazılış</th><th></th></tr></thead>
      <tbody>${d.emekdaslar.map((e) => `<tr><td><a class="adam" href="${kartUrl(e.id)}">${avatar(e)}<div><b>${esc(tamAd(e))}</b></div></a></td>
        <td>${esc(e.vezife)}</td><td>${esc(e.sobe || '—')}${e.sobeMenbe === 'el' ? ' <span class="nisan info yox">əl ilə təyin olunub</span>' : ''}</td>
        <td class="r"><button class="dugme" type="button" data-sobe-dey="${esc(e.id)}">${teyinsiz ? 'Şöbə seç' : 'Şöbəni dəyiş'}</button></td></tr>`).join('')}</tbody></table>`
    : `<div class="bos"><b>${teyinsiz ? 'Hamısının şöbəsi təyin olunub' : 'Bu bölmədə əməkdaş yoxdur'}</b></div>`}</div></section>`;
  for (const b of $$('[data-sobe-dey]', qab)) {
    b.addEventListener('click', () => sobeSecPencere(d.emekdaslar.find((e) => e.id === b.dataset.sobeDey), d.sobe, hamisi.qruplar));
  }
  // tabel açıqdırsa, yeni məzuniyyət dərhal görünsün
  $('#sb-mez')?.addEventListener('click', () => mezuniyyetPencere({ siyahi: d.emekdaslar,
    sonra: () => { const yer = $('#sb-tabel-yer'); if (yer?.innerHTML) tabelQur(yer, d.sobe); } }));
  $('#sb-tabel')?.addEventListener('click', (ev) => {
    const yer = $('#sb-tabel-yer');
    const aciq = !yer.innerHTML;
    ev.currentTarget.setAttribute('aria-expanded', String(aciq));
    if (aciq) tabelQur(yer, d.sobe); else { TB.sorgu += 1; yer.innerHTML = ''; }
  });
}

function sobeSecPencere(e, sobe, qruplar) {
  const secili = sobe.id === TEYINSIZ ? e.teklif : sobe.id;
  const ad = (s) => `${s.ad}${s.ana ? ` — ${s.ana}` : ''}`;
  const d = pencere(`${pencereBas(tamAd(e))}
    <div class="forma"><label class="tam">Şöbə<select id="ss-sec"><option value="">Seçin…</option>${qruplar.map((g) => `<optgroup label="${esc(g.ad)}">${g.sobeler
    .map((s) => `<option value="${esc(s.id)}"${s.id === secili ? ' selected' : ''}>${esc(ad(s))}</option>`).join('')}</optgroup>`).join('')}</select></label></div>
    <div class="alt-metn">Kameradakı yazılış: ${esc(e.sobe || '—')}.${sobe.id === TEYINSIZ && e.teklif ? ' Seçilmiş şöbə sistemin təklifidir — yoxlayın.' : ''}
      Seçim yadda qalır və kameradan yeni siyahı gələndə dəyişmir.</div>
    <div class="xeta-yer"></div>
    <div class="dugmeler">${e.sobeMenbe === 'el' ? '<button class="dugme" type="button" id="ss-avto">Avtomatikə qaytar</button>' : ''}
      <button class="dugme" type="button" data-bagla>Ləğv et</button><button class="dugme esasli" type="button" id="ss-yaz">Yadda saxla</button></div>`);
  const yaz = (dugme, deyer) => gozleIsle(dugme, async () => {
    await postJson(`/api/emekdaslar/${encodeURIComponent(e.id)}/sobe`, { sobe: deyer });
    d.close();
    yonlendir();
  });
  $('#ss-yaz', d).addEventListener('click', (ev) => {
    const deyer = $('#ss-sec', d).value;
    if (!deyer) { $('.xeta-yer', d).innerHTML = xetaHtml('Şöbəni seçin'); return; }
    yaz(ev.currentTarget, deyer);
  });
  $('#ss-avto', d)?.addEventListener('click', (ev) => yaz(ev.currentTarget, ''));
}

// ---------------------------------------------------------------- tabel
function tabelQur(yer, sobe) {
  const buAy = () => { TB.bas = ayBasi(MEN.bugun); TB.son = ayinSonu(MEN.bugun.slice(0, 7)); };
  const kecenAy = () => { const s = gunEkle(ayBasi(MEN.bugun), -1); TB.bas = ayBasi(s); TB.son = s; };
  if (!TB.bas) buAy();
  yer.innerHTML = `<section class="kart tabel-kart"><div class="kart-bas"><h2>Tabel</h2>
      <button class="dugme" type="button" id="tb-excel">${IKON.excel}Excel yüklə</button></div>
    <div class="kart-ici"><div class="filtr-setri">
      <div class="seq" role="group" aria-label="Ay"><button type="button" id="tb-buay">Bu ay</button><button type="button" id="tb-kecen">Keçən ay</button></div>
      <input type="date" id="tb-bas" aria-label="Başlanğıc tarixi"><span class="alt-metn">—</span><input type="date" id="tb-son" aria-label="Son tarix">
    </div><div id="tb-netice"></div></div></section>`;
  const yukle = async () => {
    $('#tb-bas', yer).value = TB.bas;
    $('#tb-son', yer).value = TB.son;
    const qab = $('#tb-netice', yer);
    const sorgu = TB.sorgu += 1;          // tarix tez-tez dəyişəndə köhnə cavab yenisini əvəz etməsin
    const dugme = $('#tb-excel', yer);
    dugme.disabled = true;
    qab.classList.add('gozle');
    try {
      const t = await api(`/api/sobeler/${encodeURIComponent(sobe.id)}/tabel?bas=${TB.bas}&son=${TB.son}`);
      if (sorgu !== TB.sorgu || !qab.isConnected) return;
      qab.innerHTML = tabelHtml(t);
      dugme.disabled = !t.adam;
    } catch (e) {
      if (sorgu === TB.sorgu) qab.innerHTML = xetaHtml(e);
    } finally {
      if (sorgu === TB.sorgu) qab.classList.remove('gozle');
    }
  };
  $('#tb-buay', yer).addEventListener('click', () => { buAy(); yukle(); });
  $('#tb-kecen', yer).addEventListener('click', () => { kecenAy(); yukle(); });
  for (const a of ['bas', 'son']) {
    $(`#tb-${a}`, yer).addEventListener('change', (e) => { if (e.target.value) { TB[a] = e.target.value; yukle(); } });
  }
  $('#tb-excel', yer).addEventListener('click', (e) => excelEndir(`bas=${TB.bas}&son=${TB.son}`, e.currentTarget,
    `/api/sobeler/${encodeURIComponent(sobe.id)}/tabel/excel`));
  yukle();
}

function tabelHtml(t) {
  if (!t.adam) return '<div class="bos"><b>Bu aralıqda tabelə düşən əməkdaş yoxdur</b></div>';
  const xana = (x) => {
    const sinif = [x.isare && 'isareli', typeof x.deyer === 'string' && x.deyer && (MEZ_NOV.some(([, , kod]) => kod === x.deyer) ? 'h-mez' : `h-${x.deyer}`)].filter(Boolean).join(' ');
    return `<td class="${sinif}"${x.isare ? ` title="${esc(x.isare)}"` : ''}>${esc(x.deyer)}${x.isare ? `<span class="sr"> ${esc(x.isare)}</span>` : ''}</td>`;
  };
  const xeberdarliq = t.melumatsiz.length ? `<div class="qeyd-qutu tabel-qeyd">Bu iş günlərində heç bir əməkdaşın keçidi yoxdur: ${t.melumatsiz.map(tarixYaz).join(', ')}.
    Kamera sistemi işləməyibsə xanaları Excel-də doldurun, bayramdırsa "Bayram günləri"nə əlavə edin. Bu günlərə "q" yazılmır.</div>` : '';
  return `${xeberdarliq}<div class="tabel-legend"><span><b>i</b> istirahət</span><span><b>B</b> bayram</span><span><b>q</b> gəlməyib</span>${MEZ_NOV.map(([, ad, kod]) => `<span><b>${kod}</b> ${ad.toLocaleLowerCase('az')}</span>`).join('')}
      <span><i class="isareli"></i> yoxlanmalı xana: ${reqem(t.isareli)} (səbəb üçün üzərinə gəlin)</span></div>
    ${t.aylar.map((ay) => `<h3 class="tabel-ay">${esc(ay.basliq)}</h3><div class="cedvel-qab"><table class="tabel">
      <thead><tr><th>№</th><th class="ad">Soyadı, adı</th><th class="vz">Vəzifəsi</th>${ay.gunler.map((g) => `<th title="${tarixYaz(g)}, ${hefteQisa(g)}">${Number(g.slice(8))}</th>`).join('')}<th title="İşə çıxdığı günlərin sayı">Gün</th></tr></thead>
      <tbody>${ay.setirler.map((s, i) => `<tr><td>${i + 1}</td><td class="ad"><a href="${kartUrl(s.id)}">${esc(`${s.soyad} ${s.ad}`.trim())}</a>${s.aktiv ? '' : '<small>aktiv deyil</small>'}${s.kamerasiz ? '<small>paneldən əlavə olunub, kamera tanımır — əl ilə doldurun</small>' : ''}${s.qeydSayi > 1 ? `<small>${s.qeydSayi} qeyd birləşdirilib</small>` : ''}</td>
        <td class="vz">${esc(s.vezife)}</td>${s.xanalar.map(xana).join('')}<td><b>${s.isGunu}</b></td></tr>`).join('')}</tbody></table></div>`).join('')}`;
}

// ---------------------------------------------------------------- bayram təqvimi
async function bayramPencere() {
  const d = pencere(`${pencereBas('Bayram günləri')}
    <div class="alt-metn">Bayram və köçürülən istirahət günləri. Tabeldə "B" yazılır, Hesabatda həmin gün gəlməyən "gəlməyib" sayılmır.</div>
    <div class="forma"><label>Başlanğıc<input type="date" id="by-bas"></label><label>Son (bir gündürsə boş)<input type="date" id="by-son"></label>
      <label>Ad<input type="text" id="by-ad" maxlength="80" placeholder="Bayram"></label></div>
    <div class="xeta-yer"></div>
    <div class="dugmeler"><button class="dugme esasli" type="button" id="by-yaz">Əlavə et</button></div>
    <div id="by-siyahi"><div class="yuklenir">Yüklənir…</div></div>`);
  const yukle = async () => {
    const s = await api('/api/bayramlar');
    MEN.bayramlar = s.map((b) => b.tarix);
    const qab = $('#by-siyahi', d);
    if (!qab) return;
    qab.innerHTML = s.length ? `<ul class="tarixce sil-siyahi">${s.map((b) => `<li><span><b>${tarixYaz(b.tarix)}</b> ${hefteQisa(b.tarix)} · ${esc(b.ad)}</span>
      <button class="dugme" type="button" data-sil="${esc(b.tarix)}" aria-label="${tarixYaz(b.tarix)} bayramını sil">Sil</button></li>`).join('')}</ul>` : '<div class="bos">Bayram günü yoxdur</div>';
    for (const b of $$('[data-sil]', qab)) {
      b.addEventListener('click', () => gozleIsle(b, async () => { await api(`/api/bayramlar/${b.dataset.sil}`, { method: 'DELETE' }); await yukle(); }));
    }
  };
  $('#by-yaz', d).addEventListener('click', (ev) => gozleIsle(ev.currentTarget, async () => {
    await postJson('/api/bayramlar', { bas: $('#by-bas', d).value, son: $('#by-son', d).value, ad: $('#by-ad', d).value });
    for (const x of ['#by-bas', '#by-son', '#by-ad']) $(x, d).value = '';
    await yukle();
  }));
  yukle().catch((e) => { const q = $('#by-siyahi', d); if (q) q.innerHTML = xetaHtml(e); });
}

// ---------------------------------------------------------------- eyni adamın təkrar qeydləri
async function tekrarPencere() {
  const d = pencere(`${pencereBas('Təkrar qeydlər')}
    <div class="alt-metn">Adı və soyadı eyni olan qeydlər. Təsdiqlədiyiniz qeydlər tabeldə bir adam sayılır və keçidləri birlikdə hesablanır. Adaşdırlarsa "Ayrı adamlardır" seçin.</div>
    <div class="xeta-yer"></div><div id="tk-siyahi"><div class="yuklenir">Yüklənir…</div></div>`, { genis: true });
  const setir = (e) => `${avatar(e)}<span><b>${esc(tamAd(e))}</b><small>${esc([e.vezife, e.sobe, e.aktiv ? '' : 'aktiv deyil'].filter(Boolean).join(' · '))}</small></span>`;
  const yukle = async () => {
    const { teklif, tesdiq } = await api('/api/eyni-sexs');
    const qab = $('#tk-siyahi', d);
    if (!qab) return;
    qab.innerHTML = `${teklif.length ? teklif.map((q, i) => `<div class="tk-qrup" data-qrup="${i}">${q.map((e, j) => `<label class="tk-setir"><input type="checkbox" value="${j}" checked>${setir(e)}</label>`).join('')}
        <div class="dugmeler"><button class="dugme" type="button" data-redd>Ayrı adamlardır</button><button class="dugme esasli" type="button" data-tesdiq>Seçilənlər bir adamdır</button></div></div>`).join('')
      : '<div class="bos"><b>Baxılmamış təkrar qeyd yoxdur</b></div>'}
      ${tesdiq.length ? `<details><summary>Təsdiqlənənlər (${tesdiq.length})</summary>${tesdiq.map((t, i) => `<div class="tk-qrup">${t.qeydler.map((e) => `<div class="tk-setir">${setir(e)}</div>`).join('')}
        <div class="dugmeler"><button class="dugme" type="button" data-ayir="${i}">Ayır</button></div></div>`).join('')}</details>` : ''}`;
    const isle = (b, yol, govde) => b.addEventListener('click', () => gozleIsle(b, async () => { await postJson(yol, govde()); await yukle(); }));
    for (const x of $$('[data-qrup]', qab)) {
      const q = teklif[Number(x.dataset.qrup)];
      isle($('[data-tesdiq]', x), '/api/eyni-sexs', () => ({ idler: $$('input:checked', x).map((c) => q[Number(c.value)].id) }));
      isle($('[data-redd]', x), '/api/eyni-sexs/redd', () => ({ idler: q.map((e) => e.id) }));
    }
    for (const b of $$('[data-ayir]', qab)) isle(b, '/api/eyni-sexs/ayir', () => ({ esas: tesdiq[Number(b.dataset.ayir)].esas }));
  };
  // pəncərə bağlananda düymədəki say yenilənsin
  d.addEventListener('close', () => { if (location.hash === '#/sobeler') sobelerSehife(); }, { once: true });
  yukle().catch((e) => { const q = $('#tk-siyahi', d); if (q) q.innerHTML = xetaHtml(e); });
}

// ================================================================ 8. MƏZUNİYYƏT, ÖDƏNİŞLİ MƏZUNİYYƏT, EZAMİYYƏT
const MEZ_NOV = [['mezuniyyet', 'Məzuniyyət', 'M'], ['odenisli', 'Ödənişli məzuniyyət', 'ÖM'], ['ezamiyyet', 'Ezamiyyət', 'E']];
const MEZ_VEZIYYET = [['indi', 'Hazırda'], ['gelecek', 'Gələcək'], ['bitib', 'Bitmiş'], ['hamisi', 'Hamısı']];
const MZ = { q: '', nov: '', veziyyet: 'indi', siyahi: [], sehife: 0, olcu: 25 };
const mezNisan = (m) => `<span class="nisan info yox" title="${esc(m.novAd ?? m.ad)}">${esc(m.novAd ?? m.ad)}</span>`;
const mezTarix = (m) => (m.bas === m.son ? tarixYaz(m.bas) : `${tarixYaz(m.bas)} — ${tarixYaz(m.son)}`);

async function mezuniyyetlerSehife() {
  sehife.innerHTML = `
    <div class="sehife-bas"><div><h1>Məzuniyyətlər</h1><p>Məzuniyyət, ödənişli məzuniyyət və ezamiyyət günləri qayıb sayılmır, tabeldə M, ÖM və E yazılır.</p></div>
      <div class="sag"><button class="dugme esasli" type="button" id="m-yarat">${IKON_KADR.elave}Məzuniyyət yarat</button></div></div>
    <div class="filtr-setri">
      <label class="sahe">${IKON.axtar}<input type="search" id="m-q" placeholder="Ad, soyad, şöbə, qeyd…" value="${esc(MZ.q)}" aria-label="Axtarış"></label>
      <select id="m-nov" aria-label="Növ"><option value="">Bütün növlər</option>${MEZ_NOV.map(([k, ad]) => `<option value="${k}"${MZ.nov === k ? ' selected' : ''}>${ad}</option>`).join('')}</select>
    </div>
    <div class="filtr-setri" id="m-veziyyet"></div>
    <section class="kart"><div class="cedvel-qab cerceve" id="m-cedvel"><div class="yuklenir">Yüklənir…</div></div><div id="m-sehifeleme"></div></section>`;
  $('#m-yarat').addEventListener('click', () => mezuniyyetPencere({ sonra: mezuniyyetlerYukle }));
  $('#m-q').addEventListener('input', debounce((e) => { MZ.q = e.target.value; MZ.sehife = 0; mezuniyyetlerCiz(); }, 150));
  $('#m-nov').addEventListener('change', (e) => { MZ.nov = e.target.value; MZ.sehife = 0; mezuniyyetlerCiz(); });
  await mezuniyyetlerYukle();
}

async function mezuniyyetlerYukle() {
  const qab = $('#m-cedvel');
  if (!qab) return;
  try {
    MZ.siyahi = await api('/api/mezuniyyetler');
    if (qab.isConnected) mezuniyyetlerCiz();
  } catch (e) {
    qab.innerHTML = xetaHtml(e);
  }
}

function mezuniyyetlerCiz() {
  const qab = $('#m-cedvel');
  if (!qab) return;
  const sozler = sadeAd(MZ.q).split(/\s+/).filter(Boolean);
  const suzulen = MZ.siyahi.filter((m) => (!MZ.nov || m.nov === MZ.nov)
    && sozler.every((s) => sadeAd(`${m.ad} ${m.soyad} ${m.sobe} ${m.vezife} ${m.qeyd}`).includes(s)));
  const uygun = (k) => suzulen.filter((m) => k === 'hamisi' || m.veziyyet === k);
  $('#m-veziyyet').innerHTML = `<div class="seq" role="group" aria-label="Vəziyyət">${MEZ_VEZIYYET.map(([k, ad]) => `<button type="button" data-mv="${k}"
    class="${MZ.veziyyet === k ? 'aktiv' : ''}" aria-pressed="${MZ.veziyyet === k}">${ad}<span class="n">${uygun(k).length}</span></button>`).join('')}</div>`;
  for (const b of $$('[data-mv]')) b.addEventListener('click', () => { MZ.veziyyet = b.dataset.mv; MZ.sehife = 0; mezuniyyetlerCiz(); });
  const siyahi = uygun(MZ.veziyyet);
  MZ.sehife = Math.min(MZ.sehife, Math.max(0, Math.ceil(siyahi.length / MZ.olcu) - 1));
  const gorunen = siyahi.slice(MZ.sehife * MZ.olcu, (MZ.sehife + 1) * MZ.olcu);
  qab.innerHTML = siyahi.length ? mezuniyyetCedveli(gorunen, { adam: true })
    : `<div class="bos"><b>${MZ.siyahi.length ? 'Bu seçimə uyğun məzuniyyət yoxdur' : 'Hələ məzuniyyət yaradılmayıb'}</b></div>`;
  mezuniyyetDuymeleri(qab, gorunen, mezuniyyetlerYukle);
  sehifelemeQur($('#m-sehifeleme'), siyahi.length, MZ, () => {
    mezuniyyetlerCiz();
    qab.closest('.kart').scrollIntoView({ block: 'start', behavior: 'smooth' });
  });
}

/** Həm ümumi səhifə, həm əməkdaşın kartı üçün */
function mezuniyyetCedveli(siyahi, { adam = false } = {}) {
  return `<table><thead><tr>${adam ? '<th>Əməkdaş</th>' : ''}<th>Növ</th><th>Tarix</th><th class="r">İş günü</th><th>Qeyd</th><th></th></tr></thead>
    <tbody>${siyahi.map((m) => `<tr>
      ${adam ? `<td><a class="adam" href="${kartUrl(m.emekdas_id)}">${avatar({ ...m, id: m.emekdas_id })}<div><b>${esc(tamAd(m))}</b><span class="alt">${esc([m.vezife, m.sobe].filter(Boolean).join(' · '))}</span></div></a></td>` : ''}
      <td>${mezNisan(m)}</td>
      <td><b>${mezTarix(m)}</b><div class="alt">${{ indi: 'hazırda', gelecek: 'gələcək', bitib: 'bitib' }[m.veziyyet]} · ${reqem(m.gun)} gün</div></td>
      <td class="r">${reqem(m.isGunu)}</td>
      <td class="genis">${esc(m.qeyd)}<div class="alt">${esc(m.kim)}</div></td>
      <td class="r"><span class="mez-duymeler"><button class="dugme" type="button" data-mdey="${m.id}">Dəyiş</button>
        <button class="dugme" type="button" data-msil="${m.id}">Sil</button></span></td></tr>`).join('')}</tbody></table>`;
}

function mezuniyyetDuymeleri(qab, siyahi, sonra) {
  const tap = (id) => siyahi.find((m) => String(m.id) === id);
  for (const b of $$('[data-mdey]', qab)) b.addEventListener('click', () => mezuniyyetPencere({ m: tap(b.dataset.mdey), sonra }));
  for (const b of $$('[data-msil]', qab)) b.addEventListener('click', () => mezuniyyetSilPencere(tap(b.dataset.msil), sonra));
}

/**
 * Yaratma (emekdas — əvvəlcədən seçilmiş əməkdaş, siyahi — seçim üçün əməkdaşlar; yoxdursa hamısı) və dəyişmə (m) pəncərəsi.
 * sonra — uğurdan sonra çağırılır.
 */
async function mezuniyyetPencere({ m = null, emekdas = null, siyahi = null, sonra = () => {} } = {}) {
  let secili = m ? { id: m.emekdas_id, ad: m.ad, soyad: m.soyad } : emekdas;
  const sabit = Boolean(secili);
  const basliq = m ? 'Məzuniyyəti dəyiş' : 'Məzuniyyət yarat';
  let hamisi = siyahi ?? [];
  if (!sabit && !siyahi) {
    const gozle = pencere(`${pencereBas(basliq)}<div class="yuklenir">Yüklənir…</div>`);
    try {
      hamisi = await api('/api/emekdaslar');
    } catch (x) {
      pencere(`${pencereBas(basliq)}${xetaHtml(x)}`);
      return;
    }
    if (!gozle.open) return;
  }
  const d = pencere(`${pencereBas(basliq)}
    <form class="forma mez-forma" id="mf-forma" novalidate>
      ${sabit ? `<div class="mez-secili"><span class="alt-metn">Əməkdaş</span><b>${esc(tamAd(secili))}</b></div>`
    : `<label class="tam">Əməkdaş<input type="search" id="mf-q" placeholder="Ad və ya soyad yazın…" autocomplete="off"></label>
      <div class="mez-siyahi" id="mf-siyahi" role="group" aria-label="Əməkdaşlar"></div>`}
      <fieldset class="mez-novler"><legend>Növ</legend>${MEZ_NOV.map(([k, ad, kod]) => `<label><input type="radio" name="mf-nov" value="${k}"${(m?.nov ?? 'mezuniyyet') === k ? ' checked' : ''}>${ad} <span class="alt-metn">(${kod})</span></label>`).join('')}</fieldset>
      <label>Başlanğıc<input type="date" id="mf-bas" value="${esc(m?.bas ?? '')}" required></label>
      <label>Son gün (daxil)<input type="date" id="mf-son" value="${esc(m?.son ?? '')}" required></label>
      <label class="tam">Qeyd (məsələn, əmrin nömrəsi)<input type="text" id="mf-qeyd" maxlength="300" value="${esc(m?.qeyd ?? '')}" autocomplete="off"></label>
    </form>
    <div class="alt-metn" id="mf-say" role="status"></div>
    <div class="xeta-yer"></div>
    <div class="dugmeler"><button class="dugme" type="button" data-bagla>Ləğv et</button>
      <button class="dugme esasli" type="submit" form="mf-forma" id="mf-yaz">${m ? 'Yadda saxla' : 'Yarat'}</button></div>`);
  const [bas, son] = [$('#mf-bas', d), $('#mf-son', d)];
  const say = () => {
    let metn = '';
    if (bas.value && son.value && bas.value <= son.value) {
      let [gun, is] = [0, 0];
      for (let t = bas.value; t <= son.value && gun <= 366; t = gunEkle(t, 1)) { gun += 1; if (isGunu(t)) is += 1; }
      if (gun <= 366) metn = `${gun} gün, onlardan ${is} iş günü. Şənbə, bazar və bayram günləri tabeldə i və ya B qalır.`;
    }
    $('#mf-say', d).textContent = metn;
  };
  bas.addEventListener('change', () => { if (!son.value || son.value < bas.value) son.value = bas.value; say(); });
  son.addEventListener('change', say);
  say();
  if (!sabit) {
    const ciz = () => {
      const sozler = sadeAd($('#mf-q', d).value).split(/\s+/).filter(Boolean);
      const uygun = hamisi.filter((e) => sozler.every((s) => sadeAd(`${e.ad} ${e.soyad} ${e.vezife} ${e.sobe}`).includes(s)));
      // seçilən əməkdaş axtarış dəyişəndə gizli qalmasın: siyahının əvvəlində saxlanılır
      const gorunen = [...(secili ? [secili] : []), ...uygun.filter((e) => e.id !== secili?.id)].slice(0, 30);
      const qalan = uygun.filter((e) => e.id !== secili?.id).length + (secili ? 1 : 0) - gorunen.length;
      $('#mf-siyahi', d).innerHTML = gorunen.map((e, i) => `<label class="mez-adam"><input type="radio" name="mf-adam" value="${i}"${e.id === secili?.id ? ' checked' : ''}>
        <span><b>${esc(tamAd(e))}</b><small>${esc([e.vezife, e.sobe].filter(Boolean).join(' · '))}</small></span></label>`).join('')
        + (qalan > 0 ? `<div class="alt-metn">daha ${reqem(qalan)} nəfər — axtarışı dəqiqləşdirin</div>` : '')
        || '<div class="bos">Əməkdaş tapılmadı</div>';
      for (const r of $$('[name="mf-adam"]', d)) r.addEventListener('change', () => { secili = gorunen[Number(r.value)]; });
    };
    ciz();
    $('#mf-q', d).addEventListener('input', debounce(ciz, 120));
    $('#mf-q', d).focus();
  }
  $('#mf-forma', d).addEventListener('submit', (ev) => {
    ev.preventDefault();
    gozleIsle($('#mf-yaz', d), async () => {
      if (!secili) throw new Error('Əməkdaşı seçin');
      const govde = { emekdas_id: secili.id, nov: $('[name="mf-nov"]:checked', d).value, bas: bas.value, son: son.value, qeyd: $('#mf-qeyd', d).value };
      if (m) await api(`/api/mezuniyyetler/${m.id}`, { method: 'PUT', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(govde) });
      else await postJson('/api/mezuniyyetler', govde);
      d.close();
      await sonra();
    });
  });
}

function mezuniyyetSilPencere(m, sonra) {
  const d = pencere(`${pencereBas('Məzuniyyəti sil')}
    <p><b>${esc(tamAd(m))}</b> — ${esc(m.novAd)}, ${mezTarix(m)} silinsin?</p>
    <div class="alt-metn">Bu günlər yenidən adi iş günü sayılacaq: işə gəlməyibsə, "gəlməyib" və tabeldə "q" ola bilər.</div>
    <div class="xeta-yer"></div>
    <div class="dugmeler"><button class="dugme" type="button" data-bagla>Ləğv et</button>
      <button class="dugme tehlukeli" type="button" id="ms-sil">${IKON_KADR.sil}Sil</button></div>`);
  $('#ms-sil', d).addEventListener('click', (ev) => gozleIsle(ev.currentTarget, async () => {
    await api(`/api/mezuniyyetler/${m.id}`, { method: 'DELETE' });
    d.close();
    await sonra();
  }));
}

/** Əməkdaşın kartındakı "Məzuniyyət və ezamiyyət" bölməsi */
async function mezuniyyetBlokuYukle(e) {
  const qab = $('#m-blok');
  if (!qab) return;
  try {
    const s = await api(`/api/mezuniyyetler?emekdas=${encodeURIComponent(e.id)}`);
    if (!qab.isConnected) return;
    qab.innerHTML = s.length ? mezuniyyetCedveli(s) : '<div class="bos">Məzuniyyət və ezamiyyət yoxdur</div>';
    // dəyişiklik bu günün vəziyyətinə və tarixçəyə də təsir edir — kart bütöv yenilənir
    mezuniyyetDuymeleri(qab, s, () => emekdasSehife(e.id));
  } catch (x) {
    qab.innerHTML = xetaHtml(x);
  }
}

// ================================================================ yönləndirmə
async function yonlendir() {
  clearInterval(taymer);
  taymer = null;
  ipucuGizle();
  cekmeceBagla(false);
  const [, yol = 'umumi', param] = (location.hash || '#/umumi').split('/');
  const nav = { emekdas: 'emekdaslar', sobe: 'sobeler' }[yol] ?? yol;
  for (const a of $$('.nav a')) {
    a.classList.toggle('aktiv', a.dataset.nav === nav);
    if (a.dataset.nav === nav) a.setAttribute('aria-current', 'page'); else a.removeAttribute('aria-current');
  }
  window.scrollTo(0, 0);
  if (yol === 'emekdaslar') return emekdaslarSehife();
  if (yol === 'emekdas' && param) return emekdasSehife(decodeURIComponent(param));
  if (yol === 'hesabat') return hesabatSehife();
  if (yol === 'kecidler') return kecidlerSehife();
  if (yol === 'hadiseler') return hadiselerSehife();
  if (yol === 'qrafikler') return qrafiklerSehife();
  if (yol === 'sobeler') return sobelerSehife();
  if (yol === 'mezuniyyetler') return mezuniyyetlerSehife();
  if (yol === 'sobe' && param) return sobeSehife(decodeURIComponent(param));
  if (location.hash && location.hash !== '#/umumi') history.replaceState(null, '', '#/umumi');
  return umumiSehife();
}

async function sistemYenile() {
  try {
    const u = await api(`/api/umumi?bas=${MEN.bugun}&son=${MEN.bugun}`);
    sistemYaz(u.siqnal, u.aktivEmekdas, u.siqnallar);
  } catch { /* növbəti dəfə */ }
}

async function basla() {
  try {
    MEN = await api('/api/men');
  } catch {
    return;
  }
  $('#istifadeci').textContent = MEN.ad;
  $('#ist-herf').textContent = MEN.ad.slice(0, 2).toUpperCase();
  $('#ist-rol').textContent = MEN.rol === 'admin' ? 'administrator' : 'HR';
  temaQur();
  $('#cixis').addEventListener('click', async () => {
    await api('/api/cixis', { method: 'POST' }).catch(() => {});
    location.replace('/giris');
  });
  window.addEventListener('hashchange', yonlendir);
  window.addEventListener('resize', debounce(qrafikYeniden, 200));
  setInterval(() => { if (!document.hidden) sistemYenile(); }, 60_000);
  sistemYenile();
  yonlendir();
}

basla();
