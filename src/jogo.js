// Partida: regras (chess.js), comandos do jogador, engine e menus.
import { Chess } from 'chess.js';
import { criaCena, casaPos } from './cena.js';
import { pensa, dica } from './engine.js';
import { NIVEIS, DOS_ANTIGOS } from './niveis.js';
import * as som from './som.js';
import { criaConta } from './conta.js';
import './instala.js';
import { criaRelogio, mostraTempo } from './relogio.js';
import { criaVantagem, textoCp } from './vantagem.js';
import { analisa, criaGrafico } from './analise.js';
import * as treino from './treino.js';
import { acompanha, pede } from './online.js';
import { fimNoTabuleiro, soRei as sobrouRei } from './fim.js';

const $ = (id) => document.getElementById(id);
const le = (k, p) => { try { return { ...p, ...JSON.parse(localStorage.getItem(k)) }; } catch { return { ...p }; } };
const grava = (k, v) => { try { localStorage.setItem(k, JSON.stringify(v)); } catch { /* modo privado */ } };
const pref = le('xj-pref', { tom: 'marfim', volume: 0.8, timbre: 'encorpado', legais: true, coords: true, gira: true, leve: false, plano: false, barra: false, numero: true, visao: null, ritmo: '10+0', tempoTreino: 60 });

/** Avisa cada lance: { peca, cor, de, para, captura, promocao, xeque, mate }. As animações futuras se ligam aqui. */
export const eventos = new EventTarget();

const chess = new Chess();
// ritmo: 'minutos+segundos por lance' ou ''; caiu: cor que perdeu no tempo; tempos: [brancas, pretas] em ms depois de cada lance
let jogo = { modo: 'maquina', lado: 'w', nivel: 3, desistiu: null, ritmo: '', caiu: null, tempos: [] };
let T = null; // sessão de treino em andamento
let O = null; // partida online: { id, chave, s: último estado do servidor, fim, liga, rede, aplicando, t0, base, aviso }
let B = null; // busca de adversário: { ritmo, chave, t0, rede, tique }
let A = null; // análise em andamento: { lances, vals, falhas, suspeitos, fundo, k, melhor, pronta, erro, corte }
let mapa = {}, sel = null, ocupado = false, frente = 'w', sugestao = null, corte = null, versao = 0, arr = null, falha = '';
let vista = 'minha'; // vista em uso: 'minha', 'cima' ou null quando a pessoa mexeu na câmera
let c;
try { c = await criaCena($('cena')); } catch (e) {
  console.error(e);
  $('carregando').firstElementChild.textContent = 'Não foi possível abrir o tabuleiro 3D. Verifique se a aceleração gráfica do navegador está ligada e recarregue a página.';
  throw e;
}

const uci = (m) => m.from + m.to + (m.promotion || '');
const hist = () => chess.history({ verbose: true });
const acabou = () => !!O?.fim || chess.isGameOver() || !!jogo.desistiu || !!jogo.caiu;
const humano = (cor) => jogo.modo === 'dois' || cor === jogo.lado;
const podeJogar = () => !(O && O.s?.estado !== 'jogo') && !ocupado && !A && (!T || T.fase === 'joga') && !acabou() && humano(chess.turn());
const salva = () => { if (!T && !A && !O) grava('xj-partida', { ...jogo, escala: NIVEIS.length, agora: [relogio.resta('w'), relogio.resta('b')], lances: hist().map(uci) }); };

/* ---------- relógio ---------- */
const relogio = criaRelogio({ muda: telaRelogio, cai: (cor) => (T ? esgotou() : O ? null : perdeNoTempo(cor)) }); // na partida online, quem decide é o servidor
function telaRelogio() {
  const tem = T ? T.tempo > 0 : !!jogo.ritmo && !A; $('relogios').hidden = !tem; if (!tem) return;
  for (const cor of ['w', 'b']) {
    const e = $('rel-' + cor), r = relogio.resta(cor); e.hidden = !!T && cor !== jogo.lado;
    e.firstElementChild.textContent = T ? 'Tempo' : O?.s ? O.s.nomes[cor] || 'Seu amigo' : cor === 'w' ? 'Brancas' : 'Pretas'; const em = e.children[1], pts = !T && O?.s?.ratings?.[cor]; em.hidden = !pts; em.textContent = pts || ''; const x = mostraTempo(r); if (e.lastElementChild.textContent !== x) e.lastElementChild.textContent = x;
    e.classList.toggle('vez', relogio.ativo === cor); e.classList.toggle('pouco', r < (T ? 10000 : 20000));
  }
  $('relogios').classList.toggle('vira', frente === 'b');
}
/** O relógio só corre depois do primeiro lance das brancas e nunca durante o movimento das peças. */
function ligaRelogio() { if (O && !O.s?.lances) return; if (O && chess.turn() === jogo.lado) O.t0 ??= performance.now(); if (!T && jogo.ritmo && !acabou() && hist().length) relogio.liga(chess.turn()); }
function perdeNoTempo(cor) {
  limpa(); jogo.caiu = cor; $('d-promo').close(); sincroniza(); salva(); som.fim(); tela(); mostraFim();
}
const soRei = (cor) => sobrouRei(chess, cor);

