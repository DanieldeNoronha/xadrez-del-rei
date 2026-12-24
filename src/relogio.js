// Relógio de xadrez: conta o tempo de um lado por vez. Usa a hora real, então não atrasa com a aba oculta.
export function criaRelogio({ muda, cai }) {
  const t = { w: 0, b: 0 }; let ativo = null, t0 = 0, laco;
  const resta = (cor) => Math.max(0, t[cor] - (ativo === cor ? performance.now() - t0 : 0));
  function para() { if (ativo) { t[ativo] = resta(ativo); ativo = null; } clearInterval(laco); muda(); }
  function liga(cor) {
    para(); ativo = cor; t0 = performance.now();
    laco = setInterval(() => { if (resta(cor) > 0) muda(); else { para(); cai(cor); } }, 100); muda();
  }
  return { para, liga, resta, poe(w, b) { para(); t.w = w; t.b = b; muda(); }, soma(cor, ms) { t[cor] += ms; }, get ativo() { return ativo; } };
}
export function mostraTempo(ms) {
  const s = ms / 1000; if (s < 10) return '0:0' + (Math.floor(s * 10) / 10).toFixed(1).replace('.', ',');
  const i = Math.ceil(s), h = Math.floor(i / 3600), m = Math.floor(i / 60) % 60, z = (x) => String(x).padStart(2, '0');
  return h ? `${h}:${z(m)}:${z(i % 60)}` : `${m}:${z(i % 60)}`;
}
