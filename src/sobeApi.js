// Şöbələr, tabel, bayram təqvimi və təkrar qeydlər API-si (apiRouter-in sessiya qatından sonra qoşulur).
import express from 'express';
import { bayramSil, bayramSiyahisi, bayramYaz } from './bayram.js';
import { gunler } from './davamiyyet.js';
import { eyniAyir, eyniRedd, eyniSiyahi, eyniTesdiq } from './eyniSexs.js';
import { araliq, emekdasSec } from './hesabat.js';
import { TEYINSIZ, sobeAl, sobeQruplari, sobeXeritesi, sobeYaz } from './sobe.js';
import { tabelQur } from './tabel.js';
import { tabelExcel } from './tabelExcel.js';

const asinxron = (f) => (req, res, next) => Promise.resolve(f(req, res, next)).catch(next);
const str = (v, maks = 200) => (typeof v === 'string' ? v.trim().slice(0, maks) : '');

export function sobeRouter(db, k, log = console) {
  const r = express.Router();
  const yoxdur = (res) => res.status(404).json({ xeta: 'Şöbə tapılmadı' });

  r.get('/sobeler', (req, res) => {
    const tap = sobeXeritesi(db);
    const say = new Map();
    for (const e of emekdasSec(db)) {
      const id = tap(e).sobe?.id ?? TEYINSIZ;
      say.set(id, (say.get(id) ?? 0) + 1);
    }
    res.json({ qruplar: sobeQruplari((id) => say.get(id) ?? 0), teyinsiz: say.get(TEYINSIZ) ?? 0,
      tekrarTeklif: eyniSiyahi(db).teklif.length });
  });

  r.get('/sobeler/:id', (req, res) => {
    const sobe = req.params.id === TEYINSIZ ? { id: TEYINSIZ, ad: 'Təyin olunmayıb', ana: '' } : sobeAl(req.params.id);
    if (!sobe) return yoxdur(res);
    const tap = sobeXeritesi(db);
    const emekdaslar = emekdasSec(db).map((e) => ({ e, t: tap(e) }))
      .filter(({ t }) => (t.sobe?.id ?? TEYINSIZ) === sobe.id)
      .map(({ e, t }) => ({ ...e, sobeMenbe: t.menbe, teklif: t.teklif?.id ?? null }));
    res.json({ sobe, emekdaslar });
  });

  // {sobe: id} — HR-in təyini; {sobe: ''} — təyin silinir, kameradakı yazılış işləyir
  r.post('/emekdaslar/:id/sobe', (req, res) => {
    const e = db.prepare('SELECT id, ad, soyad FROM emekdaslar WHERE id = ?').get(req.params.id);
    if (!e) return res.status(404).json({ xeta: 'Əməkdaş tapılmadı' });
    const sobe = str(req.body?.sobe);
    sobeYaz(db, { emekdasId: e.id, sobe, kim: req.istifadeci.ad });
    log.info(`şöbə: ${req.istifadeci.ad} — ${e.ad} ${e.soyad}: ${sobe ? sobeAl(sobe).ad : 'avtomatik'}`);
    res.json({ ok: true });
  });

  r.get('/sobeler/:id/tabel', (req, res) => {
    const sobe = sobeAl(req.params.id);
    if (!sobe) return yoxdur(res);
    const { bas, son } = araliq(req.query);
    res.json(tabelQur(db, k, sobe, bas, son));
  });

  r.get('/sobeler/:id/tabel/excel', asinxron(async (req, res) => {
    const sobe = sobeAl(req.params.id);
    if (!sobe) return yoxdur(res);
    const { bas, son } = araliq(req.query);
    const buf = await tabelExcel(tabelQur(db, k, sobe, bas, son), { istifadeci: req.istifadeci.ad });
    const ad = `tabel_${sobe.id.slice(0, 60)}_${bas}_${son}.xlsx`;
    log.info(`tabel: ${req.istifadeci.ad} — ${ad}`);
    res.set({
      'Content-Type': 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
      'Content-Disposition': `attachment; filename="${ad}"`,
    }).send(Buffer.from(buf));
  }));

  // ---------------------------------------------------------------- bayram təqvimi
  r.get('/bayramlar', (req, res) => {
    res.json(bayramSiyahisi(db));
  });

  r.post('/bayramlar', (req, res) => {
    const [bas, son] = [str(req.body?.bas, 10), str(req.body?.son, 10)];
    const say = bayramYaz(db, { bas, son, ad: str(req.body?.ad, 80), kim: req.istifadeci.ad }, gunler);
    log.info(`bayram: ${req.istifadeci.ad} — ${bas}${son && son !== bas ? `…${son}` : ''} (${say} gün)`);
    res.json({ say });
  });

  r.delete('/bayramlar/:tarix', (req, res) => {
    if (!bayramSil(db, req.params.tarix)) return res.status(404).json({ xeta: 'Bayram tapılmadı' });
    log.info(`bayram: ${req.istifadeci.ad} — ${req.params.tarix} silindi`);
    res.json({ ok: true });
  });

  // ---------------------------------------------------------------- eyni adamın təkrar qeydləri
  r.get('/eyni-sexs', (req, res) => {
    const tap = sobeXeritesi(db);
    const qisa = (e) => ({ id: e.id, ad: e.ad, soyad: e.soyad, vezife: e.vezife, aktiv: e.aktiv, sekil_var: e.sekil_var,
      sobe: tap(e).sobe?.ad ?? e.sobe });
    const { teklif, tesdiq } = eyniSiyahi(db);
    res.json({ teklif: teklif.map((q) => q.map(qisa)), tesdiq: tesdiq.map((t) => ({ esas: t.esas, qeydler: t.qeydler.map(qisa) })) });
  });

  r.post('/eyni-sexs', (req, res) => {
    const say = eyniTesdiq(db, req.body?.idler, req.istifadeci.ad);
    log.info(`təkrar qeyd: ${req.istifadeci.ad} — ${say} qeyd bir adam kimi təsdiqləndi`);
    res.json({ say });
  });

  r.post('/eyni-sexs/redd', (req, res) => {
    eyniRedd(db, req.body?.idler, req.istifadeci.ad);
    log.info(`təkrar qeyd: ${req.istifadeci.ad} — ayrı adamlar kimi qeyd olundu`);
    res.json({ ok: true });
  });

  r.post('/eyni-sexs/ayir', (req, res) => {
    const say = eyniAyir(db, str(req.body?.esas, 300));
    if (!say) return res.status(404).json({ xeta: 'Qrup tapılmadı' });
    log.info(`təkrar qeyd: ${req.istifadeci.ad} — ${say} qeyd ayrıldı`);
    res.json({ ok: true });
  });

  return r;
}
