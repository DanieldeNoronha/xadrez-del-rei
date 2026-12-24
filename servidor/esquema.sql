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
