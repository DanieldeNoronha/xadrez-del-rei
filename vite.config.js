import { createHash } from 'node:crypto';
import { readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { defineConfig } from 'vite';
// As contas só existem no site. Para testá-las aqui, crie .env.contas com DATABASE_URL e NEON_AUTH_BASE_URL e rode com CONTAS=1.
const contas = {
  name: 'contas', async configureServer(s) { await liga(s); }, async configurePreviewServer(s) { await liga(s); },
};
async function liga(s) {
  let atende = null;
  if (process.env.CONTAS) {
    for (const l of readFileSync('.env.contas', 'utf8').split(/\r?\n/)) { const i = l.indexOf('='); if (i > 0) process.env[l.slice(0, i)] = l.slice(i + 1); }
    ({ atende } = await import('./servidor/nucleo.js'));
  }
  s.middlewares.use(async (q, r, segue) => {
    if (!q.url.startsWith('/api/')) return segue();
    if (!atende) { r.writeHead(503, { 'Content-Type': 'application/json' }); return r.end('{"codigo":"SEM_CONTAS"}'); }
    const b = []; for await (const x of q) b.push(x);
    const h = new Headers(); for (const [k, v] of Object.entries(q.headers)) h.set(k, String(v));
    const res = await atende(new Request(`http://${q.headers.host}${q.url}`, { method: q.method, headers: h, body: b.length ? Buffer.concat(b) : undefined }));
    r.statusCode = res.status; res.headers.forEach((v, k) => { if (k !== 'set-cookie') r.setHeader(k, v); });
    const c = res.headers.getSetCookie(); if (c.length) r.setHeader('Set-Cookie', c); r.end(Buffer.from(await res.arrayBuffer()));
  });
}
// Depois do build, escreve dist/semrede.js com a lista de arquivos que o aparelho guarda para jogar sem internet.
const semRede = {
  name: 'sem-rede', apply: 'build', closeBundle() {
    const lista = {};
    for (const d of readdirSync('dist', { recursive: true, withFileTypes: true })) {
      if (!d.isFile() || d.name === 'semrede.js') continue;
      const f = `${d.parentPath}/${d.name}`.replaceAll('\\', '/'), url = f.slice(f.indexOf('dist/') + 4);
      lista[url === '/index.html' ? '/' : url] = createHash('sha256').update(readFileSync(f)).digest('base64');
    }
    const ordem = Object.fromEntries(Object.entries(lista).sort(([a], [b]) => (a < b ? -1 : 1)));
    writeFileSync('dist/semrede.js', readFileSync('src/semrede.js', 'utf8').replace('__ARQUIVOS__', () => JSON.stringify(ordem)));
  },
};
export default defineConfig({ plugins: [contas, semRede] });
