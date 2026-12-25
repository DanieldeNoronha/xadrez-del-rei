// Figuras do tabuleiro 2D: desenho clássico de diagrama, chapado e com contorno, fácil de ver em telas pequenas.
// Desenhos de Colin M.L. Burnett (GPL v2 ou posterior), sem alteração em ./figuras.
import * as THREE from 'three';

const svgs = import.meta.glob('./figuras/*.svg', { query: '?raw', import: 'default', eager: true });
const N = 256;
/** Devolve { w: { k: {textura, lado}, ... }, b: ... }; lado é o tamanho da figura, em casas. Chama pronta() a cada desenho carregado. */
export function criaFiguras(pronta) {
  const fig = { w: {}, b: {} };
  for (const cor of 'wb') for (const t of 'kqbnrp') {
    const c = document.createElement('canvas'); c.width = c.height = N;
    const textura = new THREE.CanvasTexture(c); textura.colorSpace = THREE.SRGBColorSpace; textura.anisotropy = 4;
    const img = new Image(); img.onload = () => { c.getContext('2d').drawImage(img, 0, 0, N, N); textura.needsUpdate = true; pronta(); };
    img.src = 'data:image/svg+xml,' + encodeURIComponent(svgs[`./figuras/${cor}${t.toUpperCase()}.svg`].replace('width="45" height="45"', `width="${N}" height="${N}"`));
    fig[cor][t] = { textura, lado: 1 };
  }
  return fig;
}
const CLARA = '#f0d9b5', ESCURA = '#b58863';
/** Casas lisas e, nos cantos delas, letras e números: um jogo para as brancas embaixo e outro para as pretas. */
export function criaTabuleiroPlano() {
  const plano = new THREE.PlaneGeometry(8, 8);
  const malha = (desenha, n, extra) => {
    const c = document.createElement('canvas'); c.width = c.height = n; desenha(c.getContext('2d'));
    const map = new THREE.CanvasTexture(c); map.colorSpace = THREE.SRGBColorSpace; Object.assign(map, extra);
    const m = new THREE.Mesh(plano, new THREE.MeshBasicMaterial({ map, transparent: true, depthWrite: false, toneMapped: false, fog: false })); m.rotation.x = -Math.PI / 2; return m;
  };
  const casas = malha((x) => { for (let i = 0; i < 64; i++) { x.fillStyle = (i + (i >> 3)) % 2 ? ESCURA : CLARA; x.fillRect((i % 8) * 128, (i >> 3) * 128, 128, 128); } }, 1024, { anisotropy: 4 });
  const letras = [0, Math.PI].map((giro) => {
    const m = malha((x) => {
      x.font = '700 30px system-ui, "Segoe UI", Arial, sans-serif';
      for (let i = 0; i < 8; i++) { // i conta a partir de baixo e da esquerda de quem olha
        x.fillStyle = i % 2 ? ESCURA : CLARA; x.textAlign = 'left'; x.textBaseline = 'alphabetic'; x.fillText('abcdefgh'[giro ? 7 - i : i], i * 128 + 6, 1016);
        x.fillStyle = i % 2 ? CLARA : ESCURA; x.textAlign = 'right'; x.textBaseline = 'top'; x.fillText(giro ? 8 - i : i + 1, 1018, (7 - i) * 128 + 7);
      }
    }, 1024, { anisotropy: 4 });
    m.rotation.z = giro; m.position.y = 0.002; m.renderOrder = 1; m.userData.plano = true; m.visible = false; return m;
  });
  return { casas, letras };
}
