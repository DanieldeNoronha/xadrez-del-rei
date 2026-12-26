// Partida pela internet: o servidor confere os lances, marca o tempo e decide o resultado.
import { createHash, randomBytes } from 'node:crypto';
import { Chess } from 'chess.js';
import { fimNoTabuleiro, fimPorTempo } from '../src/fim.js';
import { pontos } from './rating.js';
import { procura, entreEles, POR_DIA } from './procura.js';

const RITMOS = ['1+0', '3+2', '5+0', '10+0', '15+10', '30+0', '60+0'];
const FOLGA = 1500; // ms perdoados por lance: o tempo que a internet leva para entregar o lance do outro
const PRAZO = 45000; // na partida com rating, tempo para cada um fazer o primeiro lance
const ESPERA = 9000; // quanto um pedido de novidades fica aberto
const resumo = (x) => createHash('sha256').update(x).digest('base64url');
const outra = (c) => (c === 'w' ? 'b' : 'w');
const lista = (p) => (p.lances ? p.lances.split(' ') : []);
const lanceDe = (l) => ({ from: l.slice(0, 2), to: l.slice(2, 4), promotion: l[4] });
const tabuleiro = (p) => { const c = new Chess(); for (const l of lista(p)) c.move(lanceDe(l)); return c; };
const vez = (p) => (lista(p).length % 2 ? 'b' : 'w');
const acaba = (f) => ({ estado: 'fim', vencedor: f.v, motivo: f.motivo, desde: null, empate: null });
class Falha extends Error { constructor(status, codigo) { super(codigo); this.status = status; } }

