// Gravações reais de peças de xadrez (Freesound, CC0), recortadas por tools/preparar_sons.py.
const QTD = { macio: 7, encorpado: 23, estalado: 6, queda: 1 };
const banco = {}, fila = {}, ultimo = {};
let ctx, saida, vol = 0.8, timbre = 'encorpado';
export const volume = (v) => { vol = v; if (saida) saida.gain.value = v; };
export const defineTimbre = (t) => { timbre = t in QTD && t !== 'queda' ? t : 'encorpado'; };
const decod = new OfflineAudioContext(1, 1, 44100);
export const pronto = Promise.all(Object.entries(QTD).map(async ([nome, n]) => {
  banco[nome] = (await Promise.all(Array.from({ length: n }, async (_, i) => {
    try { return await decod.decodeAudioData(await (await fetch(`${import.meta.env.BASE_URL}sons/${nome}${i}.wav`)).arrayBuffer()); } catch { return null; }
  }))).filter(Boolean);
}));
function abre() {
  if (!ctx) {
    ctx = new AudioContext(); saida = ctx.createGain(); saida.gain.value = vol;
    const c = ctx.createDynamicsCompressor(); c.threshold.value = -6; c.ratio.value = 6; c.attack.value = 0.001;
    saida.connect(c); c.connect(ctx.destination);
  }
  if (ctx.state === 'suspended') ctx.resume();
}
export const prepara = () => { try { abre(); } catch { /* sem áudio */ } };
// Embaralha as gravações e toca todas antes de repetir; a primeira da nova rodada nunca é a última da anterior.
function sorteia(nome) {
  if (!fila[nome]?.length) {
    const f = banco[nome].map((_, i) => i);
    for (let i = f.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [f[i], f[j]] = [f[j], f[i]]; }
    if (f.length > 1 && f.at(-1) === ultimo[nome]) f.unshift(f.pop());
    fila[nome] = f;
  }
  return (ultimo[nome] = fila[nome].pop());
}
// Além do sorteio, o tom e a força variam de leve a cada toque.
function toca(t, nome, ganho = 1, tom = 1) {
  const l = banco[nome]; if (!l?.length) return;
  const s = ctx.createBufferSource(), g = ctx.createGain();
  s.buffer = l[sorteia(nome)]; s.playbackRate.value = tom * (0.98 + Math.random() * 0.04); g.gain.value = ganho * (0.92 + Math.random() * 0.12);
  s.connect(g).connect(saida); s.start(t);
}
const TOM = { p: 1.1, n: 1.02, b: 1.04, r: 0.96, q: 0.94, k: 0.9 }, PESO = { p: 0.8, n: 0.92, b: 0.9, r: 1, q: 1, k: 1 };
const faz = (f) => { try { if (vol > 0) { abre(); f(ctx.currentTime + 0.005); } } catch { /* sem áudio */ } };
export const pousa = (p) => faz((t) => toca(t, timbre, PESO[p], TOM[p]));
// Captura: madeira contra madeira e, logo depois, a peça assentando na casa.
export const bate = (p) => faz((t) => { toca(t, 'estalado', 0.6, 1.12); toca(t + 0.09, timbre, 1.1, TOM[p]); });
export const xeque = () => faz((t) => { toca(t + 0.2, timbre, 0.6, 1.22); toca(t + 0.32, timbre, 0.7, 1.22); });
export const erra = () => faz((t) => { toca(t, timbre, 0.8, 0.74); toca(t + 0.14, timbre, 0.7, 0.68); });
export const acerta = () => faz((t) => { toca(t + 0.16, timbre, 0.6, 1.25); toca(t + 0.27, timbre, 0.65, 1.5); });
export const fim = () => faz((t) => toca(t + 0.35, 'queda', 1, 0.9));
export const amostra = () => { pousa('n'); setTimeout(() => bate('q'), 650); };
