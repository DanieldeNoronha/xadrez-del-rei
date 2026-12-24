// Geometria das peças, medida nas imagens de referência (unidades: pixels da imagem).
import * as THREE from 'three';
import { Brush, Evaluator, SUBTRACTION } from 'three-bvh-csg';

const { PI, sin, cos, abs, min, max, pow, hypot, round } = Math;
const TAU = PI * 2;
const lim = (x, a = 0, b = 1) => min(b, max(a, x));
const suave = (a, b, x) => { const t = lim((x - a) / (b - a)); return t * t * (3 - 2 * t); };
const mix = (a, b, t) => a + (b - a) * t;
const LISO = [0.125, 0.004]; // ponto sem relevo no atlas

/* ---------- Atlas de entalhes: folha da base | folha da coroa | casca ---------- */
const lente = (x, y, ax, ay, bx, by, w) => { // sulco de formão entre dois pontos
  const dx = bx - ax, dy = by - ay, L2 = dx * dx + dy * dy;
  const t = ((x - ax) * dx + (y - ay) * dy) / L2;
  if (t <= 0 || t >= 1) return 0;
  const d = abs((x - ax) * dy - (y - ay) * dx) / Math.sqrt(L2);
  const l = w * pow(sin(PI * t), 0.7);
  return d >= l ? 0 : (1 - (d / l) ** 1.5) * min(1, l / w + 0.15);
};
const bordaFolha = (a) => { // limite inferior da folha da base; a em [-.5,.5]
  const x = 1 - 2 * abs(a);
  return 0.36 + 0.6 * (0.8 * sin(x * PI / 2) ** 0.9 + 0.2 * x ** 7);
};
function alturaBase(X, Y) { // X 0..110, Y 0..95
  const a = X / 110 - 0.5, s = Y / 95, m = abs(a) * 110;
  let h = 0;
  if (s < bordaFolha(a) - 0.03) {
    h -= 5 * lente(m, Y, 10, 36, 5, 72, 3.2);
    h -= 5.5 * lente(m, Y, 22, 27, 14, 66, 3.6);
    h -= 5 * lente(m, Y, 34, 26, 26, 54, 3.2);
  } else {
    const d = 55 - m, q = pow(d / 21, 0.8) + pow(abs(Y - 64) / 27, 0.8);
    h += 5 * suave(1.0, 0.86, q) + 5 * lim(1 - q) - 2.5 * suave(1.2, 1.05, q) * suave(0.95, 1.02, q);
  }
  return h;
}
function alturaCoroa(X, Y) { // X 0..80 (centro 40), Y 0 (pé) ..170 (ponta)
  const m = abs(X - 40);
  let h = 2.4 * suave(4.2, 2.4, m) - 3 * suave(3.2, 4.6, m) * suave(8, 5.5, m) * suave(162, 140, Y);
  for (let i = 0; i < 5; i++) {
    const y = 12 + i * 27;
    h -= 4.5 * lente(m, Y, 8, y, 27 - i * 1.5, y + 24, 3.4);
  }
  return h;
}
const casca = (() => {
  let s = 77; const r = () => (s = (s * 16807) % 2147483647) / 2147483647;
  const L = [];
  for (let c = 0; c < 13; c++) for (let k = 0; k < 3; k++) {
    const x = (c + 0.2 + r() * 0.6) * 385 / 13, y = k * 108 + r() * 45 - 5, h = 65 + r() * 65;
    L.push([x, max(6, y), x + (r() - 0.5) * 14, min(304, y + h), 3 + r() * 2.4, 2 + r() * 4, r() * 6]);
  }
  return L;
})();
function alturaCasca(X, Y) { // X 0..385 (meia volta), Y 0..310
  let h = 0;
  for (const [ax, ay, bx, by, w, amp, f] of casca) {
    if (X < min(ax, bx) - 14 || X > max(ax, bx) + 14 || Y < ay || Y > by) continue;
    h = min(h, -5 * lente(X + amp * sin(Y * 0.055 + f), Y, ax, ay, bx, by, w));
  }
  return h;
}
let atlasCache;
export function atlas() {
  if (atlasCache) return atlasCache;
  const W = 2048, H = 1024, d = new Uint8Array(W * H * 4);
  for (const [x0, w, LX, LY, f] of [[0, 512, 110, 95, alturaBase], [512, 512, 80, 170, alturaCoroa], [1024, 1024, 385, 310, alturaCasca]]) {
    const z = new Float32Array(w * H);
    for (let j = 0; j < H; j++) for (let i = 0; i < w; i++) z[j * w + i] = f((i + 0.5) / w * LX, (j + 0.5) / H * LY);
    for (let j = 0; j < H; j++) for (let i = 0; i < w; i++) {
      const g = (a, b) => z[lim(b, 0, H - 1) * w + lim(a, 0, w - 1)];
      const nx = -(g(i + 1, j) - g(i - 1, j)) / 2 * w / LX, ny = -(g(i, j + 1) - g(i, j - 1)) / 2 * H / LY;
      const l = 1 / hypot(nx, ny, 1), k = (j * W + x0 + i) * 4;
      d[k] = round((nx * l * 0.5 + 0.5) * 255); d[k + 1] = round((ny * l * 0.5 + 0.5) * 255);
      d[k + 2] = round((l * 0.5 + 0.5) * 255);
      d[k + 3] = round(255 * lim(1 + min(0, z[j * w + i]) * 0.15, 0.25, 1));
    }
  }
  const t = new THREE.DataTexture(d, W, H);
  t.minFilter = THREE.LinearMipmapLinearFilter; t.magFilter = THREE.LinearFilter;
  t.generateMipmaps = true; t.anisotropy = 8; t.needsUpdate = true;
  return (atlasCache = t);
}

