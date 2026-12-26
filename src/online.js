// Conversa com o servidor na partida pela internet: pede novidades, envia lances e tenta de novo quando a internet cai.
const FRASE = {
  APELIDO_INVALIDO: 'Use de 3 a 20 letras ou números no apelido, sem espaços.', APELIDO_EM_USO: 'Este apelido já é de um jogador com conta. Se for seu, entre na conta; se não, escolha outro.', MESMO_APELIDO: 'O seu adversário já usa este apelido. Escolha outro.',
  SEM_PARTIDA: 'Este convite não existe mais.', CANCELADA: 'Este convite foi cancelado ou venceu. Peça outro ao seu amigo.', CHEIA: 'Esta partida já tem dois jogadores.', MUITAS_TENTATIVAS: 'Muitas tentativas. Espere um pouco e tente de novo.', SEM_LOGIN: 'Entre na sua conta para jogar valendo rating.', SEM_APELIDO: 'Escolha um apelido na sua conta antes de procurar adversário.', OUTRO_APARELHO: 'A busca continuou em outro aparelho, com a mesma conta.',
  LIMITE_DUPLA: 'Vocês já fizeram cinco partidas com rating em 24 horas. Procure outro adversário ou mande um convite, que não vale pontos.', SEM_REVANCHE: 'O seu adversário não tem mais conta.', JOGANDO: 'Um de vocês já está em outra partida.', JA_PROPOS: 'Você já propôs empate. Jogue um lance antes de propor de novo.',
};
const espera = (ms) => new Promise((ok) => setTimeout(ok, ms));
export async function pede(rota, { metodo = 'GET', dados, chave } = {}) {
  let r; try { r = await fetch('/api/partida' + rota, { method: metodo, headers: { ...(dados && { 'Content-Type': 'application/json' }), ...(chave && { 'X-Chave': chave }) }, body: dados && JSON.stringify(dados), signal: AbortSignal.timeout(20000) }); }
  catch { return { ok: false, rede: true, d: {}, frase: 'Sem conexão. Confira a internet e tente de novo.' }; }
  const d = await r.json().catch(() => null) ?? {};
  return { ok: r.ok, rede: r.status >= 500, status: r.status, codigo: d.codigo, d, frase: FRASE[d.codigo] || 'Não foi possível agora. Tente de novo em instantes.' };
}
/** Acompanha uma partida. recebe(estado): novidade; rede(boa): a conexão caiu ou voltou; sumiu(codigo): a partida não existe mais ou passou para outro aparelho. */
export function acompanha({ id, chave, recebe, rede, sumiu }) {
  let viva = true, v = 0, boa = true, falhas = 0, desde = Date.now(), estado = '', acorda = null;
  const conexao = (b) => { if (b !== boa) { boa = b; rede(b); } };
  function novo(s) { if (!viva || s.versao < v) return; if (s.estado !== estado) { estado = s.estado; desde = Date.now(); } v = s.versao; recebe(s); }
  const volta = () => { if (!document.hidden) { desde = Date.now(); acorda?.(); } };
  for (const e of ['visibilitychange', 'online', 'pointerdown']) (e === 'visibilitychange' ? document : window).addEventListener(e, volta);
  (async () => {
    while (viva) {
      // Convite sem resposta ou partida encerrada: depois de um tempo, só volta a perguntar quando a pessoa mexer no jogo.
      if (estado && estado !== 'jogo' && Date.now() - desde > 15 * 60000) { await new Promise((ok) => { acorda = ok; }); acorda = null; continue; }
      const r = await pede(`/${id}?v=${boa ? v : 0}`, { chave }); if (!viva) return;
      if (r.ok && r.d.versao) { falhas = 0; conexao(true); novo(r.d); if (r.d.estado === 'cancelada' || r.d.proxima) return; }
      else if (!r.rede && r.status !== 429) return sumiu(r.codigo);
      else { if (++falhas > 1) conexao(false); await Promise.race([espera(Math.min(6000, 500 * 2 ** falhas)), new Promise((ok) => { acorda = ok; })]); acorda = null; }
    }
  })();
  return {
    /** Lances são reenviados até chegar; o servidor ignora repetições. */
    async envia(acao, dados = {}) {
      for (let i = 0; ; i++) {
        const r = await pede(`/${id}/${acao}`, { metodo: 'POST', dados, chave }); if (!viva) return r;
        if (r.ok) { conexao(true); novo(r.d); return r; }
        if (acao !== 'lance' || !(r.rede || r.status === 429)) return r;
        conexao(false); await espera(Math.min(5000, 600 * 2 ** i));
      }
    },
    relê() { v = 0; }, para() { viva = false; acorda?.(); for (const e of ['visibilitychange', 'online', 'pointerdown']) (e === 'visibilitychange' ? document : window).removeEventListener(e, volta); },
  };
}
