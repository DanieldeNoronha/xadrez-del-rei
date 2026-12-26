// Busca de adversário para partidas que valem rating. Só para quem tem conta.
import { randomBytes } from 'node:crypto';
import { NOVATO } from './rating.js';

export const POR_DIA = 5; // partidas com rating entre os mesmos dois jogadores em 24 horas: evita combinar resultados
const ESPERA = 8000;

const perfil = async (sql, u) => (await sql`select rating, jogos, vitorias, empates from perfil where usuario = ${u}`)[0];
const abertas = (sql, u) => sql`select id from partida where vale and estado = 'jogo' and (w_usuario = ${u} or b_usuario = ${u}) order by criado desc`;
/** Quantas partidas com rating os dois já fizeram em 24 horas. */
export const entreEles = async (sql, a, b) => (await sql`select count(*)::int as n from partida where vale and estado <> 'cancelada' and criado > now() - interval '1 day'
  and ((w_usuario = ${a} and b_usuario = ${b}) or (w_usuario = ${b} and b_usuario = ${a}))`)[0].n;

/** Junta quem pede com o adversário de rating mais próximo. Tudo num comando só: ninguém entra em duas partidas.
 *  A diferença aceita cresce com a espera e, depois de um minuto, vale qualquer adversário. */
async function junta(sql, u, id) {
  const branco = !!(randomBytes(1)[0] & 1);
  await sql`with eu as (select * from fila where usuario = ${u} and visto > '-infinity' for update skip locked),
    ele as (select f.* from fila f, eu where f.usuario <> eu.usuario and f.ritmo = eu.ritmo and f.visto > now() - interval '11 seconds'
      and (abs(f.rating - eu.rating) <= 150 + 15 * extract(epoch from now() - least(f.desde, eu.desde)) or least(f.desde, eu.desde) < now() - interval '60 seconds')
      and not exists (select 1 from partida p where p.vale and p.estado = 'jogo' and (p.w_usuario in (f.usuario, eu.usuario) or p.b_usuario in (f.usuario, eu.usuario)))
      and (select count(*) from partida p where p.vale and p.estado <> 'cancelada' and p.criado > now() - interval '1 day'
        and ((p.w_usuario = f.usuario and p.b_usuario = eu.usuario) or (p.w_usuario = eu.usuario and p.b_usuario = f.usuario))) < ${POR_DIA}
      order by abs(f.rating - eu.rating), f.desde limit 1 for update of f skip locked),
    dois as (select eu.usuario, eu.chave, eu.ritmo, ${branco}::boolean as branco from eu, ele union all select ele.usuario, ele.chave, ele.ritmo, not ${branco}::boolean from ele),
    tira as (delete from fila where usuario in (select usuario from dois))
    insert into partida (id, estado, ritmo, vale, w_chave, b_chave, w_nome, b_nome, w_usuario, b_usuario, w_rating, b_rating, w_jogos, b_jogos, tw, tb)
    select ${id}, 'jogo', w.ritmo, true, w.chave, b.chave, pw.apelido, pb.apelido, w.usuario, b.usuario, pw.rating, pb.rating, pw.jogos, pb.jogos, t.ms, t.ms
    from dois w join dois b on w.branco and not b.branco join perfil pw on pw.usuario = w.usuario join perfil pb on pb.usuario = b.usuario,
      lateral (select split_part(w.ritmo, '+', 1)::int * 60000 as ms) t`;
}
/** a: { le, muda, mostra, resumo, novoId, RITMOS, Falha } de partida.js. */
export async function procura(req, acao, x, sql, a) {
  const u = await x.usuario(req); if (!u) throw new a.Falha(401, 'SEM_LOGIN');
  if (req.method === 'GET' && !acao) { for (const { id } of await abertas(sql, u.id)) await a.le(sql, id); const p = await perfil(sql, u.id); return x.json(p ? { ...p, provisorio: p.jogos < NOVATO } : {}); }
  if (req.method !== 'POST' || (acao && acao !== 'sai')) return x.erro(404, 'NAO_EXISTE');
  const d = await x.corpo(req, 1000);
  if (acao === 'sai') {
    // O cancelamento pode chegar antes da própria busca: a marca '-infinity' faz essa busca não entrar mais na fila.
    if (typeof d?.chave !== 'string' || !/^[\w-]{24,64}$/.test(d.chave)) return x.erro(400, 'PEDIDO_INVALIDO');
    await sql`insert into fila (usuario, chave, ritmo, rating, visto) values (${u.id}, ${a.resumo(d.chave)}, '', 0, '-infinity') on conflict (usuario) do update set visto = '-infinity', chave = excluded.chave
      where fila.chave = excluded.chave or fila.visto < now() - interval '11 seconds'`;
    return x.json({ ok: true });
  }
  if (!d || !a.RITMOS.includes(d.ritmo) || typeof d.chave !== 'string' || !/^[\w-]{24,64}$/.test(d.chave)) return x.erro(400, 'PEDIDO_INVALIDO');
  if (!await x.passou(`procura ${u.id}`, [900, 3600])) return x.erro(429, 'MUITAS_TENTATIVAS');
  const h = a.resumo(d.chave), ate = Date.now() + ESPERA;
  /** Partida em aberto desta conta. Se foi começada em outro aparelho, continua neste. */
  const aberta = async () => {
    for (const { id } of await abertas(sql, u.id)) {
      let p = await a.le(sql, id); if (p.estado !== 'jogo') continue; const cor = p.w_usuario === u.id ? 'w' : 'b';
      if (p[cor + '_chave'] !== h) p = await a.muda(sql, id, () => ({ [cor + '_chave']: h }));
      await sql`delete from fila where usuario = ${u.id}`; return x.json({ partida: a.mostra(p, cor) });
    }
    return null;
  };
  const ja = await aberta(); if (ja) return ja;
  const p = await perfil(sql, u.id); if (!p) return x.erro(409, 'SEM_APELIDO');
  // desde só recomeça se a pessoa mudou o tempo ou tinha parado de procurar.
  await sql`insert into fila (usuario, chave, ritmo, rating) values (${u.id}, ${h}, ${d.ritmo}, ${p.rating}) on conflict (usuario) do update set chave = excluded.chave, ritmo = excluded.ritmo, rating = excluded.rating,
    desde = case when fila.ritmo = excluded.ritmo and fila.visto > now() - interval '30 seconds' then fila.desde else now() end, visto = now()
    where fila.chave <> excluded.chave or fila.visto > '-infinity'`;
  for (;;) {
    await junta(sql, u.id, a.novoId());
    const [f] = await sql`update fila set visto = now() where usuario = ${u.id} and visto > '-infinity' returning chave`;
    if (!f) return await aberta() ?? x.json({ esperando: true, saiu: true });
    if (f.chave !== h) return x.erro(409, 'OUTRO_APARELHO');
    if (Date.now() > ate || req.signal?.aborted) return x.json({ esperando: true });
    await new Promise((ok) => setTimeout(ok, 900 + Math.random() * 500));
  }
}
