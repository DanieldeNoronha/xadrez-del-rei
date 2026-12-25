// Guarda o jogo no aparelho para funcionar sem internet. O build troca a lista abaixo por { caminho: impressão digital } de cada arquivo.
const ARQUIVOS = __ARQUIVOS__;
const CAIXA = 'xadrez-del-rei';
// A impressão digital faz parte da chave: versões diferentes convivem e só o que mudou é baixado de novo.
const chave = (f) => `${f}?v=${encodeURIComponent(ARQUIVOS[f])}`;

async function baixa(f) {
  const integrity = 'sha256-' + ARQUIVOS[f]; // recusa um arquivo de outra versão, por exemplo no meio de uma publicação
  let r; try { r = await fetch(f, { integrity }); } catch { r = await fetch(f, { integrity, cache: 'reload' }); }
  if (!r.ok) throw new Error(`${f}: ${r.status}`);
  return r;
}
async function guarda() {
  const c = await caches.open(CAIXA), fila = Object.keys(ARQUIVOS);
  const um = async () => { for (let f; (f = fila.shift());) if (!(await c.match(chave(f)))) await c.put(chave(f), await baixa(f)); };
  await Promise.all([um(), um(), um(), um()]);
}
async function limpa() {
  const c = await caches.open(CAIXA), vale = new Set(Object.keys(ARQUIVOS).map((f) => new URL(chave(f), location.origin).href));
  for (const q of await c.keys()) if (!vale.has(q.url)) await c.delete(q);
}
self.addEventListener('install', (e) => e.waitUntil(guarda()));
self.addEventListener('activate', (e) => e.waitUntil(limpa().then(() => self.clients.claim())));
self.addEventListener('message', (e) => { if (e.data === 'troca') self.skipWaiting(); });
self.addEventListener('fetch', (e) => {
  const u = new URL(e.request.url);
  if (e.request.method !== 'GET' || u.origin !== location.origin || u.pathname.startsWith('/api/')) return; // contas: sempre pela rede
  const f = u.pathname === '/index.html' ? '/' : u.pathname; if (!Object.hasOwn(ARQUIVOS, f)) return;
  e.respondWith(caches.open(CAIXA).then((c) => c.match(chave(f))).then((r) => r || fetch(e.request)));
});
