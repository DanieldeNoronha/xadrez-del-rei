// Desenha a página de abertura (ilustração original, em camadas) e fotografa as peças do jogo.
// Uso, com `npx vite --port 5199` aberto: node tools/abertura.mjs [pasta de saída] [cenario|pecas]
import fs from 'fs'; import { chromium } from 'playwright-core';
const saida = process.argv[2] || 'public/abertura', so = process.argv[3];
let sem = 7; const rnd = (a = 1, b) => { sem = (sem * 16807) % 2147483647; const r = sem / 2147483647; return b === undefined ? r * a : a + r * (b - a); };
const n1 = (v) => (+v).toFixed(1), pt = (l) => l.map(([x, y]) => `${n1(x)},${n1(y)}`).join(' ');
const pol = (l, f, x = '') => `<polygon points="${pt(l)}" fill="${f}" ${x}/>`;
const ret = (x, y, w, h, f, o = '') => `<rect x="${n1(x)}" y="${n1(y)}" width="${n1(w)}" height="${n1(h)}" fill="${f}" ${o}/>`;
const cam = (d, f, s = 'none', w = 0, o = '') => `<path d="${d}" fill="${f}" stroke="${s}" stroke-width="${w}" ${o}/>`;
const g = (t, c) => `<g transform="${t}">${c}</g>`;
const mistura = (a, b, t) => '#' + [1, 3, 5].map((i) => Math.round(parseInt(a.slice(i, i + 2), 16) * (1 - t) + parseInt(b.slice(i, i + 2), 16) * t).toString(16).padStart(2, '0')).join('');

const PED = '#8d7960', PEC = '#5d4c3e', PEL = '#c9b391';
const defs = `<defs>
<linearGradient id="ceu" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#1c3158"/><stop offset=".3" stop-color="#4b5f8c"/><stop offset=".55" stop-color="#c08a86"/><stop offset=".74" stop-color="#f4a65c"/><stop offset="1" stop-color="#ffdd94"/></linearGradient>
<radialGradient id="sol"><stop offset="0" stop-color="#fff6cf"/><stop offset=".12" stop-color="#ffe49a" stop-opacity=".95"/><stop offset=".45" stop-color="#ffb75c" stop-opacity=".45"/><stop offset="1" stop-color="#ff9a50" stop-opacity="0"/></radialGradient>
<radialGradient id="luz"><stop offset="0" stop-color="#fff0b8"/><stop offset=".25" stop-color="#ffcf70" stop-opacity=".6"/><stop offset="1" stop-color="#ffb347" stop-opacity="0"/></radialGradient>
<linearGradient id="cal" x1="0" x2="1"><stop offset="0" stop-color="#fff3dc"/><stop offset=".55" stop-color="#f3e4d0"/><stop offset="1" stop-color="#c9b8b6"/></linearGradient>
<linearGradient id="cil" x1="0" x2="1"><stop offset="0" stop-color="#e2cdb0"/><stop offset=".25" stop-color="#fff5e0"/><stop offset=".6" stop-color="#eadac8"/><stop offset="1" stop-color="#a7989d"/></linearGradient>
<linearGradient id="ped" x1="0" x2="1"><stop offset="0" stop-color="#b89f7b"/><stop offset=".5" stop-color="${PED}"/><stop offset="1" stop-color="#66564c"/></linearGradient>
<linearGradient id="cup" x1="0" x2="1"><stop offset="0" stop-color="#b5a48c"/><stop offset=".3" stop-color="#efe3cc"/><stop offset="1" stop-color="#7d716f"/></linearGradient>
<linearGradient id="janela" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#ffdf8e"/><stop offset="1" stop-color="#f09a3e"/></linearGradient>
<linearGradient id="nev" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#ffd9a0" stop-opacity="0"/><stop offset=".6" stop-color="#ffd2a0" stop-opacity=".75"/><stop offset="1" stop-color="#e9b79c" stop-opacity=".25"/></linearGradient>
<linearGradient id="esg" x1="0" y1="0" x2="0" y2="1"><stop offset=".04" stop-color="#000"/><stop offset=".4" stop-color="#fff"/></linearGradient><mask id="esv" maskContentUnits="objectBoundingBox"><rect width="1" height="1" fill="url(#esg)"/></mask>
<filter id="nuv" x="0" y="0" width="1" height="1"><feTurbulence type="fractalNoise" baseFrequency=".0021 .0105" numOctaves="5" seed="11"/><feColorMatrix values="0 0 0 0 1  0 0 0 0 .74  0 0 0 0 .56  2.9 1.1 0 0 -1.85"/></filter>
<filter id="nuv2" x="0" y="0" width="1" height="1"><feTurbulence type="fractalNoise" baseFrequency=".0016 .0085" numOctaves="5" seed="29"/><feColorMatrix values="0 0 0 0 .33  0 0 0 0 .3  0 0 0 0 .44  2.9 1 0 0 -1.95"/></filter>
<filter id="grao" x="0" y="0" width="1" height="1"><feTurbulence type="fractalNoise" baseFrequency=".035 .05" numOctaves="4" seed="4"/><feColorMatrix values="0 0 0 0 .2  0 0 0 0 .14  0 0 0 0 .12  .9 .5 0 0 -.62"/><feComposite in2="SourceGraphic" operator="in"/><feMerge><feMergeNode in="SourceGraphic"/><feMergeNode/></feMerge></filter>
<filter id="b3"><feGaussianBlur stdDeviation="3"/></filter><filter id="b14" x="-.3" y="-1" width="1.6" height="3"><feGaussianBlur stdDeviation="14"/></filter>
<filter id="mao" x="-.02" y="-.02" width="1.04" height="1.04"><feTurbulence type="fractalNoise" baseFrequency=".03" numOctaves="2" seed="3" result="t"/><feDisplacementMap in="SourceGraphic" in2="t" scale="3"/></filter>
</defs>`;