/* ---------- Construtor de malhas ---------- */
class Malha {
  constructor() { this.pos = []; this.nor = []; this.uv = []; this.ao = []; this.idx = []; }
  /** Grade paramétrica; f(u,v) → [x,y,z,ao?,uvx?,uvy?]. Normais suaves, com emendas soldadas. */
  grade(nu, nv, f, inverte = false) {
    const P = [], tmp = new Map(), rep = [], base = this.pos.length / 3, tris = [];
    for (let j = 0; j <= nv; j++) for (let i = 0; i <= nu; i++) {
      const q = f(i / nu, j / nv, i, j); P.push(q);
      const k = round(q[0] * 50) + ',' + round(q[1] * 50) + ',' + round(q[2] * 50);
      if (!tmp.has(k)) tmp.set(k, P.length - 1);
      rep.push(tmp.get(k));
    }
    const N = P.map(() => [0, 0, 0]);
    const tri = (a, b, c) => {
      if (rep[a] === rep[b] || rep[b] === rep[c] || rep[a] === rep[c]) return;
      if (inverte) [b, c] = [c, b];
      const A = P[a], B = P[b], C = P[c];
      const ux = B[0] - A[0], uy = B[1] - A[1], uz = B[2] - A[2], vx = C[0] - A[0], vy = C[1] - A[1], vz = C[2] - A[2];
      const n = [uy * vz - uz * vy, uz * vx - ux * vz, ux * vy - uy * vx];
      for (const q of [a, b, c]) for (let k = 0; k < 3; k++) N[rep[q]][k] += n[k];
      tris.push(a, b, c);
    };
    for (let j = 0; j < nv; j++) for (let i = 0; i < nu; i++) {
      const a = j * (nu + 1) + i, b = a + 1, c = a + nu + 1, d = c + 1;
      tri(a, c, b); tri(b, c, d);
    }
    P.forEach((q, i) => {
      const n = N[rep[i]], l = hypot(...n) || 1;
      this.pos.push(q[0], q[1], q[2]); this.nor.push(n[0] / l, n[1] / l, n[2] / l);
      this.ao.push(q[3] ?? 1); this.uv.push(q[4] ?? LISO[0], q[5] ?? LISO[1]);
    });
    for (const t of tris) this.idx.push(base + t);
    return this;
  }
  torno(perfil, seg = 96, aoFixo) {
    const p = perfil, A = aoFixo ? p.map(() => aoFixo) : aoPerfil(p);
    return this.grade(seg, p.length - 1, (u, _v, _i, j) => {
      const t = u * TAU; return [p[j][0] * cos(t), p[j][1], p[j][0] * sin(t), A[j]];
    });
  }
  junta(pos, nor, ao, idx) {
    const b = this.pos.length / 3;
    for (let i = 0; i < pos.length; i++) { this.pos.push(pos[i]); this.nor.push(nor[i]); }
    for (let i = 0; i < pos.length / 3; i++) { this.ao.push(ao ? ao[i] : 1); this.uv.push(...LISO); }
    if (idx) for (const i of idx) this.idx.push(b + i); else for (let i = 0; i < pos.length / 3; i++) this.idx.push(b + i);
  }
  geometria(esc, ey) {
    const g = new THREE.BufferGeometry(), n = this.pos.length, P = new Float32Array(n), N = new Float32Array(n);
    for (let i = 0; i < n; i += 3) {
      P[i] = this.pos[i] * esc; P[i + 1] = this.pos[i + 1] * esc * ey; P[i + 2] = this.pos[i + 2] * esc;
      const a = this.nor[i], b = this.nor[i + 1] / ey, c = this.nor[i + 2], l = hypot(a, b, c) || 1;
      N[i] = a / l; N[i + 1] = b / l; N[i + 2] = c / l;
    }
    g.setAttribute('position', new THREE.BufferAttribute(P, 3));
    g.setAttribute('normal', new THREE.BufferAttribute(N, 3));
    g.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(this.uv), 2));
    g.setAttribute('ao', new THREE.BufferAttribute(new Float32Array(this.ao), 1));
    g.setIndex(this.idx);
    g.computeBoundingSphere(); g.computeBoundingBox();
    return g;
  }
}

