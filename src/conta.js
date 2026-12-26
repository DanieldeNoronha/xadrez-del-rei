// Conta do jogador: entrar, criar, confirmar e-mail, trocar senha e guardar o progresso no servidor.
import { junta, vazio } from './treino.js';
const $ = (id) => document.getElementById(id);
const FRASE = {
  INVALID_EMAIL_OR_PASSWORD: 'E-mail ou senha incorretos.', INVALID_EMAIL: 'Confira o e-mail digitado.', PASSWORD_TOO_SHORT: 'A senha precisa ter pelo menos 8 caracteres.', PASSWORD_TOO_LONG: 'A senha é longa demais.',
  INVALID_OTP: 'Código incorreto. Confira e tente de novo.', OTP_EXPIRED: 'O código venceu. Peça outro.', TOO_MANY_ATTEMPTS: 'Muitas tentativas com este código. Peça outro.',
  MUITAS_TENTATIVAS: 'Muitas tentativas. Espere 10 minutos e tente de novo.', MUITOS_EMAILS: 'Já enviamos vários códigos para este e-mail. Espere uma hora e tente de novo.',
  APELIDO_INVALIDO: 'Use de 3 a 20 letras ou números, sem espaços. Pode ter ponto, hífen e sublinhado.', APELIDO_EM_USO: 'Este apelido já tem dono. Escolha outro.',
  USER_ALREADY_EXISTS: 'Já existe uma conta com este e-mail.', USER_ALREADY_EXISTS_USE_ANOTHER_EMAIL: 'Já existe uma conta com este e-mail.', SEM_LOGIN: 'Sua sessão terminou. Entre de novo.',
};
async function api(rota, metodo = 'GET', dados, extra = {}) {
  let r; try { r = await fetch('/api/' + rota, { method: metodo, headers: dados ? { 'Content-Type': 'application/json' } : {}, body: dados && JSON.stringify(dados), ...extra }); } catch { return { ok: false, status: 0, d: {}, frase: 'Sem conexão. Confira a internet e tente de novo.' }; }
  const d = await r.json().catch(() => ({})) ?? {}, codigo = d.codigo || d.code || '';
  return { ok: r.ok, status: r.status, d, codigo, frase: FRASE[codigo] || 'Não foi possível agora. Tente de novo em instantes.' };
}

// Texto com as chaves em ordem, para comparar sem depender da ordem em que o banco devolve.
const texto = (x) => JSON.stringify(x, (_, v) => v && typeof v === 'object' && !Array.isArray(v) ? Object.fromEntries(Object.entries(v).sort(([a], [b]) => (a < b ? -1 : 1))) : v);

