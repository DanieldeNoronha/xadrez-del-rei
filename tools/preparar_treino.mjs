// Seleciona os exercícios do modo Treino a partir do banco aberto do Lichess (CC0).
// Uso: node tools/preparar_treino.mjs lichess_db_puzzle.csv.zst   (aceita arquivo parcial)
import fs from 'fs'; import zlib from 'zlib'; import { Chess } from 'chess.js';
const POR_NIVEL = 30, NIVEIS = 10;
const tem = (...t) => (s) => t.some((x) => s.has(x));
const mate = (s) => s.has('mate');
// os temas mais raros escolhem primeiro; cada exercício entra em uma só trilha
const TRILHAS = {
  peoes: tem('pawnEndgame'), torres: tem('rookEndgame'), finais: tem('bishopEndgame', 'knightEndgame', 'queenEndgame', 'queenRookEndgame'),
  espeto: tem('skewer'), descoberto: tem('discoveredAttack'), defesa: tem('defensiveMove'), solta: tem('hangingPiece'),
  desvio: tem('deflection', 'attraction', 'capturingDefender'), cravada: tem('pin'), garfo: tem('fork'),
  mate3: tem('mateIn3'), mate2: tem('mateIn2'), mate1: tem('mateIn1'),
};
const lotes = Object.fromEntries(Object.keys(TRILHAS).map((k) => [k, []])); let lidos = 0, bons = 0;
// o arquivo é uma sequência de blocos: 12 bytes de cabeçalho (com o tamanho) e o bloco zstd
function* linhas(arq) {
  const b = fs.readFileSync(arq); let resto = '';
  for (let i = 0; i + 12 <= b.length && b.readUInt32LE(i) === 0x184d2a50;) {
    const n = b.readUInt32LE(i + 8); if (i + 12 + n > b.length) break; // último bloco incompleto
    const t = (resto + zlib.zstdDecompressSync(b.subarray(i + 12, i + 12 + n)).toString('latin1')).split('\n'); resto = t.pop(); yield* t; i += 12 + n;
  }
}
for (const l of linhas(process.argv[2])) {
  const [id, fen, lances, rating, desvio, pop, jogadas, temas] = l.split(','); if (!temas || id === 'PuzzleId') continue; lidos++;
  if (+pop < 88 || +jogadas < 400 || +desvio > 90 || lances.length > 8 * 5) continue;
  const s = new Set(temas.split(' ')); bons++;
  for (const [k, f] of Object.entries(TRILHAS)) if (f(s) && (k.startsWith('mate') || !mate(s))) { lotes[k].push({ id, fen, lances, rating: +rating, nota: +pop + Math.log10(+jogadas) * 3 }); break; }
}
console.log({ lidos, bons });
function vale(k, p) { // a solução inteira precisa ser legal e, nas trilhas de mate, terminar em mate no número certo
  try {
    const c = new Chess(p.fen), L = p.lances.split(' '); for (const m of L) c.move({ from: m.slice(0, 2), to: m.slice(2, 4), promotion: m[4] });
    return L.length % 2 === 0 && (!k.startsWith('mate') || (c.isCheckmate() && L.length === 2 * +k[4]));
  } catch { return false; }
}
const saida = {};
for (const [k, lote] of Object.entries(lotes)) {
  lote.sort((a, b) => a.rating - b.rating);
  const lo = lote[Math.floor(lote.length * 0.02)].rating, hi = lote[Math.floor(lote.length * 0.97)].rating, usados = new Set(), r = [];
  for (let n = 0; n < NIVEIS; n++) {
    const a = lo + (hi - lo) * n / NIVEIS, b = lo + (hi - lo) * (n + 1) / NIVEIS, grupo = [];
    const cand = lote.filter((p) => p.rating >= a && p.rating < b && !usados.has(p.id)).sort((x, y) => y.nota - x.nota);
    for (const p of cand) { if (grupo.length === POR_NIVEL) break; if (vale(k, p)) { grupo.push(p); usados.add(p.id); } }
    if (grupo.length < POR_NIVEL) console.log('FALTAM', k, n + 1, grupo.length);
    r.push(...grupo.sort((x, y) => x.rating - y.rating).map((p) => [p.id, p.fen, p.lances, p.rating]));
  }
  saida[k] = r; console.log(k.padEnd(11), 'candidatos', String(lote.length).padStart(6), '| escolhidos', r.length, '| dificuldade', r[0][3], 'a', r.at(-1)[3]);
}
fs.mkdirSync('public/treino', { recursive: true }); fs.writeFileSync('public/treino/problemas.json', JSON.stringify(saida));
console.log('KB', Math.round(fs.statSync('public/treino/problemas.json').size / 1024));