/** Sombra natural dos sulcos do torno: quanto de céu cada ponto do perfil enxerga. */
function aoPerfil(p) {
  return p.map(([r, y], i) => {
    const a = p[max(0, i - 1)], b = p[min(p.length - 1, i + 1)];
    let tx = b[0] - a[0], ty = b[1] - a[1]; const l = hypot(tx, ty) || 1; tx /= l; ty /= l;
    const nx = ty, ny = -tx; let up = 0, dn = 0;
    for (let k = 0; k < p.length; k++) {
      const dx = p[k][0] - r, dy = p[k][1] - y, D = hypot(dx, dy);
      if (D < 1.5 || D > 90) continue;
      const e = (dx * nx + dy * ny) / D * (1 - D / 90) ; if (e <= 0) continue;
      if (dx * tx + dy * ty > 0) up = max(up, e); else dn = max(dn, e);
    }
    return lim(1 - 0.55 * (up + dn), 0.12, 1);
  });
}

/* ---------- Perfis (r, y para cima) ---------- */
const spline = (pts, n = 6) => {
  const c = new THREE.CatmullRomCurve3(pts.map(([r, y]) => new THREE.Vector3(r, y, 0)), false, 'centripetal');
  return c.getPoints((pts.length - 1) * n).map((v) => [max(0, v.x), v.y]);
};
const toro = (R, y0, y1, ri, n = 10) => Array.from({ length: n + 1 }, (_, i) => {
  const a = -PI / 2 + PI * i / n; return [ri + (R - ri) * cos(a), (y0 + y1) / 2 + (y1 - y0) / 2 * sin(a)];
});
const perfil = (...partes) => { // une as partes e arredonda os cantos vivos
  const q = []; for (const s of partes) for (const p of (Array.isArray(s[0]) ? s : [s])) {
    const u = q[q.length - 1]; if (!u || hypot(u[0] - p[0], u[1] - p[1]) > 0.3) q.push(p);
  }
  const o = [];
  q.forEach((p, i) => {
    const a = q[i - 1], b = q[i + 1];
    if (!a || !b) return o.push(p);
    const l1 = hypot(p[0] - a[0], p[1] - a[1]), l2 = hypot(b[0] - p[0], b[1] - p[1]);
    const c = ((p[0] - a[0]) * (b[0] - p[0]) + (p[1] - a[1]) * (b[1] - p[1])) / (l1 * l2);
    if (c > 0.82) return o.push(p);
    const e1 = min(2.6, l1 * 0.4) / l1, e2 = min(2.6, l2 * 0.4) / l2;
    const A = [mix(p[0], a[0], e1), mix(p[1], a[1], e1)], B = [mix(p[0], b[0], e2), mix(p[1], b[1], e2)];
    o.push(A, [(A[0] + B[0] + 2 * p[0]) / 4, (A[1] + B[1] + 2 * p[1]) / 4], B);
  });
  return o;
};