/** `x`: { banco, corpo, json, erro, passou, usuario, apelidoOk, ip } do núcleo. */
export async function partida(req, url, rota, x) {
  try { return await atende(req, url, rota, x); } catch (e) { if (e instanceof Falha) return x.erro(e.status, e.message); throw e; }
}
async function atende(req, url, rota, x) {
  const { json, erro } = x, sql = x.banco(), [, id, acao] = rota.split('/');
  if (!id) return req.method === 'POST' ? cria(req, x, sql) : erro(404, 'NAO_EXISTE');
  if (id === 'procura') return procura(req, acao, x, sql, { le, muda, mostra, resumo, novoId, RITMOS, Falha });
  if (!/^[\w-]{12}$/.test(id)) return erro(404, 'SEM_PARTIDA');
  const chave = req.headers.get('x-chave') || '', eu = (p) => (!chave ? null : p.w_chave === resumo(chave) ? 'w' : p.b_chave === resumo(chave) ? 'b' : null);
  if (req.method === 'GET' && !acao) {
    let p = await le(sql, id); const cor = eu(p);
    if (!cor) return json(p.estado === 'espera' ? { convite: { nome: p.w_nome || p.b_nome, cor: p.w_chave ? 'b' : 'w', ritmo: p.ritmo, barra: p.barra } } : { codigo: p.estado === 'cancelada' ? 'CANCELADA' : 'CHEIA' }, p.estado === 'espera' ? 200 : 410);
    if (cor === 'w') await sql`update partida set w_visto = now() where id = ${id}`; else await sql`update partida set b_visto = now() where id = ${id}`;
    const v = Number(url.searchParams.get('v')) || 0, ate = Date.now() + ESPERA;
    while (p.versao <= v && Date.now() < ate && !req.signal?.aborted) { await new Promise((ok) => setTimeout(ok, p.estado === 'jogo' ? 450 : 1300)); p = await le(sql, id); }
    return json(mostra(p, cor));
  }
  if (req.method !== 'POST') return erro(404, 'NAO_EXISTE');
  const d = await x.corpo(req, 1000); if (!d) return erro(400, 'PEDIDO_INVALIDO');
  if (acao === 'entra') return entra(req, x, sql, id, d);
  if (!Object.hasOwn(ACOES, acao ?? '')) return erro(404, 'NAO_EXISTE');
  if (acao === 'revanche') await podeRevanche(sql, await le(sql, id));
  let cor; const p = await muda(sql, id, (q) => { cor = eu(q); if (!cor) throw new Falha(403, 'SEM_CHAVE'); return ACOES[acao](q, cor, d); });
  if (acao === 'revanche' && p.proxima) await criaRevanche(sql, p);
  return json(mostra(p, cor));
}
function mostra(p, eu) {
  const o = outra(eu);
  return { id: p.id, estado: p.estado, ritmo: p.ritmo, barra: p.barra, eu, nomes: { w: p.w_nome, b: p.b_nome }, lances: lista(p), tempos: [p.tw, p.tb], corre: p.desde ? p.corre : null,
    fim: p.estado === 'fim' ? { v: p.vencedor, motivo: p.motivo } : null, empate: p.empate, revanche: p.revanche, proxima: p.proxima, versao: p.versao, ausente: p[o + '_ausente'],
    vale: p.vale, ratings: p.vale ? { w: p.w_rating, b: p.b_rating } : null, deltas: p.vale && p.estado === 'fim' ? { w: p.w_delta, b: p.b_delta } : null,
    saidas: p.vale && p.estado === 'fim' ? { w: p.w_saidas, b: p.b_saidas } : null };
}
async function busca(sql, id) {
  const [p] = await sql`select *, (extract(epoch from now() - desde) * 1000)::float8 as corre, (extract(epoch from now() - criado) / 3600)::float8 as horas,
    (extract(epoch from now() - w_visto) * 1000)::float8 as w_ausente, (extract(epoch from now() - b_visto) * 1000)::float8 as b_ausente from partida where id = ${id}`;
  if (!p) throw new Falha(404, 'SEM_PARTIDA'); return p;
}
/** O que o passar do tempo já decidiu, mesmo que ninguém tenha avisado. */
function venceu(p) {
  if (p.estado === 'espera' && p.horas > 24) return { estado: 'cancelada' };
  if (p.estado !== 'jogo') return null;
  if (p.vale && lista(p).length < 2 && (p.desde ? p.corre : p.horas * 3600000) > PRAZO) return { estado: 'cancelada', desde: null };
  if (!p.desde) return p.horas > 48 ? { estado: 'cancelada' } : null;
  return p.corre > p['t' + vez(p)] + FOLGA ? { ...acaba(fimPorTempo(tabuleiro(p), vez(p))), ['t' + vez(p)]: 0 } : null;
}
const le = async (sql, id) => { const p = await busca(sql, id); return venceu(p) ? muda(sql, id, () => null) : p; };
/** Lê, decide e grava. Se alguém gravou no meio, lê e decide de novo. `faz` devolve as mudanças ou null. */
async function muda(sql, id, faz) {
  for (let i = 0; i < 8; i++) {
    const p = await busca(sql, id), v = venceu(p); let m = v;
    if (v) faz({ ...p }); else m = faz(p); // com o tempo esgotado, só confere a chave: o pedido chegou tarde
    if (!m) return p;
    const n = { ...p, ...m }, conta = p.vale && p.estado === 'jogo' && n.estado === 'fim', liga = m.desde === 'agora', desde = liga ? null : m.desde === null ? null : p.desde;
    if (conta) { const d = pontos({ w: p.w_rating, b: p.b_rating, wJogos: p.w_jogos, bJogos: p.b_jogos, vencedor: n.vencedor }); n.w_delta = d.w; n.b_delta = d.b; }
    // O resultado e os pontos entram no mesmo comando: ou valem os dois, ou nenhum.
    const [r] = await sql`with g as (update partida set w_delta = ${n.w_delta}, b_delta = ${n.b_delta}, w_saidas = ${n.w_saidas}, b_saidas = ${n.b_saidas}, estado = ${n.estado}, barra = ${n.barra}, w_chave = ${n.w_chave}, b_chave = ${n.b_chave}, w_nome = ${n.w_nome}, b_nome = ${n.b_nome}, w_usuario = ${n.w_usuario}, b_usuario = ${n.b_usuario},
      w_pediu = ${n.w_pediu}, b_pediu = ${n.b_pediu}, lances = ${n.lances}, tw = ${Math.round(n.tw)}, tb = ${Math.round(n.tb)}, desde = case when ${liga}::boolean then now() when ${desde === null}::boolean then null else desde end,
      vencedor = ${n.vencedor}, motivo = ${n.motivo}, empate = ${n.empate}, revanche = ${n.revanche}, proxima = ${n.proxima}, versao = versao + 1, atualizado = now() where id = ${id} and versao = ${p.versao} returning *),
      soma as (update perfil f set jogos = f.jogos + 1, rating = greatest(100, f.rating + case when f.usuario = g.w_usuario then g.w_delta else g.b_delta end),
        vitorias = f.vitorias + case when (g.vencedor = 'w' and f.usuario = g.w_usuario) or (g.vencedor = 'b' and f.usuario = g.b_usuario) then 1 else 0 end, empates = f.empates + case when g.vencedor is null then 1 else 0 end
        from g where ${conta}::boolean and f.usuario in (g.w_usuario, g.b_usuario))
      select versao from g`;
    if (r) return busca(sql, id);
  }
  throw new Falha(409, 'OCUPADO');
}
const novoId = () => randomBytes(9).toString('base64url');
/** Quem tem conta joga com o apelido dela; convidado escolhe um que não seja de ninguém. */
async function quem(req, x, sql, d) {
  const u = await x.usuario(req).catch(() => null); if (u) { const [p] = await sql`select apelido from perfil where usuario = ${u.id}`; if (p) return { nome: p.apelido, usuario: u.id }; }
  if (!x.apelidoOk(d.apelido)) throw new Falha(400, 'APELIDO_INVALIDO');
  const [dono] = await sql`select 1 from perfil where lower(apelido) = lower(${d.apelido})`; if (dono) throw new Falha(409, 'APELIDO_EM_USO');
  return { nome: d.apelido, usuario: null };
}
async function cria(req, x, sql) {
  const d = await x.corpo(req, 1000); if (!d || !RITMOS.includes(d.ritmo) || !['w', 'b', 's'].includes(d.lado)) return x.erro(400, 'PEDIDO_INVALIDO');
  if (!await x.passou(`convite ${x.ip(req)}`, [40, 3600])) return x.erro(429, 'MUITAS_TENTATIVAS');
  const q = await quem(req, x, sql, d), cor = d.lado === 's' ? (randomBytes(1)[0] & 1 ? 'w' : 'b') : d.lado, w = cor === 'w', id = novoId(), chave = randomBytes(18).toString('base64url'), h = resumo(chave), t = d.ritmo.split('+')[0] * 60000;
  await sql`insert into partida (id, ritmo, barra, w_chave, b_chave, w_nome, b_nome, w_usuario, b_usuario, tw, tb)
    values (${id}, ${d.ritmo}, ${d.barra === true}, ${w ? h : null}, ${w ? null : h}, ${w ? q.nome : null}, ${w ? null : q.nome}, ${w ? q.usuario : null}, ${w ? null : q.usuario}, ${t}, ${t})`;
  if (Math.random() < 0.05) await sql`delete from partida where criado < now() - interval '30 days' or (estado in ('espera', 'cancelada') and criado < now() - interval '3 days')`;
  return x.json({ chave, partida: mostra(await busca(sql, id), cor) });
}
async function entra(req, x, sql, id, d) {
  if (!await x.passou(`entra ${x.ip(req)}`, [60, 600])) return x.erro(429, 'MUITAS_TENTATIVAS');
  const q = await quem(req, x, sql, d), chave = randomBytes(18).toString('base64url'); let cor;
  const p = await muda(sql, id, (p) => {
    if (p.estado !== 'espera') throw new Falha(410, p.estado === 'cancelada' ? 'CANCELADA' : 'CHEIA');
    cor = p.w_chave ? 'b' : 'w'; if ((p.w_nome || p.b_nome).toLowerCase() === q.nome.toLowerCase()) throw new Falha(409, 'MESMO_APELIDO');
    return { estado: 'jogo', barra: p.barra && d.barra === true, [cor + '_chave']: resumo(chave), [cor + '_nome']: q.nome, [cor + '_usuario']: q.usuario };
  });
  if (!cor || p[cor + '_chave'] !== resumo(chave)) return x.erro(410, 'CANCELADA'); // o convite venceu neste instante
  return x.json({ chave, partida: mostra(p, cor) });
}
const ACOES = {
  /** d: { n: quantos lances já havia, lance, ms: tempo pensado segundo o aparelho } */
  lance(p, cor, d) {
    const l = lista(p); if (l[d.n] === d.lance && d.n === l.length - 1) return null; // repetido por causa da conexão
    if (p.estado !== 'jogo') return null;
    if (d.n !== l.length || vez(p) !== cor || !/^[a-h][1-8][a-h][1-8][qrbn]?$/.test(d.lance)) throw new Falha(409, 'FORA_DE_VEZ');
    const c = tabuleiro(p); try { c.move(lanceDe(d.lance)); } catch { throw new Falha(400, 'LANCE_INVALIDO'); }
    const m = { lances: [...l, d.lance].join(' '), desde: 'agora', empate: p.empate === cor ? p.empate : null }, t = 't' + cor;
    if (p.desde) {
      const ms = typeof d.ms === 'number' && d.ms >= 0 ? d.ms : Infinity, gasto = Math.max(0, Math.min(p.corre, Math.max(ms, p.corre - FOLGA)));
      if (gasto >= p[t]) { const a = tabuleiro(p); return { ...acaba(fimPorTempo(a, cor)), [t]: 0 }; }
      m[t] = p[t] - gasto + p.ritmo.split('+')[1] * 1000;
    }
    const f = fimNoTabuleiro(c); return f ? { ...m, ...acaba(f) } : m;
  },
  desiste(p, cor) {
    if (p.estado === 'espera' || (p.estado === 'jogo' && lista(p).length < 2)) return { estado: 'cancelada', desde: null };
    return p.estado === 'jogo' ? acaba({ v: outra(cor), motivo: 'desistiu' }) : null;
  },
  /** Propõe empate ou aceita o que o outro propôs. Uma proposta por lance. */
  empate(p, cor) {
    const n = lista(p).length; if (p.estado !== 'jogo' || n < 2 || p.empate === cor) return null;
    if (p.empate) return acaba({ v: null, motivo: 'acordo' });
    const u = p[cor + '_pediu']; if (u !== null && n - u < 2) throw new Falha(409, 'JA_PROPOS'); return { empate: cor, [cor + '_pediu']: n };
  },
  /** O jogador saiu da tela durante a partida. */
  saiu: (p, cor) => (p.vale && p.estado === 'jogo' && lista(p).length > 0 && p[cor + '_saidas'] < 999 ? { [cor + '_saidas']: p[cor + '_saidas'] + 1 } : null),
  recusa: (p, cor) => (p.estado === 'jogo' && p.empate === outra(cor) ? { empate: null } : null),
  revanche(p, cor) {
    if (p.estado !== 'fim' || p.proxima || p.revanche === cor) return null;
    return p.revanche ? { proxima: novoId() } : { revanche: cor };
  },
};
/** Com rating, a revanche exige as duas contas livres e respeita o limite diário entre os mesmos jogadores. */
async function podeRevanche(sql, p) {
  if (!p.vale || p.estado !== 'fim' || p.proxima) return; const a = p.w_usuario, b = p.b_usuario;
  if (!a || !b) throw new Falha(409, 'SEM_REVANCHE');
  if (await entreEles(sql, a, b) >= POR_DIA) throw new Falha(409, 'LIMITE_DUPLA');
  const [o] = await sql`select 1 from partida where vale and estado = 'jogo' and (w_usuario in (${a}, ${b}) or b_usuario in (${a}, ${b})) limit 1`; if (o) throw new Falha(409, 'JOGANDO');
}
/** Mesmos jogadores e chaves, com as cores trocadas. */
async function criaRevanche(sql, p) {
  const t = p.ritmo.split('+')[0] * 60000;
  await sql`insert into partida (id, estado, ritmo, barra, vale, w_chave, b_chave, w_nome, b_nome, w_usuario, b_usuario, tw, tb, w_rating, b_rating, w_jogos, b_jogos)
    select ${p.proxima}, 'jogo', ${p.ritmo}, ${p.barra}, ${p.vale}, ${p.b_chave}, ${p.w_chave}, ${p.b_nome}, ${p.w_nome}, ${p.b_usuario}, ${p.w_usuario}, ${t}, ${t}, w.rating, b.rating, w.jogos, b.jogos
    from (select 1) z left join perfil w on w.usuario = ${p.b_usuario} left join perfil b on b.usuario = ${p.w_usuario} on conflict do nothing`;
  if (p.vale) await sql`delete from fila where usuario in (${p.w_usuario}, ${p.b_usuario})`;
}
