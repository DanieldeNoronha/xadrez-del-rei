// Madeira sólida procedural: a cor é calculada em 3D dentro do volume da peça,
// então os veios acompanham o corte, como em madeira torneada de verdade.
import * as THREE from 'three';

function criaRuido() {
  const n = 64, d = new Uint8Array(n * n * n * 4);
  let s = 1234567;
  const rnd = () => ((s = (s * 1103515245 + 12345) & 0x7fffffff) >> 8) & 255;
  for (let i = 0; i < d.length; i++) d[i] = rnd();
  const t = new THREE.Data3DTexture(d, n, n, n);
  t.format = THREE.RGBAFormat;
  t.wrapS = t.wrapT = t.wrapR = THREE.RepeatWrapping;
  t.minFilter = THREE.LinearMipmapLinearFilter;
  t.magFilter = THREE.LinearFilter;
  t.generateMipmaps = true;
  t.needsUpdate = true;
  return t;
}
const uRuido = { value: criaRuido() };

export const cores = {
  jacaranda: { a: '#5c2c1b', b: '#1d0c08', freq: 17, forca: 0.95, poro: 0.65 },
  marfim: { a: '#ecd7b0', b: '#cfae7b', freq: 15, forca: 0.6, poro: 0.22 },
  mel: { a: '#d9b27a', b: '#a97c48', freq: 15, forca: 0.65, poro: 0.3 },
  casaClara: { a: '#d8b483', b: '#b98c58', freq: 13, forca: 0.6, poro: 0.25 },
  casaEscura: { a: '#75482c', b: '#432516', freq: 13, forca: 0.75, poro: 0.45 },
  moldura: { a: '#4a2316', b: '#1a0b07', freq: 11, forca: 0.95, poro: 0.6 },
  mesa: { a: '#3a2418', b: '#1f120c', freq: 3.2, forca: 0.8, poro: 0.2 },
};
export function aplicaCor(u, c) {
  u.uA.value.set(c.a); u.uB.value.set(c.b);
  u.uP.value.set(c.freq, c.forca, c.poro);
}
function uniformesCor(c) {
  const u = { uA: { value: new THREE.Color() }, uB: { value: new THREE.Color() }, uP: { value: new THREE.Vector3() } };
  aplicaCor(u, c);
  return u;
}

const GLSL = /* glsl */`
uniform highp sampler3D uRuido;
vec4 rd(vec3 p){ return texture(uRuido, p/64.); }
// p: posição com o fio da madeira ao longo de y. Retorna cor e brilho relativo.
vec4 madeira(vec3 p, vec3 A, vec3 B, vec3 P){
  vec4 w = rd(p*vec3(1.3,.35,1.3)+3.1);
  vec4 w2 = rd(p*vec3(4.,.9,4.)+9.7);
  vec2 q = p.xz + (w.xy-.5)*.34 + (w2.xy-.5)*.05 + vec2(1.1+p.y*.05,.4);
  float r = length(q)*P.x;
  float anel = fract(r);
  float variacao = rd(vec3(floor(r)*3.7+.5, .5, 7.5)).x;
  float veio = smoothstep(0.,.72,anel)*(1.-smoothstep(.86,1.,anel));
  veio *= mix(.35,1.,variacao);
  float fibra = rd(p*vec3(46.,2.2,46.)).y;
  float larga = rd(p*vec3(9.,.5,9.)+21.).z;
  vec3 poroN = rd(p*vec3(88.,6.,88.)+5.).xyz;
  float poro = smoothstep(.70,.86,poroN.x)*smoothstep(.3,.7,poroN.y+.2);
  vec3 c = mix(A,B,clamp(veio*P.y + (larga-.5)*.5*P.y,0.,1.));
  c *= .84+.32*fibra;
  c = mix(c, B*.45, poro*P.z);
  return vec4(c, poro);
}`;

