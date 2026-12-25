// Figuras do tabuleiro 2D: cada peça 3D do jogo é fotografada de lado e ganha um contorno.
import * as THREE from 'three';
import { materialPeca, cores } from './madeira.js';

const N = 320, FOLGA = 1.12, LARGA = 1.2; // LARGA: figuras um pouco mais cheias, para distinguir as peças em telas pequenas
/** Devolve { 'w-marfim': { k: {textura, lado}, ... }, 'w-mel': ..., b: ... }; lado é o tamanho da figura, em casas. */
export function criaFiguras(geo, relevo, ambiente) {
  const r = new THREE.WebGLRenderer({ antialias: true, alpha: true, preserveDrawingBuffer: true });
  try {
    r.setSize(N, N, false); r.setClearColor(0, 0); r.toneMapping = THREE.ACESFilmicToneMapping; r.toneMappingExposure = 1.15;
    const cena = new THREE.Scene(); cena.environment = ambiente(r); cena.environmentIntensity = 0.9;
    const luz = new THREE.DirectionalLight('#fff4e2', 2.6), cam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0.1, 20); cena.add(luz);
    const alt = (t) => geo[t].boundingBox.max.y - geo[t].boundingBox.min.y, hp = alt('p'), hk = alt('k'), fig = {};
    for (const [nome, cor] of [['w-marfim', cores.marfim], ['w-mel', cores.mel], ['b', cores.jacaranda]]) {
      fig[nome] = {};
      for (const t of 'kqbnrp') {
        const bb = geo[t].boundingBox, h = alt(t), perfil = t === 'n'; // o cavalo aparece de perfil, com o focinho para a esquerda
        const g = perfil ? 1.08 : LARGA, w = (perfil ? bb.max.z - bb.min.z : bb.max.x - bb.min.x) * g, m = Math.max(w, h) * FOLGA / 2, cy = (bb.max.y + bb.min.y) / 2, cx = perfil ? (bb.max.z + bb.min.z) / 2 : 0;
        Object.assign(cam, { left: -m / g, right: m / g, top: m, bottom: -m }); cam.updateProjectionMatrix();
        cam.position.set(perfil ? -8 : 0, cy + 0.9, perfil ? cx : 8); cam.lookAt(0, cy, cx);
        luz.position.set(perfil ? -6 : -4, cy + 5, perfil ? cx - 4 : 6);
        const mat = materialPeca(cor, 3, relevo), malha = new THREE.Mesh(geo[t], mat); cena.add(malha); r.render(cena, cam); cena.remove(malha); mat.dispose();
        const altura = 0.68 + 0.22 * (h - hp) / (hk - hp), lado = Math.min(altura / h, 0.84 / w) * 2 * m;
        fig[nome][t] = { textura: contorna(r.domElement, nome === 'b' ? '#edd3a4' : '#2b160c'), lado };
      }
    }
    return fig;
  } finally { r.dispose(); r.forceContextLoss(); }
}
function contorna(img, cor) {
  const tela = () => { const c = document.createElement('canvas'); c.width = c.height = N; return [c, c.getContext('2d')]; };
  const [s, x] = tela(); x.drawImage(img, 0, 0); x.globalCompositeOperation = 'source-in'; x.fillStyle = cor; x.fillRect(0, 0, N, N);
  const [c, y] = tela(); for (let a = 0; a < 24; a++) y.drawImage(s, 4 * Math.cos(a * Math.PI / 12), 4 * Math.sin(a * Math.PI / 12));
  y.drawImage(img, 0, 0);
  const [f, z] = tela(); z.shadowColor = 'rgba(0,0,0,.6)'; z.shadowBlur = 9; z.shadowOffsetX = 3; z.shadowOffsetY = 5; z.drawImage(c, 0, 0);
  const t = new THREE.CanvasTexture(f); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; return t;
}
