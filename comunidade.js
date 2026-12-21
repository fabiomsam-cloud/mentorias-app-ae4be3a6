// A aba Comunidade (VamosJuntos) no app do aluno. O post é o estudo feito: o cartão do dia sai do plano, quando a missão é cumprida.
// O aluno acende, comenta e pode pôr uma nota no próprio cartão de hoje. Dúvida de matéria é com a Anne, não aqui.
const miniFaixa = cor => `<i class="faixa mini" style="--cor:${CORES[cor] || CORES.branca}"></i>`;
const COM_METRICA = { questoes: 'Questões resolvidas juntos', assuntos: 'Assuntos concluídos juntos', missoes: 'Missões cumpridas juntos' };
const comDia = p => { if (p.hoje) return 'de hoje'; const d = new Date(p.dia + 'T12:00:00'), h = new Date(); h.setHours(12, 0, 0, 0); const n = Math.round((h - d) / 864e5); return n === 1 ? 'de ontem' : 'do dia ' + d.toLocaleDateString('pt-BR', { day: '2-digit', month: '2-digit' }); };
const comE = l => l.length <= 1 ? (l[0] || '') : l.slice(0, -1).join(', ') + ' e ' + l[l.length - 1];
function comTitulo(p) {
  const d = p.dados || {};
  if (p.tipo === 'faixa') return ['Conquistou a faixa ' + d.faixa, d.motivo === 'simuladão da turma' ? 'Meta batida no simuladão da turma.' : 'Exame de faixa aprovado.'];
  if (p.tipo === 'grau') return ['Ganhou o ' + d.grau + 'º grau', d.grau === 1 ? 'Uma semana de plano cumprido.' : d.grau + ' semanas de plano cumprido.'];
  return ['Cumpriu o plano ' + comDia(p), [hm(d.min || 0), comE(d.disciplinas || [])].filter(Boolean).join(' · ')];
}
const comQuando = iso => { const d = new Date(iso); return d.toLocaleDateString('pt-BR', { weekday: 'long' }).replace(/^./, c => c.toUpperCase()).replace('-feira', '') + ', ' + d.toLocaleDateString('pt-BR', { day: 'numeric', month: 'numeric' }) + ', ' + d.toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' }).replace(':00', 'h').replace(':', 'h'); };

function comRegras(d) {
  const C = S.com;
  return `<div class="topo"><div><div class="rotulo">Comunidade</div><h1>VamosJuntos</h1></div></div>
    <div class="cartao com-regras"><h2>Antes de entrar, as regras da casa</h2>
      <ol>${d.regras.map(r => `<li>${esc(r)}</li>`).join('')}</ol>
      <small>${esc(d.visivel)}</small>
      <label class="com-aceite"><input type="checkbox" id="com-aceite" ${C.aceite ? 'checked' : ''}><span>Li e aceito as regras da comunidade.</span></label>
      <button class="botao" data-ac="com-entrar" ${C.ocupado ? 'disabled' : ''}>Entrar na comunidade</button></div>`;
}
function comPost(p) {
  const C = S.com, [t, det] = comTitulo(p), editando = C.nota && p.meu && p.hoje && p.tipo === 'missao';
  return `<div class="post">
    <div class="quem">${miniFaixa(p.faixa)}${esc(p.meu ? 'Você' : p.nome)} <small>· faixa ${esc(p.faixa)}${C.varias ? ' · ' + esc(p.mentoria) : ''}</small></div>
    <div><b>${esc(t)}</b>${det ? `<br><small>${esc(det)}</small>` : ''}</div>
    ${editando ? `<form id="f-com-nota" class="com-cx"><input id="com-nota" type="text" maxlength="280" autocomplete="off" placeholder="Como foi o estudo de hoje?" aria-label="Nota do seu cartão de hoje" value="${esc(C.nota.texto)}"><button type="submit">Salvar</button></form>`
      : p.nota ? `<p class="com-nota">${esc(p.nota)}</p>` : ''}
    <div class="com-acoes"><button class="acender ${p.aceso ? 's' : ''}" data-ac="com-acender" data-v="${p.id}">${p.aceso ? 'Aceso' : 'Acender'} · <span class="num">${p.acesos}</span></button>
      <button class="acender" data-ac="com-coment" data-v="${p.id}">${p.comentarios === 1 ? '1 comentário' : p.comentarios ? p.comentarios + ' comentários' : 'Comentar'}</button>
      ${p.meu && p.hoje && p.tipo === 'missao' && !editando && !C.d.silenciado ? `<button class="elo" data-ac="com-nota-abre">${p.nota ? 'Editar a nota' : 'Escrever uma nota'}</button>` : ''}
      ${p.meu ? '' : `<button class="elo" data-ac="com-denuncia" data-v="p,${p.id}">denunciar</button>`}</div>
  </div>`;
}
function telaComunidade() {
  const C = S.com, d = C && C.d;
  const topo = `<div class="topo"><div><div class="rotulo">Comunidade</div><h1>VamosJuntos</h1></div></div>`;
  if (!C || (!d && !C.erro)) return topo + '<p class="espera">Carregando…</p>';
  if (C.erro) return topo + `<div class="cartao"><h2>Não deu para abrir a comunidade</h2><p>${esc(C.erro)}</p><button class="botao" data-ac="aba" data-v="comunidade">Tentar de novo</button></div>`;
  if (!d.membro) return comRegras(d);
  if (d.bloqueado) return topo + '<div class="cartao"><h2>Seu acesso à comunidade está bloqueado</h2><p>A equipe bloqueou o seu acesso à comunidade. A sua mentoria continua normalmente. Se quiser falar sobre isso, peça suporte à Anne.</p></div>';
  const ds = d.desafio, en = d.encontro, pct = ds ? Math.min(100, Math.round(ds.feito / ds.meta * 100)) : 0;
  return `${topo}
  <div class="col-b">
    ${ds ? `<div class="cartao luz"><div class="linha"><h2>Desafio da turma</h2><small>termina domingo</small></div>
      <div class="falta"><div class="linha"><span>${COM_METRICA[ds.metrica]}</span><b class="num">${ds.feito.toLocaleString('pt-BR')} de ${ds.meta.toLocaleString('pt-BR')}</b></div><div class="trilho ${ds.feito >= ds.meta ? 'verde' : ''}"><b style="width:${pct}%"></b></div></div>
      ${ds.feito >= ds.meta ? '<small>Meta batida. A turma fechou o desafio desta semana.</small>' : ''}</div>` : ''}
    ${en ? `<div class="cartao"><div class="linha"><h2>${esc(en.titulo)}</h2><span class="chip">${esc(comQuando(en.quando))}</span></div>
      <small>${en.com_quem ? esc(en.com_quem) + '. ' : ''}As faixas novas do mês são anunciadas no encontro.</small>
      ${en.link ? `<a class="botao sec" href="${esc(en.link)}" target="_blank" rel="noopener">Entrar no encontro</a>` : ''}</div>` : ''}
    <div class="cartao"><small>Aqui a gente mostra o estudo feito. O seu cartão aparece quando você cumpre a missão do dia. Dúvida de matéria é com a Anne.</small></div>
  </div>
  <div class="col-a"><div class="cartao">${d.silenciado ? '<p class="com-aviso">A equipe pausou as suas publicações por alguns dias. Você continua vendo o feed e pode acender.</p>' : ''}
    <div>${d.posts.length ? d.posts.map(comPost).join('') : '<p class="suave">Ainda não há cartões. O primeiro aparece quando alguém cumprir a missão do dia.</p>'}</div></div></div>`;
}
function folhaComentarios() {
  const K = S.com.coment, p = S.com.d.posts.find(x => x.id === K.post);
  if (!p) return '';
  const [t] = comTitulo(p);
  return `<div class="veu" data-ac="com-coment-fecha"><div class="folha com-f" data-ac="segura" role="dialog" aria-label="Comentários">
    <header><div><h2>Comentários</h2><small>${esc(p.meu ? 'Você' : p.nome)} · ${esc(t)}</small></div><button class="elo" data-ac="com-coment-fecha">Fechar</button></header>
    <div class="conv" id="com-conv">${K.erro ? `<p class="com-aviso">${esc(K.erro)}</p>` : !K.lista ? '<p class="espera">Carregando…</p>'
      : K.lista.length ? K.lista.map(c => `<div class="com-c"><b>${esc(c.meu ? 'Você' : c.nome)}</b><p>${esc(c.texto)}</p><button class="elo" data-ac="${c.meu ? 'com-coment-apaga' : 'com-denuncia'}" data-v="${c.meu ? c.id : 'c,' + c.id}">${c.meu ? 'apagar' : 'denunciar'}</button></div>`).join('')
      : '<p class="suave">Seja o primeiro a apoiar.</p>'}${K.aviso ? `<p class="com-aviso">${esc(K.aviso)}</p>` : ''}</div>
    ${S.com.d.silenciado ? '<div class="resta">A equipe pausou os seus comentários por alguns dias.</div>'
      : `<form class="com-cx" id="f-com-coment"><input id="com-in" type="text" maxlength="280" autocomplete="off" placeholder="Escreva um incentivo" aria-label="Escreva um comentário" value="${esc(K.rascunho || '')}" ${!K.lista || K.enviando ? 'disabled' : ''}><button type="submit" ${!K.lista || K.enviando ? 'disabled' : ''}>Enviar</button></form>`}
  </div></div>`;
}
const comHtml = () => (S.aba === 'comunidade' && S.com && S.com.coment && S.com.d && S.com.d.posts ? folhaComentarios() : '');
function comPos() {
  const C = S.com; if (!C) return;
  const c = document.getElementById('com-conv'); if (c && C.coment && C.coment.rola) { c.scrollTop = c.scrollHeight; C.coment.rola = false; }
  const i = document.getElementById(C.coment ? 'com-in' : 'com-nota'); if (i && !i.disabled && C.foco) { i.focus(); i.setSelectionRange(i.value.length, i.value.length); C.foco = false; }
}
const comFica = () => { S.manter = true; render(); };
async function comCarrega() {
  if (!S.com) S.com = { d: null, erro: '', aceite: false, ocupado: false, coment: null, nota: null, varias: false, foco: false };
  const C = S.com;
  try { C.d = await api('comunidade'); C.erro = ''; C.varias = !!(C.d.posts && new Set(C.d.posts.map(p => p.mentoria)).size > 1); } catch (e) { C.erro = e.message; }
  if (S.aba === 'comunidade') comFica();
}
const comPostDe = id => S.com.d.posts.find(p => p.id === id);

Object.assign(ACOES, {
  'com-entrar': async () => {
    const C = S.com, x = document.getElementById('com-aceite'); C.aceite = !!(x && x.checked);
    if (!C.aceite) { torrada('Marque que leu e aceita as regras para entrar.'); return; }
    C.ocupado = true; comFica();
    try { await api('comunidade-entrar', { aceito: true }); C.d = null; await comCarrega(); } catch (e) { torrada(e.message); }
    C.ocupado = false; comFica();
  },
  'com-acender': async v => {
    const p = comPostDe(v); if (!p || p.espera) return;
    p.espera = true; p.aceso = !p.aceso; p.acesos += p.aceso ? 1 : -1; comFica();
    try { const r = await api('comunidade-acender', { post_id: v }); p.aceso = r.aceso; p.acesos = r.acesos; } catch (e) { p.aceso = !p.aceso; p.acesos += p.aceso ? 1 : -1; torrada(e.message); }
    p.espera = false; comFica();
  },
  'com-coment': async v => {
    const K = S.com.coment = { post: v, lista: null, rascunho: '', enviando: false, erro: '', aviso: '', rola: true }; S.com.foco = modoDesk(); comFica();
    try { K.lista = (await api('comunidade-comentarios', { post_id: v })).comentarios; } catch (e) { K.erro = e.message; }
    if (S.com.coment === K) { K.rola = true; comFica(); }
  },
  'com-coment-fecha': () => { S.com.coment = null; comFica(); },
  'com-coment-apaga': async v => {
    const K = S.com.coment; if (!K) return;
    try { K.lista = (await api('comunidade-comentario-apagar', { comentario_id: v })).comentarios; const p = comPostDe(K.post); if (p) p.comentarios = K.lista.length; } catch (e) { torrada(e.message); }
    comFica();
  },
  'com-nota-abre': () => { const p = S.com.d.posts.find(x => x.meu && x.hoje && x.tipo === 'missao'); S.com.nota = { texto: (p && p.nota) || '' }; S.com.foco = true; comFica(); },
  'com-denuncia': async v => {
    const [alvo, id] = v.split(',');
    if (!confirm(alvo === 'p' ? 'Denunciar esta publicação à equipe?' : 'Denunciar este comentário à equipe?')) return;
    try { await api('comunidade-denunciar', alvo === 'p' ? { post_id: id } : { comentario_id: id }); torrada('Denúncia recebida. A equipe vai olhar.'); } catch (e) { torrada(e.message); }
  },
});
async function comComenta() {
  const K = S.com.coment, i = document.getElementById('com-in'), texto = (i ? i.value : '').trim();
  if (!K || !K.lista || K.enviando || !texto) return;
  K.enviando = true; K.aviso = ''; K.rascunho = texto; comFica();
  try { K.lista = (await api('comunidade-comentar', { post_id: K.post, texto })).comentarios; K.rascunho = ''; const p = comPostDe(K.post); if (p) p.comentarios = K.lista.length; K.rola = true; } catch (e) { K.aviso = e.message; }
  K.enviando = false; S.com.foco = true; if (S.com.coment === K) comFica();
}
async function comSalvaNota() {
  const C = S.com, i = document.getElementById('com-nota'), texto = (i ? i.value : '').trim();
  try { const r = await api('comunidade-nota', { texto }); const p = C.d.posts.find(x => x.meu && x.hoje && x.tipo === 'missao'); if (p) p.nota = r.nota; C.nota = null; } catch (e) { C.nota.texto = texto; torrada(e.message); }
  comFica();
}
document.addEventListener('submit', e => {
  if (e.target.id === 'f-com-coment') { e.preventDefault(); comComenta(); }
  else if (e.target.id === 'f-com-nota') { e.preventDefault(); comSalvaNota(); }
});
document.addEventListener('input', e => {
  if (!S.com) return;
  if (e.target.id === 'com-in' && S.com.coment) S.com.coment.rascunho = e.target.value;
  else if (e.target.id === 'com-nota' && S.com.nota) S.com.nota.texto = e.target.value;
  else if (e.target.id === 'com-aceite') S.com.aceite = e.target.checked;
});