/* ---------- igreja: origem no meio da soleira, y para cima é negativo; 290 de largura ---------- */
function janelaIgreja(x, y, w = 21, h = 38) {
  let s = cam(`M${x - w / 2 - 6} ${y + 4}V${y - h - 2}Q${x - w / 2 - 9} ${y - h - 12} ${x - 6} ${y - h - 13}Q${x} ${y - h - 24} ${x + 6} ${y - h - 13}Q${x + w / 2 + 9} ${y - h - 12} ${x + w / 2 + 6} ${y - h - 2}V${y + 4}Q${x} ${y + 13} ${x - w / 2 - 6} ${y + 4}Z`, 'url(#ped)', PEC, 1);
  s += cam(`M${x - w / 2} ${y}V${y - h + 5}Q${x} ${y - h - 7} ${x + w / 2} ${y - h + 5}V${y}Z`, 'url(#janela)', PEC, 1);
  for (let i = 1; i < 4; i++) s += ret(x - w / 2 + i * w / 4 - .5, y - h, 1, h, '#f8f0e2');
  for (let i = 1; i < 6; i++) s += ret(x - w / 2, y - i * h / 6.2, w, 1, '#f8f0e2');
  return s;
}
function pinaculo(x, y, k = 1) { return g(`translate(${x} ${y}) scale(${k})`, cam('M-6 0H6L4 -5H-4ZM-3 -5Q-9 -13 0 -20Q9 -13 3 -5ZM-1.5 -20L0 -31L1.5 -20Z', 'url(#ped)', PEC, .7)); }
function torre(x, oct) {
  let s = '';
  if (oct) s += pol([[x - 31, -168], [x - 17, -168], [x - 17, -262], [x - 31, -262]], '#d8c6ae') + pol([[x - 17, -168], [x + 17, -168], [x + 17, -262], [x - 17, -262]], '#fbeed7') + pol([[x + 17, -168], [x + 31, -168], [x + 31, -262], [x + 17, -262]], '#ab9c9e')
    + [-31, -19, 15, 27].map((d) => ret(x + d, -262, 4.5, 94, 'url(#ped)')).join('');
  else s += ret(x - 31, -262, 62, 94, 'url(#cil)') + [-31, 26].map((d) => ret(x + d, -262, 5, 94, 'url(#ped)')).join('');
  s += ret(x - 34, -178, 68, 6, 'url(#ped)');
  // sineiras
  s += cam(`M${x - 13} -186V-229Q${x} -246 ${x + 13} -229V-186Z`, 'url(#ped)', PEC, .8) + cam(`M${x - 9} -187V-228Q${x} -240 ${x + 9} -228V-187Z`, '#2c1d1c');
  s += cam(`M${x - 6} -200Q${x - 5} -204 ${x - 4} -211Q${x} -219 ${x + 4} -211Q${x + 5} -204 ${x + 6} -200Z`, '#b98a4b') + ret(x - 9, -221, 18, 2.5, '#5b3b28');
  for (const d of [-25, 25]) s += cam(`M${x + d - 2.6} -188V-226Q${x + d} -233 ${x + d + 2.6} -226V-188Z`, '#3a2927');
  // cornija, balaustrada e cúpula
  s += cam(`M${x - 34} -260H${x + 34}L${x + 39} -270H${x - 39}Z`, 'url(#ped)', PEC, .8) + ret(x - 39, -273, 78, 3, PEL);
  for (let i = -5; i <= 5; i++) s += ret(x + i * 6.4 - 1.3, -283, 2.6, 10, 'url(#ped)'); s += ret(x - 36, -285, 72, 2.6, PEL);
  if (oct) s += cam(`M${x - 27} -285Q${x - 29} -302 ${x - 13} -311Q${x - 7} -316 ${x - 6} -324H${x + 6}Q${x + 7} -316 ${x + 13} -311Q${x + 29} -302 ${x + 27} -285Z`, 'url(#cup)', PEC, .8) + cam(`M${x - 9} -324H${x + 9}L${x + 5} -331H${x - 5}ZM${x - 5} -331Q${x - 10} -339 ${x} -346Q${x + 10} -339 ${x + 5} -331Z`, 'url(#ped)', PEC, .8);
  else s += cam(`M${x - 28} -285Q${x - 27} -315 ${x} -319Q${x + 27} -315 ${x + 28} -285Z`, 'url(#cup)', PEC, .8) + cam(`M${x - 10} -315Q${x - 4} -300 ${x - 11} -285M${x + 10} -315Q${x + 4} -300 ${x + 11} -285`, 'none', '#9c8d7c', 1) + cam(`M${x - 8} -318H${x + 8}L${x + 4} -325H${x - 4}ZM${x - 4} -325Q${x - 9} -333 ${x} -340Q${x + 9} -333 ${x + 4} -325Z`, 'url(#ped)', PEC, .8);
  const t = oct ? -346 : -340; s += ret(x - .9, t - 20, 1.8, 21, '#33282a') + (oct ? `<circle cx="${x}" cy="${t - 9}" r="4.5" fill="none" stroke="#33282a" stroke-width="1.3"/>` : '') + ret(x - 4.5, t - 15, 9, 1.6, '#33282a');
  return s;
}
function igreja({ oct = false, cruz = 2 }) {
  let s = ret(-141, -172, 282, 172, 'url(#cal)');
  s += pol([[-141, -172], [-128, -172], [-128, 0], [-141, 0]], '#e0cbb0') + pol([[141, -172], [122, -172], [122, 0], [141, 0]], '#9d8f95');
  for (const x of [-108, 108]) s += torre(x, oct);
  // frontão
  s += cam('M-78 -168C-70 -196 -48 -190 -44 -212C-40 -226 -27 -224 -25 -240C-24 -256 -10 -258 0 -268C10 -258 24 -256 25 -240C27 -224 40 -226 44 -212C48 -190 70 -196 78 -168Z', 'url(#cal)', PED, 7, 'stroke-linejoin="round"')
    + cam('M-78 -168C-70 -196 -48 -190 -44 -212C-40 -226 -27 -224 -25 -240C-24 -256 -10 -258 0 -268C10 -258 24 -256 25 -240C27 -224 40 -226 44 -212C48 -190 70 -196 78 -168', 'none', PEL, 1.6);
  for (const k of [-1, 1]) s += g(`scale(${k} 1)`, cam('M62 -178a7 7 0 1 1 -8 -9M41 -217a6 6 0 1 1 -8 -8', 'none', PEC, 2.4) + pinaculo(56, -196, .95) + pinaculo(72, -178, .8));
  s += cam('M-17 -226Q0 -250 17 -226Q12 -206 0 -203Q-12 -206 -17 -226Z', 'url(#ped)', PEC, 1) + (oct ? cam('M0 -238L3 -227L13 -230L6 -221L10 -211L0 -217L-10 -211L-6 -221L-13 -230L-3 -227Z', PEL) : cam('M-8 -224Q0 -236 8 -224Q6 -212 0 -210Q-6 -212 -8 -224Z', PEL));
  s += cam('M-9 -266H9L5 -276H-5Z', 'url(#ped)', PEC, .8) + ret(-1.7, -312, 3.4, 37, '#33282a') + ret(-11, -301, 22, 3.2, '#33282a') + (cruz === 2 ? ret(-7, -308, 14, 2.6, '#33282a') : '');
  // pilastras, com pedras aparentes
  for (const [x, w] of [[-137, 11], [-84, 19], [65, 19], [126, 11]]) {
    s += ret(x, -166, w, 166, 'url(#ped)'); for (let y = -14; y > -160; y -= rnd(9, 15)) s += ret(x, y, w, 1, PEC, 'opacity=".55"') + ret(x + rnd(w - 6), y + 2, 6, 6, PEL, 'opacity=".3"');
    s += ret(x - 3, -166, w + 6, 7, PEL) + ret(x - 3, -157, w + 6, 2, PEC) + ret(x - 3, -16, w + 6, 16, 'url(#ped)', `stroke="${PEC}" stroke-width=".8"`);
  }
  s += ret(-141, -9, 282, 9, '#6f5e50');
  // cornija que sobe em arco sobre o óculo
  const arco = 'M-146 -170H-50C-46 -170 -45 -174 -43 -179A46 46 0 0 1 43 -179C45 -174 46 -170 50 -170H146';
  s += cam(arco, 'none', PEC, 14) + cam(arco, 'none', PED, 11) + cam(arco, 'none', PEL, 2.4, 'transform="translate(0 -4.5)"') + cam(arco, 'none', PEC, 1.4, 'transform="translate(0 2.5)"');
  s += `<circle cx="0" cy="-153" r="23" fill="url(#ped)" stroke="${PEC}"/><circle cx="0" cy="-153" r="16.5" fill="url(#janela)" stroke="${PEC}"/>`;
  for (let i = -2; i <= 2; i++) { const c = Math.sqrt(272 - (i * 5.5) ** 2); s += ret(i * 5.5 - .5, -153 - c, 1, 2 * c, '#f8f0e2') + ret(-c, -153 + i * 5.5 - .5, 2 * c, 1, '#f8f0e2'); }
  s += janelaIgreja(-47, -72) + janelaIgreja(47, -72);
  for (const x of [-109, 109]) s += cam(`M${x - 6} -30V-46Q${x} -54 ${x + 6} -46V-30Z`, 'url(#ped)', PEC, .8) + ret(x - 3, -45, 6, 13, '#3a2927') + cam(`M${x - 5} -112V-126Q${x} -133 ${x + 5} -126V-112Z`, 'url(#ped)', PEC, .8) + ret(x - 2.5, -126, 5, 12, '#3a2927');
  // portada
  s += cam('M-29 0V-60Q-38 -66 -30 -74Q-16 -70 -14 -84Q-22 -92 -12 -100Q-10 -114 0 -120Q10 -114 12 -100Q22 -92 14 -84Q16 -70 30 -74Q38 -66 29 -60V0Z', 'url(#ped)', PEC, 1);
  s += cam('M-9 -96Q0 -108 9 -96Q8 -84 0 -80Q-8 -84 -9 -96Z', PEL, PEC, .8) + cam('M-24 -66a5 5 0 1 0 7 -5M24 -66a5 5 0 1 1 -7 -5', 'none', PEL, 1.8) + `<circle cx="-30" cy="-79" r="4" fill="${PEL}"/><circle cx="30" cy="-79" r="4" fill="${PEL}"/>`;
  s += cam('M-18 0V-52Q0 -68 18 -52V0Z', '#8f2b1e', '#4a1710', 1.6) + ret(-.6, -60, 1.2, 60, '#4a1710');
  for (const x of [-15, 3]) for (const y of [-50, -34, -17]) s += ret(x, y, 12, 13, 'none', 'stroke="#c4523a" stroke-width=".9"');
  return s + pol([[-30, 0], [30, 0], [36, 5], [-36, 5]], PEL) + pol([[-38, 5], [38, 5], [44, 11], [-44, 11]], PED);
}