/* ---------- desenho do estado ---------- */
function sincroniza() { // ajusta as peças 3D à posição, reaproveitando as que não mudaram
  const novo = {}, sobra = new Set(c.pecas);
  const casas = chess.board().flat().filter(Boolean);
  for (const p of casas) { const g = mapa[p.square]; if (g && sobra.has(g) && g.userData.tipo === p.type && g.userData.cor === p.color) { novo[p.square] = g; sobra.delete(g); } }
  for (const p of casas) if (!novo[p.square]) {
    const g = [...sobra].find((s) => s.userData.tipo === p.type && s.userData.cor === p.color);
    if (g) { sobra.delete(g); novo[p.square] = g; } else novo[p.square] = c.cria(p.type, p.color, casaPos(p.square));
  }
  sobra.forEach(c.remove);
  for (const [s, g] of Object.entries(novo)) { g.position.copy(casaPos(s)); c.ergue(g, 0); }
  mapa = novo;
}
function marcas() {
  const l = [], h = hist().at(-1);
  if (h) l.push([h.from, 'ultimo'], [h.to, 'ultimo']);
  if (chess.inCheck()) l.push([chess.findPiece({ type: 'k', color: chess.turn() })[0], 'xeque']);
  if (sugestao) l.push([sugestao.slice(0, 2), 'dica']); if (sugestao?.length > 2) l.push([sugestao.slice(2, 4), 'dica']);
  if (sel) {
    l.push([sel, 'sel']);
    if (pref.legais) for (const s of new Set(chess.moves({ square: sel, verbose: true }).map((m) => m.to + (m.captured ? 'x' : '')))) l.push([s.slice(0, 2), s[2] ? 'captura' : 'ponto']);
  }
  if (arr?.casa) l.push([arr.casa, 'sobre']);
  c.marca(l);
}
const nomeCor = { w: 'brancas', b: 'pretas' };
function resultado() {
  if (O) return resultadoOnline();
  if (jogo.desistiu) return jogo.modo === 'dois'
    ? [`Vitória das ${nomeCor[jogo.desistiu === 'w' ? 'b' : 'w']}`, `As ${nomeCor[jogo.desistiu]} desistiram.`] : ['Você desistiu', 'O computador venceu a partida.'];
  if (jogo.caiu) {
    const v = jogo.caiu === 'w' ? 'b' : 'w';
    if (soRei(v)) return ['Empate', `O tempo das ${nomeCor[jogo.caiu]} acabou, mas as ${nomeCor[v]} só têm o rei e não podem dar mate.`];
    if (jogo.modo === 'dois') return [`Vitória das ${nomeCor[v]}`, `O tempo das ${nomeCor[jogo.caiu]} acabou.`];
    return v === jogo.lado ? ['Você venceu!', 'O tempo do computador acabou.'] : ['Seu tempo acabou', 'O computador venceu a partida.'];
  }
  if (chess.isCheckmate()) {
    const v = chess.turn() === 'w' ? 'b' : 'w';
    if (jogo.modo === 'dois') return [`Vitória das ${nomeCor[v]}`, 'Xeque-mate.'];
    return v === jogo.lado ? ['Você venceu!', `Xeque-mate no nível ${jogo.nivel + 1}, ${NIVEIS[jogo.nivel].nome}.`] : ['Xeque-mate', 'O computador venceu a partida.'];
  }
  return ['Empate', chess.isStalemate() ? 'Rei afogado: não há lances possíveis.' : chess.isInsufficientMaterial() ? 'Não há peças suficientes para dar mate.'
    : chess.isThreefoldRepetition() ? 'A mesma posição se repetiu três vezes.' : 'Cinquenta lances sem captura nem avanço de peão.'];
}
const letra = { k: 'R', q: 'D', r: 'T', b: 'B', n: 'C' };
const sanPt = (s) => s.replace(/[KQRBN]/g, (x) => letra[x.toLowerCase()]);
function tela() {
  if (A) return telaAnalise();
  const h = hist(), t = chess.turn(), xq = chess.inCheck() ? ' Xeque!' : '';
  if (O) telaOnline(); else {
  $('modo').textContent = jogo.modo === 'dois' ? 'Duas pessoas, neste aparelho' : `Nível ${jogo.nivel + 1}, ${NIVEIS[jogo.nivel].nome}`;
  $('estado').textContent = falha || (acabou() ? resultado().join('. ').replace('!.', '!')
    : jogo.modo === 'dois' ? `Vez das ${nomeCor[t]}.${xq}` : humano(t) ? `Sua vez, com as ${nomeCor[t]}.${xq}` : `O computador está pensando…${xq}`); }
  if (T) telaTreino();
  const ol = $('lances'); ol.textContent = '';
  if (h[0]?.color === 'b') h.unshift({ san: '…' });
  for (let i = 0; i < h.length; i += 2) {
    const li = document.createElement('li');
    [`${i / 2 + 1}.`, sanPt(h[i].san), h[i + 1] ? sanPt(h[i + 1].san) : ''].forEach((x, k) => {
      const s = document.createElement('span'); s.textContent = x; if (k && i + k === h.length) s.className = 'atual'; li.append(s);
    });
    ol.append(li);
  }
  ol.scrollTop = ol.scrollHeight; ol.scrollLeft = ol.scrollWidth;
  const val = { p: 1, n: 3, b: 3, r: 5, q: 9, k: 0 }, gl = { p: '♟', n: '♞', b: '♝', r: '♜', q: '♛' }, cap = { w: [], b: [] };
  for (const m of h) if (m.captured) cap[m.color === 'w' ? 'b' : 'w'].push(m.captured);
  const saldo = chess.board().flat().reduce((s, p) => s + (p ? val[p.type] * (p.color === 'w' ? 1 : -1) : 0), 0);
  for (const cor of ['w', 'b']) {
    const e = $('cap-' + cor), v = cor === 'b' ? saldo : -saldo;
    e.textContent = cap[cor].sort((a, b) => val[b] - val[a]).map((x) => gl[x] + '\uFE0E').join('');
    if (v > 0) { const b = document.createElement('b'); b.textContent = '+' + v; e.append(b); }
  }
  telaRelogio(); telaVantagem();
  $('b-desfaz').disabled = !h.length || (jogo.modo === 'maquina' && jogo.lado === 'b' && h.length < 2);
  $('b-dica').disabled = !podeJogar(); $('b-desiste').disabled = !O && !h.length;
  const fim = !T && acabou(); $('b-dica').hidden = $('b-desiste').hidden = fim; $('b-analisa').hidden = !fim || h.length < 2;
  marcas();
}
const vantagem = criaVantagem($('vantagem'));
function telaVantagem() { // na partida online, só liga se os dois jogadores concordaram
  const b = document.body.classList, liga = !!pref.barra && !T && (!O || O.s?.barra || !!O.fim), mudou = b.contains('barra') !== liga || b.contains('numero') !== !!pref.numero;
  b.toggle('barra', liga); b.toggle('numero', !!pref.numero); $('l-numero').hidden = !pref.barra; $('vantagem').classList.toggle('vira', frente === 'b');
  if (mudou) reenquadra();
  if (A) { if (liga) vantagem.valor(A.vals[posicao()]); else vantagem.para(); } else if (liga) vantagem.mostra(chess, hist().map(uci)); else vantagem.para();
}
const reenquadra = () => { c.tamanho(); if (vista === 'cima') vistaDeCima(false); else if (vista) minhaVisao(false); };
/** No celular em pé, o tabuleiro ocupa exatamente o que sobra entre os botões de cima e o painel. Dentro do mesmo modo o painel só cresce, para o tabuleiro não pular. */
let caso = '', faixas = '';
function medeFaixas() {
  const e = document.documentElement.style, b = document.body.classList, p = $('painel');
  if (!matchMedia('(max-width:820px) and (min-height:521px)').matches) { e.removeProperty('--pe'); e.removeProperty('--topo'); caso = faixas = ''; return; }
  const k = [innerWidth, innerHeight, b.contains('treino'), b.contains('analise'), b.contains('online'), $('relogios').hidden].join();
  if (k !== caso) { caso = k; e.setProperty('--pe', '0px'); }
  const pe = p.offsetHeight, topo = Math.ceil($('visoes').getBoundingClientRect().bottom + 6), f = pe + ',' + topo;
  e.setProperty('--pe', pe + 'px'); e.setProperty('--topo', topo + 'px');
  if (f !== faixas) { faixas = f; reenquadra(); }
}
function mostraFim() { telaRevanche(); $('fim-analisa').hidden = hist().length < 2; const [a, b] = resultado(); $('fim-titulo').textContent = a; $('fim-texto').textContent = b; abre($('d-fim')); }
function abre(d) { if (!d.open) d.showModal(); }

/* ---------- lances ---------- */
async function joga(lance) {
  const v = versao; let m;
  try { m = chess.move(lance); } catch { return false; }
  ocupado = true; sel = sugestao = null; falha = ''; corte?.abort();
  if (!T && jogo.ritmo) {
    const corria = relogio.ativo === m.color; relogio.para(); if (corria) relogio.soma(m.color, +jogo.ritmo.split('+')[1] * 1000);
    jogo.tempos.push([relogio.resta('w'), relogio.resta('b')]);
  }
  salva(); tela();
  const g = mapa[m.from]; delete mapa[m.from];
  const pc = m.isEnPassant() ? m.to[0] + m.from[1] : m.to, vit = m.captured ? mapa[pc] : null;
  if (vit) delete mapa[pc];
  mapa[m.to] = g;
  const perto = g.position.distanceTo(casaPos(m.to)) < 0.9;
  const ida = c.move(g, m.to, perto ? { ms: 130, altura: 0 } : vit ? { altura: 1.1 } : {});
  if (vit) setTimeout(() => v === versao && c.captura(vit), perto ? 0 : 170);
  let torre;
  if (m.isKingsideCastle() || m.isQueensideCastle()) {
    const r = m.from[1], [de, para] = m.isKingsideCastle() ? ['h' + r, 'f' + r] : ['a' + r, 'd' + r];
    const t = mapa[de]; delete mapa[de]; mapa[para] = t; torre = ida.then(() => c.move(t, para, { altura: 1.3 }));
  }
  await ida; if (v !== versao) return true;
  if (torre) { som.pousa('k'); await torre; if (v !== versao) return true; som.pousa('r'); }
  else (m.captured ? som.bate : som.pousa)(m.piece);
  if (m.promotion) { c.remove(g); mapa[m.to] = c.cria(m.promotion, m.color, casaPos(m.to)); }
  const mate = chess.isCheckmate();
  if (mate || acabou()) som.fim(); else if (chess.inCheck()) som.xeque();
  eventos.dispatchEvent(new CustomEvent('lance', { detail: { peca: m.piece, cor: m.color, de: m.from, para: m.to, captura: m.captured || null, promocao: m.promotion || null, xeque: chess.inCheck(), mate } }));
  ocupado = false; if (T) { tela(); return true; }
  ligaRelogio(); tela();
  if (acabou()) { setTimeout(() => v === versao && mostraFim(), 900); return true; }
  if (jogo.modo === 'dois' && pref.gira) { frente = chess.turn(); minhaVisao(); telaRelogio(); telaVantagem(); }
  vezDaMaquina();
  return true;
}
async function vezDaMaquina() {
  if (O || acabou() || humano(chess.turn())) return;
  const v = versao, a = (corte = new AbortController()), t0 = performance.now();
  const r = jogo.ritmo && hist().length ? relogio.resta(chess.turn()) : 0, teto = r && r / 30 + +jogo.ritmo.split('+')[1] * 600;
  try {
    const l = await pensa(jogo.nivel, hist().map(uci), chess.moves({ verbose: true }).map(uci), a.signal, teto);
    if (!l || v !== versao) return;
    await new Promise((ok) => setTimeout(ok, Math.max(0, (teto ? Math.min(550, teto) : 550) - (performance.now() - t0))));
    if (v === versao) joga({ from: l.slice(0, 2), to: l.slice(2, 4), promotion: l[4] });
  } catch (e) { console.error(e); if (v === versao) { falha = 'O Stockfish não carregou. Recarregue a página para continuar a partida.'; tela(); } }
}
async function tenta(de, para) {
  const ms = chess.moves({ square: de, verbose: true }).filter((m) => m.to === para);
  if (!ms.length) return false;
  let promotion;
  if (ms[0].promotion) { promotion = await escolhePromo(); if (!promotion) { sel = null; volta(mapa[de], de); tela(); return true; } }
  if (T) { respondeTreino(de, para, promotion); return true; }
  if (O) mandaLance(de + para + (promotion || ''));
  joga({ from: de, to: para, promotion }); return true;
}
function escolhePromo() {
  const d = $('d-promo'); d.returnValue = ''; abre(d);
  return new Promise((ok) => d.addEventListener('close', () => ok(d.returnValue), { once: true }));
}
$('promo').onclick = (e) => e.target.dataset.p && $('d-promo').close(e.target.dataset.p);
const volta = (g, casa) => c.move(g, casa, { ms: 180, altura: 0 });