/** Base comum: feltro, disco, toro e anel de folhas. As medidas vêm em y de imagem (para baixo). */
function base(m, d) {
  const Y = (y) => d.y0 - y;
  m.torno([[0, 0], [d.disco - 4, 0], [d.disco - 4, 8]], 64, -1);
  const [yd0, yd1] = d.yd, [yt0, yt1] = d.yt;
  const ombro = [d.toro * 0.955, mix(Y(yt1), Y(yt0), 0.86)];
  m.torno(perfil([d.disco - 8, 6], [d.disco, 6], [d.disco, Y(yd0)], [d.toro - 12, Y(yd0) + 2],
    toro(d.toro, Y(yt1), Y(yt0), d.toro - 26, 12).filter((p) => p[1] < ombro[1] - 1), ombro));
  const topo = [d.colar - 3, Y(d.yc[1])];
  const H = topo[1] - ombro[1];
  const B = spline([topo, [mix(topo[0], ombro[0], 0.07), topo[1] - H * 0.3], [mix(topo[0], ombro[0], 0.36), topo[1] - H * 0.66],
    [mix(topo[0], ombro[0], 0.72), topo[1] - H * 0.88], ombro], 12);
  const em = (s) => { const t = lim(s) * (B.length - 1), i = min(B.length - 2, t | 0), f = t - i;
    const a = B[i], b = B[i + 1], l = hypot(b[0] - a[0], b[1] - a[1]);
    return [mix(a[0], b[0], f), mix(a[1], b[1], f), (a[1] - b[1]) / l, (b[0] - a[0]) / l]; };
  const N = 8, C = 20, n1 = 9, n2 = 5;
  m.grade(C * N, n1 + 2 + n2, (_u, _v, i, j) => {
    const k = min(N - 1, i / C | 0), u = i / C - k, a = u - 0.5, e = bordaFolha(a); let s, h, ao = 1;
    if (j <= n1) { s = e * j / n1; h = 7.5 * suave(0.05, 0.55, s); if (j === n1) s -= 0.012; }
    else if (j === n1 + 1) { s = e; h = 7.5 * suave(0.05, 0.55, e) * 0.75; }
    else { const q = (j - n1 - 2) / n2; s = mix(e + 0.006, 1, q); h = 0; ao = mix(0.35, 1, lim(q * 2.2)); }
    if (s < 0.12) ao *= 0.6 + 3.3 * s;
    const [r, y, nr, ny] = em(s), t = (k + u) / N * TAU, R = r + nr * h;
    return [R * cos(t), y + ny * h, R * sin(t), ao, (0.004 + (k % 2 ? 1 - u : u) * 0.992) * 0.25, lim(s, 0.004, 0.996)];
  }, true);
  return Y;
}

/** Folha solta (coroa do rei e broto): casca fechada, com frente e verso. */
function folhas(m, { n, giro = 0, raio, y, meia, esp, forma, relevo, nt = 16 }) {
  for (let k = 0; k < n; k++) m.grade(24, nt, (u, t) => {
    const frente = u <= 0.5, a = frente ? mix(-1, 1, u * 2) : mix(1, -1, u * 2 - 1);
    const w = meia * forma(t), R = raio(t), bj = pow(abs(a), 5);
    const r = frente ? R - esp * 0.45 * bj + esp * 0.18 * (1 - abs(a)) : R - esp * (1 - 0.55 * bj);
    const th = giro + (k / n) * TAU + a * w;
    const uvx = relevo && frente ? 0.25 + lim(0.5 + a * 0.5 * forma(t), 0.01, 0.99) * 0.25 : LISO[0];
    return [r * cos(th), y(t), r * sin(th), frente ? 1 - 0.35 * bj * (1 - t) : 0.5, uvx, relevo && frente ? lim(t, 0.01, 0.99) : LISO[1]];
  });
}

const colares = (Y, R1, y1, R2, y2, rp, R3, y3) => [ // toro grande, toro médio, pescoço, anel
  toro(R1, Y(y1[1]), Y(y1[0]), R1 - 32), toro(R2, Y(y2[1]), Y(y2[0]), R2 - 18, 8),
  [rp, Y(y2[0]) + 1], [rp, Y(y3[1]) - 1], toro(R3, Y(y3[1]), Y(y3[0]), R3 - 11, 8)];
