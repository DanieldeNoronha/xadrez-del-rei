// Servidor do jogo: repassa o login ao Neon Auth pelo nosso próprio endereço (para os cookies valerem em qualquer navegador)
// e guarda apelido, opções e progresso do Treino.
import { createHash } from 'node:crypto';
import { neon } from '@neondatabase/serverless';
import { partida } from './partida.js';

let sql; const banco = () => (sql ??= neon(process.env.DATABASE_URL));
const json = (d, status = 200, h = {}) => Response.json(d, { status, headers: { 'Cache-Control': 'no-store', ...h } });
const erro = (status, codigo) => json({ codigo }, status);
const MIN = 60, HORA = 3600;
// Só estas rotas do Neon Auth ficam acessíveis, e só com estes campos. ip e par (e-mail + ip): [tentativas, segundos]. email: e-mails enviados.
const ROTAS = {
  'POST sign-up/email': { campos: ['email', 'password', 'name'], ip: [60, HORA], email: [5, HORA] },
  'POST sign-in/email': { campos: ['email', 'password'], ip: [100, 10 * MIN], par: [10, 10 * MIN] },
  'POST sign-in/social': { campos: ['provider', 'callbackURL', 'errorCallbackURL', 'disableRedirect'], ip: [60, 10 * MIN] },
  'POST sign-out': { campos: [] },
  'POST email-otp/send-verification-otp': { campos: ['email'], fixo: { type: 'email-verification' }, ip: [60, HORA], email: [5, HORA] },
  'POST email-otp/verify-email': { campos: ['email', 'otp'], ip: [100, 10 * MIN], par: [10, 10 * MIN] },
  'POST email-otp/request-password-reset': { campos: ['email'], ip: [60, HORA], email: [5, HORA] },
  'POST email-otp/reset-password': { campos: ['email', 'otp', 'password'], ip: [100, 10 * MIN], par: [10, 10 * MIN] },
  'GET get-session': { ip: [600, 10 * MIN] },
};
const PREFIXO = '__Secure-neon-auth.';
const cookies = (req) => (req.headers.get('cookie') || '').split(/;\s*/).filter((c) => c.startsWith(PREFIXO)).join('; ');
const cookieNosso = (c) => c.split(/;\s*/).filter((p) => !/^(domain|samesite|partitioned|secure)\b/i.test(p)).join('; ') + '; Secure; SameSite=Lax';
const mesmaOrigem = (req) => { try { return new URL(req.headers.get('origin')).host === (req.headers.get('x-forwarded-host') || req.headers.get('host')); } catch { return false; } };