/* ---------- mouse e toque ---------- */
// o navegador leva até 2 s para ligar o áudio: começa já no primeiro toque, em qualquer lugar da página
for (const e of ['pointerdown', 'keydown']) addEventListener(e, () => som.prepara(), { capture: true, once: true });
const el = $('cena'); let ini = null, ptSel = null;
const casaDe = (g) => Object.keys(mapa).find((k) => mapa[k] === g);
el.addEventListener('pointerdown', (e) => {
  som.prepara(); if (e.button || !e.isPrimary) { ini = null; return; }
  const a = c.alvo(e); ini = { x: e.clientX, y: e.clientY, a };
  if (!podeJogar() || !a.peca || a.peca.userData.cor !== chess.turn()) return;
  const s = casaDe(a.peca); if (!s) return;
  // clique no ponto de um lance possível, mesmo com outra peça na frente: vale o lance
  if (sel && sel !== s && pref.legais && a.centro && chess.moves({ square: sel, verbose: true }).some((m) => m.to === a.casa && !m.captured)) { ini.a = { peca: null, casa: a.casa }; e.stopPropagation(); return; }
  e.stopPropagation(); el.setPointerCapture(e.pointerId);
  ini.casa = s; ini.jaSel = sel === s;
  // a cabeça da peça escolhida pode cobrir a casa da frente: clicar ali é jogar, repetir o clique no mesmo ponto é cancelar
  ini.frente = ini.jaSel && a.casa !== s && ptSel && Math.hypot(e.clientX - ptSel.x, e.clientY - ptSel.y) > 9 ? a.casa : null;
  if (!ini.jaSel) ptSel = { x: e.clientX, y: e.clientY };
  sel = s; sugestao = null; marcas();
}, true);
el.addEventListener('pointermove', (e) => {
  if (!e.isPrimary) return;
  if (ini?.casa) {
    const g = mapa[ini.casa];
    if (!arr && podeJogar() && Math.hypot(e.clientX - ini.x, e.clientY - ini.y) > 7) arr = { g };
    if (arr) { c.arrasta(e, g); const k = c.alvo(e, g).casa; if (k !== arr.casa) { arr.casa = k; marcas(); } }
  } else if (e.pointerType === 'mouse' && !e.buttons) {
    const a = c.alvo(e), meu = podeJogar() && (a.peca?.userData.cor === chess.turn() || (sel && chess.moves({ square: sel, verbose: true }).some((m) => m.to === a.casa || m.to === (a.peca && casaDe(a.peca)))));
    el.style.cursor = meu ? 'pointer' : 'grab';
  }
});
el.addEventListener('pointerup', async (e) => {
  const i = ini; ini = null; if (!i || !e.isPrimary) return;
  if (i.casa) {
    if (arr) {
      const { g, casa } = arr; arr = null;
      if (!casa || !(await tenta(i.casa, casa))) { volta(g, i.casa); if (casa !== i.casa) sel = null; marcas(); }
    } else if (i.jaSel && !(i.frente && await tenta(i.casa, i.frente))) { sel = null; marcas(); }
    return;
  }
  if (Math.hypot(e.clientX - i.x, e.clientY - i.y) > 7 || !sel || !podeJogar()) return;
  const cp = i.a.peca && casaDe(i.a.peca), de = sel;
  if ((cp && await tenta(de, cp)) || (i.a.casa && await tenta(de, i.a.casa))) return;
  sel = null; marcas();
});
const solta = () => { if (arr) { volta(arr.g, ini.casa); arr = null; } ini = null; sel = null; marcas(); };
el.addEventListener('pointercancel', solta);
addEventListener('keydown', (e) => { if (e.key === 'Escape' && sel) solta(); });

/* ---------- comandos ---------- */
let mexendo = false;
c.ctl.addEventListener('start', () => { mexendo = true; });
c.ctl.addEventListener('change', () => { if (mexendo) vista = null; });
c.ctl.addEventListener('end', () => { mexendo = false; });
const minhaVisao = (anima = true) => { if (c.plano) return vistaDeCima(anima); vista = 'minha'; return c.visao(pref.visao || c.padrao(), frente, anima); };
const vistaDeCima = (anima = true) => {
  vista = 'cima'; const { right, bottom } = $('visoes').getBoundingClientRect(), q = $('cena').getBoundingClientRect();
  return c.visao(c.deCima({ right: right - q.left, bottom: bottom - q.top }), frente, anima);
};
function limpa() { versao++; relogio.para(); corte?.abort(); c.apressa(); ocupado = false; sel = sugestao = arr = ini = null; falha = ''; }
function nova(o) {
  fechaOnline(); fechaTreino(); limpa(); jogo = { ...o, desistiu: null, caiu: null, tempos: [] }; chess.reset();
  const ini = jogo.ritmo ? jogo.ritmo.split('+')[0] * 60000 : 0; relogio.poe(ini, ini); sincroniza(); frente = jogo.modo === 'dois' ? 'w' : jogo.lado;
  minhaVisao(); salva(); tela(); vezDaMaquina();
}
$('b-desfaz').onclick = () => {
  limpa(); const d = jogo.desistiu; jogo.desistiu = jogo.caiu = null;
  if (!d || humano(chess.turn()) === false) chess.undo();
  if (jogo.modo === 'maquina') while (!humano(chess.turn()) && chess.undo());
  if (jogo.ritmo) {
    const n = hist().length, ini = jogo.ritmo.split('+')[0] * 60000; jogo.tempos.length = Math.min(n, jogo.tempos.length);
    relogio.poe(...(jogo.tempos.at(-1) || [ini, ini])); ligaRelogio();
  }
  sincroniza(); if (jogo.modo === 'dois' && pref.gira) { frente = chess.turn(); minhaVisao(); }
  salva(); tela(); vezDaMaquina();
};
$('b-dica').onclick = async () => {
  const v = versao, n = hist().length, a = (corte = new AbortController()); $('b-dica').disabled = true; $('estado').textContent = 'Procurando um bom lance…';
  try { const l = await dica(hist().map(uci), a.signal); if (l && v === versao && n === hist().length) sugestao = l; }
  catch { falha = 'O Stockfish não carregou. Recarregue a página.'; }
  if (v === versao) tela();
};
$('b-desiste').onclick = () => {
  if (O) return desisteOnline();
  if (!confirm('Desistir desta partida?') || acabou()) return;
  limpa(); jogo.desistiu = jogo.modo === 'dois' ? chess.turn() : jogo.lado; sincroniza(); salva(); som.fim(); tela(); mostraFim();
};
const radio = (n, v) => { const q = document.querySelector(`input[name=${n}]${v ? `[value=${v}]` : ':checked'}`); if (v) q.checked = true; return q.value; };
let pedindoPlacar = false; // o rating chega depois: a janela pode abrir antes da conta
const puxaPlacar = () => { if (pedindoPlacar || !conta?.eu?.apelido) return; pedindoPlacar = true; conta.placar().then((p) => { pedindoPlacar = false; if (p && $('d-nova').open) nomeNivel(); }, () => { pedindoPlacar = false; }); };
const nomeNivel = () => { $('nivel-nome').textContent = `${+$('nivel').value + 1}, ${NIVEIS[$('nivel').value].nome}`; const m = radio('modo'), on = m === 'online', dono = conta?.eu?.apelido, pro = m === 'procura', p = conta?.eu?.placar;
  $('so-maquina').hidden = m !== 'maquina'; $('n-lado').hidden = m === 'dois' || pro; $('so-rating').hidden = !pro; $('so-online').hidden = !on; $('n-apelido-campo').hidden = !!dono; $('n-apelido').disabled = !on || !!dono; $('nova-ok').textContent = on ? 'Criar convite' : pro ? (dono ? 'Procurar' : 'Entrar na conta') : 'Começar';
  if (pro && dono && !p) puxaPlacar();
  $('r-meu').textContent = !dono ? 'As partidas com rating são só para quem tem conta. O cadastro é gratuito.' : p ? `Seu rating é ${p.rating}${p.provisorio ? ', ainda provisório' : ''}. As cores são sorteadas.` : 'As cores são sorteadas.';
  $('ritmo').lastElementChild.disabled = on || pro; if ((on || pro) && !$('ritmo').value) $('ritmo').value = '10+0'; };
