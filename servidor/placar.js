// DIREITA x ESQUERDA: cada vitória online vale 1 ponto para o lado que a pessoa escolheu. Os dois lados seguem exatamente as mesmas regras.
// Guarda no banco (DATABASE_URL); sem banco, só na memória (testes). Do jogador só ficam: código embaralhado, apelido sorteado, lado e pontos.
import { createHash } from 'node:crypto';
const SEMANA = +process.env.SEMANA || 7 * 864e5, BASE = +process.env.BASE || Date.UTC(2027, 0, 3, 23);          // a apuração é domingo, 20h de Brasília
const MIN_LUTA = +process.env.MIN_LUTA || 12000, MIN_FUGA = +process.env.MIN_FUGA || 20000, MAX_PAR = +process.env.MAX_PAR || 10, NOMES = 24;
export const temporada = (a = Date.now()) => Math.max(1, Math.floor((a - BASE) / SEMANA) + 1);
const fecha = n => BASE + n * SEMANA, emb = id => createHash('sha256').update('brasil-fight:' + id).digest('hex').slice(0, 32);
let g = { t: temporada(), e: 0, d: 0, hist: [] }, gente = new Map(), sujos = new Set(), geralSujo = false, pronto = false, espera = [], bd = null, cache = null, cacheEm = 0, gravando = false; const pares = new Map();
const pts = p => p.t === g.t ? p.p : 0;
const ordena = l => [...gente.values()].filter(p => p.l === l && pts(p) > 0).sort((a, b) => b.p - a.p || a.em - b.em);
const linha = p => ({ n: p.n, p: pts(p), v: p.v });
// virou a semana: guarda quem venceu e zera os pontos
function vira() {
  const n = temporada(); if (n <= g.t) return;
  if (g.e + g.d > 0) { const m = l => { const x = ordena(l)[0]; return x ? linha(x) : null; }; g.hist.unshift({ t: g.t, e: g.e, d: g.d, l: g.e > g.d ? 'e' : g.d > g.e ? 'd' : '', me: m('e'), md: m('d') }); g.hist.length = Math.min(g.hist.length, 52); }
  g.t = n; g.e = g.d = 0; geralSujo = true; cache = null; pares.clear();
}
export function resumo() {
  vira(); const a = Date.now(); if (cache && a - cacheEm < 2000) return { ...cache, falta: Math.max(0, Math.round((fecha(g.t) - a) / 1000)) };
  const E = ordena('e'), D = ordena('d'); cacheEm = a; cache = { ok: pronto ? 1 : 0, t: g.t, e: g.e, d: g.d, ge: E.length, gd: D.length, tope: E.slice(0, 5).map(linha), topd: D.slice(0, 5).map(linha), ultima: g.hist[0] || null, taca: [g.hist.filter(h => h.l === 'e').length, g.hist.filter(h => h.l === 'd').length] };
  return resumo();
}
export function eu(w) { const p = gente.get(w.eu); if (!p) return null; const q = pts(p); return { t: 'eu', l: p.l, n: p.n, p: q, v: p.v, j: p.j, pos: q ? ordena(p.l).indexOf(p) + 1 : 0, trava: q > 0 }; }
export const cracha = w => { const p = gente.get(w.eu); return p ? { n: p.n, l: p.l, p: pts(p) } : null; };
// a pessoa diz quem é. Quem já pontuou na semana só muda de lado depois da apuração
export function perfil(w, m) {
  if (!/^[0-9a-f]{32}$/.test(m.id || '') || !['e', 'd'].includes(m.l) || !Array.isArray(m.n) || m.n.length !== 3 || !m.n.every(Number.isInteger) || m.n[0] < 0 || m.n[0] >= NOMES || m.n[1] < 0 || m.n[1] >= NOMES || m.n[2] < 10 || m.n[2] > 99) return;
  const k = emb(m.id); if (w.eu && w.eu !== k) return; w.eu = k; if (!pronto) { w.ficha = m; return; } vira(); w.ficha = null;
  let p = gente.get(k); if (!p) { if (gente.size > 200000) return; gente.set(k, p = { k, n: m.n, l: m.l, t: g.t, p: 0, v: 0, j: 0, em: Date.now() }); }
  if (pts(p) === 0) p.l = m.l; if (p.n.join() !== m.n.join()) p.n = m.n; if (p.j) sujos.add(k); cache = null; return eu(w);
}
// ---- as lutas: um papel por dupla ----
export function dupla(a, b) { a.papel = b.papel = { w: [a, b], vai: [0, 0], ini: 0, fim: [null, null], feita: 0 }; a.meu = 0; b.meu = 1; }
export function comeca(w, m) { const P = w.papel; if (!P || !Number.isInteger(m.n) || m.n <= P.feita || m.n > 9999) return; P.vai[w.meu] = m.n; if (P.vai[0] === P.vai[1]) { P.ini = Date.now(); P.fim = [null, null]; } }
export function fim(w, m) { const P = w.papel; if (!P || !P.ini || m.n !== P.vai[0] || P.vai[0] !== P.vai[1] || m.n <= P.feita || ![0, 1].includes(m.v)) return; P.fim[w.meu] ??= m.v; if (P.fim[0] !== null && P.fim[1] !== null) fecha_luta(P, P.fim[0] === P.fim[1] ? P.fim[0] : -1, MIN_LUTA); }
// quem foge no meio perde; quem foge depois do fim não apaga a vitória do outro
export function saiu(w) { const P = w.papel; if (!P) return; for (const x of P.w) x.papel = null; if (!P.ini || P.vai[0] !== P.vai[1] || P.vai[0] <= P.feita) return; const o = 1 - w.meu, f = P.fim[o]; fecha_luta(P, f !== null ? f : o, f !== null ? MIN_LUTA : MIN_FUGA); }
function fecha_luta(P, v, min) {
  const dur = Date.now() - P.ini; P.feita = P.vai[0]; P.ini = 0; if (v < 0) return avisa(P, v, 'nao-bateu'); if (dur < min) return avisa(P, v, 'curta');
  const A = P.w[v].eu, B = P.w[1 - v].eu; if (!A) return avisa(P, v, 'sem-lado'); if (!B || A === B) return avisa(P, v, 'rival-sem-lado');
  const f = () => { vira(); const q = [A, B].sort().join() + new Date().toISOString().slice(0, 10), c = pares.get(q) || 0, p = gente.get(A), r = gente.get(B); if (!p || !r) return avisa(P, v, 'sem-lado'); if (c >= MAX_PAR) return avisa(P, v, 'limite'); pares.set(q, c + 1);
    if (p.t !== g.t) { p.t = g.t; p.p = 0; } p.p++; p.v++; p.j++; r.j++; p.em = Date.now(); g[p.l]++; sujos.add(A); sujos.add(B); geralSujo = true; cache = null; avisa(P, v, '', p.l); };
  pronto ? f() : espera.push(f);
}
const diz = (w, o) => { if (w.readyState === 1) w.send(JSON.stringify(o)); };
function avisa(P, v, por, l = '') { for (const w of P.w) { diz(w, { t: 'ponto', v, l, por, e: g.e, d: g.d }); const q = eu(w); if (q) diz(w, q); } }
// ---- banco ----
export async function liga(aviso) {
  const url = process.env.DATABASE_URL; if (!url) { pronto = true; console.log('placar: sem banco, so na memoria'); return; }
  const { default: pg } = await import('pg'); bd = new pg.Pool({ connectionString: url, max: 2, connectionTimeoutMillis: 8000 }); bd.on('error', e => console.error('banco', e.message));
  for (; ;) try {
    await bd.query('create table if not exists geral(k text primary key, v jsonb not null)'); await bd.query('create table if not exists gente(k text primary key, v jsonb not null)');
    const a = (await bd.query("select v from geral where k='placar'")).rows[0]; if (a) g = a.v; for (const r of (await bd.query('select v from gente')).rows) gente.set(r.v.k, r.v); break;
  } catch (e) { console.error('banco ainda nao:', e.message); await new Promise(r => setTimeout(r, 5000)); }
  pronto = true; vira(); aviso(); for (const f of espera.splice(0)) f(); console.log('placar: banco ligado,', gente.size, 'pessoas'); setInterval(() => guarda(), 4000).unref();
}
export async function guarda() {
  if (!bd || !pronto || gravando || !(sujos.size || geralSujo)) return; gravando = true; const s = [...sujos].slice(0, 500), gs = geralSujo; for (const k of s) sujos.delete(k); geralSujo = false; let c;
  try { c = await bd.connect(); await c.query('begin'); if (s.length) await c.query('insert into gente(k,v) select x->>\'k\', x from jsonb_array_elements($1::jsonb) x on conflict(k) do update set v=excluded.v', [JSON.stringify(s.map(k => gente.get(k)))]); if (gs) await c.query("insert into geral(k,v) values('placar',$1) on conflict(k) do update set v=excluded.v", [JSON.stringify(g)]); await c.query('commit'); }
  catch (e) { console.error('nao gravou', e.message); for (const k of s) sujos.add(k); geralSujo ||= gs; try { await c?.query('rollback'); } catch { } } finally { c?.release(); gravando = false; }
}