/* ---------- vegetação e objetos ---------- */
function palmeira(x, y, h, k = 1, cor = '#20382b', luz = '#7d8a45') {
  const dx = rnd(-14, 14) * k; let s = cam(`M${x - 6 * k} ${y}Q${x - 8 * k + dx / 3} ${y - h * .5} ${x + dx - 3 * k} ${y - h}H${x + dx + 3 * k}Q${x + 8 * k + dx / 3} ${y - h * .5} ${x + 7 * k} ${y}Z`, '#6d5a4c');
  for (let t = .03; t < .95; t += .035) s += cam(`M${n1(x - 5.5 * k + dx * t * t)} ${n1(y - h * t)}h${n1(11 * k * (1 - t * .4))}`, 'none', '#463832', 1.1 * k, 'opacity=".6"');
  s += cam(`M${x + dx - 3.6 * k} ${y - h * .86}Q${x + dx - 7 * k} ${y - h * .95} ${x + dx} ${y - h - 6 * k}Q${x + dx + 7 * k} ${y - h * .95} ${x + dx + 3.6 * k} ${y - h * .86}Z`, '#6f8048');
  const X = x + dx, Y = y - h, fr = [];
  for (let i = 0; i < 13; i++) fr.push(-Math.PI * (.02 + i / 12 * .96) + rnd(-.13, .13)); fr.push(.35, Math.PI - .35); fr.sort((a, b) => Math.abs(a + Math.PI / 2) < Math.abs(b + Math.PI / 2) ? -1 : 1);
  for (const a of fr) {
    const L = rnd(84, 122) * k, ex = Math.cos(a) * L, ey = Math.sin(a) * L * .72 + L * .5 * Math.cos(a) ** 2, qx = Math.cos(a) * L * .55, qy = Math.sin(a) * L * .85 - 6 * k; let d = '', d2 = '';
    for (let t = .1; t <= 1; t += .045) {
      const u = 1 - t, px = 2 * u * t * qx + t * t * ex, py = 2 * u * t * qy + t * t * ey, tx = 2 * u * qx + 2 * t * (ex - qx), ty = 2 * u * qy + 2 * t * (ey - qy), m = Math.hypot(tx, ty), l = (14 * Math.sin(Math.PI * Math.min(1, t * .8 + .15)) + 4) * k;
      for (const q of [-1, 1]) { const vx = (tx * .55 - q * ty * .75) / m * l, vy = (ty * .55 + q * tx * .75) / m * l + 5 * k; const w = `M${n1(X + px)} ${n1(Y + py)}l${n1(vx)} ${n1(vy)}`; if (q === (tx > 0 ? -1 : 1) && rnd() < .55) d2 += w; else d += w; }
    }
    s += cam(`M${n1(X)} ${n1(Y)}q${n1(qx)} ${n1(qy)} ${n1(ex)} ${n1(ey)}`, 'none', '#3f4d2c', 2 * k) + cam(d, 'none', cor, 2.3 * k) + cam(d2, 'none', luz, 1.7 * k);
  }
  return s;
}
function arvore(x, y, r, cs = ['#1d2f27', '#2d4430', '#50602f', '#8a8640']) {
  let s = ''; cs.forEach((c, i) => { for (let j = 0; j < 26 - i * 4; j++) { const a = rnd(Math.PI * 2), q = Math.sqrt(rnd()) * r * (1 - i * .13); s += `<circle cx="${n1(x + Math.cos(a) * q * 1.25 - i * r * .13)}" cy="${n1(y - r * .75 + Math.sin(a) * q * .8 - i * r * .14)}" r="${n1(rnd(.1, .26) * r * (1 - i * .17))}" fill="${c}"/>`; } }); return s;
}
function lampiao(x, y, h, k = 1, bracos = false) {
  const F = '#20302c', cab = (cx, cy) => `<circle cx="${cx}" cy="${cy - 9 * k}" r="${46 * k}" fill="url(#luz)"/>` + cam(`M${cx - 5 * k} ${cy}L${cx - 8 * k} ${cy - 17 * k}H${cx + 8 * k}L${cx + 5 * k} ${cy}Z`, '#ffe9a6', F, 1.6 * k) + cam(`M${cx - 10 * k} ${cy - 17 * k}H${cx + 10 * k}L${cx + 3 * k} ${cy - 25 * k}V${cy - 29 * k}H${cx - 3 * k}V${cy - 25 * k}Z`, F);
  let s = cam(`M${x - 7 * k} ${y}L${x - 5 * k} ${y - 24 * k}H${x + 5 * k}L${x + 7 * k} ${y}Z`, F) + ret(x - 2 * k, y - h, 4 * k, h, F) + ret(x - 4.5 * k, y - h * .55, 9 * k, 3 * k, F);
  if (bracos) { s += cam(`M${x - 25 * k} ${y - h + 4 * k}Q${x - 22 * k} ${y - h + 22 * k} ${x} ${y - h + 18 * k}Q${x + 22 * k} ${y - h + 22 * k} ${x + 25 * k} ${y - h + 4 * k}`, 'none', F, 2.6 * k) + cab(x - 25 * k, y - h + 3 * k) + cab(x + 25 * k, y - h + 3 * k); }
  return s + cab(x, y - h);
}
/* ---------- casario de frente ---------- */
function casa(x, y, w, h, { p = '#f3e6d0', m = '#2f5d8a', n = 4, and = 1, porta = 1, bar = null, sac = false }) {
  let s = ret(x, y - h, w, h, p) + ret(x + w * .6, y - h, w * .4, h, '#4a3448', 'opacity=".14"') + ret(x, y - 9, w, 9, bar || '#7b685a') + ret(x, y - h, 5, h, m, 'opacity=".85"') + ret(x + w - 5, y - h, 5, h, m, 'opacity=".85"');
  const ah = h / and, dx = w / n;
  for (let a = 0; a < and; a++) for (let i = 0; i < n; i++) {
    const cx = x + dx * (i + .5), b = y - a * ah, ww = Math.min(22, dx * .46), hh = ah * .5, pt = a === 0 && i % 3 === porta, y1 = pt ? b - 1 : b - ah * .24, h1 = pt ? ah * .74 : hh, acesa = rnd() < .5;
    s += cam(`M${cx - ww / 2 - 3} ${y1 + 2}V${y1 - h1}Q${cx} ${y1 - h1 - 9} ${cx + ww / 2 + 3} ${y1 - h1}V${y1 + 2}Z`, m) + cam(`M${cx - ww / 2} ${y1}V${y1 - h1 + 1}Q${cx} ${y1 - h1 - 5} ${cx + ww / 2} ${y1 - h1 + 1}V${y1}Z`, pt ? mistura(m, '#2a1512', .45) : acesa ? 'url(#janela)' : '#54637a');
    if (!pt) s += ret(cx - .7, y1 - h1, 1.4, h1, '#f6ecdc') + [.33, .66].map((q) => ret(cx - ww / 2, y1 - h1 * q, ww, 1.2, '#f6ecdc')).join('');
    if (a && sac) { s += ret(cx - ww * .75, y1 + 1, ww * 1.5, 2.4, '#5b4a40'); for (let q = 0; q <= 8; q++) s += ret(cx - ww * .75 + q * ww * 1.5 / 8, y1 - 11, .9, 12, '#231d20'); s += ret(cx - ww * .75, y1 - 12, ww * 1.5, 1.5, '#231d20'); }
  }
  const t = h * .1 + 13; s += pol([[x - 9, y - h + 4], [x + w + 9, y - h + 4], [x + w - 4, y - h - t], [x + 4, y - h - t]], '#a4573a');
  for (let i = 0; i <= w / 6; i++) { const u = i / (w / 6); s += cam(`M${n1(x - 8 + u * (w + 16))} ${n1(y - h + 4)}L${n1(x + 5 + u * (w - 10))} ${n1(y - h - t)}`, 'none', i % 2 ? '#6e3426' : '#cf7f55', 1.4, 'opacity=".7"'); }
  return s + ret(x - 9, y - h + 3, w + 18, 4, '#f0e0c6') + ret(x - 7, y - h + 7, w + 14, 3, '#3c2a2c', 'opacity=".35"');
}
/* ---------- céu e serra ---------- */
function crista(pts, jag) { // interpola a silhueta e acrescenta rugas de pedra
  const r = []; for (let i = 0; i < pts.length - 1; i++) { const [a, b] = [pts[i], pts[i + 1]], n = Math.max(2, Math.round((b[0] - a[0]) / 7)); for (let j = 0; j < n; j++) { const t = j / n, u = t * t * (3 - 2 * t); r.push([a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * u + rnd(-jag, jag)]); } } r.push(pts.at(-1)); return r;
}
function fundo(W, H, hz, sx, k) {
  let s = ret(0, 0, W, hz + 40, 'url(#ceu)') + `<ellipse cx="${sx}" cy="${hz - 96 * k}" rx="${780 * k}" ry="${520 * k}" fill="url(#sol)"/>`;
  s += ret(0, 0, W, hz * .8, '#000', 'filter="url(#nuv2)" opacity=".75"') + `<g mask="url(#esv)">${ret(0, 0, W, hz, '#000', 'filter="url(#nuv)" opacity=".8"')}</g><ellipse cx="${sx}" cy="${hz - 150 * k}" rx="${560 * k}" ry="${300 * k}" fill="url(#sol)" opacity=".8"/>` + ret(0, hz, W, H - hz, '#4c4a3a');
  const m = (l, c, j, e = '') => { const q = crista(l.map(([x, y]) => [x * W, hz + y * k]), j); return [q, pol([...q, [W + 20, hz + 220 * k], [-20, hz + 220 * k]], c, e)]; };
  s += m([[-.02, -96], [.15, -112], [.3, -98], [.5, -122], [.7, -104], [.88, -118], [1.02, -92]], '#d49a86', .6)[1] + m([[-.02, -70], [.2, -88], [.42, -72], [.62, -92], [.85, -74], [1.02, -88]], '#b98083', .7)[1];
  s += ret(0, hz - 110 * k, W, 90 * k, 'url(#nev)');
  // Serra de São José: crista longa e quase plana, com o paredão de pedra
  const [q, sv] = m([[-.02, -196], [.05, -214], [.16, -228], [.3, -224], [.36, -206], [.45, -232], [.57, -240], [.66, -222], [.76, -178], [.88, -142], [1.02, -104]], '#5b5364', 2.6); s += sv;
  for (let i = 1; i < q.length - 1; i++) {
    const [x, y] = q[i], alt = Math.max(0, (hz - 104 * k - y)); if (alt < 12) continue;
    for (let j = 0; j < 4; j++) { const x0 = x + rnd(-6, 6), y0 = y + rnd(.02, .5) * alt, l = rnd(.08, .24) * alt, w = rnd(4, 15), d = rnd(-5, 9); s += pol([[x0, y0], [x0 + w, y0 + rnd(-3, 5)], [x0 + w * .8 + d, y0 + l], [x0 + w * .15 + d, y0 + l * rnd(.7, 1.1)]], ['#8b7475', '#b98a76', '#4b4559', '#403c50', '#9b7b77', '#6d5f6b'][Math.floor(rnd(6))], 'opacity=".6"'); }
    for (let j = 0; j < 5; j++) { const v = rnd(); s += `<circle cx="${n1(x + rnd(-6, 6))}" cy="${n1(y + alt * (1.12 - .55 * v * v))}" r="${n1(rnd(3, 8))}" fill="${['#3f4a4c', '#4b554c', '#37413f', '#5f6349'][Math.floor(rnd(4))]}" opacity=".9"/>`; }
    if (rnd() < .7) s += ret(x - 4, y, rnd(6, 11), rnd(2, 4), '#e8ab78', 'opacity=".7"');
  }
  const mata = (y0, amp, cs, r0, r1, n) => { let z = ''; for (let i = 0; i < n; i++) { const x = rnd(-10, W + 10), d = rnd(); z += `<circle cx="${n1(x)}" cy="${n1(hz + (y0 + Math.sin(x / W * 9 + y0) * amp + d * 70) * k)}" r="${n1(rnd(r0, r1) * (.7 + d))}" fill="${cs[Math.floor(rnd(cs.length))]}"/>`; } return z; };
  s += mata(-96, 9, ['#4a4f55', '#3f4a4c', '#5b5b56'], 5, 10, W * .5); s += `<ellipse cx="${W * .5}" cy="${hz - 62 * k}" rx="${W * .62}" ry="${20 * k}" fill="#f3bd92" opacity=".5" filter="url(#b14)"/>`;
  s += mata(-40, 10, ['#33453b', '#3e5140', '#2b3b37', '#66693f'], 7, 14, W * .5) + `<ellipse cx="${W * .3}" cy="${hz - 12 * k}" rx="${W * .5}" ry="${15 * k}" fill="#eab48e" opacity=".32" filter="url(#b14)"/>`;
  return s;
}
const svg = (W, H, c) => `<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}" viewBox="0 0 ${W} ${H}">${defs}${c}</svg>`;

