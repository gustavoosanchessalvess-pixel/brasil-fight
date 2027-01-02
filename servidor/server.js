// SALAS DO BRASIL FIGHT: junta duas pessoas (partida rápida ou código) e repassa o que uma manda para a outra. O ranking Direita x Esquerda fica em placar.js.
import http from 'node:http'; import { WebSocketServer } from 'ws'; import * as placar from './placar.js';
const PORTA = +process.env.PORT || 8788, LETRAS = 'ABCDEFGHJKLMNPQRSTUVWXYZ', MAX = 400;
const MUDO_LUTA = +process.env.MUDO_LUTA || 45000, MUDO_ESPERA = +process.env.MUDO_ESPERA || 180000, CHAMA = +process.env.CHAMA || 5000;
const ORIGENS = /^(https:\/\/brasil-?fight(-[a-z0-9]+)?\.onrender\.com|http:\/\/(localhost|127\.0\.0\.1)(:\d+)?)$/;
const ATRASO = +process.env.ATRASO || 0;                    // só nos testes: imita internet longe (ms, com tremida)
const salas = new Map(), fila = [];
const manda = (w, o) => { if (w.readyState === 1) w.send(JSON.stringify(o)); };
const codigo = () => { for (let k = 0; k < 99; k++) { let c = ''; for (let i = 0; i < 4; i++) c += LETRAS[Math.random() * LETRAS.length | 0]; if (!salas.has(c)) return c; } };
const srv = http.createServer((q, r) => { if (q.url.split('?')[0] === '/ranking') { r.writeHead(200, { 'content-type': 'application/json', 'cache-control': 'no-store', 'access-control-allow-origin': '*', 'cross-origin-resource-policy': 'cross-origin' }); return r.end(JSON.stringify({ ...placar.resumo(), gente: wss.clients.size })); } const ok = q.url === '/' || q.url === '/vivo'; r.writeHead(ok ? 200 : 404, { 'content-type': 'application/json', 'cache-control': 'no-store' }); r.end(ok ? JSON.stringify({ ok: 1, pessoas: wss.clients.size, salas: salas.size }) : '{}'); });
const wss = new WebSocketServer({ server: srv, maxPayload: 16 * 1024, perMessageDeflate: false, verifyClient: i => (!i.origin || ORIGENS.test(i.origin)) && wss.clients.size < MAX });
function larga(w) {                                        // sai de onde estiver e avisa o rival
  const i = fila.indexOf(w); if (i >= 0) fila.splice(i, 1);
  if (w.cod && salas.get(w.cod) === w) salas.delete(w.cod); w.cod = null; w.chamado = 0;
  placar.saiu(w); const p = w.par; w.par = null; if (p) { p.par = null; manda(p, { t: 'saiu' }); }
}
function junta(a, b, cod) { for (const w of [a, b]) { const i = fila.indexOf(w); if (i >= 0) fila.splice(i, 1); w.chamado = 0; } if (a.cod) salas.delete(a.cod); a.cod = null; a.par = b; b.par = a; a.ult = b.ult = Date.now(); placar.dupla(a, b); const q = [placar.cracha(a), placar.cracha(b)]; manda(a, { t: 'dupla', lado: 0, cod, q }); manda(b, { t: 'dupla', lado: 1, cod, q }); }
// partida rápida: aba escondida não responde, então quem estava esperando prova que está ali antes de juntar
function procura(w) { const o = fila.find(q => q !== w && q.v === w.v && !q.chamado && q.readyState === 1); if (!o) return; o.chamado = w.chamado = Date.now(); o.com = w; w.com = o; manda(o, { t: 'chama' }); }
const versao = v => String(v ?? '').slice(0, 12);
wss.on('connection', w => {
  w.ult = Date.now(); w.fichas = 200; w.tz = w.ult; w.par = null; w.on('error', () => { }); w.on('close', () => larga(w));
  w.on('message', (d, bin) => { try { recebe(w, d, bin); } catch (e) { console.error('mensagem', e.message); } });
});
function recebe(w, d, bin) {
  const a = Date.now(); w.fichas = Math.min(300, w.fichas + (a - w.tz) * .15); w.tz = a; if (--w.fichas < 0) { if (w.fichas < -600) w.close(1008, 'muita mensagem'); return; }   // 150 por segundo, com folga
  if (bin) { w.ult = a; const p = w.par; if (!p || p.readyState !== 1 || p.bufferedAmount > 65536) return; if (ATRASO) { const q = w.saida = Math.max(w.saida || 0, a + ATRASO + Math.random() * ATRASO * .3); setTimeout(() => p.readyState === 1 && p.send(d), q - a); } else p.send(d); return; }
  let m; try { m = JSON.parse(d); } catch { return; } if (!m || typeof m !== 'object') return;
  w.ult = a;
  if (m.t === 'r') { if (w.par && m.d && typeof m.d === 'object') manda(w.par, { t: 'r', d: m.d }); return; }
  if (m.t === 'perfil') { const q = placar.perfil(w, m); if (q) manda(w, q); return; }
  if (m.t === 'comeca') { placar.comeca(w, m); return; }
  if (m.t === 'fim') { placar.fim(w, m); return; }
  if (m.t === 'ping') return;                              // sinal de vida
  if (m.t === 'aqui') { const o = w.com; if (w.chamado && o?.com === w && o.readyState === 1 && fila.includes(o)) { w.com = o.com = null; junta(w, o, ''); } return; }
  if (m.t === 'sai') { larga(w); return; }
  if (m.t === 'rapida') { larga(w); w.v = versao(m.v); fila.push(w); manda(w, { t: 'fila', n: wss.clients.size }); procura(w); return; }
  if (m.t === 'cria') { larga(w); w.v = versao(m.v); const c = codigo(); if (!c) return manda(w, { t: 'erro', e: 'lotado' }); w.cod = c; salas.set(c, w); manda(w, { t: 'sala', cod: c }); return; }
  if (m.t === 'entra') { larga(w); w.v = versao(m.v); const c = String(m.cod ?? '').toUpperCase().slice(0, 4), o = salas.get(c); if (!o || o.readyState !== 1 || o === w) return manda(w, { t: 'erro', e: 'sem-sala' }); if (o.v !== w.v) return manda(w, { t: 'erro', e: 'versao' }); junta(o, w, c); }
}
setInterval(() => {
  const a = Date.now();
  for (const w of wss.clients) if (a - w.ult > (w.par ? MUDO_LUTA : MUDO_ESPERA)) { larga(w); w.terminate(); }
  for (const w of [...fila]) if (w.chamado && a - w.chamado > CHAMA) { const o = w.com; w.chamado = 0; w.com = null; if (o) { o.chamado = 0; o.com = null; } const mudo = a - w.ult > CHAMA - 500 ? w : o; if (mudo) { const i = fila.indexOf(mudo); if (i >= 0) { fila.splice(i, 1); fila.push(mudo); } } }
  for (const w of [...fila]) if (!w.chamado) procura(w);
}, 1000).unref();
let gente = 0; setInterval(() => { if (wss.clients.size !== gente) { gente = wss.clients.size; for (const w of fila) manda(w, { t: 'gente', n: gente }); } }, 3000).unref();
placar.liga(() => { for (const w of wss.clients) if (w.ficha) { const q = placar.perfil(w, w.ficha); if (q) manda(w, q); } });
srv.listen(PORTA, () => console.log('salas na porta', PORTA));
process.on('SIGTERM', async () => { await placar.guarda(); for (const w of wss.clients) w.close(1012, 'reinicio'); srv.close(() => process.exit(0)); setTimeout(() => process.exit(0), 3000).unref(); });
