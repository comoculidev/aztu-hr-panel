// Məzuniyyət, ödənişli məzuniyyət və ezamiyyət API-si (apiRouter-in sessiya qatından sonra qoşulur).
import express from 'express';
import { mezuniyyetDeyis, mezuniyyetSil, mezuniyyetSiyahisi, mezuniyyetYarat } from './mezuniyyet.js';

const str = (v, maks = 300) => (typeof v === 'string' ? v.trim().slice(0, maks) : '');
const idOxu = (v) => (/^\d{1,15}$/.test(v) ? Number(v) : 0);

export function mezuniyyetRouter(db, log = console) {
  const r = express.Router();
  const yoxdur = (res) => res.status(404).json({ xeta: 'Məzuniyyət tapılmadı' });

  // ?emekdas=id — yalnız həmin adam
  r.get('/mezuniyyetler', (req, res) => {
    res.json(mezuniyyetSiyahisi(db, { emekdas: str(req.query.emekdas) }));
  });

  // {emekdas_id, nov: mezuniyyet | odenisli | ezamiyyet, bas, son, qeyd}
  r.post('/mezuniyyetler', (req, res) => {
    const id = mezuniyyetYarat(db, req.body, req.istifadeci.ad);
    log.info(`məzuniyyət: ${req.istifadeci.ad} — #${id} yaratdı (${req.body.nov}, ${req.body.bas}…${req.body.son})`);
    res.status(201).json({ id });
  });

  r.put('/mezuniyyetler/:id', (req, res) => {
    const id = idOxu(req.params.id);
    if (!mezuniyyetDeyis(db, id, req.body, req.istifadeci.ad)) return yoxdur(res);
    log.info(`məzuniyyət: ${req.istifadeci.ad} — #${id} dəyişdi (${req.body.nov}, ${req.body.bas}…${req.body.son})`);
    res.json({ ok: true });
  });

  r.delete('/mezuniyyetler/:id', (req, res) => {
    const id = idOxu(req.params.id);
    if (!mezuniyyetSil(db, id)) return yoxdur(res);
    log.info(`məzuniyyət: ${req.istifadeci.ad} — #${id} silindi`);
    res.json({ ok: true });
  });

  return r;
}