$('d-nova').oninput = nomeNivel;
function dialogoNova() { const on = !!conta?.existe; $('l-online').hidden = $('l-procura').hidden = !on; puxaPlacar(); $('n-apelido').value = le('xj-apelido', {}).a || ''; $('nivel').value = jogo.nivel; radio('modo', jogo.modo === 'online' ? (!on ? 'maquina' : O?.s?.vale ? 'procura' : 'online') : jogo.modo); radio('lado', jogo.lado); $('ritmo').value = pref.ritmo; nomeNivel(); $('d-nova').returnValue = ''; abre($('d-nova')); }
$('b-nova').onclick = dialogoNova;
$('d-nova').onclose = () => {
  if ($('d-nova').returnValue === 'treino') return dialogoTreino();
  if ($('d-nova').returnValue !== 'ok') return;
  som.prepara(); pref.ritmo = $('ritmo').value; guarda(); const l = radio('lado'); if (radio('modo') === 'online') return criaConvite(l); if (radio('modo') === 'procura') return conta.eu?.apelido ? procuraAdversario(pref.ritmo) : $('b-conta').click(); nova({ ritmo: pref.ritmo, modo: radio('modo'), nivel: +$('nivel').value, lado: l === 's' ? (Math.random() < 0.5 ? 'w' : 'b') : l });
};
$('fim-ver').onclick = () => $('d-fim').close();
$('fim-nova').onclick = () => { $('d-fim').close(); dialogoNova(); };
$('fim-revanche').onclick = $('b-revanche').onclick = async () => {
  const o = O, r = await o?.liga.envia('revanche'); if (!r || r.ok || O !== o) return;
  if (r.codigo) o.semRevanche = r.frase; telaRevanche(); if (!$('d-fim').open) avisa(r.frase);
};
$('visoes').onclick = (e) => {
  const q = e.target.dataset.v; if (!q) return;
  if (q === 'plano') { pref.plano = !pref.plano; $('o-plano').checked = pref.plano; mudaPlano(); guarda(); }
  else if (q === 'gira') { const a = c.visaoAtual(frente); frente = frente === 'w' ? 'b' : 'w'; c.visao(a, frente); telaRelogio(); telaVantagem(); }
  else if (q === 'cima') vistaDeCima(); else minhaVisao();
};

/* ---------- opções ---------- */
let conta = null; const guarda = () => { grava('xj-pref', pref); conta?.mudei(); };
function mostraPref() {
radio('tom', pref.tom); radio('timbre', pref.timbre); $('volume').value = pref.volume; for (const k of ['legais', 'coords', 'gira', 'leve', 'plano', 'barra', 'numero']) $('o-' + k).checked = pref[k];
}
mostraPref();
function ligaPlano() {
  if (c.plano === !!pref.plano) return false;
  try { c.definePlano(!!pref.plano); } catch (e) { console.error(e); pref.plano = $('o-plano').checked = false; c.definePlano(false); }
  document.body.classList.toggle('plano', c.plano); $('b-plano').textContent = c.plano ? '3D' : '2D'; $('b-plano').title = c.plano ? 'Mudar para o tabuleiro 3D' : 'Mudar para o tabuleiro 2D';
  $('cena').setAttribute('aria-label', `Tabuleiro de xadrez em ${c.plano ? '2D' : '3D'}`); return true;
}
/** Troca entre 2D e 3D sem mexer na partida. */
function mudaPlano() { if (ligaPlano()) minhaVisao(false); }
function aplica() { c.defineTom(pref.tom); som.volume(pref.volume); som.defineTimbre(pref.timbre); c.coords.visible = pref.coords; c.pede(); }
$('d-opcoes').oninput = (e) => {
  pref.tom = radio('tom'); pref.timbre = radio('timbre'); pref.volume = +$('volume').value; const leve = pref.leve;
  for (const k of ['legais', 'coords', 'gira', 'leve', 'plano', 'barra', 'numero']) pref[k] = $('o-' + k).checked;
  aplica(); if (leve !== pref.leve) c.defineQualidade(pref.leve ? 'leve' : 'alta'); mudaPlano(); telaVantagem(); marcas(); guarda();
  if (e.target.id === 'volume') som.pousa('p');
  if (e.target.name === 'timbre') som.amostra();
};
$('som-ouve').onclick = () => som.amostra();
$('b-opcoes').onclick = () => { $('cam-salva').textContent = 'Salvar visão atual'; abre($('d-opcoes')); };
$('op-fecha').onclick = () => $('d-opcoes').close();
$('cam-salva').onclick = () => { pref.visao = c.visaoAtual(frente); guarda(); $('cam-salva').textContent = 'Visão salva'; };
$('cam-padrao').onclick = () => { pref.visao = null; guarda(); minhaVisao(); $('d-opcoes').close(); };

/* ---------- análise da partida ---------- */
const posicao = () => A.k - (A.melhor ? 1 : 0); // com o melhor lance à mostra, o tabuleiro volta um lance
const numero = (k) => `${Math.ceil(k / 2)}${k % 2 ? '.' : '…'} ${sanPt(A.lances[k - 1].san)}`;
const valorEm = (k) => { const v = A.vals[k]; return !v ? '…' : v.mate ? 'mate' : v.empate ? 'empate' : textoCp(v.cp); };
const grafico = criaGrafico($('a-graf'), (k) => A && vai(k), (k) => (k ? `${numero(k)}  ${valorEm(k)}` : `Início  ${valorEm(0)}`));
async function comecaAnalise() {
  if ($('d-fim').open) $('d-fim').close();
  limpa(); sincroniza(); const lances = hist(), n = lances.length;
  const fim = chess.isCheckmate() ? { cp: chess.turn() === 'b' ? 10000 : -10000, mate: true } : chess.isGameOver() ? { cp: 0, empate: true } : null;
  const a = (A = { lances, vals: [], falhas: Array(n + 1).fill(null), suspeitos: [], fundo: false, k: n, melhor: false, pronta: false, erro: false, corte: new AbortController() });
  document.body.classList.add('analise'); reenquadra(); tela();
  try {
    a.pronta = await analisa(lances.map(uci), fim, a.corte.signal, (r) => { if (A === a) { Object.assign(a, r); tela(); } });
  } catch (e) { console.error(e); a.erro = true; }
  if (A === a) tela();
}
/** Leva o tabuleiro à posição depois do lance k; `melhor` mostra o que seria melhor no lugar dele. */
function vai(k, melhor = false) {
  k = Math.max(0, Math.min(A.lances.length, k)); melhor &&= k > 0; if (k === A.k && melhor === A.melhor) return;
  A.k = k; A.melhor = melhor; c.apressa(); const de = hist().length, para = posicao();
  while (chess.history().length > para) chess.undo();
  for (let i = chess.history().length; i < para; i++) chess.move(lanceUci(uci(A.lances[i])));
  sincroniza();
  if (Math.abs(para - de) === 1) { // um lance só: a peça desliza
    const m = A.lances[Math.max(para, de) - 1], [x, y] = para > de ? [m.from, m.to] : [m.to, m.from], g = mapa[y];
    if (g) { g.position.copy(casaPos(x)); c.move(g, y, { ms: 170, altura: 0 }); } if (para > de) (m.captured ? som.bate : som.pousa)(m.piece);
  }
  tela();
}
const virada = (passo) => { for (let k = A.k + passo; k > 0 && k <= A.lances.length; k += passo) if (A.falhas[k]?.virada) return k; return 0; };
function contaFalhas(cor) {
  const f = A.falhas.filter((x, k) => x && A.lances[k - 1].color === cor), q = (nome, pl) => { const n = f.filter((x) => x.nome === nome).length; return n ? `${n} ${n > 1 ? pl : nome}` : ''; };
  return [q('erro grave', 'erros graves'), q('erro', 'erros'), q('imprecisão', 'imprecisões')].filter(Boolean).join(', ') || 'nenhum erro';
}
function textoAnalise() {
  if (A.erro) return 'A análise parou: o Stockfish não carregou. Saia e tente de novo.';
  const { k } = A, f = A.falhas[k], antes = A.vals[k - 1];
  if (A.melhor) return `Em vez de ${numero(k)}, o melhor era ${melhorSan(k)}, marcado em azul.`;
  if (f) return `${numero(k)}: ${f.nome}. De ${valorEm(k - 1)} para ${valorEm(k)}. Melhor: ${melhorSan(k)}.`;
  if (k === A.lances.length || !k) return A.pronta ? `Brancas: ${contaFalhas('w')}. Pretas: ${contaFalhas('b')}.` : 'Analisando. Você já pode ver os lances prontos.';
  if (!A.vals[k]) return `${numero(k)}: ainda calculando.`;
  if (A.suspeitos.includes(k)) return `${numero(k)}: pode ser um erro, conferindo. Vantagem: ${valorEm(k)}.`;
  return `${numero(k)}: ${antes?.lance === uci(A.lances[k - 1]) ? 'o melhor lance' : 'bom lance'}. Vantagem: ${valorEm(k)}.`;
}
function melhorSan(k) { const x = new Chess(A.lances[k - 1].before); return sanPt(x.move(lanceUci(A.vals[k - 1].lance)).san); }
function telaAnalise() {
  const { k, lances, vals } = A, n = lances.length;
  $('modo').textContent = A.pronta || A.erro ? 'Análise da partida' : A.fundo ? `Conferindo os erros: ${A.suspeitos.length}` : `Analisando: ${vals.length} de ${n + 1}`;
  $('estado').textContent = textoAnalise(); grafico.desenha(vals, A.falhas); grafico.cursor(k);
  const ol = $('lances'); ol.textContent = ''; let atual = null;
  for (let i = 0; i < n; i += 2) {
    const li = document.createElement('li'), s = document.createElement('span'); s.textContent = `${i / 2 + 1}.`; li.append(s);
    for (const j of [i + 1, i + 2]) {
      const b = document.createElement('span'); if (j <= n) { const f = A.falhas[j]; b.dataset.k = j; b.textContent = sanPt(lances[j - 1].san); if (f) { const u = document.createElement('b'); u.textContent = f.sinal; u.className = f.grave ? 'grave' : f.virada ? 'virada' : ''; b.append(u); b.title = f.nome; } if (j === k) { b.className = 'atual'; atual = b; } }
      li.append(b);
    }
    ol.append(li);
  }
  if (atual) { const r = ol.getBoundingClientRect(), q = atual.getBoundingClientRect(); ol.scrollTop += q.top - r.top - r.height / 2; ol.scrollLeft += q.left - r.left - r.width / 2; }
  $('a-volta').disabled = !k; $('a-avanca').disabled = k === n; $('a-erro-ant').disabled = !virada(-1); $('a-erro-prox').disabled = !virada(1);
  const tem = k && vals[k - 1]?.lance && vals[k - 1].lance !== uci(lances[k - 1]); $('a-melhor').disabled = !tem; $('a-melhor').textContent = A.melhor ? 'Ver o jogado' : 'Ver o melhor';
  sugestao = A.melhor ? vals[k - 1].lance : null; telaRelogio(); telaVantagem(); marcas();
}
function saiDaAnalise() {
  A.corte.abort(); vai(A.lances.length); c.apressa(); A = null; sugestao = null; document.body.classList.remove('analise'); sincroniza(); reenquadra(); tela(); if (O) aplicaOnline();
}
$('fim-analisa').onclick = $('b-analisa').onclick = () => { som.prepara(); comecaAnalise(); };
$('a-sair').onclick = saiDaAnalise; $('a-volta').onclick = () => vai(A.k - 1); $('a-avanca').onclick = () => vai(A.k + 1);
$('a-erro-ant').onclick = () => vai(virada(-1)); $('a-erro-prox').onclick = () => vai(virada(1)); $('a-melhor').onclick = () => vai(A.k, !A.melhor);
$('lances').onclick = (e) => { const k = e.target.closest('[data-k]')?.dataset.k; if (A && k) vai(+k); };
addEventListener('keydown', (e) => {
  if (!A || document.querySelector('dialog[open]')) return; const k = { ArrowLeft: A.k - 1, ArrowRight: A.k + 1, Home: 0, End: A.lances.length }[e.key];
  if (k !== undefined) { e.preventDefault(); vai(k); }
});

