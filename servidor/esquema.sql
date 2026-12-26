-- Tabelas do jogo. Os usuários e as sessões ficam no esquema neon_auth, mantido pelo Neon.
create table if not exists perfil (
  usuario uuid primary key references neon_auth."user"(id) on delete cascade,
  apelido text not null check (char_length(apelido) between 3 and 20),
  criado timestamptz not null default now());
create unique index if not exists perfil_apelido on perfil (lower(apelido));
create table if not exists guardado (
  usuario uuid primary key references neon_auth."user"(id) on delete cascade,
  treino jsonb not null, pref jsonb not null, versao integer not null default 1,
  atualizado timestamptz not null default now());
-- janela: segundo em que a contagem vence.
create table if not exists limite (
  chave text not null, janela bigint not null, n integer not null default 1, primary key (chave, janela));

-- Partidas por convite. chave: resumo do segredo que fica no aparelho de cada jogador. tw e tb: ms de cada lado no último lance.
-- desde: quando o relógio de quem está na vez começou a correr. versao: muda a cada novidade.
create table if not exists partida (
  id text primary key, estado text not null default 'espera' check (estado in ('espera', 'jogo', 'fim', 'cancelada')),
  ritmo text not null, barra boolean not null default false,
  w_chave text, b_chave text, w_nome text, b_nome text,
  w_usuario uuid references neon_auth."user"(id) on delete set null, b_usuario uuid references neon_auth."user"(id) on delete set null,
  w_visto timestamptz, b_visto timestamptz, w_pediu integer, b_pediu integer,
  lances text not null default '', tw integer not null, tb integer not null, desde timestamptz,
  vencedor text, motivo text, empate text, revanche text, proxima text,
  versao integer not null default 1, criado timestamptz not null default now(), atualizado timestamptz not null default now());
create index if not exists partida_criado on partida (criado);

-- Rating. vale: a partida conta pontos. w_rating e w_jogos: como o jogador estava ao começar. w_delta: pontos ganhos ou perdidos. w_saidas: vezes em que saiu da tela.
alter table perfil add column if not exists rating integer not null default 1200, add column if not exists jogos integer not null default 0,
  add column if not exists vitorias integer not null default 0, add column if not exists empates integer not null default 0;
alter table partida add column if not exists vale boolean not null default false, add column if not exists w_rating integer, add column if not exists b_rating integer,
  add column if not exists w_jogos integer, add column if not exists b_jogos integer, add column if not exists w_delta integer, add column if not exists b_delta integer,
  add column if not exists w_saidas integer not null default 0, add column if not exists b_saidas integer not null default 0;
create index if not exists partida_w on partida (w_usuario, criado) where vale;
create index if not exists partida_b on partida (b_usuario, criado) where vale;
-- Quem está procurando adversário. visto: última vez em que o aparelho perguntou.
create table if not exists fila (
  usuario uuid primary key references neon_auth."user"(id) on delete cascade,
  chave text not null, ritmo text not null, rating integer not null, desde timestamptz not null default now(), visto timestamptz not null default now());