/** jogo: { dados, pref, mudou() } — dados do Treino e opções vivos; mudou() atualiza a tela depois de receber os da conta. */
export function criaConta({ dados, pref, mudou }) {
  let eu = null, versao = 0, email = '', senha = '', sujo = false, relogio = 0, indo = null, naoSalvou = false;
  const dono = { get v() { try { return localStorage.getItem('xj-dono'); } catch { return null; } }, set v(x) { try { x ? localStorage.setItem('xj-dono', x) : localStorage.removeItem('xj-dono'); } catch { /* modo privado */ } } };
  const caixa = $('d-conta');
  function mostra(tela, aviso = '') {
    for (const f of caixa.querySelectorAll('[data-tela]')) f.hidden = f.dataset.tela !== tela;
    $('c-aviso').textContent = aviso; $('c-aviso').classList.remove('erro');
    for (const e of caixa.querySelectorAll('.c-email')) e.textContent = eu?.email || email;
    if (tela === 'conta') { $('c-apelido-atual').textContent = eu.apelido || 'Jogador'; situacao(); $('c-rating').textContent = ''; if (eu.apelido) placar(); }
    if (!caixa.open) caixa.showModal(); caixa.querySelector(`[data-tela="${tela}"] input:not([type=hidden])`)?.focus();
  }
  /** Rating e resultados, sempre lidos do servidor. */
  async function placar() {
    const r = await api('partida/procura'); if (!r.ok || !eu || !('rating' in r.d)) return null; const p = (eu.placar = r.d), n = (k, um, varios) => `${k} ${k === 1 ? um : varios}`;
    $('c-rating').textContent = p.jogos ? `Rating ${p.rating}${p.provisorio ? ', provisório' : ''}. ${n(p.jogos, 'partida', 'partidas')}: ${n(p.vitorias, 'vitória', 'vitórias')}, ${n(p.empates, 'empate', 'empates')} e ${n(p.jogos - p.vitorias - p.empates, 'derrota', 'derrotas')}.` : `Rating inicial ${p.rating}. Você ainda não jogou valendo pontos.`;
    return p;
  }
  const falha = (t) => { $('c-aviso').textContent = t; $('c-aviso').classList.add('erro'); };
  const situacao = () => { $('c-situacao').textContent = naoSalvou ? 'O último progresso ainda não foi guardado. Vou tentar de novo.' : sujo || indo ? 'Guardando o progresso…' : 'Progresso do Treino e opções guardados na conta.'; };
  const daAbertura = $('ab-conta'); // some junto com a abertura
  const botao = () => { $('b-conta').textContent = daAbertura.textContent = eu ? 'Conta' : 'Entrar'; };
  const troca = (alvo, novo) => { for (const k of Object.keys(alvo)) delete alvo[k]; Object.assign(alvo, structuredClone(novo)); };

  async function carrega(verificador) {
    if (verificador) await api('auth/get-session?neon_auth_session_verifier=' + encodeURIComponent(verificador));
    const r = await api('conta'); if (!r.ok || !('usuario' in r.d)) return r.status !== 503 && r.status !== 404 && !!r.status;
    for (const e of caixa.querySelectorAll('.c-google')) e.hidden = !r.d.google;
    if (!r.d.usuario) { eu = null; botao(); return true; }
    eu = { ...r.d.usuario, apelido: r.d.apelido }; botao();
    // O que estava neste aparelho só entra na conta se não for de outra pessoa.
    if (dono.v && dono.v !== eu.id) troca(dados, vazio());
    recebe(r.d.guardado); dono.v = eu.id; mudou();
    const g = r.d.guardado; if (!g || texto(g.treino) !== texto(dados)) agenda(0); return true;
  }
  function recebe(g) { versao = g?.versao ?? 0; if (g) { troca(dados, junta(dados, g.treino)); Object.assign(pref, g.pref); } }
  function agenda(ms = 2500) { if (!eu) return; sujo = true; clearTimeout(relogio); relogio = setTimeout(envia, ms); if (caixa.open) situacao(); }
  function envia() { return (indo ??= manda().finally(() => { indo = null; if (caixa.open && eu) situacao(); })); }
  async function manda() {
    clearTimeout(relogio);
    for (let i = 0; i < 4 && sujo && eu; i++) {
      sujo = false; const r = await api('conta', 'PUT', { treino: dados, pref, versao });
      if (r.ok) { versao = r.d.versao; naoSalvou = false; continue; }
      if (r.status === 409) { const meu = structuredClone(pref); recebe(r.d.guardado); Object.assign(pref, meu); mudou(); sujo = true; continue; }
      if (r.status === 401) { eu = null; botao(); return; }
      naoSalvou = sujo = true; relogio = setTimeout(envia, 20000); return;
    }
  }
  async function entrou() {
    senha = ''; for (const i of caixa.querySelectorAll('input')) i.value = ''; await carrega(); if (!eu) return falha('Não foi possível entrar agora. Tente de novo.');
    mostra(eu.apelido ? 'conta' : 'apelido', eu.apelido ? 'Pronto, você entrou.' : '');
  }
  const acoes = {
    async entrar(f) {
      email = f.email.value.trim(); senha = f.senha.value; const r = await api('auth/sign-in/email', 'POST', { email, password: senha }); if (r.ok) return entrou();
      if (r.codigo === 'EMAIL_NOT_VERIFIED') return mostra('codigo', 'Falta confirmar o e-mail. Enviamos um código novo.'); falha(r.frase);
    },
    async criar(f) {
      email = f.email.value.trim(); senha = f.senha.value; const r = await api('auth/sign-up/email', 'POST', { email, password: senha, name: f.apelido.value.trim() });
      if (r.ok) mostra('codigo'); else falha(r.frase);
    },
    async codigo(f) {
      const r = await api('auth/email-otp/verify-email', 'POST', { email, otp: f.codigo.value.trim() }); if (!r.ok) return falha(r.frase);
      if (senha) { const s = await api('auth/sign-in/email', 'POST', { email, password: senha }); if (!s.ok) return mostra('entrar', 'E-mail confirmado. Agora entre com a sua senha.'); } await entrou();
    },
    async esqueci(f) { email = f.email.value.trim(); const r = await api('auth/email-otp/request-password-reset', 'POST', { email }); if (r.ok) mostra('nova'); else falha(r.frase); },
    async nova(f) {
      senha = f.senha.value; const r = await api('auth/email-otp/reset-password', 'POST', { email, otp: f.codigo.value.trim(), password: senha }); if (!r.ok) return falha(r.frase);
      const s = await api('auth/sign-in/email', 'POST', { email, password: senha }); if (s.ok) return entrou(); mostra('entrar', 'Senha trocada. Entre com a senha nova.');
    },
    async apelido(f) { const r = await api('conta/apelido', 'POST', { apelido: f.apelido.value.trim() }); if (!r.ok) return falha(r.frase); eu.apelido = r.d.apelido; mostra('conta', 'Apelido guardado.'); },
    async excluir() {
      const r = await api('conta', 'DELETE', {}); if (!r.ok) return falha(r.frase);
      eu = null; sujo = false; clearTimeout(relogio); dono.v = null; troca(dados, vazio()); mudou(); botao(); mostra('entrar', 'Conta excluída, com todo o progresso guardado nela.');
    },
  };
  for (const f of caixa.querySelectorAll('form[data-tela]')) f.onsubmit = async (e) => {
    e.preventDefault(); const b = f.querySelector('.forte,.perigo'); if (b.disabled) return; b.disabled = true; $('c-aviso').textContent = ''; try { await acoes[f.dataset.tela](f.elements); } finally { b.disabled = false; }
  };
  for (const b of caixa.querySelectorAll('[data-vai]')) b.onclick = () => mostra(b.dataset.vai);
  for (const b of caixa.querySelectorAll('.c-fecha')) b.onclick = () => caixa.close();
  for (const b of caixa.querySelectorAll('.c-google')) b.onclick = async () => {
    const aqui = location.origin + '/', r = await api('auth/sign-in/social', 'POST', { provider: 'google', callbackURL: aqui, errorCallbackURL: aqui + '?entrar=falhou', disableRedirect: true });
    if (r.ok && /^https:\/\//.test(r.d.url)) location.href = r.d.url; else falha(r.frase);
  };
  $('c-reenvia').onclick = async () => { const r = await api('auth/email-otp/send-verification-otp', 'POST', { email }); if (r.ok) { falha('Código novo enviado.'); $('c-aviso').classList.remove('erro'); } else falha(r.frase); };
  $('c-sair').onclick = async () => {
    if (sujo || indo) { await envia(); if (naoSalvou && !confirm('O último progresso ainda não foi guardado e vai se perder. Sair mesmo assim?')) return; }
    const r = await api('auth/sign-out', 'POST', {}); if (!r.ok) return falha(r.frase);
    eu = null; sujo = false; clearTimeout(relogio); dono.v = null; troca(dados, vazio()); mudou(); botao(); mostra('entrar', 'Você saiu. O seu progresso continua guardado na conta.');
  };
  $('b-conta').onclick = daAbertura.onclick = () => mostra(eu ? (eu.apelido ? 'conta' : 'apelido') : 'entrar');
  // Ao trocar de aba ou fechar, tenta guardar o que falta.
  document.addEventListener('visibilitychange', () => { if (document.hidden && sujo && eu) envia(); });

  const q = new URLSearchParams(location.search), verificador = q.get('neon_auth_session_verifier'), falhou = q.has('entrar') || q.has('error');
  if (verificador || falhou) history.replaceState(null, '', location.pathname);
  const pronto = carrega(verificador).then((existe) => {
    $('b-conta').hidden = daAbertura.hidden = !existe; if (!existe) return;
    if (falhou || (verificador && !eu)) { mostra('entrar'); falha('A entrada com o Google não terminou. Tente de novo.'); } else if (eu && !eu.apelido) mostra('apelido'); else if (verificador) mostra('conta', 'Pronto, você entrou.');
  });
  // Abriu sem internet: quando ela volta, entra na conta e guarda o que foi feito.
  addEventListener('online', async () => { await pronto; if (eu) { if (sujo) envia(); } else if (await carrega()) $('b-conta').hidden = daAbertura.hidden = false; });
  return { mudei: () => agenda(), pronto, placar, get eu() { return eu; }, get existe() { return !$('b-conta').hidden; }, get situacao() { return { versao, sujo, naoSalvou }; } };
}