/* ---------- treino ---------- */
let banco = null; const dados = { ...treino.vazio(), ...le('xj-treino', {}) };
async function dialogoTreino() {
  try { banco ??= treino.preparaBanco(await (await fetch(import.meta.env.BASE_URL + 'treino/problemas.json')).json()); }
  catch (e) { console.error(e); falha = 'Os exercícios não carregaram. Verifique a conexão e tente de novo.'; tela(); return; }
  const n = treino.paraRever(banco, dados), cx = $('t-trilhas'); cx.textContent = '';
  $('t-resumo').textContent = `Seu rating de treino: ${dados.rating}. ${dados.n ? `Exercícios feitos: ${dados.n}.` : 'Ele se ajusta conforme você resolve.'}`;
  const opcoes = [['rever', 'Revisão', n ? `${n} para rever hoje` : 'Nada para rever hoje'], ['misto', 'Misturado', 'No seu nível'],
    ...Object.entries(treino.TRILHAS).map(([k, [nome]]) => { const t = dados.trilhas[k]; return [k, nome, `${treino.vistos(banco, dados, k)} de ${banco.trilhas[k].length}${t ? `, ${Math.round(100 * t[0] / t[1])}% certos` : ''}`]; })];
  const atual = pref.trilha === 'rever' && !n ? 'misto' : pref.trilha || 'mate1';
  for (const [v, nome, sub] of opcoes) {
    const l = document.createElement('label'), i = Object.assign(document.createElement('input'), { type: 'radio', name: 'trilha', value: v, checked: v === atual, disabled: v === 'rever' && !n });
    const s = document.createElement('span'), m = document.createElement('small'); s.textContent = nome; m.textContent = sub; s.append(m); l.append(i, s); cx.append(l);
  }
  $('t-tempo').value = pref.tempoTreino; nivelTreino(true); $('d-treino').returnValue = ''; abre($('d-treino'));
}
function nivelTreino(troca) {
  const k = radio('trilha'), tem = !!treino.TRILHAS[k]; $('t-nivel-campo').hidden = !tem; if (!tem) return;
  if (troca) $('t-nivel').value = treino.nivelAtual(banco, dados, k);
  const n = +$('t-nivel').value, g = banco.trilhas[k].filter((p) => p.nivel === n); $('t-nivel-nome').textContent = `${n + 1}, dificuldade ${g[0].rating} a ${g.at(-1).rating}`;
}
$('d-treino').oninput = (e) => nivelTreino(e.target.name === 'trilha');
$('d-treino').onclose = () => {
  if ($('d-treino').returnValue !== 'ok') return;
  som.prepara(); pref.trilha = radio('trilha'); pref.tempoTreino = +$('t-tempo').value; guarda(); comecaTreino(pref.trilha, +$('t-nivel').value);
};
function comecaTreino(tipo, nivel) {
  const fila = treino.monta(banco, dados, tipo, nivel); if (!fila.length) return dialogoTreino();
  salva(); limpa(); fechaOnline(); // guarda a partida, com o relógio parado
  jogo = { modo: 'treino', lado: 'w', nivel: jogo.nivel, desistiu: null, ritmo: '', caiu: null, tempos: [] };
  T = { tipo, nivel, fila, total: fila.length, i: -1, certos: 0, r0: dados.rating, tempo: pref.tempoTreino * 1000, fase: 'espera', texto: '' };
  document.body.classList.add('treino'); proximo();
}
const espera = (ms) => new Promise((ok) => setTimeout(ok, ms));
const lanceUci = (l) => ({ from: l.slice(0, 2), to: l.slice(2, 4), promotion: l[4] });
async function proximo() {
  if (T.i + 1 >= T.fila.length) return fimDaSessao();
  limpa(); const v = versao, p = T.fila[++T.i];
  Object.assign(T, { p, n: 1, ajuda: 0, sujo: false, fase: 'espera', repete: T.i >= T.total, texto: 'Veja o lance do adversário.' });
  chess.load(p.fen); jogo.lado = frente = chess.turn() === 'w' ? 'b' : 'w'; relogio.poe(T.tempo, T.tempo); sincroniza(); tela(); await minhaVisao();
  if (v !== versao) return; await espera(350); if (v !== versao) return;
  await joga(lanceUci(p.lances[0])); if (v !== versao) return;
  T.fase = 'joga'; T.texto = `${T.tipo === 'misto' || T.tipo === 'rever' ? 'Encontre o melhor lance.' : treino.TRILHAS[p.trilha][1]} Você joga com as ${nomeCor[jogo.lado]}.`;
  if (T.tempo) relogio.liga(jogo.lado); tela();
}
function telaTreino() {
  const nome = { misto: 'Misturado', rever: 'Revisão' }[T.tipo] || treino.TRILHAS[T.tipo][0];
  $('modo').textContent = `${nome}, ${T.repete ? 'repetição do que errou' : `${T.i + 1} de ${T.total}`}`; $('estado').textContent = T.texto;
  $('t-ajuda').disabled = T.fase !== 'joga' || T.ajuda >= 2; $('t-solucao').disabled = T.fase !== 'joga'; $('t-proximo').disabled = T.fase !== 'fim';
}
async function respondeTreino(de, para, promotion) {
  const v = versao, L = T.p.lances, certo = L[T.n], meu = de + para + (promotion || '');
  let bom = meu === certo; if (!bom) { const x = new Chess(chess.fen()); x.move({ from: de, to: para, promotion }); bom = x.isCheckmate(); } // qualquer mate vale
  if (!bom) {
    T.sujo = true; sel = null; som.erra(); volta(mapa[de], de); ajuda('Esse lance não resolve. '); return;
  }
  relogio.para(); T.fase = 'espera'; T.ajuda = 0; T.texto = 'Certo!'; await joga({ from: de, to: para, promotion }); if (v !== versao) return;
  if (chess.isCheckmate() || ++T.n >= L.length) return fimDoExercicio();
  await espera(300); if (v !== versao) return; await joga(lanceUci(L[T.n++])); if (v !== versao) return;
  T.fase = 'joga'; T.texto = 'Certo! Continue.'; if (T.tempo) relogio.liga(jogo.lado); tela();
}
/** Ajuda em etapas: primeiro a peça, depois a casa. Usar ajuda conta como erro. */
function ajuda(antes = '') {
  T.sujo = true; T.ajuda = Math.min(2, T.ajuda + 1); sugestao = T.p.lances[T.n].slice(0, T.ajuda * 2);
  T.texto = antes + (T.ajuda === 1 ? 'A peça marcada é a que deve jogar.' : 'Leve a peça até a casa marcada.'); tela();
}
$('t-ajuda').onclick = () => ajuda();
async function mostraSolucao(texto) {
  limpa(); const v = versao; $('d-promo').close(); T.sujo = true; T.fase = 'espera'; T.texto = texto; sincroniza(); tela();
  while (T.n < T.p.lances.length) { await espera(550); if (v !== versao) return; await joga(lanceUci(T.p.lances[T.n++])); if (v !== versao) return; }
  fimDoExercicio(texto);
}
$('t-solucao').onclick = () => mostraSolucao('Esta é a solução.');
function esgotou() { som.erra(); mostraSolucao('O tempo acabou. Esta é a solução.'); }
function fimDoExercicio(texto) {
  relogio.para(); T.fase = 'fim'; let m = 0;
  if (!T.repete) { m = treino.anota(dados, T.p, !T.sujo); if (!T.sujo) T.certos++; grava('xj-treino', dados); conta?.mudei(); }
  if (T.sujo) T.fila.push(T.p); // volta no fim da sessão, até sair sem erro
  if (!T.sujo) som.acerta();
  T.texto = `${texto || (T.sujo ? 'Resolvido, mas com ajuda.' : 'Muito bem, resolvido!')}${m ? ` Rating: ${dados.rating} (${m > 0 ? '+' : '−'}${Math.abs(m)}).` : ''}${T.sujo ? ' Este volta no fim da sessão.' : ''}`;
  tela(); $('t-proximo').focus({ preventScroll: true });
}
$('t-proximo').onclick = () => proximo();
function fimDaSessao() {
  const m = dados.rating - T.r0;
  $('s-texto').textContent = `De primeira, sem ajuda: ${T.certos} de ${T.total}. Rating de treino: ${dados.rating}${m ? ` (${m > 0 ? '+' : '−'}${Math.abs(m)})` : ''}. O que você errou volta amanhã na Revisão.`; abre($('d-sessao'));
}
$('s-outra').onclick = () => { $('d-sessao').close(); if (T.tipo === 'rever' && !treino.paraRever(banco, dados)) dialogoTreino(); else comecaTreino(T.tipo, T.nivel); };
$('s-sair').onclick = () => { $('d-sessao').close(); saiDoTreino(); };
$('t-sair').onclick = () => saiDoTreino(); $('b-treino').onclick = () => dialogoTreino();
function fechaTreino() { T = null; document.body.classList.remove('treino'); }
function saiDoTreino() { limpa(); fechaTreino(); const r = carrega(); minhaVisao(); tela(); if (r) { ligaRelogio(); vezDaMaquina(); } else dialogoNova(); }

