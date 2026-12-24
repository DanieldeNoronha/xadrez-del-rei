// Níveis da engine. Nos mais baixos ela olha pouco à frente e às vezes escolhe lances piores de propósito.
export const NIVEIS = [
  { nome: 'Iniciante', prof: 1, linhas: 14, temp: 190, acaso: 0.30 },
  { nome: 'Aprendiz', prof: 2, linhas: 10, temp: 110, acaso: 0.12 },
  { nome: 'Amador', prof: 3, linhas: 8, temp: 65, acaso: 0.03 },
  { nome: 'Intermediário', prof: 5, linhas: 6, temp: 38, acaso: 0 },
  { nome: 'Avançado', prof: 7, linhas: 4, temp: 18, acaso: 0 },
  { nome: 'Especialista', prof: 10, linhas: 2, temp: 7, acaso: 0 },
  { nome: 'Mestre', prof: 14, linhas: 1, temp: 0, acaso: 0, ms: 1200 },
  { nome: 'Máximo', prof: 30, linhas: 1, temp: 0, acaso: 0, ms: 2500 },
];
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