const ipDe = (req) => (req.headers.get('x-real-ip') || req.headers.get('x-forwarded-for') || 'local').split(',')[0].trim();
async function passou(chave, [max, seg]) {
  const agora = Math.floor(Date.now() / 1000), janela = (Math.floor(agora / seg) + 1) * seg, k = createHash('sha256').update(`${chave}|${seg}|${process.env.DATABASE_URL}`).digest('base64url').slice(0, 32);
  const [{ n }] = await banco()`insert into limite (chave, janela) values (${k}, ${janela}) on conflict (chave, janela) do update set n = limite.n + 1 returning n`;
  if (Math.random() < 0.01) await banco()`delete from limite where janela < ${agora}`;
  return n <= max;
}
async function corpo(req, max) {
  const t = await req.text(); if (t.length > max) return null;
  try { const d = JSON.parse(t || '{}'); return d && typeof d === 'object' && !Array.isArray(d) ? d : null; } catch { return null; }
}
async function login(req, url, rota) {
  const nome = `${req.method} ${rota}`, r = Object.hasOwn(ROTAS, nome) ? ROTAS[nome] : null; if (!r) return erro(404, 'NAO_EXISTE');
  const ip = ipDe(req);
  let body;
  if (r.campos) {
    const d = await corpo(req, 4096); if (!d) return erro(400, 'PEDIDO_INVALIDO');
    const limpo = { ...r.fixo }; for (const c of r.campos) if (['string', 'boolean'].includes(typeof d[c])) limpo[c] = d[c];
    if (r.campos.includes('email')) { if (typeof d.email !== 'string') return erro(400, 'INVALID_EMAIL'); limpo.email = d.email.trim().toLowerCase(); }
    if (r.campos.includes('name') && !apelidoOk(limpo.name)) return erro(400, 'APELIDO_INVALIDO');
    if (r.par && !await passou(`par ${rota} ${limpo.email} ${ip}`, r.par)) return erro(429, 'MUITAS_TENTATIVAS');
    if (r.email && !await passou(`email ${limpo.email}`, r.email)) return erro(429, 'MUITOS_EMAILS');
    body = JSON.stringify(limpo);
  }
  if (r.ip && !await passou(`ip ${rota} ${ip}`, r.ip)) return erro(429, 'MUITAS_TENTATIVAS');
  const h = { Origin: url.origin, Cookie: cookies(req), 'x-neon-auth-middleware': 'true', 'User-Agent': req.headers.get('user-agent') || 'xadrez' };
  if (body) h['Content-Type'] = 'application/json';
  const verif = req.method === 'GET' && url.searchParams.get('neon_auth_session_verifier');
  const res = await fetch(`${process.env.NEON_AUTH_BASE_URL}/${rota}${verif ? '?neon_auth_session_verifier=' + encodeURIComponent(verif) : ''}`, { method: req.method, headers: h, body, redirect: 'manual' });
  const s = new Headers({ 'Content-Type': res.headers.get('content-type') || 'application/json', 'Cache-Control': 'no-store' });
  for (const c of res.headers.getSetCookie()) s.append('Set-Cookie', cookieNosso(c));
  return new Response(await res.text(), { status: res.status, headers: s });
}
async function usuario(req) {
  const c = cookies(req); if (!c.includes('session_token=')) return null;
  const r = await fetch(`${process.env.NEON_AUTH_BASE_URL}/get-session`, { headers: { Cookie: c, 'x-neon-auth-middleware': 'true' } });
  if (!r.ok) { if (r.status >= 500) throw new Error('login fora do ar'); return null; }
  return (await r.json())?.user ?? null;
}
export const apelidoOk = (a) => typeof a === 'string' && /^[\p{L}\p{N}_.-]{3,20}$/u.test(a);
const num = (x, a, b) => typeof x === 'number' && Number.isFinite(x) && x >= a && x <= b;
function treinoOk(t) {
  if (!t || typeof t !== 'object' || !num(t.rating, 100, 4000) || !num(t.n, 0, 1e5)) return null;
  const f = Object.entries(t.feitos ?? {}), k = Object.entries(t.trilhas ?? {}); if (f.length > 1e4 || k.length > 40) return null;
  if (!f.every(([id, v]) => /^\w{3,8}$/.test(id) && Array.isArray(v) && v.length === 2 && num(v[0], 0, 9) && num(v[1], 0, 1e14))) return null;
  if (!k.every(([id, v]) => /^\w{2,20}$/.test(id) && Array.isArray(v) && v.length === 2 && v.every((x) => num(x, 0, 1e5)))) return null;
  return { rating: Math.round(t.rating), n: Math.round(t.n), feitos: Object.fromEntries(f), trilhas: Object.fromEntries(k) };
}
const PREF = { tom: 'string', volume: 'number', timbre: 'string', legais: 'boolean', coords: 'boolean', gira: 'boolean', plano: 'boolean', barra: 'boolean', numero: 'boolean', ritmo: 'string', tempoTreino: 'number', trilha: 'string' };
const prefOk = (p) => Object.fromEntries(Object.entries(PREF).filter(([k, t]) => typeof p?.[k] === t && String(p[k]).length <= 20).map(([k]) => [k, p[k]]));

