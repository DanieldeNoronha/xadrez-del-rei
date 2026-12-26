// Regras do fim da partida, usadas pelo jogo e pelo servidor.
export const soRei = (chess, cor) => chess.board().flat().filter((p) => p?.color === cor).length === 1;
/** Como a partida acabou no tabuleiro: { v: cor que venceu ou null, motivo }. Devolve null se ela continua. */
export function fimNoTabuleiro(chess) {
  if (chess.isCheckmate()) return { v: chess.turn() === 'w' ? 'b' : 'w', motivo: 'mate' };
  if (!chess.isGameOver()) return null;
  return { v: null, motivo: chess.isStalemate() ? 'afogado' : chess.isInsufficientMaterial() ? 'material' : chess.isThreefoldRepetition() ? 'repeticao' : 'cinquenta' };
}
/** Fim por tempo: quem só tem o rei não pode vencer. */
export const fimPorTempo = (chess, caiu) => { const v = caiu === 'w' ? 'b' : 'w'; return soRei(chess, v) ? { v: null, motivo: 'tempo-rei' } : { v, motivo: 'tempo' }; };
