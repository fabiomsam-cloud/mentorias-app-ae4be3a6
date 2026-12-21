// A Anne no app do aluno: o botão que fica sempre à mão, a conversa, o aviso de semana só no vídeo e a leitura da semana.
// A conversa passa pela função do app, que guarda o limite do dia, abre chamado de suporte e manda ao revisor o que não está no material.
const ANNE_CHIP = '<span class="chip neutro">Anne · mentora de IA</span>';

// Onde o aluno está quando chama a Anne: o assunto aberto e, na aula interativa, o bloco.
function anneOnde() {
  const a = S.ass;
  if (!a || !a.id || a.modo) return null;
  const u = a.tela === 'aula' ? a.au : null, b = u && u.d && !u.fim && u.d.blocos ? u.d.blocos[u.i] : null;
  return { assunto_id: a.id, nome: (a.d && a.d.assunto && a.d.assunto.nome) || '', bloco: b ? b.ordem : null };
}
// Com um assunto aberto, a Anne só aparece na tela do assunto, no vídeo e na aula. Em prova, perguntas e questões ela fica de fora.
const anneCabe = () => !S.ass || (!S.ass.modo && ['assunto', 'video', 'aula'].includes(S.ass.tela));

// O botão. Some na prova e enquanto a Anne não está ligada na mentoria.
function anneBotao() {
  const x = S.d && S.d.anne;
  if (!x || !x.ligada || S.anne || !anneCabe()) return '';
  return `<button class="anne-btn ${S.ass ? 'baixo' : ''}" data-ac="anne-abre" aria-label="Abrir a conversa com a Anne"><i></i>Anne${x.novas ? '<b class="nv" aria-label="resposta nova do professor revisor"></b>' : ''}</button>`;
}

function anneMsg(m) {
  const r = m.revisor;
  return `<div class="msg eu">${esc(m.pergunta)}</div>
    ${m.espera ? '<div class="msg ela pens" aria-live="polite">Anne está escrevendo…</div>' : `<div class="msg ela">${esc(m.resposta)}${m.fonte ? `<cite>${esc(m.fonte)}</cite>` : ''}${r && r.situacao === 'aberta' ? '<small class="st">Com o professor revisor</small>' : ''}${r && r.situacao === 'dispensada' ? '<small class="st">Pergunta encerrada pelo professor revisor</small>' : ''}</div>`}
    ${r && r.situacao === 'respondida' ? `<div class="msg rev"><small>Professor revisor${r.nova ? ' · resposta nova' : ''}</small>${esc(r.resposta)}</div>` : ''}`;
}

function folhaAnne() {
  const A = S.anne, d = A.d, o = A.onde;
  const sug = o ? ['Explique este ponto com um exemplo', 'O que mais cai deste assunto?'] : ['O que eu estudo hoje?', 'Quanto falta para a próxima faixa?'];
  const corpo = A.erro ? `<p class="aviso">${esc(A.erro)}</p>` : !d ? '<p class="espera">Abrindo a conversa…</p>'
    : d.mensagens.length ? d.mensagens.map(anneMsg).join('')
    : `<div class="vazio"><p>Pergunte sobre a matéria do seu edital, sobre o seu plano ou peça suporte. Na matéria, eu respondo com o material das suas aulas e digo de onde tirei.</p><div class="sug">${sug.map(s => `<button data-ac="anne-sug" data-v="${esc(s)}">${esc(s)}</button>`).join('')}</div></div>`;
  return `<div class="veu" data-ac="anne-fecha"><div class="folha anne-f" data-ac="segura" role="dialog" aria-label="Conversa com a Anne">
    <header><div><h2>Anne</h2><small>Sua mentora de IA · matéria, plano e suporte</small></div><button class="elo" data-ac="anne-fecha">Fechar</button></header>
    ${o ? `<div class="sobre">Sobre: <b>${esc(o.nome)}</b>${o.bloco ? ' · bloco ' + o.bloco : ''}</div>` : ''}
    <div class="conv" id="anne-conv">${corpo}${A.aviso ? `<p class="aviso">${esc(A.aviso)}</p>` : ''}</div>
    ${d && d.restam !== null && d.restam !== undefined ? `<div class="resta">${d.restam === 0 ? 'Você usou as mensagens de hoje. Suporte continua liberado.' : d.restam === 1 ? 'Resta 1 mensagem hoje.' : 'Restam ' + d.restam + ' mensagens hoje.'}</div>` : ''}
    <form class="cx" id="f-anne"><input id="anne-in" type="text" maxlength="800" autocomplete="off" placeholder="Pergunte à Anne" aria-label="Pergunte à Anne" value="${esc(A.rascunho || '')}" ${!d || A.enviando ? 'disabled' : ''}><button type="submit" ${!d || A.enviando ? 'disabled' : ''}>Enviar</button></form>
  </div></div>`;
}
const anneHtml = () => anneBotao() + (S.anne ? folhaAnne() : '');
// Depois de cada desenho: a conversa fica no fim e o campo volta a ter o foco.
function annePos() {
  if (!S.anne) return;
  const c = document.getElementById('anne-conv'), i = document.getElementById('anne-in');
  if (c) c.scrollTop = c.scrollHeight;
  if (i && !i.disabled && S.anne.foco) { i.focus(); i.setSelectionRange(i.value.length, i.value.length); }
}
const anneFica = () => { S.manter = true; render(); };