/* ---------- computador: vista larga ---------- */
function larga() {
  const W = 1920, H = 1080; let s = '';
  s += arvore(905, 800, 58) + arvore(1405, 800, 66) + arvore(1330, 795, 40) + arvore(660, 800, 46) + arvore(1885, 780, 60);
  s += casa(1420, 806, 150, 88, { p: '#e9b65c', m: '#2d527e', n: 5 }) + casa(1846, 806, 130, 150, { p: '#f1e4d2', m: '#8d2f24', n: 4, and: 2, sac: true });
  s += g('translate(1706 806) scale(1.06)', igreja({ oct: true, cruz: 1 }));
  s += casa(-30, 812, 210, 128, { p: '#e3b166', m: '#6e2f22', n: 6, and: 2, sac: true }) + casa(186, 812, 176, 98, { p: '#f4e8d4', m: '#2c5a86', n: 5 }) + casa(368, 812, 220, 158, { p: '#f2e6d4', m: '#c78a2c', n: 6, and: 2, sac: true }) + casa(596, 812, 150, 92, { p: '#dfe3d6', m: '#2f6349', n: 4 });
  s += ret(0, 806, W, 60, '#7a6650') + ret(0, 806, W, 4, '#b79a74');
  s += palmeira(884, 812, 300, 1.05) + palmeira(1392, 812, 316, 1.08) + palmeira(806, 816, 236, .88) + palmeira(1478, 816, 214, .85);
  s += g('translate(1138 806) scale(1.74)', igreja({ oct: false, cruz: 2 }));
  // muro, balaustrada e gradil do adro
  let a = ''; for (let x = 846; x < 1430; x += 11) if (Math.abs(x - 1138) > 56) a += cam(`M${x - 2} 828q-3 -10 2 -20q5 10 2 20Z`, '#e2d0b2'); s += a + ret(840, 803, 242, 6, PEL) + ret(1194, 803, 242, 6, PEL) + ret(840, 828, 242, 26, '#a08a6c') + ret(1194, 828, 242, 26, '#84705d');
  for (const x of [840, 958, 1074, 1190, 1308, 1428]) s += ret(x - 6, 796, 13, 60, 'url(#ped)', `stroke="${PEC}"`) + pinaculo(x, 796, 1.1);
  s += pol([[1084, 856], [1192, 856], [1172, 818], [1104, 818]], '#c0a988') + [826, 836, 846].map((y, i) => ret(1099 - i * 6, y, 78 + i * 12, 2, '#7d6a56')).join('');
  s += palmeira(1010 - 236, 866, 420, 1.3, '#182c24', '#8b8a42') + palmeira(1540, 866, 400, 1.25, '#182c24', '#767a40');
  // largo de pedra
  s += pol([[700, 856], [W, 856], [W, H], [700, H]], '#6b5a50'); for (let y = 857, k = 1; y < H; y += 7 * k, k *= 1.09) for (let x = 690 - rnd(20), w; x < W; x += w) { w = rnd(12, 21) * k; s += `<rect x="${n1(x)}" y="${n1(y + rnd(-.5, .5) * k)}" width="${n1(w - 1.3 * k)}" height="${n1(6.1 * k)}" rx="${n1(2.6 * k)}" fill="${['#857164', '#75645a', '#97806d', '#6b5c55', '#a88d72'][Math.floor(rnd(5))]}"/>`; }
  s += pol([[1090, 858], [1186, 858], [1420, H], [860, H]], '#ffcf86', 'opacity=".13" filter="url(#b14)"');
  // córrego, gramado e ponte de três arcos
  s += pol([[-10, 850], [820, 850], [980, H], [-10, H]], '#4d5a30');
  for (let i = 0; i < 1500; i++) { const x = rnd(-5, 900), y = rnd(925, H); if (x < 800 + (y - 850) * .7) s += cam(`M${n1(x)} ${n1(y)}l${n1(rnd(-3, 3))} ${n1(-rnd(5, 13))}`, 'none', ['#7d8538', '#5f6d33', '#3a4a2a', '#a39a48'][Math.floor(rnd(4))], 1.6); }
  s += cam('M250 930C320 975 180 1010 330 1090H620C470 1010 470 975 420 930Z', '#4b5668') + cam('M300 950Q360 985 330 1020M380 965Q430 1010 440 1060M340 1040Q400 1050 420 1080', 'none', 'none', 0); for (let i = 0; i < 34; i++) { const y = rnd(945, H), m = 335 + (y - 930) * .85; s += cam(`M${n1(m + rnd(-75, 40))} ${n1(y)}h${n1(rnd(14, 52))}`, 'none', ['#f5b983', '#8fa0b8', '#2f3a4e'][Math.floor(rnd(3))], 2.4, 'opacity=".6" stroke-linecap="round"'); } s += pol([[806, 850], [828, 850], [1000, H], [962, H]], '#a58c6b', 'stroke="#5c4a3d"') + pol([[822, 850], [830, 850], [1016, H], [992, H]], '#d3bb92');
  const arcs = [[132, 78], [352, 92], [584, 78]], topo = (x) => 838 + ((x - 356) / 470) ** 2 * 30; let d = `M-20 ${topo(-20)}`; for (let x = 0; x <= 780; x += 20) d += `L${x} ${n1(topo(x))}`; d += 'L800 960'; for (const [x, r] of [...arcs].reverse()) d += `H${x + r}A${r} ${r * .82} 0 0 0 ${x - r} 960`; d += 'H-20Z';
  s += arcs.map(([x, r]) => cam(`M${x - r} 960A${r} ${r * .82} 0 0 1 ${x + r} 960H${x + r - 24}A${r} ${r * .82} 0 0 0 ${x - r + 26} ${960 - r * .3}Z`, '#3b302d')).join('');
  s += `<clipPath id="po"><path d="${d}"/></clipPath>` + cam(d, '#a58c6b', '#4f4036', 2); let t = ''; for (let y = 838; y < 965; y += 13) for (let x = -30 - rnd(20); x < 810;) { const w = rnd(20, 46); t += ret(x, y, w - 1.6, 11.4, ['#b99d77', '#9d8465', '#c4a981', '#8a735c', '#ad926f'][Math.floor(rnd(5))]); x += w; } s += `<g clip-path="url(#po)">${ret(-20, 830, 830, 140, '#5c4a3d')}${t}</g>`;
  for (const [x, r] of arcs) for (let i = 0; i < 15; i++) { const a0 = Math.PI * (1 + i / 15), a1 = Math.PI * (1 + (i + .9) / 15), P = (a, q) => [x + Math.cos(a) * q, 960 + Math.sin(a) * q * .82]; s += pol([P(a0, r), P(a1, r), P(a1, r + 15), P(a0, r + 15)], i % 2 ? '#cbb088' : '#b2966f', 'stroke="#5c4a3d" stroke-width="1"'); }
  let c = 'M-20 ' + (topo(-20) - 8); for (let x = 0; x <= 780; x += 20) c += `L${x} ${n1(topo(x) - 8)}`; s += cam(c, 'none', '#5c4a3d', 19) + cam(c, 'none', '#cdb48c', 15);
  for (const x of [242, 468]) s += pol([[x - 20, 962], [x + 20, 962], [x + 14, 884], [x - 14, 884]], '#b99d77', 'stroke="#5c4a3d"') + pol([[x - 27, 974], [x + 27, 974], [x + 22, 958], [x - 22, 958]], '#cdb48c', 'stroke="#5c4a3d"');
  s += lampiao(356, 832, 150, 1.05) + lampiao(816, 868, 150, 1.05, true) + lampiao(1452, 868, 150, 1.05, true);
  return { W, H, fundo: fundo(W, H, 800, 800, 1.35), cidade: s };
}