const colarBase = (Y, d) => [[d.colar - 3, Y(d.yc[1])], [d.colar, Y(d.yc[1]) + 3], [d.colar, Y(d.yc[0]) - 3], [d.colar - 5, Y(d.yc[0])]];

/** Cruz do rei: braços que alargam nas pontas, com quinas arredondadas. */
function cruz(m, y0, alt, meia) {
  const s = new THREE.Shape(), b = 4, c = alt * 0.56, n = 8, p = 17, h = alt - b, w = meia - b;
  s.moveTo(-p + 3, b); s.lineTo(p - 3, b);
  s.quadraticCurveTo(n, c * 0.45, n, c - n); s.quadraticCurveTo(w * 0.6, c - n, w, c - p);
  s.quadraticCurveTo(w + 3, c, w, c + p); s.quadraticCurveTo(w * 0.6, c + n, n, c + n);
  s.quadraticCurveTo(n, c + (h - c) * 0.6, p, h); s.quadraticCurveTo(0, h + 3, -p, h);
  s.quadraticCurveTo(-n, c + (h - c) * 0.6, -n, c + n); s.quadraticCurveTo(-w * 0.6, c + n, -w, c + p);
  s.quadraticCurveTo(-w - 3, c, -w, c - p); s.quadraticCurveTo(-w * 0.6, c - n, -n, c - n);
  s.quadraticCurveTo(-n, c * 0.45, -p + 3, b);
  const g = new THREE.ExtrudeGeometry(s, { depth: 12, bevelThickness: b, bevelSize: b, bevelSegments: 4, curveSegments: 10 });
  g.translate(0, y0, -6);
  m.junta(g.attributes.position.array, g.attributes.normal.array);
}
function rei() {
  const m = new Malha(), d = { y0: 1045, disco: 171, yd: [998, 1040], toro: 165, yt: [942, 992], colar: 112, yc: [838, 862] };
  const Y = base(m, d);
  m.torno(perfil(colarBase(Y, d), spline([[97, Y(837)], [76, Y(750)], [64, Y(660)], [61, Y(600)], [68, Y(549)]], 6),
    ...colares(Y, 111, [503, 547], 90, [475, 502], 73, 82, [434, 452]),
    [66, Y(433)], spline([[66, Y(432)], [80, Y(370)], [93, Y(310)], [93, Y(280)], [80, Y(260)], [55, Y(252)], [30, Y(250)]], 5),
    toro(33, Y(253), Y(229), 22, 8), spline([[20, Y(228)], [15, Y(221)], [13, Y(214)]], 4), [0, Y(213)]));
  const forma = (t) => (t < 0.55 ? mix(0.74, 1, sin(t / 0.55 * PI / 2)) : 1 - pow((t - 0.55) / 0.45, 1.9)) + 0.002;
  folhas(m, { n: 8, giro: PI / 8, meia: 0.375, esp: 15, forma, relevo: true, nt: 22,
    raio: (t) => mix(80, 113, sin(min(1, t * 1.25) * PI / 2)) - 5 * suave(0.75, 1, t), y: (t) => Y(433 - 172 * t) });
  cruz(m, Y(220), 118, 45);
  return m;
}
function dama() {
  const m = new Malha(), d = { y0: 1040, disco: 178, yd: [974, 1035], toro: 173, yt: [905, 968], colar: 119, yc: [812, 838] };
  d.yd[0] = 988; const Y = base(m, d);
  m.torno(perfil(colarBase(Y, d), spline([[102, Y(811)], [81, Y(720)], [67, Y(630)], [62, Y(565)], [71, Y(509)]], 6),
    ...colares(Y, 118, [460, 507], 97, [432, 460], 78, 86, [390, 410]), [74, Y(389)]));
  const O = spline([[76, Y(390)], [80, Y(350)], [91, Y(312)], [110, Y(280)]], 6), nO = O.length;
  const onda = (t) => pow(0.5 + 0.5 * cos(8 * t), 1.25);
  m.grade(192, nO + 14, (u, _v, _i, j) => {
    const t = u * TAU, w = onda(t); let r, y, k, ao = 1;
    if (j < nO) { [r, y] = O[j]; k = pow(j / (nO - 1), 3.2); }
    else if (j < nO + 5) { const a = (j - nO + 1) / 5 * PI; const [R, H] = O[nO - 1]; r = R - 5.5 + 5.5 * cos(a); y = H + 4.5 * sin(a); k = 1; }
    else { const q = (j - nO - 4) / 10; r = 99 - 20 * q; y = mix(Y(280), Y(302), q); k = pow(1 - q, 1.6); ao = mix(0.85, 0.3, q); }
    return [(r + 21 * w * k) * cos(t), y + 37 * w * k, (r + 21 * w * k) * sin(t), ao];
  });
  m.torno(perfil(spline([[82, Y(301)], [73, Y(280)], [66, Y(254)], [44, Y(228)], [22, Y(219)]], 6), toro(33, Y(223), Y(163), 0, 18)));
  return m;
}
function bispo() {
  const m = new Malha(), d = { y0: 1048, disco: 187, yd: [990, 1040], toro: 180, yt: [915, 982], colar: 120, yc: [815, 845] };
  const Y = base(m, d);
  m.torno(perfil(colarBase(Y, d), spline([[103, Y(814)], [82, Y(730)], [67, Y(650)], [62, Y(610)], [67, Y(583)]], 6),
    ...colares(Y, 113, [530, 582], 90, [502, 530], 68, 77, [462, 482]), [60, Y(461)]));
  // cabeça maciça, com o corte diagonal feito por subtração
  const c = new Malha().torno(perfil([0, Y(463)], [60, Y(463)],
    spline([[60, Y(462)], [90, Y(425)], [104, Y(372)], [99, Y(318)], [78, Y(268)], [48, Y(228)], [25, Y(208)]], 7), [0, Y(206)]), 96, 1);
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(c.pos, 3));
  g.setAttribute('normal', new THREE.Float32BufferAttribute(c.nor, 3)); g.setIndex(c.idx);
  const f = new THREE.Shape(), w = 16;
  f.absarc(0, 0, w, PI, TAU, false); f.lineTo(w, 260); f.lineTo(-w, 260); f.closePath();
  const cg = new THREE.ExtrudeGeometry(f, { depth: 300, bevelEnabled: false, curveSegments: 10 });
  cg.translate(0, 0, -150);
  const A = new Brush(g), Bc = new Brush(cg);
  Bc.position.set(-6, Y(368), 0); Bc.rotation.z = -Math.atan2(62, 128); A.updateMatrixWorld(); Bc.updateMatrixWorld();
  const ev = new Evaluator(); ev.attributes = ['position', 'normal']; ev.useGroups = false;
  const R = ev.evaluate(A, Bc, SUBTRACTION).geometry, P = R.attributes.position.array, Nn = R.attributes.normal.array;
  const cnt = R.index ? R.index.count : R.attributes.position.count, ids = R.index ? Array.from(R.index.array.slice(0, cnt)) : null;
  const ao = []; const cs = cos(Bc.rotation.z), sn = sin(Bc.rotation.z);
  for (let i = 0; i < P.length; i += 3) {
    const x = P[i] + 6, y = P[i + 1] - Y(368), lx = x * cs + y * sn, ly = -x * sn + y * cs;
    const dentro = abs(abs(lx) - w) < 0.4 || (ly <= 0.4 && abs(hypot(lx, ly) - w) < 0.6);
    const nPeca = abs(Nn[i] * cs + Nn[i + 1] * sn) > 0.98 || ly <= 0.5;
    ao.push(dentro && nPeca ? 0.35 + 0.65 * lim(ly / 150) : 1);
  }
  m.junta(P, Nn, ao, ids);
  m.torno(perfil([20, Y(212)], toro(34, Y(211), Y(163), 6, 14), [0, Y(163)]));
  return m;
}
function torre() {
  const m = new Malha(), d = { y0: 1035, disco: 217, yd: [965, 1030], toro: 212, yt: [882, 955], colar: 153, yc: [779, 802] };
  const Y = base(m, d);
  m.torno(perfil(colarBase(Y, d), toro(149, Y(779), Y(751), 136, 8), [140, Y(749)]));
  const S = spline([[140, Y(749)], [129, Y(650)], [119, Y(540)], [114, Y(437)]], 8);
  m.grade(96, S.length - 1, (u, v, _i, j) => {
    const t = u * TAU, h = u >= 1 ? 1 : (u * 2) % 1;
    return [S[j][0] * cos(t), S[j][1], S[j][0] * sin(t), lim(0.5 + min(v, 1 - v) * 8), 0.502 + (u > 0.5 ? 1 - h : h) * 0.496, lim(v, 0.004, 0.996)];
  });
  m.torno(perfil([112, Y(438)], [125, Y(436)], spline([[126, Y(430)], [134, Y(412)], [150, Y(400)]], 5), [151, Y(383)], [146, Y(380)], [146, Y(376)],
    [156, Y(373)], [156, Y(322)], [112, Y(322)], [108, Y(327)], [0, Y(327)]));
  // seis ameias com quinas quebradas
  for (let k = 0; k < 6; k++) {
    const s = new THREE.Shape(), mt = TAU / 12 * 0.70, c = k / 6 * TAU, b = 2.5;
    s.absarc(0, 0, 156 - b, c - mt + 0.016, c + mt - 0.016, false); s.absarc(0, 0, 114 + b, c + mt - 0.02, c - mt + 0.02, true); s.closePath();
    const g = new THREE.ExtrudeGeometry(s, { depth: 60 - b, bevelThickness: b, bevelSize: b, bevelSegments: 3, curveSegments: 10 });
    g.rotateX(-PI / 2); g.translate(0, Y(326), 0);
    const P = g.attributes.position.array, ao = [];
    for (let i = 0; i < P.length; i += 3) ao.push(hypot(P[i], P[i + 2]) > 153 ? 1 : lim(0.45 + (P[i + 1] - Y(322)) / 70));
    // normais suaves no arco
    const Nn = g.attributes.normal.array;
    for (let i = 0; i < P.length; i += 3) { const r = hypot(P[i], P[i + 2]), q = (Nn[i] * P[i] + Nn[i + 2] * P[i + 2]) / r;
      if (abs(q) > 0.97) { Nn[i] = Math.sign(q) * P[i] / r; Nn[i + 1] = 0; Nn[i + 2] = Math.sign(q) * P[i + 2] / r; } }
    m.junta(P, Nn, ao);
  }
  return m;
}
function peao() {
  const m = new Malha(), d = { y0: 1035, disco: 211, yd: [964, 1030], toro: 203, yt: [888, 955], colar: 132, yc: [770, 797] };
  const Y = base(m, d);
  m.torno(perfil(colarBase(Y, d), spline([[113, Y(769)], [91, Y(700)], [76, Y(640)], [69, Y(580)], [74, Y(538)]], 6),
    [98, Y(536)], toro(126, Y(534), Y(496), 112, 8), spline([[112, Y(492)], [86, Y(478)], [70, Y(470)]], 4),
    spline([[68, Y(468)], [98, Y(425)], [111, Y(370)], [103, Y(318)], [74, Y(275)], [34, Y(247)], [8, Y(235)], [0, Y(233)]], 7)));
  return m;
}
async function cavalo() {
  const m = new Malha(), d = { y0: 1040, disco: 207, yd: [968, 1034], toro: 199, yt: [896, 960], colar: 146, yc: [786, 812] };
  const Y = base(m, d);
  m.torno(perfil(colarBase(Y, d), [120, Y(784)], [0, Y(783)]));
  const b = await (await fetch(import.meta.env.BASE_URL + 'models/cavalo.bin')).arrayBuffer();
  const [nv, ni] = new Uint32Array(b, 0, 2); let o = 8;
  const f = (n) => { const a = new Float32Array(b, o, n); o += n * 4; return a; };
  const P = f(nv * 3), N = f(nv * 3), ao = f(nv), I = new Uint32Array(b, o, ni), Q = [], M = [], E = 1050;
  for (let i = 0; i < P.length; i += 3) { // focinho para a frente (-z)
    Q.push(-P[i + 2] * E, (P[i + 1] + 0.131) * E * 1.06 + Y(787), P[i] * E - 4); M.push(-N[i + 2], N[i + 1], N[i]);
  }
  m.junta(Q, M, ao, I);
  return m;
}

/** Larguras relativas medidas na imagem do conjunto. */
export async function criaGeometrias() {
  const u = 0.75 / 195, ey = 0.9;
  const faz = (m, larg, disco) => m.geometria(larg * u / (2 * disco), ey);
  return { k: faz(rei(), 195, 171), q: faz(dama(), 190, 178), b: faz(bispo(), 180, 187),
    n: faz(await cavalo(), 188, 207), r: faz(torre(), 188, 217), p: faz(peao(), 160, 211) };
}
