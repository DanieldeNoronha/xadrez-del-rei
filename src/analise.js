// Análise da partida: avalia cada posição, aponta os erros e desenha o gráfico da vantagem.
import { avalia } from './engine.js';
import { chance } from './vantagem.js';

/** Quanto o lance custou, em pontos da chance de vitória de quem jogou, e o nome que isso recebe. */
export const FALHAS = [[15, 'erro grave', '??'], [10, 'erro', '?'], [5, 'imprecisão', '?!']];
export function julga(antes, depois, cor, jogado) {
  if (!antes || !depois || antes.lance === jogado) return null;
  const custo = (chance(antes.cp) - chance(depois.cp)) * (cor === 'w' ? 1 : -1), f = FALHAS.find(([min]) => custo >= min);
  return f ? { custo, nome: f[1], sinal: f[2], grave: f[0] === 15, virada: f[0] >= 10 } : null;
}
/**
 * Avalia as posições 0..n em duas passadas: uma rápida em todas e outra funda só em volta dos lances suspeitos.
 * `fim`: vantagem já conhecida da última posição (mate ou empate), ou null. Os valores são do ponto de vista das brancas.
 * `muda({ vals, falhas, suspeitos, fundo })` é chamado a cada avanço; um lance só vira falha depois de conferido.
 */
export async function analisa(lances, fim, sinal, muda) {
  const n = lances.length, vals = [], firme = new Set(), jogou = (k) => (k % 2 ? 'w' : 'b');
  // quem manda é a profundidade; o tempo é só um limite de segurança para aparelhos lentos
  const ve = async (k, ms, prof) => { const r = await avalia(lances.slice(0, k), sinal, ms, prof, k === 0 && prof === 15); return r && !sinal.aborted ? { lance: r.lance, cp: k % 2 ? -r.cp : r.cp } : null; };
  const conta = (fundo) => {
    const falhas = Array(n + 1).fill(null), suspeitos = [];
    for (let k = 1; k < vals.length; k++) { const f = julga(vals[k - 1], vals[k], jogou(k), lances[k - 1]); if (f) { if (firme.has(k) && firme.has(k - 1)) falhas[k] = f; else suspeitos.push(k); } }
    muda({ vals, falhas, suspeitos, fundo }); return suspeitos;
  };
  for (let k = 0; k <= n; k++) {
    if (k === n && fim) { vals[k] = fim; firme.add(k); } else if (!(vals[k] = await ve(k, 4000, 15))) return false;
    conta(false);
  }
  // conferir muda os valores e pode levantar suspeita no lance vizinho: repete até não sobrar nenhuma
  for (let s = conta(true); s.length; s = conta(true)) for (const k of [s[0], s[0] - 1]) if (!firme.has(k)) { const v = await ve(k, 8000, 18); if (!v) return false; vals[k] = v; firme.add(k); }
  return true;
}
/** Gráfico: a parte clara é a chance das brancas. `ir(k)` é chamado ao clicar ou arrastar; `rotulo(k)` dá o texto da posição. */
export function criaGrafico(el, ir, rotulo) {
  el.innerHTML = '<svg viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true"><path/></svg><u></u><s></s><div></div><em hidden></em>';
  const [svg, , cursor, pontos, dica] = el.children, area = svg.firstElementChild; let n = 1;
  const x = (k) => 100 * k / n, onde = (e) => { const r = el.getBoundingClientRect(); return Math.max(0, Math.min(n, Math.round((e.clientX - r.left) / r.width * n))); };
  el.onpointerdown = (e) => { if (e.button) return; el.setPointerCapture(e.pointerId); ir(onde(e)); };
  el.onpointermove = (e) => {
    const k = onde(e); if (e.buttons) ir(k);
    dica.textContent = rotulo(k); dica.hidden = false; const l = el.clientWidth, m = dica.offsetWidth / 2; dica.style.left = Math.max(m, Math.min(l - m, x(k) / 100 * l)) + 'px';
  };
  el.onpointerleave = el.onpointercancel = () => { dica.hidden = true; };
  return {
    desenha(vals, falhas) {
      n = Math.max(1, falhas.length - 1); const p = vals.map((v) => 100 - chance(v.cp));
      area.setAttribute('d', p.length ? `M0 100${p.map((y, k) => `L${x(k).toFixed(2)} ${y.toFixed(2)}`).join('')}L${x(p.length - 1).toFixed(2)} 100Z` : '');
      pontos.replaceChildren(...falhas.flatMap((f, k) => {
        if (!f?.virada) return []; const i = document.createElement('i'); i.className = f.grave ? 'grave' : ''; i.style.left = x(k) + '%'; i.style.top = Math.max(7, Math.min(93, p[k])) + '%'; return [i];
      }));
    },
    cursor(k) { cursor.style.left = x(k) + '%'; el.setAttribute('aria-valuemax', n); el.setAttribute('aria-valuenow', k); el.setAttribute('aria-valuetext', rotulo(k)); },
  };
}