async function anneAbre() {
  S.anne = { d: null, onde: anneOnde(), rascunho: '', enviando: false, erro: '', aviso: '', foco: modoDesk() };
  anneFica();
  try { S.anne.d = await api('anne'); if (S.d && S.d.anne) S.d.anne.novas = 0; } catch (e) { if (S.anne) S.anne.erro = e.message; }
  if (S.anne) anneFica();
}
async function anneEnvia() {
  const A = S.anne, i = document.getElementById('anne-in'), texto = (i ? i.value : A.rascunho || '').trim();
  if (!A || !A.d || A.enviando || texto.length < 2) return;
  const pend = { pergunta: texto, espera: true };
  A.d.mensagens.push(pend); A.rascunho = ''; A.enviando = true; A.aviso = ''; A.foco = true; anneFica();
  try {
    const r = await api('anne-perguntar', Object.assign({ texto }, A.onde ? { assunto_id: A.onde.assunto_id, bloco: A.onde.bloco } : {}));
    const k = A.d.mensagens.indexOf(pend);
    if (r.limite) { A.d.mensagens.splice(k, 1); A.aviso = r.aviso; A.rascunho = texto; }
    else A.d.mensagens[k] = r.mensagem;
    A.d.restam = r.restam;
  } catch (e) { const k = A.d.mensagens.indexOf(pend); if (k >= 0) A.d.mensagens.splice(k, 1); A.aviso = e.message; A.rascunho = texto; }
  A.enviando = false;
  if (S.anne === A) anneFica();
}

// Semana só no vídeo: as horas contaram, o edital não andou.
function cartaoSoVideo(d) {
  const v = d.anne && d.anne.so_video;
  if (!v) return '';
  return `<div class="cartao as-anne"><div class="linha"><h2>Anne</h2><span class="chip">Sua mentora de IA</span></div>
    <p>Você estudou ${hm(v.feito_min)} esta semana, quase tudo em vídeo, e o seu edital coberto não andou. ${v.assuntos === 1 ? 'Faltam as perguntas de 1 assunto' : 'Faltam as perguntas de ' + v.assuntos + ' assuntos'} que você já assistiu.</p>
    <button class="botao" data-ac="anne-perg" data-v="${v.primeiro}">Responder as perguntas agora</button></div>`;
}
// A leitura da semana, na aba Evolução.
function cartaoLeitura(l) {
  if (!l) return '';
  return `<div class="cartao"><div class="linha"><h2>Leitura da semana</h2>${ANNE_CHIP}</div>
    ${l.frases.map(f => `<p>${esc(f)}</p>`).join('')}
    ${l.melhora ? `<p><b>O que melhorou:</b> ${esc(l.melhora)}</p>` : ''}
    ${l.foco ? `<p><b>${l.atual ? 'Foco desta semana' : 'Foco da próxima semana'}:</b> ${esc(l.foco)}</p>` : ''}</div>`;
}

Object.assign(ACOES, {
  'anne-abre': anneAbre,
  'anne-fecha': () => { S.anne = null; anneFica(); },
  'anne-sug': v => { if (!S.anne) return; S.anne.rascunho = v; S.anne.foco = true; anneFica(); },
  'anne-perg': v => abreAssunto(v, { tipo: 'perguntas' }),
});
document.addEventListener('submit', e => { if (e.target.id === 'f-anne') { e.preventDefault(); anneEnvia(); } });
document.addEventListener('input', e => { if (e.target.id === 'anne-in' && S.anne) S.anne.rascunho = e.target.value; });
