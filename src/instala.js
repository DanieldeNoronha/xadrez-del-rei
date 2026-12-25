// Instalar o jogo pelo navegador, funcionar sem internet e trocar de versão sozinho.
const $ = (id) => document.getElementById(id);
const ios = /iPhone|iPad|iPod/.test(navigator.userAgent) || (/Macintosh/.test(navigator.userAgent) && navigator.maxTouchPoints > 1);
const janela = matchMedia('(display-mode: standalone)');
const instalado = () => janela.matches || navigator.standalone === true;
const botoes = [$('ab-instala'), $('b-instala')]; // na abertura e em Opções
let convite = null; // o navegador entrega este convite quando o jogo pode ser instalado
const mostra = () => { const pode = !instalado() && (!!convite || ios); for (const b of botoes) b.hidden = !pode; };

addEventListener('beforeinstallprompt', (e) => { e.preventDefault(); convite = e; mostra(); });
addEventListener('appinstalled', () => { convite = null; mostra(); });
janela.addEventListener('change', mostra);
for (const b of botoes) b.onclick = async () => {
  if (!convite) return $('d-instala').showModal();
  const c = convite; convite = null; c.prompt(); await c.userChoice; mostra(); // o convite só vale uma vez; se a pessoa recusar, o navegador manda outro
};
$('i-fecha').onclick = () => $('d-instala').close();
mostra();

// No Jogar.bat (localhost) o jogo já está no computador, então nada disso é ligado.
if (import.meta.env.PROD && 'serviceWorker' in navigator && location.hostname !== 'localhost') liga();
async function liga() {
  const S = navigator.serviceWorker, naAbertura = () => { const a = $('abertura'); return !!a && !a.classList.contains('sai') && !document.querySelector('dialog[open]'); };
  let pedi = false;
  // Versão nova pronta: troca na hora se a pessoa ainda está na abertura. No meio de uma partida, espera a próxima vez que o jogo abrir.
  const troca = (r) => { if (r.waiting && S.controller && naAbertura()) { pedi = true; r.waiting.postMessage('troca'); } };
  S.addEventListener('controllerchange', () => { if (pedi && naAbertura()) location.reload(); });
  try {
    const r = await S.register('/semrede.js', { updateViaCache: 'none' }); troca(r);
    r.addEventListener('updatefound', () => { const n = r.installing; n?.addEventListener('statechange', () => { if (n.state === 'installed') troca(r); }); });
    let visto = Date.now(); // quem deixa o jogo aberto por dias também recebe as versões novas
    document.addEventListener('visibilitychange', () => { if (!document.hidden && Date.now() - visto > 36e5) { visto = Date.now(); r.update().catch(() => {}); } });
    if (instalado()) navigator.storage?.persist?.();
  } catch (e) { console.warn('Modo sem internet indisponível:', e.message); }
}
