// Treino: trilhas de exercícios, repetição espaçada e rating. Aqui não há nada de tela.
export const TRILHAS = {
  mate1: ['Mate em 1', 'Dê mate em 1 lance.'], mate2: ['Mate em 2', 'Dê mate em 2 lances.'], mate3: ['Mate em 3', 'Dê mate em 3 lances.'],
  garfo: ['Garfo', 'Ataque duas peças ao mesmo tempo.'], cravada: ['Cravada', 'Aproveite uma peça cravada.'], espeto: ['Espeto', 'Ataque uma peça através da outra.'],
  descoberto: ['Ataque descoberto', 'Abra a linha de outra peça.'], desvio: ['Desvio e atração', 'Tire um defensor do lugar.'], solta: ['Peça solta', 'Ganhe a peça mal defendida.'],
  defesa: ['Defesa', 'Encontre o lance que salva a posição.'], peoes: ['Finais de peões', 'Encontre o melhor lance neste final.'],
  torres: ['Finais de torres', 'Encontre o melhor lance neste final.'], finais: ['Outros finais', 'Encontre o melhor lance neste final.'],
};
export const POR_NIVEL = 30, NIVEIS_TREINO = 10, SESSAO = 10;
const DIA = 864e5, ESPERA = [1, 3, 7, 16, 35, 90]; // dias até rever, por caixa
export const vazio = () => ({ rating: 1000, n: 0, feitos: {}, trilhas: {} }); // feitos: id -> [caixa, quando rever]

export function preparaBanco(json) {
  const porId = new Map(), trilhas = {};
  for (const k of Object.keys(TRILHAS)) trilhas[k] = json[k].map(([id, fen, lances, rating], i) => {
    const p = { id, fen, lances: lances.split(' '), rating, trilha: k, nivel: Math.floor(i / POR_NIVEL) }; porId.set(id, p); return p;
  });
  return { porId, trilhas };
}
const devidos = (b, d, agora, k) => Object.entries(d.feitos).filter(([id, f]) => f[1] <= agora && b.porId.has(id) && (!k || b.porId.get(id).trilha === k))
  .sort((x, y) => x[1][0] - y[1][0] || x[1][1] - y[1][1]).map(([id]) => b.porId.get(id));
export const paraRever = (b, d, agora = Date.now()) => devidos(b, d, agora).length;
export const vistos = (b, d, k) => b.trilhas[k].filter((p) => d.feitos[p.id]).length;
export const nivelAtual = (b, d, k) => b.trilhas[k].find((p) => !d.feitos[p.id])?.nivel ?? NIVEIS_TREINO - 1;

/** Monta a sessão. tipo: 'rever', 'misto' ou uma trilha (a partir do nível dado). */
export function monta(b, d, tipo, nivel = 0, agora = Date.now(), rnd = Math.random) {
  if (tipo === 'rever') return devidos(b, d, agora).slice(0, SESSAO);
  if (tipo === 'misto') {
    const r = [], novos = [...b.porId.values()].filter((p) => !d.feitos[p.id]).sort((x, y) => Math.abs(x.rating - d.rating) - Math.abs(y.rating - d.rating)).slice(0, 60);
    while (r.length < SESSAO && novos.length) r.push(...novos.splice(Math.floor(rnd() * novos.length), 1));
    return r;
  }
  const T = b.trilhas[tipo], velhos = devidos(b, d, agora, tipo).slice(0, 4), novos = T.filter((p) => !d.feitos[p.id]);
  const ordem = [...novos.filter((p) => p.nivel >= nivel), ...novos.filter((p) => p.nivel < nivel)].slice(0, SESSAO - velhos.length);
  const r = [...velhos, ...ordem];
  if (r.length < SESSAO) r.push(...T.filter((p) => !r.includes(p) && p.nivel === nivel).slice(0, SESSAO - r.length)); // trilha completa: repete o nível
  return r;
}
/** Anota a primeira tentativa de um exercício na sessão. Só exercícios inéditos mudam o rating. Devolve a mudança. */
export function anota(d, p, certo, agora = Date.now()) {
  const f = d.feitos[p.id], novo = !f; let muda = 0;
  if (novo) {
    muda = Math.round((d.n < 30 ? 40 : 20) * ((certo ? 1 : 0) - 1 / (1 + 10 ** ((p.rating - d.rating) / 400))));
    d.rating = Math.max(100, d.rating + muda); d.n++;
    const t = (d.trilhas[p.trilha] ??= [0, 0]); t[0] += certo ? 1 : 0; t[1]++;
  }
  const caixa = certo ? Math.min(ESPERA.length - 1, (f ? f[0] : 1) + 1) : 0;
  d.feitos[p.id] = [caixa, agora + ESPERA[caixa] * DIA - DIA / 4]; // folga de 6 h, para rever no mesmo horário
  return muda;
}
/** Junta o progresso de dois aparelhos: em cada exercício vale a tentativa mais recente. Juntar de novo não muda nada. */
export function junta(a, b) {
  const feitos = { ...a.feitos }, tentou = ([cx, quando]) => quando - ESPERA[cx] * DIA;
  for (const [id, f] of Object.entries(b.feitos)) if (!feitos[id] || tentou(f) > tentou(feitos[id])) feitos[id] = f;
  const trilhas = { ...a.trilhas }; for (const [k, v] of Object.entries(b.trilhas)) if (!trilhas[k] || v[1] > trilhas[k][1]) trilhas[k] = v;
  return { rating: b.n >= a.n ? b.rating : a.rating, n: Math.max(a.n, b.n, Object.keys(feitos).length), feitos, trilhas };
}