async function salvaApelido(id, apelido) {
  try { await banco()`insert into perfil (usuario, apelido) values (${id}, ${apelido}) on conflict (usuario) do update set apelido = excluded.apelido`; return true; }
  catch (e) { if (e.code === '23505') return false; throw e; }
}
async function conta(req, rota) {
  if (req.method === 'GET' && rota === 'conta') {
    const google = process.env.LOGIN_GOOGLE === '1', u = await usuario(req); if (!u) return json({ usuario: null, google });
    const [[p], [g]] = await Promise.all([banco()`select apelido from perfil where usuario = ${u.id}`, banco()`select treino, pref, versao from guardado where usuario = ${u.id}`]);
    // Conta nova: o apelido escolhido no cadastro vem no nome. Se já tiver dono, a tela pede outro.
    const apelido = p?.apelido ?? (apelidoOk(u.name) && await salvaApelido(u.id, u.name) ? u.name : null);
    return json({ usuario: { id: u.id, email: u.email }, apelido, guardado: g ?? null, google });
  }
  const u = await usuario(req); if (!u) return erro(401, 'SEM_LOGIN');
  if (req.method === 'POST' && rota === 'conta/apelido') {
    const d = await corpo(req, 1000); if (!apelidoOk(d?.apelido)) return erro(400, 'APELIDO_INVALIDO');
    return await salvaApelido(u.id, d.apelido) ? json({ apelido: d.apelido }) : erro(409, 'APELIDO_EM_USO');
  }
  if (req.method === 'PUT' && rota === 'conta') {
    const d = await corpo(req, 600000), t = treinoOk(d?.treino); if (!t || !num(d.versao, 0, 1e9)) return erro(400, 'PEDIDO_INVALIDO');
    const T = JSON.stringify(t), P = JSON.stringify(prefOk(d.pref));
    // A versão evita que um aparelho apague o que outro acabou de guardar: quem chega atrasado recebe a versão atual e junta.
    const [r] = d.versao === 0
      ? await banco()`insert into guardado (usuario, treino, pref) values (${u.id}, ${T}::jsonb, ${P}::jsonb) on conflict do nothing returning versao`
      : await banco()`update guardado set treino = ${T}::jsonb, pref = ${P}::jsonb, versao = versao + 1, atualizado = now() where usuario = ${u.id} and versao = ${d.versao} returning versao`;
    if (r) return json({ versao: r.versao });
    const [g] = await banco()`select treino, pref, versao from guardado where usuario = ${u.id}`; return json({ codigo: 'CONFLITO', guardado: g ?? null }, 409);
  }
  if (req.method === 'DELETE' && rota === 'conta') {
    // Nas partidas guardadas, o apelido sai; o adversário ainda vê os lances.
    await banco()`update partida set w_nome = case when w_usuario = ${u.id} then 'Conta excluída' else w_nome end, b_nome = case when b_usuario = ${u.id} then 'Conta excluída' else b_nome end where w_usuario = ${u.id} or b_usuario = ${u.id}`;
    await banco()`delete from neon_auth."user" where id = ${u.id}`; // o restante sai junto, em cascata
    return json({ ok: true }, 200, { 'Set-Cookie': `${PREFIXO}session_token=; Path=/; Max-Age=0; HttpOnly; Secure; SameSite=Lax` });
  }
  return erro(404, 'NAO_EXISTE');
}
export async function atende(req) {
  try {
    if (!process.env.DATABASE_URL || !process.env.NEON_AUTH_BASE_URL) return erro(503, 'SEM_CONTAS');
    const url = new URL(req.url), rota = url.pathname.replace(/^\/api\//, '').replace(/\/$/, '');
    if (req.method !== 'GET' && !mesmaOrigem(req)) return erro(403, 'ORIGEM');
    if (/^partida(\/|$)/.test(rota)) return await partida(req, url, rota, { banco, corpo, json, erro, passou, usuario, apelidoOk, ip: ipDe });
    return await (rota.startsWith('auth/') ? login(req, url, rota.slice(5)) : conta(req, rota));
  } catch (e) { console.error('api', e?.message); return erro(500, 'FALHA'); }
}
