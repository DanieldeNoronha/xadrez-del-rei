// Cena 3D: luz de estúdio, mesa, tabuleiro, câmera do jogador e animação dos lances.
import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { criaGeometrias, atlas } from './pecas.js';
import { criaFiguras, criaTabuleiroPlano } from './figuras.js';
import { materialPeca, materialPlano, aplicaCor, cores } from './madeira.js';

export const casaPos = (c) => new THREE.Vector3(c.charCodeAt(0) - 97 - 3.5, 0, 3.5 - (c.charCodeAt(1) - 49));
const posCasa = (x, z) => {
  const f = Math.floor(x + 4), r = Math.floor(4 - z);
  return f >= 0 && f < 8 && r >= 0 && r < 8 ? String.fromCharCode(97 + f) + (r + 1) : null;
};
const lerpAng = (a, b, t) => a + (((b - a + Math.PI) % (2 * Math.PI) + 2 * Math.PI) % (2 * Math.PI) - Math.PI) * t;

function ambiente(renderer) {
  // "estúdio" com janelas de luz suave: é o que aparece refletido no verniz
  const s = new THREE.Scene();
  s.add(new THREE.Mesh(new THREE.SphereGeometry(30, 32, 16), new THREE.MeshBasicMaterial({ color: '#2b221b', side: THREE.BackSide })));
  const chao = new THREE.Mesh(new THREE.CircleGeometry(30, 32), new THREE.MeshBasicMaterial({ color: '#1c130d' }));
  chao.rotation.x = -Math.PI / 2; chao.position.y = -3; s.add(chao);
  const painel = (x, y, z, w, h, cor, i) => {
    const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshBasicMaterial({ color: new THREE.Color(cor).multiplyScalar(i), side: THREE.DoubleSide }));
    m.position.set(x, y, z); m.lookAt(0, 0, 0); s.add(m);
  };
  painel(-14, 9, -6, 7, 11, '#fff1dc', 9); painel(-13, 8, 6, 5, 10, '#fff1dc', 6);
  painel(14, 9, 2, 5, 9, '#ffd9ab', 4.5); painel(0, 16, 0, 9, 9, '#fff6ea', 3.2);
  painel(3, 7, -17, 12, 5, '#dfe8ff', 2.4); painel(0, 9, 17, 12, 4, '#ffe6c8', 2.2);
  const g = new THREE.PMREMGenerator(renderer), t = g.fromScene(s, 0.02).texture; g.dispose();
  return t;
}
function texturaRadial(c0, c1) {
  const c = document.createElement('canvas'); c.width = c.height = 128;
  const x = c.getContext('2d'), g = x.createRadialGradient(64, 64, 0, 64, 64, 64);
  g.addColorStop(0, c0); g.addColorStop(0.55, c0); g.addColorStop(1, c1); x.fillStyle = g; x.fillRect(0, 0, 128, 128);
  return new THREE.CanvasTexture(c);
}