/* ---------- celular: rua de pedra com o Carmo ao fundo ---------- */
function alta() {
  const W = 1080, H = 2160, VX = 540, VY = 1108, E = 78, X0 = 178; let s = '';
  const P = (lado, z, y, X = X0) => [VX + lado * X / z, VY + (E - y) / z]; // y em unidades acima do chão
  s += arvore(250, 1190, 70) + arvore(850, 1190, 76) + palmeira(196, 1190, 330, 1.1) + palmeira(884, 1190, 300, 1.05);
  s += g('translate(540 1186) scale(1.72)', igreja({ oct: true, cruz: 1 }));
  // calçamento
  s += pol([[VX - 178, 1186], [VX + 178, 1186], [VX + 178 / .06, VY + E / .06], [VX - 178 / .06, VY + E / .06]], '#5a4d4a');
  for (let z = 1; z > .07; z *= .955) { const y = VY + E / z, r = 7.4 / z; for (let x = -X0 / z - rnd(r), w; x < X0 / z; x += w) { w = r * rnd(1.1, 2); const X = VX + x, a = E / z * .043; if (X > -90 && X < W + 40 && y < H + 20) s += `<rect x="${n1(X)}" y="${n1(y)}" width="${n1(w * .92)}" height="${n1(a)}" rx="${n1(a * .42)}" fill="${['#7e6d66', '#6d5e5b', '#927c6c', '#645656', '#a88a70'][Math.floor(rnd(5))]}"/>`; } }
  s += pol([[VX - 30, 1186], [VX + 30, 1186], [VX + 330, H], [VX - 330, H]], '#ffcb80', 'opacity=".16" filter="url(#b14)"');
  const casasLado = (lado, cs) => { let r = ''; for (const { z: [za, zb], h, p, m, n, and = 1, bar } of cs) {
    const q = (z0, z1, y0, y1, X = X0) => [P(lado, z0, y0, X), P(lado, z1, y0, X), P(lado, z1, y1, X), P(lado, z0, y1, X)], F = lado < 0 ? .3 : .04, tom = (c) => mistura(c, '#3b2d4c', F);
    r += pol(q(za, zb, 0, h), tom(p)) + pol(q(za, zb, 0, 17), tom(bar || '#77655a')) + pol(q(za, zb, h - 9, h), tom(m));
    const inv = (t) => 1 / (1 / za + (1 / zb - 1 / za) * t), iz = (t) => za + (zb - za) * t; // iz: divisão igual na profundidade
    r += pol(q(iz(0), iz(.03), 0, h), tom(m)) + pol(q(iz(.97), iz(1), 0, h), tom(m)); void inv;
    const ah = h / and; for (let a = 0; a < and; a++) for (let i = 0; i < n; i++) {
      const c = (i + .5) / n, w = .24 / n, porta = !a && i % 2 === (lado < 0 ? 1 : 0), y0 = a * ah + (porta ? 2 : ah * .27), y1 = a * ah + ah * .78, J = (d, e, f, k) => q(iz(c - w - d), iz(c + w + d), e, f, k), ac = !porta && rnd() < .55;
      r += pol(J(.05 / n, y0 - 3, y1 + 4), tom(m)) + pol(J(0, y0, y1), porta ? tom(mistura(m, '#2a1512', .4)) : ac ? 'url(#janela)' : tom('#4f5d75'));
      if (porta) r += pol(q(iz(c - .012 / n), iz(c + .012 / n), y0, y1), tom('#2a1512')); else { r += pol(q(iz(c - .018 / n), iz(c + .018 / n), y0, y1), tom('#f2e6d2')); for (const v of [.33, .66]) r += pol(J(0, y0 + (y1 - y0) * v - .8, y0 + (y1 - y0) * v + .8), tom('#f2e6d2')); }
      if (a) { const XB = X0 - 9; r += pol([...J(.1 / n, y0 - 3, y0 - 3).slice(0, 2), ...J(.1 / n, y0 - 3, y0 - 3, XB).slice(0, 2).reverse()], '#4b3c38'); for (let v = 0; v <= 12; v++) { const zz = iz(c - w - .1 / n + v / 12 * (2 * w + .2 / n)), A = P(lado, zz, y0 - 3, XB), B = P(lado, zz, y0 + 13, XB); r += cam(`M${pt([A])}L${pt([B])}`, 'none', '#1d1a20', 1 / zz); } r += pol(J(.1 / n, y0 + 12.4, y0 + 14, XB), '#1d1a20'); }
    }
    // beiral
    const B = X0 - 15; r += pol([P(lado, za, h - 1), P(lado, zb, h - 1), P(lado, zb, h + 1, B), P(lado, za, h + 1, B)], '#3b2520') + pol([P(lado, za, h + 1, B), P(lado, zb, h + 1, B), P(lado, zb, h + 17, X0 + 6), P(lado, za, h + 17, X0 + 6)], tom('#a4573a'));
    for (let t = 0; t <= 1; t += .8 / (n * 11)) { const z = iz(t), A = P(lado, z, h + 1, B), C = P(lado, z, h + 17, X0 + 6); r += cam(`M${pt([A])}L${pt([C])}`, 'none', tom(Math.round(t * 1e3) % 2 ? '#6a3225' : '#d28559'), 1.3 / z, 'opacity=".75"') + `<circle cx="${n1(A[0])}" cy="${n1(A[1])}" r="${n1(1.5 / z)}" fill="${tom('#c97a50')}"/>`; }
    // calçada
    r += pol([P(lado, za, 0), P(lado, zb, 0), P(lado, zb, 3, X0 - 26), P(lado, za, 3, X0 - 26)], tom('#93806f')) + pol([P(lado, za, 3, X0 - 26), P(lado, zb, 3, X0 - 26), P(lado, zb, 0, X0 - 26), P(lado, za, 0, X0 - 26)], tom('#5e5049'));
  } return r; };
  s += casasLado(-1, [{ z: [1, .8], h: 98, p: '#f0dfc6', m: '#8d2f24', n: 3 }, { z: [.8, .6], h: 112, p: '#e9b45f', m: '#2c5480', n: 3 }, { z: [.6, .4], h: 104, p: '#f7ecd9', m: '#2f6349', n: 3, bar: '#2f6349' }, { z: [.4, .14], h: 176, p: '#f7ecd9', m: '#8d2f24', n: 3, and: 2 }]);
  s += casasLado(1, [{ z: [1, .8], h: 118, p: '#f1e6da', m: '#8d2f24', n: 3 }, { z: [.8, .58], h: 172, p: '#f3e8d8', m: '#5c5f73', n: 3, and: 2 }, { z: [.58, .4], h: 106, p: '#dfe6dc', m: '#2c5a86', n: 3 }, { z: [.4, .14], h: 178, p: '#f0c987', m: '#3d6b8f', n: 3, and: 2 }]);
  for (const [l, z] of [[-1, .8], [1, .58], [-1, .42]]) { const [x, y] = P(l, z, 92, X0 - 16), [xa] = P(l, z, 92), k = .62 / z; s += cam(`M${n1(xa)} ${n1(y - 27 * k)}Q${n1((x + xa) / 2)} ${n1(y - 40 * k)} ${n1(x)} ${n1(y - 29 * k)}`, 'none', '#1d1a20', 2.6 * k) + lampiao(x, y, 0, k).replace(/<path[^>]*fill="#20302c"[^>]*\/>/, ''); }
  return { W, H, fundo: fundo(W, H, 1180, 470, 1.75), cidade: s };
}

