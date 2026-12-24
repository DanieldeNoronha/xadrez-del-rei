// Conversa com o Stockfish, que roda em segundo plano no próprio navegador.
import { NIVEIS, escolhe, leInfo } from './niveis.js';
let w, pronto, ouvinte, fila = Promise.resolve();
function inicia() {
  if (pronto) return pronto;
  pronto = new Promise((ok, erro) => {
    w = new Worker(import.meta.env.BASE_URL + 'engine/stockfish-19-lite-single.js');
    w.onerror = (e) => { pronto = null; erro(new Error(e.message || 'falha ao carregar')); };
    ouvinte = (t) => { if (t === 'uciok') w.postMessage('isready'); if (t === 'readyok') ok(); };
    w.onmessage = (e) => String(e.data).split('\n').forEach((t) => ouvinte?.(t.trim()));
    w.postMessage('uci');
  });
  return pronto;
}
function busca(lances, { prof, linhas = 1, ms }, sinal) {
  const tarefa = async () => {
    await inicia();
    if (sinal?.aborted) return null;
    return new Promise((ok) => {
      const L = []; const para = () => w.postMessage('stop'); sinal?.addEventListener('abort', para, { once: true });
      ouvinte = (t) => {
        const i = leInfo(t); if (i) L[i.i] = i;
        if (t.startsWith('bestmove')) {
          ouvinte = null; sinal?.removeEventListener('abort', para);
          const b = t.split(' ')[1]; const r = L.filter(Boolean); if (!r.length) r.push({ lance: b, cp: 0 });
          ok(sinal?.aborted ? null : r);
        }
      };
      w.postMessage('setoption name MultiPV value ' + linhas);
      w.postMessage('position startpos' + (lances.length ? ' moves ' + lances.join(' ') : ''));
      w.postMessage(`go depth ${prof}` + (ms ? ` movetime ${ms}` : ''));
    });
  };
  return (fila = fila.catch(() => {}).then(tarefa));
}
/** `teto`: tempo máximo em ms, quando há relógio. */
export async function pensa(nivel, lances, legais, sinal, teto) {
  const N = NIVEIS[nivel], n = teto ? { ...N, ms: Math.max(30, Math.round(Math.min(N.ms || 1200, teto))) } : N, r = await busca(lances, n, sinal);
  return r && escolhe(n, r, legais);
}
export async function dica(lances, sinal) { return (await busca(lances, { prof: 16, ms: 900 }, sinal))?.[0].lance; }