/** Material das peças. `atlas` traz o relevo entalhado (normal + sombra no alfa). */
export function materialPeca(cor, semente, atlas) {
  const m = new THREE.MeshPhysicalMaterial({
    roughness: 0.42, metalness: 0, clearcoat: 0.38, clearcoatRoughness: 0.22,
    normalMap: atlas, normalScale: new THREE.Vector2(1, 1), envMapIntensity: 1,
  });
  const u = uniformesCor(cor);
  u.uRuido = uRuido;
  u.uOff = { value: new THREE.Vector3(semente * 7.13 % 40, semente * 3.77 % 40, semente * 5.31 % 40) };
  u.uRealce = { value: new THREE.Color(0, 0, 0) };
  m.userData.u = u;
  m.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, u);
    s.vertexShader = s.vertexShader
      .replace('#include <common>', '#include <common>\nattribute float ao; varying float vAo; varying vec3 vObj;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvAo=ao; vObj=position;');
    s.fragmentShader = s.fragmentShader
      .replace('#include <common>', `#include <common>
        varying float vAo; varying vec3 vObj; uniform vec3 uA,uB,uP,uOff,uRealce;
        float gAo, gPoro; ${GLSL}`)
      .replace('#include <color_fragment>', `
        bool feltro = vAo < -.5;
        gAo = feltro ? .6 : clamp(vAo,0.,1.)*texture2D(normalMap, vNormalMapUv).a;
        vec4 md = madeira(vObj+uOff, uA, uB, uP);
        gPoro = md.a;
        diffuseColor.rgb = feltro ? vec3(.012,.07,.035) : md.rgb*mix(vec3(.30,.22,.18),vec3(1.),gAo);`)
      .replace('#include <roughnessmap_fragment>', `
        float roughnessFactor = feltro ? 1. : roughness + gPoro*.25 + (1.-gAo)*.25;`)
      .replace('#include <aomap_fragment>', `
        reflectedLight.indirectDiffuse *= gAo; reflectedLight.indirectSpecular *= gAo*gAo;
        clearcoatSpecularIndirect *= feltro ? 0. : gAo*gAo; clearcoatSpecularDirect *= feltro ? 0. : gAo;`)
      .replace('#include <emissivemap_fragment>', `
        totalEmissiveRadiance += uRealce*(.25+pow(1.-abs(dot(normal,normalize(vViewPosition))),2.));`);
  };
  m.customProgramCacheKey = () => 'peca';
  return m;
}

/** Material do tabuleiro (modo 'casas'), da moldura ('moldura') e da mesa ('mesa'). */
export function materialPlano(modo) {
  const m = new THREE.MeshPhysicalMaterial(modo === 'mesa'
    ? { roughness: 0.62, clearcoat: 0.08, clearcoatRoughness: 0.45, envMapIntensity: 0.45 }
    : { roughness: 0.4, clearcoat: 0.3, clearcoatRoughness: 0.18 });
  const c1 = uniformesCor(modo === 'casas' ? cores.casaClara : modo === 'mesa' ? cores.mesa : cores.moldura);
  const c2 = uniformesCor(cores.casaEscura);
  const u = { uRuido, uA: c1.uA, uB: c1.uB, uP: c1.uP, uA2: c2.uA, uB2: c2.uB, uP2: c2.uP };
  m.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, u);
    s.vertexShader = s.vertexShader
      .replace('#include <common>', '#include <common>\nvarying vec3 vObj;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvObj=(modelMatrix*vec4(position,1.)).xyz;');
    const corpo = {
      casas: `
        vec2 cel = floor(vObj.xz); vec2 f = fract(vObj.xz);
        float esc = mod(cel.x+cel.y,2.);
        vec3 h = rd(vec3(cel*5.+.5,.5)).xyz*50.;
        vec3 p = vec3(vObj.x, vObj.z*.9, vObj.y)+h;
        md = esc>.5 ? madeira(p,uA2,uB2,uP2) : madeira(p,uA,uB,uP);
        md.rgb *= .9+.2*rd(vec3(cel*3.+.5,8.5)).z;
        vec2 e = min(f,1.-f); float j = min(e.x,e.y);
        md.rgb *= mix(.35,1.,smoothstep(.002,.009+fwidth(vObj.x)*.5,j));`,
      moldura: `
        bool lado = abs(vObj.x) > abs(vObj.z);
        vec3 p = lado ? vec3(vObj.x,vObj.z,vObj.y) : vec3(vObj.z,vObj.x,vObj.y);
        md = madeira(p*vec3(1.,.8,1.)+(lado?11.:27.)+(lado?sign(vObj.x):sign(vObj.z))*4.,uA,uB,uP);
        md.rgb *= mix(.45,1.,smoothstep(.0,.012,abs(abs(vObj.x)-abs(vObj.z))));
        float b = max(abs(vObj.x),abs(vObj.z));
        float fil = smoothstep(4.085,4.09,b)*(1.-smoothstep(4.125,4.13,b));
        if(vObj.y>-.02) md.rgb = mix(md.rgb, vec3(.62,.42,.2)*(.8+.3*rd(p*vec3(40.,3.,40.)).x), fil);`,
      mesa: `
        float tb = floor(vObj.z/2.6); vec3 p = vec3(vObj.z,vObj.x*.7,vObj.y)*.8+tb*13.;
        md = madeira(p,uA,uB,uP);
        float fr = fract(vObj.z/2.6); md.rgb *= mix(.4,1.,smoothstep(.0,.008,min(fr,1.-fr)));
        md.rgb *= 1.-smoothstep(9.,26.,length(vObj.xz))*.93;`,
    }[modo];
    s.fragmentShader = s.fragmentShader
      .replace('#include <common>', `#include <common>
        varying vec3 vObj; uniform vec3 uA,uB,uP,uA2,uB2,uP2; float gPoro; ${GLSL}`)
      .replace('#include <color_fragment>', `vec4 md; { ${corpo} } gPoro=md.a; diffuseColor.rgb = md.rgb;`)
      .replace('#include <roughnessmap_fragment>', 'float roughnessFactor = roughness + gPoro*.2;');
  };
  m.customProgramCacheKey = () => 'plano-' + modo;
  return m;
}
