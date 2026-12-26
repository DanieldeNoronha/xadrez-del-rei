// Conversa com o Stockfish, que roda em segundo plano no próprio navegador.
import { NIVEIS, escolhe, leInfo, profundidade } from './niveis.js';

function criaMotor() {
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
  return function busca(lances, { prof, linhas = 1, ms, zera }, sinal) {
    const tarefa = async () => {
      if (sinal?.aborted) return null;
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
        if (zera) w.postMessage('ucinewgame'); // esquece os cálculos anteriores, para o resultado ser sempre o mesmo
        w.postMessage('setoption name MultiPV value ' + linhas);
        w.postMessage('position startpos' + (lances.length ? ' moves ' + lances.join(' ') : ''));
        w.postMessage(`go depth ${prof}` + (ms ? ` movetime ${ms}` : ''));
      });
    };
    return (fila = fila.catch(() => {}).then(tarefa));
  };
}
// Dois motores separados: o que o juiz calcula fica na memória dele e não deixa o adversário mais forte nem mais lento.
const adversario = criaMotor(), juiz = criaMotor();

/** `teto`: tempo máximo em ms, quando há relógio. */
export async function pensa(nivel, lances, legais, sinal, teto) {
  const N = { ...NIVEIS[nivel], prof: profundidade(NIVEIS[nivel]) }, n = teto ? { ...N, ms: Math.max(30, Math.round(Math.min(N.ms || 1200, teto))) } : N, r = await adversario(lances, n, sinal);
  return r && escolhe(n, r, legais);
}
export async function dica(lances, sinal) { return (await juiz(lances, { prof: 16, ms: 900 }, sinal))?.[0].lance; }
/** Avalia a posição: { lance, cp } do ponto de vista de quem joga, ou null se foi interrompida. */
export async function avalia(lances, sinal, ms = 500, prof = 18, zera = false) { return (await juiz(lances, { prof, ms, zera }, sinal))?.[0] || null; }