/* ---------- partida online: por convite ou com rating ---------- */
const guardada = () => { const g = le('xj-online', {}); return g.id && g.chave ? g : null; };
const esquece = () => { try { localStorage.removeItem('xj-online'); } catch { /* modo privado */ } };
const linkDe = (id) => `${location.origin}/#partida=${id}`;
const nomeRitmo = (r) => [...$('ritmo').options].find((o) => o.value === r)?.textContent || r;
const doOutro = () => O.s.nomes[jogo.lado === 'w' ? 'b' : 'w'] || 'Seu amigo';
function comecaOnline({ id, chave }, s) {
  salva(); fechaTreino(); O?.liga.para(); limpa(); const o = (O = { id, chave, s: null, fim: null, rede: true, aplicando: false, t0: null, base: 0, aviso: '' });
  jogo = { modo: 'online', lado: s?.eu || 'w', nivel: jogo.nivel, desistiu: null, ritmo: s?.ritmo || '10+0', caiu: null, tempos: [] }; chess.reset(); frente = jogo.lado;
  grava('xj-online', { id, chave }); document.body.classList.add('online'); sincroniza(); minhaVisao();
  o.liga = acompanha({ id, chave, recebe: (x) => { if (O === o) { o.novo = x; aplicaOnline(); } }, rede: (b) => { if (O === o) { o.rede = b; tela(); } },
    sumiu: (codigo) => { if (O === o) { const v = o.s?.vale && codigo === 'CHEIA'; esquece(); fechaOnline(); voltaLocal(); avisa(v ? 'Esta partida continuou em outro aparelho, com a mesma conta.' : 'Esta partida não existe mais.'); } } });
  if (s) { o.novo = s; aplicaOnline(); } else tela();
}
function fechaOnline() { if (!O) return; O.liga.para(); O = null; document.body.classList.remove('online', 'online-viva'); if ($('d-convite').open) $('d-convite').close(); }
function voltaLocal() { limpa(); fechaOnline(); const r = carrega(); minhaVisao(); tela(); if (r) { ligaRelogio(); vezDaMaquina(); } }
/** Leva o tabuleiro ao último estado recebido, um de cada vez e sem atropelar o movimento das peças. */
async function aplicaOnline() {
  const o = O; if (!o || o.aplicando || A) return; o.aplicando = true;
  try {
    while (O === o && o.novo && !A) {
      while (ocupado) { await espera(40); if (O !== o || A) return; }
      const s = o.novo; o.novo = null; const antes = o.s; o.s = s;
      if (s.estado === 'cancelada') { const minha = o.saindo; esquece(); fechaOnline(); voltaLocal(); if (!minha) avisa(s.vale ? 'A partida foi cancelada, porque faltou o primeiro lance de um dos jogadores. Ninguém perdeu pontos.' : antes?.estado === 'jogo' ? 'O seu amigo saiu antes de a partida começar.' : 'O convite foi cancelado ou venceu.'); return; }
      if (s.proxima) { if ($('d-fim').open) $('d-fim').close(); comecaOnline({ id: s.proxima, chave: o.chave }); return; }
      jogo.lado = s.eu; jogo.ritmo = s.ritmo;
      if (!antes && frente !== s.eu) { frente = s.eu; minhaVisao(false); } // só agora se sabe a cor de quem voltou à partida
      if (antes?.estado === 'espera' && s.estado === 'jogo') { if ($('d-convite').open) $('d-convite').close(); som.acerta(); }
      if (s.empate && s.empate !== s.eu && antes?.empate !== s.empate) som.acerta();
      const meus = hist().map(uci), n = s.lances.length, igual = meus.every((l, i) => l === s.lances[i]), novos = n - meus.length, chegou = !antes || novos !== 0;
      if (s.fim) { o.fim = s.fim; esquece(); }
      const jaAcabou = o.mostrou; if (o.fim) o.mostrou = true;
      if (igual && novos === 1 && antes) { o.t0 = null; o.base = 0; await joga(lanceUci(s.lances[n - 1])); if (O !== o) return; acertaRelogio(true); }
      else if (!igual || novos > 0 || (novos < 0 && !o.enviando)) {
        limpa(); chess.reset(); for (const l of s.lances) chess.move(lanceUci(l)); frente = antes ? frente : jogo.lado; o.t0 = null; o.base = null; sincroniza(); acertaRelogio(true);
        if (o.fim && !jaAcabou) { som.fim(); setTimeout(() => O === o && !A && mostraFim(), 300); }
      } else {
        if (!novos) acertaRelogio(chegou);
        if (o.fim && !jaAcabou && !chess.isGameOver()) { limpa(); if ($('d-promo').open) $('d-promo').close(); sincroniza(); som.fim(); mostraFim(); }
      }
      if (o.fim) relogio.para(); tela(); telaRevanche();
    }
  } finally { o.aplicando = false; }
}
/** Acerta o relógio pelo servidor. O meu só é mexido quando a vez acabou de mudar; o do adversário, sempre. */
function acertaRelogio(novo) {
  const { s } = O, minha = chess.turn() === jogo.lado, t = [...s.tempos], k = chess.turn() === 'w' ? 0 : 1; if (minha && !novo && relogio.ativo) return;
  if (s.corre !== null && !O.fim) { const gasto = minha ? Math.max(0, s.corre - 1500) : s.corre; if (minha) { O.base = gasto; O.t0 = performance.now(); } t[k] = Math.max(0, t[k] - gasto); }
  relogio.poe(...t); if (s.corre !== null && !acabou()) relogio.liga(chess.turn());
}
async function mandaLance(lance) {
  const o = O, n = hist().length, ms = o.t0 === null ? 0 : (o.base || 0) + performance.now() - o.t0; o.enviando = true; o.aviso = ''; o.t0 = null;
  const r = await o.liga.envia('lance', { n, lance, ms: Math.round(ms) }); o.enviando = false; if (O !== o) return;
  if (!r.ok) { o.liga.relê(); const q = await pede('/' + o.id, { chave: o.chave }); if (O === o && q.ok) { o.novo = q.d; aplicaOnline(); } } // o servidor recusou: volta ao que ele tem
}
function resultadoOnline() {
  const f = O.fim || fimNoTabuleiro(chess), eu = f.v === jogo.lado, ele = doOutro();
  if (f.v) return [eu ? 'Você venceu!' : `${ele} venceu`, f.motivo === 'mate' ? 'Xeque-mate.' : f.motivo === 'tempo' ? (eu ? `O tempo de ${ele} acabou.` : 'O seu tempo acabou.') : eu ? `${ele} desistiu.` : 'Você desistiu.'];
  return ['Empate', { acordo: 'Os dois concordaram com o empate.', afogado: 'Rei afogado: não há lances possíveis.', material: 'Não há peças suficientes para dar mate.', repeticao: 'A mesma posição se repetiu três vezes.', cinquenta: 'Cinquenta lances sem captura nem avanço de peão.', 'tempo-rei': 'O tempo de um jogador acabou, mas o outro só tem o rei e não pode dar mate.' }[f.motivo]];
}
function telaOnline() {
  const { s } = O, viva = !!s && !acabou(), jogando = viva && s.estado === 'jogo', xq = chess.inCheck() ? ' Xeque!' : '', minha = chess.turn() === jogo.lado, n = hist().length;
  document.body.classList.toggle('online-viva', !O.fim); $('modo').textContent = s?.nomes && s.estado !== 'espera' ? `Contra ${doOutro()}` : 'Partida pela internet';
  $('estado').textContent = !O.rede ? 'Sem conexão. Tentando voltar à partida…' : !s ? 'Abrindo a partida…' : acabou() ? resultado().join('. ').replace('!.', '!') : s.estado === 'espera' ? 'Esperando o seu amigo abrir o link.'
    : O.aviso || (s.empate === jogo.lado ? `Você propôs empate. ${minha ? 'Sua vez.' : `Esperando ${doOutro()}.`}` : s.ausente > 30000 && !minha ? `${doOutro()} está sem conexão. O relógio continua.` : minha ? `Sua vez, com as ${nomeCor[jogo.lado]}.${s.vale && n < 2 ? ' Faça o primeiro lance em até 45 segundos.' : xq}` : `Vez de ${doOutro()}.${xq}`);
  $('b-convite').hidden = !(viva && s.estado === 'espera'); $('b-empate').hidden = !jogando; $('b-empate').disabled = n < 2 || s?.empate === jogo.lado;
  $('b-desiste').textContent = s?.estado === 'espera' ? 'Cancelar convite' : n < 2 ? 'Sair' : 'Desistir'; $('proposta').hidden = !(jogando && s.empate && s.empate !== jogo.lado); $('proposta').firstElementChild.textContent = `${doOutroOu()} propõe empate.`;
  telaRevanche();
}
const doOutroOu = () => (O.s ? doOutro() : '');
function telaRevanche() {
  const pode = !!O?.fim, eu = O?.s?.revanche === jogo.lado, ele = !!O?.s?.revanche && !eu;
  for (const b of [$('fim-revanche'), $('b-revanche')]) { b.hidden = !pode; b.disabled = eu; b.textContent = eu ? 'Revanche pedida' : ele ? 'Aceitar revanche' : 'Revanche'; }
  telaPontos(); if (pode && O.semRevanche) { $('fim-revanche').hidden = $('b-revanche').hidden = $('fim-pedido').hidden = true; $('fim-pedido').textContent = O.semRevanche; $('fim-pedido').hidden = false; return; }
  $('fim-pedido').hidden = !(pode && O.s.revanche); if (pode && O.s.revanche) $('fim-pedido').textContent = eu ? `Esperando ${doOutro()} aceitar a revanche.` : `${doOutro()} quer revanche, com as cores trocadas.`;
}
/** Pontos ganhos ou perdidos e saídas da tela, no fim da partida com rating. */
function telaPontos() {
  const s = O?.fim && O.s?.vale ? O.s : null, d = s?.deltas?.[jogo.lado]; $('fim-rating').hidden = !Number.isFinite(d); $('fim-saidas').hidden = !s?.saidas; if (!s?.saidas) return;
  if (Number.isFinite(d)) $('fim-rating').textContent = `Seu rating: ${s.ratings[jogo.lado]} → ${s.ratings[jogo.lado] + d} (${d > 0 ? '+' : d < 0 ? '−' : ''}${Math.abs(d)}).`;
  const eu = s.saidas[jogo.lado], ele = s.saidas[jogo.lado === 'w' ? 'b' : 'w'], q = (n) => (n ? `${n} ${n === 1 ? 'vez' : 'vezes'}` : 'nenhuma vez');
  $('fim-saidas').textContent = `Saídas da tela: você, ${q(eu)}; ${doOutro()}, ${q(ele)}.`;
}
document.addEventListener('visibilitychange', () => {
  if (document.hidden && O?.s?.vale && O.s.estado === 'jogo' && !O.fim) fetch(`/api/partida/${O.id}/saiu`, { method: 'POST', keepalive: true, headers: { 'Content-Type': 'application/json', 'X-Chave': O.chave }, body: '{}' }).catch(() => {});
});
/* ---------- busca de adversário: continua enquanto a pessoa joga contra o computador ou treina ---------- */
const saiDaFila = (chave) => fetch('/api/partida/procura/sai', { method: 'POST', keepalive: true, headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ chave }) }).catch(() => {});
function paraBusca(avisaServidor = true) { if (!B) return; const { chave } = B; clearInterval(B.tique); B = null; telaBusca(); if (avisaServidor) saiDaFila(chave); }
function telaBusca() {
  $('busca').hidden = !B; if (!B) { if ($('d-procura').open) $('d-procura').close(); return; }
  const s = Math.floor((Date.now() - B.t0) / 1000), t = `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`; $('busca').firstElementChild.textContent = B.rede ? `Procurando adversário… ${t}` : 'Busca sem conexão…';
  $('q-tempo').textContent = `${nomeRitmo(B.ritmo)}. Esperando há ${t}.`; const x = !B.rede ? 'Sem conexão. A busca continua quando a internet voltar.' : s < 60 ? 'Primeiro, o jogo procura alguém de força parecida com a sua.' : 'Ainda não apareceu ninguém. Agora vale adversário de qualquer força.';
  if ($('q-texto').textContent !== x) $('q-texto').textContent = x;
}
async function procuraAdversario(ritmo) {
  paraBusca(); if (await jaTem()) return;
  const b = (B = { ritmo, chave: [...crypto.getRandomValues(new Uint8Array(24))].map((n) => n.toString(16).padStart(2, '0')).join(''), t0: Date.now(), rede: true }); b.tique = setInterval(telaBusca, 1000); telaBusca(); abre($('d-procura'));
  while (B === b) {
    const r = await pede('/procura', { metodo: 'POST', dados: { ritmo, chave: b.chave } }), p = r.ok && r.d.partida;
    if (B !== b) { if (p) pede(`/${p.id}/desiste`, { metodo: 'POST', dados: {}, chave: b.chave }); return; } // achou no instante em que a pessoa cancelou
    if (p) { paraBusca(false); return achouAdversario(p, b.chave); }
    if (!r.ok && !r.rede && r.status !== 429) { paraBusca(false); return avisa(r.frase); }
    b.rede = r.ok; telaBusca(); if (!r.ok) await espera(r.status === 429 ? 15000 : 3000);
  }
}
function achouAdversario(p, chave) {
  for (const d of document.querySelectorAll('dialog[open]')) { d.returnValue = ''; d.close(); }
  if (A) saiDaAnalise(); comecaOnline({ id: p.id, chave }, p); som.acerta();
  if (document.hidden) { const t = document.title; document.title = 'Sua partida começou!'; document.addEventListener('visibilitychange', () => { document.title = t; }, { once: true }); }
}
$('q-cancela').onclick = $('busca-cancela').onclick = () => paraBusca();
$('q-joga').onclick = () => { $('d-procura').close(); if (O || !hist().length || acabou()) { dialogoNova(); radio('modo', 'maquina'); nomeNivel(); } };
addEventListener('pagehide', () => { if (B) saiDaFila(B.chave); });
async function desisteOnline() {
  const o = O, cedo = o.s?.estado === 'espera' || hist().length < 2; if (!confirm(o.s?.estado === 'espera' ? 'Cancelar este convite?' : cedo ? 'Sair desta partida?' : 'Desistir desta partida?') || O !== o || o.fim) return;
  o.saindo = true; const r = await o.liga.envia('desiste'); if (O === o && !r.ok) { o.saindo = false; o.aviso = r.frase; tela(); }
}
async function pedeEmpate(acao) { const o = O, r = await o.liga.envia(acao); if (O === o && !r.ok) { o.aviso = r.frase; tela(); } }
$('b-empate').onclick = () => { if (confirm('Propor empate?') && O) pedeEmpate('empate'); };
$('p-aceita').onclick = () => pedeEmpate('empate'); $('p-recusa').onclick = () => pedeEmpate('recusa');
function avisa(t) { $('aviso-texto').textContent = t; abre($('d-aviso')); }
$('aviso-fecha').onclick = () => $('d-aviso').close();
/** Só uma partida online por vez neste aparelho. Devolve true se a anterior ainda vale e foi reaberta. */
async function jaTem() {
  const g = guardada(); if (!g) return false; const r = await pede('/' + g.id, { chave: g.chave });
  if (r.ok && ['espera', 'jogo'].includes(r.d.estado)) { comecaOnline(g, r.d); avisa('Você já tem uma partida pela internet em aberto. Termine ou cancele esta antes de começar outra.'); return true; }
  if (!r.rede) esquece(); return false;
}
const apelidoDe = (campo) => { const a = campo.value.trim(); if (a) grava('xj-apelido', { a }); return a; };
async function criaConvite(lado) {
  paraBusca();
  const apelido = apelidoDe($('n-apelido')), barra = $('n-barra').checked; $('v-texto').textContent = 'Criando o convite…'; $('v-pronto').hidden = true; abre($('d-convite'));
  if (await jaTem()) { $('d-convite').close(); return; }
  const r = await pede('', { metodo: 'POST', dados: { ritmo: pref.ritmo, lado, barra, apelido } });
  if (!r.ok) { $('d-convite').close(); return avisa(r.frase); }
  comecaOnline({ id: r.d.partida.id, chave: r.d.chave }, r.d.partida); mostraConvite();
}
function mostraConvite() {
  const link = linkDe(O.id), texto = `Vamos jogar xadrez? ${link}`; $('v-texto').textContent = 'Mande este link ao seu amigo. A partida começa quando ele abrir e entrar. O convite vale por 24 horas.';
  $('v-link').value = link; $('v-zap').href = 'https://wa.me/?text=' + encodeURIComponent(texto); $('v-manda').hidden = !navigator.share; $('v-copia').textContent = 'Copiar o link'; $('v-pronto').hidden = false; abre($('d-convite'));
}
$('b-convite').onclick = mostraConvite; $('v-fecha').onclick = () => $('d-convite').close();
$('v-copia').onclick = async () => { const i = $('v-link'); try { await navigator.clipboard.writeText(i.value); } catch { i.select(); document.execCommand('copy'); } $('v-copia').textContent = 'Link copiado'; };
$('v-manda').onclick = () => navigator.share({ title: 'Xadrez del-Rei', text: 'Vamos jogar xadrez?', url: $('v-link').value }).catch(() => {});
$('v-link').onfocus = (e) => e.target.select();
let convite = null; // convite aberto por link: { id }
async function abreConvite(id) {
  history.replaceState(null, '', location.pathname); if (O?.id === id) return; const g = guardada(); if (g?.id === id) return comecaOnline(g);
  await conta.pronto; const r = await pede('/' + id); if (!r.ok) return avisa(r.status === 503 ? 'As partidas pela internet só funcionam no site.' : r.frase);
  paraBusca(); if (await jaTem()) return; const { nome, cor, ritmo, barra } = r.d.convite, dono = conta.eu?.apelido; convite = { id };
  $('e-titulo').textContent = `${nome} convidou você`; $('e-texto').textContent = `Você joga com as ${nomeCor[cor]}. Tempo para cada jogador: ${nomeRitmo(ritmo)}.`;
  $('e-apelido-campo').hidden = !!dono; $('e-apelido').disabled = !!dono; $('e-apelido').value = le('xj-apelido', {}).a || ''; $('e-dono').hidden = !dono; $('e-dono').textContent = `Você entra como ${dono}.`;
  $('e-barra-campo').hidden = !barra; $('e-barra').checked = false; $('e-erro').textContent = ''; abre($('d-entra'));
}
$('e-form').onsubmit = async (e) => {
  e.preventDefault(); const b = $('e-ok'); if (b.disabled) return; b.disabled = true; $('e-erro').textContent = ''; som.prepara();
  const r = await pede(`/${convite.id}/entra`, { metodo: 'POST', dados: { apelido: apelidoDe($('e-apelido')), barra: $('e-barra').checked } }); b.disabled = false;
  if (!r.ok) { $('e-erro').textContent = r.frase; return; } $('d-entra').close(); comecaOnline({ id: convite.id, chave: r.d.chave }, r.d.partida);
};
$('e-nao').onclick = () => $('d-entra').close();
const linkAberto = () => location.hash.match(/^#partida=([\w-]{12})$/)?.[1];
addEventListener('hashchange', () => { const id = linkAberto(); if (id) { if (abertura.isConnected && !abertura.classList.contains('sai')) entra(() => abreConvite(id), false); else if (O && !O.fim) { history.replaceState(null, '', location.pathname); avisa('Termine esta partida antes de abrir outro convite.'); } else abreConvite(id); } });

/* ---------- início: retoma a partida salva ---------- */
aplica(); ligaPlano(); if (pref.leve) c.defineQualidade('leve');
/** Lê a partida guardada. Devolve se há uma em andamento. */
function carrega() {
const s = le('xj-partida', {}); let retomou = false; chess.reset(); jogo = { modo: 'maquina', lado: 'w', nivel: 3, desistiu: null, ritmo: '', caiu: null, tempos: [] };
const nivel = s.escala === NIVEIS.length ? s.nivel : DOS_ANTIGOS[s.nivel]; // partidas de quando havia 8 níveis
if (Array.isArray(s.lances) && NIVEIS[nivel]) {
  jogo = { modo: s.modo === 'dois' ? 'dois' : 'maquina', lado: s.lado === 'b' ? 'b' : 'w', nivel, desistiu: s.desistiu || null,
    ritmo: /^\d+\+\d+$/.test(s.ritmo) ? s.ritmo : '', caiu: s.caiu || null, tempos: Array.isArray(s.tempos) ? s.tempos : [] };
  try { for (const l of s.lances) chess.move({ from: l.slice(0, 2), to: l.slice(2, 4), promotion: l[4] }); } catch { /* fica até onde leu */ }
  retomou = s.lances.length > 0 && !acabou();
}
if (!retomou) { chess.reset(); jogo.desistiu = jogo.caiu = null; jogo.tempos = []; }
if (jogo.ritmo) { const i = jogo.ritmo.split('+')[0] * 60000; relogio.poe(...(retomou && s.agora || [i, i])); }
frente = jogo.modo === 'dois' ? (pref.gira ? chess.turn() : 'w') : jogo.lado;
sincroniza(); return retomou;
}
const retomou = carrega(); minhaVisao(false); tela();
addEventListener('pagehide', salva);
/* ---------- abertura: o relógio só anda depois que a pessoa sai dela. O endereço com #jogar vai direto ao tabuleiro ---------- */
const abertura = $('abertura'), atras = [$('cena'), $('painel'), $('visoes')];
function entra(depois, volta = true) {
  abertura.classList.add('sai'); atras.forEach((e) => { e.inert = false; }); setTimeout(() => abertura.remove(), 600);
  if (retomou && volta) { ligaRelogio(); vezDaMaquina(); } depois?.();
}
const retomaOnline = () => comecaOnline(guardada());
$('ab-continua').onclick = () => (guardada() ? entra(retomaOnline, false) : entra()); $('ab-jogar').onclick = () => entra(dialogoNova); $('ab-treino').onclick = () => entra(dialogoTreino);
abertura.onpointermove = (e) => { if (e.pointerType === 'mouse' && !matchMedia('(prefers-reduced-motion:reduce)').matches) abertura.style.setProperty('--x', (1 - 2 * e.clientX / innerWidth).toFixed(3)); };
requestAnimationFrame(() => requestAnimationFrame(() => {
  $('carregando').remove(); const link = linkAberto(); if (link) return entra(() => abreConvite(link), false);
  if (location.hash === '#jogar') return guardada() ? entra(retomaOnline, false) : entra(retomou ? null : dialogoNova);
  atras.forEach((e) => { e.inert = true; }); const tem = retomou || !!guardada(); $('ab-continua').hidden = !tem; $('ab-botoes').classList.toggle('tem', tem); $('ab-botoes').hidden = false;
}));
{ const r = new ResizeObserver(medeFaixas); r.observe($('painel')); r.observe($('visoes')); const m = new MutationObserver(medeFaixas); m.observe(document.body, { attributes: true, attributeFilter: ['class'] }); m.observe($('relogios'), { attributes: true, attributeFilter: ['hidden'] }); }
let larg = innerWidth > innerHeight; addEventListener('resize', () => { medeFaixas(); const l = innerWidth > innerHeight; c.tamanho(); if (vista === 'cima') vistaDeCima(false); else if (vista || l !== larg) minhaVisao(false); larg = l; });
conta = criaConta({ dados, pref, mudou() { grava('xj-treino', dados); grava('xj-pref', pref); mostraPref(); aplica(); mudaPlano(); telaVantagem(); marcas(); } });
// A resposta sobre as contas pode chegar com a janela "Nova partida" já aberta: a opção de jogar pela internet aparece na hora.
new MutationObserver(() => { if ($('d-nova').open && conta.existe) { $('l-online').hidden = $('l-procura').hidden = false; nomeNivel(); } }).observe($('b-conta'), { attributes: true, attributeFilter: ['hidden'] });
if (import.meta.env.DEV) window.xj = { conta, pref, c, chess, get jogo() { return jogo; }, get ocupado() { return ocupado; }, get mapa() { return mapa; }, get T() { return T; }, get O() { return O; }, get B() { return B; }, get A() { return A; }, relogio, dados, comecaTreino, joga, eventos };
