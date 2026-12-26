// Rating: sistema Elo. Quem jogou pouco muda mais rápido, para chegar logo ao seu nível.
export const NOVATO = 20; // até aqui o rating é provisório
const passo = (jogos) => (jogos < NOVATO ? 40 : 20);
/** Pontos que cada lado ganha ou perde. vencedor: 'w', 'b' ou null no empate. */
export function pontos({ w, b, wJogos, bJogos, vencedor }) {
  const espera = 1 / (1 + 10 ** ((b - w) / 400)), fez = vencedor === 'w' ? 1 : vencedor === 'b' ? 0 : 0.5;
  const d = (k, x) => Math.round(k * x) || 0;
  return { w: Math.max(100 - w, d(passo(wJogos), fez - espera)), b: Math.max(100 - b, d(passo(bJogos), espera - fez)) };
}