const b = await chromium.launch({ channel: 'chrome', args: ['--use-angle=d3d11', '--enable-gpu', '--ignore-gpu-blocklist', '--allow-file-access-from-files'] });
const webp = (p, url, W, H, q) => p.evaluate(async ([u, W, H, q]) => { const i = new Image(); i.src = u; await i.decode(); const c = document.createElement('canvas'); c.width = W; c.height = H; c.getContext('2d').drawImage(i, 0, 0, W, H); return c.toDataURL('image/webp', q).split(',')[1]; }, [url, W, H, q]);
const poe = (n, d) => { fs.writeFileSync(`${saida}/${n}.webp`, Buffer.from(d, 'base64')); console.log(n, Math.round(d.length * .75 / 1024) + ' KB'); };
if (so !== 'pecas') await Promise.all(Object.entries({ larga, alta }).map(([n, f]) => [n, f()]).flatMap(([n, o]) => ['fundo', 'cidade'].map(async (k) => {
  const p = await b.newPage({ viewport: { width: o.W, height: o.H } }); await p.setContent(`<body style="margin:0;background:transparent">${svg(o.W, o.H, k === 'cidade' ? `<g filter="url(#grao)"><g filter="url(#mao)">${o[k]}</g></g>` : o[k])}`);
  const f = await p.screenshot({ omitBackground: true, timeout: 90000 }); poe(`${n}-${k}`, await webp(p, 'data:image/png;base64,' + f.toString('base64'), o.W, o.H, .82)); await p.close();
})));
if (so !== 'cenario') {
  const p = await b.newPage({ viewport: { width: 900, height: 700 } }); p.on('pageerror', (e) => console.log('ERRO', e.message)); await p.goto('http://localhost:5199/'); await p.waitForFunction(() => window.xj?.mapa.e1);
  const fonte = fs.readFileSync('src/cena.js', 'utf8').replace(/\r/g, ''), i = fonte.indexOf('function ambiente('), amb = fonte.slice(i, fonte.indexOf('\n}', i) + 2);
  for (const v of [{ n: 'larga-pecas', W: 1500, H: 900, pos: [-3.7, 2.7, 10.2], alvo: [-.75, .42, 1.2], fov: 35 }, { n: 'alta-pecas', W: 1080, H: 1080, pos: [-2.2, 3.3, 9.6], alvo: [0, .1, 2], fov: 36 }]) {
    const u = await p.evaluate(async ([amb, v]) => {
      const t = await (await fetch('/src/cena.js')).text(), THREE = await import(t.match(/from\s*"([^"]*three\.js[^"]*|[^"]*three_?\.?js?[^"]*)"/)[1]);
      const S = xj.mapa.e1.parent, ambiente = new Function('THREE', amb + ';return ambiente')(THREE), R = new THREE.WebGLRenderer({ antialias: true, alpha: true, preserveDrawingBuffer: true });
      R.setSize(v.W, v.H, false); R.setClearColor(0, 0); R.toneMapping = THREE.ACESFilmicToneMapping; R.toneMappingExposure = 1.18; R.shadowMap.enabled = true; R.shadowMap.type = THREE.PCFShadowMap;
      const g = { bg: S.background, fog: S.fog, env: S.environment }; S.background = null; S.fog = null; S.environment = ambiente(R);
      const alvo = { e1: 'd3', g1: 'f3', d1: 'b2', e8: 'e4', g8: 'c4', a8: 'g5', d2: 'd4', a2: 'a3', h2: 'h2', d7: 'd5', a1: 'g2', c8: 'b5' }, casa = (c) => [c.charCodeAt(0) - 100.5, 52.5 - c.charCodeAt(1)];
      // a frente é o lado das pretas (jacarandá) trocado para perto da câmera
      const onde = { e8: [-.5, 2.5], g8: [1.5, 2.5], a8: [3.5, 1.5], d7: [-1.5, 1.5], e7: [.5, .5], e1: [2.5, -1.5], g1: [-.5, -1.5], d1: [.5, -2.5], d2: [-2.5, -.5], e2: [1.5, .5], h2: [3.5, -1.5] }; void alvo; void casa;
      for (const [c, m] of Object.entries(xj.mapa)) { m.visible = !!onde[c]; if (onde[c]) { m.position.set(onde[c][0], 0, onde[c][1]); if (c === 'g8') m.rotation.y = 2.2 + Math.PI; if (c === 'g1') m.rotation.y = -.5; } }
      S.children.forEach((o) => { if (o.geometry?.parameters?.width === 70) o.visible = false; if (o.isDirectionalLight && o.castShadow) { o.shadow.map = null; o.position.set(-7, 8, -5); o.color.set('#ffd7a0'); o.intensity = 3.4; } else if (o.isDirectionalLight) o.intensity = 1.5; });
      const c = new THREE.PerspectiveCamera(v.fov, v.W / v.H, .1, 60); c.position.set(...v.pos); c.lookAt(...v.alvo); R.shadowMap.needsUpdate = true; R.render(S, c); const url = R.domElement.toDataURL(); Object.assign(S, { background: g.bg, fog: g.fog, environment: g.env }); R.dispose(); return url;
    }, [amb, v]);
    poe(v.n, await webp(p, u, v.W, v.H, .88));
  }
}
await b.close();
