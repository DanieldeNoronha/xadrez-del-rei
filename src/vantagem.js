// Barra de vantagem: quanto cada lado está melhor, segundo o Stockfish.
import { avalia } from './engine.js';

/** Chance das brancas, de 0 a 100, a partir da vantagem em centésimos de peão. */
export const chance = (cp) => 100 / (1 + Math.exp(-0.00368208 * cp));
export const emMate = (cp) => (Math.abs(cp) > 9000 ? Math.round((10000 - Math.abs(cp)) / 10) : 0);
export function textoCp(cp) { // cp do ponto de vista das brancas
  if (emMate(cp)) return 'M' + emMate(cp);
  const v = (Math.abs(cp) / 100).toFixed(1).replace('.', ','); return v === '0,0' ? '0,0' : (cp > 0 ? '+' : '−') + v;
}
function frase(cp) {
  const lado = cp > 0 ? 'brancas' : 'pretas', a = Math.abs(cp), m = emMate(cp);
  if (m) return `Mate das ${lado} em ${m}`;
  return a < 40 ? 'Posição equilibrada' : `As ${lado} estão ${a < 120 ? 'um pouco melhor' : a < 300 ? 'melhor' : 'muito melhor'}`;
}
export function criaVantagem(el) {
  const barra = el.firstElementChild, num = el.lastElementChild, ms = matchMedia('(pointer:coarse)').matches ? 300 : 500;
  let chave = null, corte = null;
  function poe(pct, texto, fala) {
    barra.style.setProperty('--p', pct.toFixed(1) + '%'); num.textContent = texto; el.classList.toggle('pretas', pct < 50);
    el.setAttribute('aria-valuenow', Math.round(pct)); el.setAttribute('aria-valuetext', fala); el.title = fala;
  }
  const poeCp = (cp) => poe(emMate(cp) ? (cp > 0 ? 100 : 0) : Math.min(97, Math.max(3, chance(cp))), textoCp(cp), frase(cp));
  const poeMate = (v) => poe(v ? 100 : 0, 'Mate', `Xeque-mate das ${v ? 'brancas' : 'pretas'}`);
  return {
    /** Mostra um valor já calculado, na análise: { cp, mate, empate } ou undefined. */
    valor(v) { this.para(); if (!v) poe(50, '…', 'Calculando'); else if (v.mate) poeMate(v.cp > 0); else if (v.empate) poe(50, '½', 'Empate'); else poeCp(v.cp); },
    para() { corte?.abort(); corte = null; chave = null; },
    /** `chess` na posição atual; `lances` em UCI. Só recalcula quando a posição muda. */
    async mostra(chess, lances) {
      const k = lances.join(' '); if (k === chave) return;
      chave = k; corte?.abort(); corte = null;
      if (chess.isCheckmate()) return poeMate(chess.turn() === 'b');
      if (chess.isGameOver()) return poe(50, '½', 'Empate');
      const a = (corte = new AbortController()), s = chess.turn() === 'w' ? 1 : -1;
      try {
        const r = await avalia(lances, a.signal, ms); if (!r || a.signal.aborted) return;
        poeCp(r.cp * s);
      } catch (e) { console.error(e); if (!a.signal.aborted) { chave = null; poe(50, '?', 'O Stockfish não carregou'); } }
    },
  };
}