export async function criaCena(el) {
  const renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'high-performance' });
  renderer.toneMapping = THREE.ACESFilmicToneMapping; renderer.toneMappingExposure = 1.0;
  renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFShadowMap; renderer.shadowMap.autoUpdate = false;
  el.appendChild(renderer.domElement);
  const cena = new THREE.Scene(); cena.background = new THREE.Color('#0d0907'); cena.fog = new THREE.Fog('#0d0907', 20, 46);
  cena.environment = ambiente(renderer); cena.environmentIntensity = 0.62;
  const cam = new THREE.PerspectiveCamera(36, 1, 0.1, 80);

  const sol = new THREE.DirectionalLight('#fff0da', 2.5);
  sol.position.set(-6.5, 10, -3.5); sol.castShadow = true;
  Object.assign(sol.shadow.camera, { left: -7, right: 7, top: 7, bottom: -7, near: 2, far: 24 });
  sol.shadow.bias = -0.0004; sol.shadow.normalBias = 0.02; sol.shadow.radius = 4;
  const enche = new THREE.DirectionalLight('#ffd2a0', 0.55); enche.position.set(6, 6, 8);
  cena.add(sol, enche);

  // mesa, moldura e casas
  const mesa = new THREE.Mesh(new THREE.PlaneGeometry(70, 70), materialPlano('mesa'));
  mesa.rotation.x = -Math.PI / 2; mesa.position.y = -0.42; mesa.receiveShadow = true; cena.add(mesa);
  const L = 4.72, rr = 0.1, sh = new THREE.Shape();
  sh.moveTo(-L + rr, -L); sh.lineTo(L - rr, -L); sh.absarc(L - rr, -L + rr, rr, -Math.PI / 2, 0);
  sh.lineTo(L, L - rr); sh.absarc(L - rr, L - rr, rr, 0, Math.PI / 2); sh.lineTo(-L + rr, L);
  sh.absarc(-L + rr, L - rr, rr, Math.PI / 2, Math.PI); sh.lineTo(-L, -L + rr); sh.absarc(-L + rr, -L + rr, rr, Math.PI, 1.5 * Math.PI);
  const mg = new THREE.ExtrudeGeometry(sh, { depth: 0.24, bevelThickness: 0.08, bevelSize: 0.08, bevelSegments: 6 });
  mg.rotateX(-Math.PI / 2); mg.translate(0, -0.328, 0);
  const moldura = new THREE.Mesh(mg, materialPlano('moldura')); moldura.castShadow = moldura.receiveShadow = true; cena.add(moldura);
  const casas = new THREE.Mesh(new THREE.PlaneGeometry(8, 8), materialPlano('casas'));
  casas.rotation.x = -Math.PI / 2; casas.receiveShadow = true; cena.add(casas);

  // coordenadas gravadas na moldura (dos quatro lados)
  const coords = new THREE.Group(); cena.add(coords);
  {
    const c = document.createElement('canvas'); c.width = 1024; c.height = 128; const x = c.getContext('2d');
    x.font = '600 74px Georgia, serif'; x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillStyle = '#d9b27a';
    [...'abcdefgh12345678'].forEach((t, i) => x.fillText(t, i % 16 * 64 + 32, 64));
    const tx = new THREE.CanvasTexture(c); tx.colorSpace = THREE.SRGBColorSpace; tx.anisotropy = 8;
    const mt = new THREE.MeshStandardMaterial({ map: tx, transparent: true, roughness: 0.6, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2 });
    const poe = (i, px, pz, rot) => {
      const g = new THREE.PlaneGeometry(0.19, 0.38), uv = g.attributes.uv;
      for (let k = 0; k < 4; k++) uv.setX(k, (i + uv.getX(k)) / 16);
      const m = new THREE.Mesh(g, mt); m.rotation.set(-Math.PI / 2, 0, rot); m.position.set(px, -0.004, pz); coords.add(m);
    };
    for (let i = 0; i < 8; i++) {
      poe(i, i - 3.5, 4.44, 0); poe(i, i - 3.5, -4.44, Math.PI);
      poe(8 + i, -4.44, 3.5 - i, 0); poe(8 + i, 4.44, 3.5 - i, Math.PI);
    }
  }

  // marcas de lance
  const marcas = new THREE.Group(); cena.add(marcas);
  const qd = new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2), pt = new THREE.CircleGeometry(0.13, 32).rotateX(-Math.PI / 2);
  const an = new THREE.RingGeometry(0.41, 0.48, 48).rotateX(-Math.PI / 2);
  const mm = (color, opacity, map) => new THREE.MeshBasicMaterial({ color, opacity, map: map || null, transparent: true, depthWrite: false, toneMapped: false });
  const tm = {
    ultimo: [qd, mm('#e8b23c', 0.3)], sel: [qd, mm('#7fc46a', 0.5)], ponto: [pt, mm('#3f9a4a', 0.85)],
    captura: [an, mm('#d8452f', 0.9)], xeque: [qd, mm('#ff2a12', 0.85, texturaRadial('rgba(255,255,255,1)', 'rgba(255,255,255,0)'))],
    dica: [qd, mm('#4aa3e0', 0.5)], sobre: [an, mm('#f3e3c0', 0.75)],
  };
  // o ponto também aparece, mais fraco, através das peças que o escondem
  const fantasma = mm('#5fc46c', 0.5); fantasma.depthTest = false;
  function marca(lista) { // [[casa,tipo],...]
    marcas.clear();
    lista.forEach(([c, t], i) => { const m = new THREE.Mesh(...tm[t]); m.position.copy(casaPos(c)); m.position.y = 0.003 + i * 0.00012; m.renderOrder = 2 + i; marcas.add(m);
      if (t === 'ponto') { const f = new THREE.Mesh(pt, fantasma); f.position.copy(m.position); f.renderOrder = 90; marcas.add(f); } });
    pede();
  }

  // peças
  const geo = await criaGeometrias(), relevo = atlas();
  relevo.anisotropy = Math.min(8, renderer.capabilities.getMaxAnisotropy());
  const contatoT = texturaRadial('rgba(0,0,0,.75)', 'rgba(0,0,0,0)');
  const contatoM = new THREE.MeshBasicMaterial({ map: contatoT, transparent: true, depthWrite: false, opacity: 0.75 });
  const pecas = new Set(); let semente = 1, tomClaro = 'marfim';
  function cria(tipo, cor, pos) {
    const mat = materialPeca(cor === 'w' ? cores[tomClaro] : cores.jacaranda, semente++, relevo);
    const m = new THREE.Mesh(geo[tipo], mat); m.castShadow = m.receiveShadow = true;
    const g = new THREE.Group(); g.add(m);
    const r = geo[tipo].boundingBox.max.x, s = new THREE.Mesh(qd, contatoM);
    s.scale.setScalar(tipo === 'n' ? 1 : r * 2.75); s.position.y = 0.002; s.renderOrder = 1; g.add(s);
    g.position.copy(pos); g.rotation.y = (cor === 'w' ? 0 : Math.PI) + (tipo === 'n' ? (pos.x < 0 ? -0.45 : 0.45) * (cor === 'w' ? 1 : -1) : (semente % 7 - 3) * 0.02);
    g.userData = { tipo, cor, malha: m, sombra: s }; m.userData.peca = g;
    veste(g); cena.add(g); pecas.add(g); sombra(); return g;
  }
  // tabuleiro 2D: vista de cima, com casas lisas no lugar da madeira e uma figura deitada no lugar de cada peça
  const liso = criaTabuleiroPlano(); liso.casas.visible = false; cena.add(liso.casas); coords.add(...liso.letras);
  let plano = false, figuras = null; const matFig = new Map();
  function veste(g) {
    const u = g.userData; u.malha.visible = !plano; u.sombra.visible = !plano && g.position.y < 0.25; if (u.figura) u.figura.visible = plano;
    if (!plano) return;
    const f = figuras[u.cor][u.tipo];
    if (!matFig.has(f)) matFig.set(f, new THREE.MeshBasicMaterial({ map: f.textura, transparent: true, depthTest: false, depthWrite: false, toneMapped: false, fog: false }));
    if (!u.figura) { u.figura = new THREE.Mesh(qd, matFig.get(f)); u.figura.position.y = 0.01; g.add(u.figura); }
    u.figura.material = matFig.get(f); u.figura.scale.setScalar(f.lado);
  }
  function definePlano(v) {
    if (v) figuras ??= criaFiguras(() => pede());
    plano = v; ctl.enableRotate = ctl.enableZoom = ctl.enablePan = !v; for (const g of pecas) veste(g); for (const m of coords.children) m.visible = !m.userData.plano === !v;
    liso.casas.visible = v; mesa.visible = moldura.visible = casas.visible = !v; sombra();
  }
  function emPe() { // as figuras ficam sempre de pé para quem olha, inclusive enquanto o tabuleiro gira
    const th = Math.atan2(cam.position.x - ctl.target.x, cam.position.z - ctl.target.z);
    for (const m of coords.children) m.visible = !!m.userData.plano && Math.cos(th - m.rotation.z) > 0; // só as letras e números que estão de pé
    for (const g of cena.children) if (g.userData.figura) { g.userData.figura.rotation.y = th - g.rotation.y; g.userData.figura.renderOrder = g.position.y > 0.05 ? 60 : 50; }
  }
  function remove(g) { cena.remove(g); g.userData.malha.material.dispose(); pecas.delete(g); sombra(); }
  function realce(g, cor) { g?.userData.malha.material.userData.u.uRealce.value.set(cor || 0); pede(); }
  function defineTom(t) { tomClaro = t; for (const g of pecas) if (g.userData.cor === 'w') { aplicaCor(g.userData.malha.material.userData.u, cores[t]); veste(g); } pede(); }

  // câmera
  const ctl = new OrbitControls(cam, renderer.domElement);
  Object.assign(ctl, { enableDamping: true, dampingFactor: 0.09, minDistance: 4, maxDistance: 22, maxPolarAngle: 1.42, rotateSpeed: 0.65, enablePan: true, screenSpacePanning: false, panSpeed: 0.6 });
  ctl.addEventListener('change', () => { ctl.target.clamp(new THREE.Vector3(-4, 0, -4), new THREE.Vector3(4, 0.5, 4)); pede(); });
  const sph = new THREE.Spherical(), v = new THREE.Vector3();
  // menor distância em que o tabuleiro e as peças cabem inteiros na janela
  const prova = new THREE.PerspectiveCamera();
  function enquadra(phi, z, topo = 0, esq = 0) { // pixels reservados em cima e à esquerda (só na vista de cima)
    prova.fov = cam.fov; prova.aspect = cam.aspect; prova.updateProjectionMatrix();
    const pts = plano ? [[-4, 0, -4], [4, 0, -4], [-4, 0, 4], [4, 0, 4]] : []; if (!plano) for (const x of [-4.8, 4.8]) pts.push([x, -0.3, 4.8], [x, 0, -4.8], [x * 0.8, 1.9, -3.5]);
    let a = 8, b = 45, x = 0;
    for (let i = 0; i < 24; i++) {
      const d = (a + b) / 2; const px = d * Math.tan(cam.fov * Math.PI / 360) / el.clientHeight; x = -esq * px; if (topo) z = -topo * px;
      prova.position.set(x, d * Math.cos(phi), z + d * Math.sin(phi)); prova.lookAt(x, 0, z); prova.updateMatrixWorld();
      pts.every((q) => { v.set(...q).project(prova); return v.x < 0.97 && v.x > -0.97 + 2 * esq / el.clientWidth && v.y > -0.95 && v.y < 0.95 - 2 * topo / el.clientHeight; }) ? (b = d) : (a = d);
    }
    return { d: b, phi, th: 0, alvo: [x, 0, z] };
  }
  const padrao = () => (cam.aspect >= 1 ? enquadra(0.8, 0.1) : enquadra(0.6, 0));
  // se os botões do canto (retângulo r) cobririam o tabuleiro, ele se desloca para o lado que o deixa maior
  function deCima(r) {
    const o = enquadra(0.001, 0), meia = (plano ? 4.1 : 4.95) / (o.d * Math.tan(cam.fov * Math.PI / 360)) * el.clientHeight / 2;
    const cobre = r && el.clientWidth / 2 - meia < r.right && el.clientHeight / 2 - meia < r.bottom;
    if (!cobre) return o;
    const baixo = enquadra(0.001, 0, r.bottom), lado = enquadra(0.001, 0, 0, r.right);
    return lado.d < baixo.d ? lado : baixo;
  }
  let camAnim = null;
  function visao(o, lado = 'w', anima = true) {
    if (camAnim) fim(camAnim);
    const gira = lado === 'b' ? Math.PI : 0, s = lado === 'b' ? -1 : 1;
    const alvo1 = new THREE.Vector3(o.alvo[0] * s, o.alvo[1], o.alvo[2] * s), th1 = o.th + gira;
    ctl.maxDistance = Math.max(22, o.d + 2);
    sph.setFromVector3(v.copy(cam.position).sub(ctl.target)); const d0 = sph.radius, p0 = sph.phi, t0 = sph.theta, a0 = ctl.target.clone();
    const poe = (k) => {
      ctl.target.lerpVectors(a0, alvo1, k);
      sph.set(d0 + (o.d - d0) * k, Math.max(0.001, p0 + (o.phi - p0) * k), lerpAng(t0, th1, k));
      cam.position.setFromSpherical(sph).add(ctl.target); cam.lookAt(ctl.target); pede();
    };
    if (!anima) { poe(1); ctl.update(); return Promise.resolve(); }
    ctl.enabled = false;
    const pr = anim(700, (k) => poe(k * k * (3 - 2 * k))); const eu = (camAnim = [...anims].at(-1));
    return pr.then(() => { if (camAnim === eu) { camAnim = null; ctl.enabled = true; } });
  }
  function visaoAtual(lado) {
    sph.setFromVector3(v.copy(cam.position).sub(ctl.target)); const s = lado === 'b' ? -1 : 1;
    return { d: sph.radius, phi: sph.phi, th: sph.theta - (lado === 'b' ? Math.PI : 0), alvo: [ctl.target.x * s, ctl.target.y, ctl.target.z * s] };
  }

  // laço: só desenha quando algo muda (poupa bateria)
  let sujo = 3; const anims = new Set();
  const pede = () => { sujo = Math.max(sujo, 2); };
  const sombra = () => { renderer.shadowMap.needsUpdate = true; pede(); };
  function anim(ms, f) {
    return new Promise((ok) => { const a = { t0: performance.now(), ms, f, ok }; anims.add(a); setTimeout(() => fim(a), ms + 400); pede(); });
  }
  function fim(a) { if (anims.delete(a)) { a.f(1); a.ok(); sombra(); } } // garante o fim mesmo com a aba oculta
  function quadro() {
    requestAnimationFrame(quadro);
    const t = performance.now();
    for (const a of [...anims]) { const k = Math.min(1, (t - a.t0) / a.ms); if (k >= 1) fim(a); else a.f(Math.max(0, k)); }
    ctl.enabled && ctl.update();
    if (sujo > 0) { sujo--; const d = cam.position.length(); cena.fog.near = d + 7; cena.fog.far = d + 32; if (plano) emPe(); renderer.render(cena, cam); }
  }
  const apressa = () => { for (const a of [...anims]) fim(a); };
  let qualidade = 'alta';
  function tamanho() {
    const w = el.clientWidth, h = el.clientHeight; if (!w || !h) return;
    renderer.setPixelRatio(Math.min(devicePixelRatio, qualidade === 'alta' ? 2 : 1)); renderer.setSize(w, h);
    cam.aspect = w / h; cam.updateProjectionMatrix(); pede();
  }
  function defineQualidade(q) {
    qualidade = q; const n = q === 'alta' ? 4096 : 1536;
    sol.shadow.mapSize.set(n, n); sol.shadow.map?.dispose(); sol.shadow.map = null; tamanho(); sombra();
  }
  new ResizeObserver(tamanho).observe(el);

  /** Leva a peça até a casa, com um pequeno arco (o cavalo salta mais alto). */
  function move(g, para, { ms, altura } = {}) {
    const a = g.position.clone(), b = casaPos(para), D = a.distanceTo(b);
    const h = plano ? 0.06 : altura ?? (g.userData.tipo === 'n' ? 1.5 : 0.28);
    return anim(ms ?? 300 + 45 * D, (k) => {
      const e = k * k * (3 - 2 * k); g.position.lerpVectors(a, b, e);
      const y = a.y * (1 - e) + h * Math.pow(Math.sin(Math.PI * e), 0.75);
      ergue(g, y);
    });
  }
  function ergue(g, y) {
    g.position.y = y; const s = g.userData.sombra; s.position.y = 0.002 - y; s.visible = !plano && y < 0.25; sombra();
  }
  /** Peça capturada sai do tabuleiro. */
  function captura(g) {
    pecas.delete(g); g.userData.sombra.visible = false;
    const a = g.position.clone(), lado = g.userData.cor === 'w' ? -1 : 1, b = new THREE.Vector3(6.6 * lado, 0, a.z);
    return anim(480, (k) => { if (!plano) g.position.lerpVectors(a, b, k * k); g.position.y = (plano ? 0.001 : 1.5) * Math.sin(Math.PI * Math.min(1, k * 0.8)) ; g.scale.setScalar(1 - suaveFim(k)); sombra(); })
      .then(() => { cena.remove(g); g.userData.malha.material.dispose(); });
  }
  const suaveFim = (k) => { const t = Math.max(0, (k - 0.55) / 0.45); return Math.min(0.999, t * t); };

  // o que está sob o cursor: a peça visível e a casa do tabuleiro
  const raio = new THREE.Raycaster(), ndc = new THREE.Vector2(), chao = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0);
  function mira(ev) {
    const r = renderer.domElement.getBoundingClientRect();
    ndc.set((ev.clientX - r.left) / r.width * 2 - 1, 1 - (ev.clientY - r.top) / r.height * 2);
    raio.setFromCamera(ndc, cam);
  }
  function alvo(ev, ignora) {
    mira(ev);
    if (plano) {
      const p = raio.ray.intersectPlane(chao, v), casa = p ? posCasa(p.x, p.z) : null, o = casa && casaPos(casa);
      return { peca: (o && [...pecas].find((g) => g !== ignora && Math.hypot(g.position.x - o.x, g.position.z - o.z) < 0.4)) || null, casa, centro: false };
    }
    const ms = []; for (const g of pecas) if (g !== ignora) ms.push(g.userData.malha);
    const hit = raio.intersectObjects(ms, false)[0], p = raio.ray.intersectPlane(chao, v);
    return { peca: hit?.object.userData.peca || null, casa: p ? posCasa(p.x, p.z) : null, centro: !!p && Math.hypot(p.x - Math.floor(p.x) - 0.5, p.z - Math.floor(p.z) - 0.5) < 0.2 };
  }
  function arrasta(ev, g, y = 0.35) {
    mira(ev); const p = raio.ray.intersectPlane(new THREE.Plane(new THREE.Vector3(0, 1, 0), -y), v);
    if (!p) return; g.position.set(THREE.MathUtils.clamp(p.x, -5, 5), 0, THREE.MathUtils.clamp(p.z, -5, 5)); ergue(g, y);
  }

  defineQualidade('alta'); quadro();
  return { renderer, cena, cam, ctl, pecas, cria, remove, realce, marca, move, captura, alvo, arrasta, ergue, visao, visaoAtual, padrao, deCima, definePlano, get plano() { return plano; }, defineTom, defineQualidade, tamanho, coords, pede, anim, apressa };
}
