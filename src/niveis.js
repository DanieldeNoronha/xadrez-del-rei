// Níveis da engine. Nos mais baixos ela olha pouco à frente e às vezes escolhe lances piores de propósito.
// A escala foi medida em partidas entre níveis vizinhos: o de cima faz em geral de 60% a 80% dos pontos.
// `prof` pode ser quebrada: 2.3 quer dizer profundidade 2 e, em 30% dos lances, 3.
export const NIVEIS = [
  { nome: 'Iniciante', prof: 1, linhas: 14, temp: 190, acaso: 0.3 },
  { nome: 'Iniciante', prof: 1.3, linhas: 13, temp: 167, acaso: 0.25 },
  { nome: 'Iniciante', prof: 1.6, linhas: 12, temp: 144, acaso: 0.2 },
  { nome: 'Aprendiz', prof: 1.9, linhas: 11, temp: 121, acaso: 0.15 },
  { nome: 'Aprendiz', prof: 2.2, linhas: 10, temp: 102, acaso: 0.1 },
  { nome: 'Aprendiz', prof: 2.5, linhas: 9, temp: 86, acaso: 0.07 },
  { nome: 'Amador', prof: 2.9, linhas: 9, temp: 70, acaso: 0.04 },
  { nome: 'Amador', prof: 3.3, linhas: 8, temp: 61, acaso: 0.03 },
  { nome: 'Amador', prof: 3.8, linhas: 8, temp: 55, acaso: 0.02 },
  { nome: 'Intermediário', prof: 4.2, linhas: 7, temp: 48, acaso: 0.01 },
  { nome: 'Intermediário', prof: 4.7, linhas: 7, temp: 42, acaso: 0 },
  { nome: 'Intermediário', prof: 5.2, linhas: 6, temp: 36, acaso: 0 },
  { nome: 'Avançado', prof: 5.9, linhas: 6, temp: 29, acaso: 0 },
  { nome: 'Avançado', prof: 6.6, linhas: 5, temp: 22, acaso: 0 },
  { nome: 'Avançado', prof: 7.5, linhas: 4, temp: 16, acaso: 0 },
  { nome: 'Especialista', prof: 8.6, linhas: 3, temp: 12, acaso: 0 },
  { nome: 'Especialista', prof: 9.7, linhas: 3, temp: 8, acaso: 0 },
  { nome: 'Mestre', prof: 11.6, linhas: 2, temp: 4, acaso: 0 },
  { nome: 'Mestre', prof: 14, linhas: 1, temp: 0, acaso: 0, ms: 1200 },
  { nome: 'Máximo', prof: 30, linhas: 1, temp: 0, acaso: 0, ms: 2500 },
];
/** Onde ficou cada um dos 8 níveis antigos, para as partidas guardadas antes da mudança. */
export const DOS_ANTIGOS = [0, 3, 6, 10, 13, 16, 18, 19];
export const profundidade = (n, rnd = Math.random) => Math.floor(n.prof) + (rnd() < n.prof % 1 ? 1 : 0);
/** Escolhe um lance entre as linhas [{lance, cp}] conforme o nível. `legais` é a lista UCI. */
export function escolhe(n, linhas, legais, rnd = Math.random) {
  if (n.acaso && rnd() < n.acaso) return legais[Math.floor(rnd() * legais.length)];
  if (!n.temp || linhas.length < 2) return linhas[0].lance;
  const m = Math.max(...linhas.map((l) => l.cp)), p = linhas.map((l) => Math.exp((l.cp - m) / n.temp));
  let r = rnd() * p.reduce((a, b) => a + b, 0);
  for (let i = 0; i < p.length; i++) if ((r -= p[i]) <= 0) return linhas[i].lance;
  return linhas[0].lance;
}
/** Lê uma linha "info" do protocolo UCI. */
export function leInfo(t) {
  const m = /^info .*?\bmultipv (\d+) .*?score (cp|mate) (-?\d+)(?! (?:upper|lower)bound).*? pv (\S+)/.exec(t);
  if (!m) return null;
  const v = +m[3];
  return { i: m[1] - 1, lance: m[4], cp: m[2] === 'cp' ? v : v > 0 ? 10000 - v * 10 : -10000 - v * 10 };
}
