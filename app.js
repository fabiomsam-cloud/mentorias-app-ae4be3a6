// App do aluno das mentorias Elite: entrar, termo, boas-vindas, rotina, diagnóstico, passos da metodologia, missão do dia, assunto, plano e evolução.
// O app nunca lê o banco direto: tudo passa pela função "app", que só devolve o que é do aluno que entrou.
const CONFIG = {
  funcao: 'https://pqvxoxxuzowvzpeuonsq.supabase.co/functions/v1/app',
  auth: 'https://pqvxoxxuzowvzpeuonsq.supabase.co/auth/v1',
  apikey: 'sb_publishable_ewXiMi_WH97zGGRM8rOy5Q_3Bj_kQSG', // chave pública do projeto: sozinha não abre nenhuma tabela
  mentoria: 'elite-prf',
  player: 'https://player.scaleup.com.br',
};
const LOCAL = ['localhost', '127.0.0.1'].includes(location.hostname);
// No computador de desenvolvimento a página só fala com o servidor local, que repassa os pedidos.
const BASE_FUNCAO = LOCAL ? '/api' : CONFIG.funcao;
const BASE_AUTH = LOCAL ? '/auth' : CONFIG.auth;
// Só no computador de desenvolvimento: ?mentoria=slug abre outra mentoria, para os testes não tocarem na mentoria de verdade.
let MENT_FIXA = false;
if (LOCAL) { const m = new URLSearchParams(location.search).get('mentoria'); if (m) { CONFIG.mentoria = m; MENT_FIXA = true; } }
// Quem tem matrícula em mais de uma mentoria escolhe em qual entrar. A escolha fica guardada neste aparelho.
let MENT_GUARDADA = '';
try { MENT_GUARDADA = localStorage.getItem('aluno-mentoria') || ''; } catch (e) {}

// ---------- Sessão
let SESSAO = null;
try { SESSAO = JSON.parse(localStorage.getItem('aluno-sessao') || 'null'); } catch (e) {}
const mc = location.hash.match(/convite=([A-Za-z0-9_-]{20,200})/);
const CONVITE = mc ? mc[1] : '';
if (mc) try { history.replaceState(null, '', location.pathname + location.search); } catch (e) {}

function guardaSessao(j) {
  SESSAO = j && j.access_token ? { a: j.access_token, r: j.refresh_token, exp: Date.now() + (j.expires_in || 3600) * 1000 } : null;
  try { if (SESSAO) localStorage.setItem('aluno-sessao', JSON.stringify(SESSAO)); else localStorage.removeItem('aluno-sessao'); } catch (e) {}
}
function traduz(j) {
  const t = j ? [j.error_code, j.code, j.error, j.msg, j.error_description, j.message].join(' ') : '';
  if (/invalid_credentials|invalid_grant|Invalid login/i.test(t)) return 'E-mail ou senha incorretos.';
  if (/otp_expired|expired|invalid.*token|token.*invalid/i.test(t)) return 'Este link já foi usado ou venceu. Peça um link novo ao atendimento.';
  if (/weak_password|at least|should be/i.test(t)) return 'Senha fraca. Use pelo menos 10 caracteres.';
  if (/same_password/i.test(t)) return 'Escolha uma senha diferente da anterior.';
  if (/rate|too many/i.test(t)) return 'Muitas tentativas. Espere um minuto e tente de novo.';
  return 'Não deu para entrar. Tente de novo.';
}
async function auth(caminho, corpo, metodo, portador) {
  let r, j = null;
  try {
    r = await fetch(BASE_AUTH + caminho, { method: metodo || 'POST',
      headers: Object.assign({ 'content-type': 'application/json', apikey: CONFIG.apikey }, portador ? { authorization: 'Bearer ' + portador } : {}),
      body: corpo ? JSON.stringify(corpo) : undefined });
    j = await r.json().catch(() => null);
  } catch (e) { throw new Error('Não consegui falar com o servidor de login. Confira a internet e tente de novo.'); }
  if (!r.ok) throw new Error(traduz(j));
  return j;
}
let renovando = null;
async function tokenValido() {
  if (!SESSAO) return '';
  if (SESSAO.exp - Date.now() > 90000) return SESSAO.a;
  if (!renovando) renovando = auth('/token?grant_type=refresh_token', { refresh_token: SESSAO.r }).then(guardaSessao, () => guardaSessao(null)).finally(() => { renovando = null; });
  await renovando;
  return SESSAO ? SESSAO.a : '';
}
// Este aparelho: um código guardado no navegador e um nome simples, para o aluno reconhecer na lista.
function aparelhoCab() {
  let id = null;
  try { id = localStorage.getItem('aluno-aparelho'); if (!id) { id = (crypto.randomUUID ? crypto.randomUUID() : Array.from(crypto.getRandomValues(new Uint8Array(16)), b => b.toString(16).padStart(2, '0')).join('')); localStorage.setItem('aluno-aparelho', id); } } catch (e) { return {}; }
  const u = navigator.userAgent || '';
  const so = /iPhone/.test(u) ? 'iPhone' : /iPad/.test(u) ? 'iPad' : /Android/.test(u) ? 'Android' : /Mac OS X|Macintosh/.test(u) ? 'Mac' : /Windows/.test(u) ? 'Windows' : /Linux/.test(u) ? 'Linux' : 'Aparelho';
  const nav = /Edg\//.test(u) ? 'Edge' : /OPR\//.test(u) ? 'Opera' : /Firefox|FxiOS/.test(u) ? 'Firefox' : /Chrome|CriOS/.test(u) ? 'Chrome' : /Safari/.test(u) ? 'Safari' : 'navegador';
  const instalado = (window.matchMedia && window.matchMedia('(display-mode: standalone)').matches) || navigator.standalone === true;
  return { 'x-aparelho': id, 'x-aparelho-nome': encodeURIComponent(so + ' · ' + (instalado ? 'aplicativo instalado' : nav)) };
}
function telaAparelhos() {
  const a = S.apar || { limite: 2, lista: [], trocas_restantes: 0 };
  return `<div class="porta">${marca}<section class="cartao"><h2>Você já usa a mentoria em ${a.limite} aparelhos</h2>
    <p>Cada aluno usa a mentoria em até ${a.limite} aparelhos. O navegador e o aplicativo instalado no mesmo celular contam como dois.</p>
    ${a.trocas_restantes > 0 ? '<p><b>Para usar este aparelho, escolha qual dos outros sai.</b></p>' : '<p><b>Você já trocou de aparelho duas vezes nos últimos 30 dias.</b> Peça ao atendimento para liberar.</p>'}
    <div class="opcoes">${a.lista.map(x => `<button class="opcao" data-ac="apar-troca" data-v="${x.id}" ${a.trocas_restantes > 0 && !S.aparOcupado ? '' : 'disabled'}><b>${esc(x.nome)}</b><small>último uso em ${esc(new Date(x.ultimo_acesso).toLocaleDateString('pt-BR', { day: 'numeric', month: 'long' }))}${a.trocas_restantes > 0 ? ' · tirar este e usar o aparelho de agora' : ''}</small></button>`).join('')}</div>
    <small>${a.trocas_restantes > 0 ? (a.trocas_restantes === 1 ? 'Você ainda pode trocar 1 vez' : 'Você ainda pode trocar ' + a.trocas_restantes + ' vezes') + ' nos próximos 30 dias. Aparelho sem uso há 30 dias sai da conta sozinho.' : 'Aparelho sem uso há 30 dias sai da conta sozinho.'}</small>
    <button class="botao sec" data-ac="sair">Sair</button></section></div>`;
}
async function api(acao, dados) {
  const t = await tokenValido();
  if (!t) { S.tela = 'login'; render(); throw new Error('Entre de novo no aplicativo.'); }
  let r, j = null;
  try {
    r = await fetch(BASE_FUNCAO, { method: 'POST', headers: Object.assign({ 'content-type': 'application/json', authorization: 'Bearer ' + t }, aparelhoCab()),
      body: JSON.stringify(Object.assign({ acao, mentoria: CONFIG.mentoria }, dados || {})) });
    j = await r.json();
  } catch (e) { throw new Error('Não consegui falar com o servidor. Confira a internet e tente de novo.'); }
  if (r.status === 401) { guardaSessao(null); S.tela = 'login'; render(); throw new Error('Sua entrada venceu. Entre de novo.'); }
  // Limite de aparelhos: o servidor manda a lista, e o aluno escolhe qual sai.
  if (r.status === 423 && j && j.aparelhos) { S.apar = j.aparelhos; S.tela = 'aparelhos'; render(); throw new Error(j.erro); }
  if (!r.ok || !j || j.erro) throw new Error((j && j.erro) || 'O servidor não respondeu como esperado. Tente de novo.');
  return j;
}

// ---------- Estado e ferramentas
const S = { tela: 'carrega', aba: 'hoje', sub: 'edital', d: null, plano: null, evo: null, sim: null, cal: null, calModo: 'semana', rx: null, rxF: 0, rxD: null, rxFalta: false, rxAb: null, replan: null, aberta: null, ass: null, rot: null, rotModelo: null, erro: '', ocupado: false, conviteOk: false };
const CORES = { branca: '#F4F1E8', azul: '#2F6BFF', roxa: '#7B4BD6', marrom: '#7A4A2B', preta: '#17171C' };
const ORDEM = ['branca', 'azul', 'roxa', 'marrom', 'preta'];
const DIAS = ['Seg', 'Ter', 'Qua', 'Qui', 'Sex', 'Sáb', 'Dom'];
const MODELOS = { comercial: ['Trabalho em horário comercial', [90, 90, 90, 90, 90, 240, 0]], plantao: ['Escala de plantão', [0, 180, 60, 0, 180, 60, 120]], estudo: ['Só estudo', [240, 240, 240, 240, 240, 240, 0]] };
const ICO = {
  hoje: '<rect x="4" y="4" width="16" height="16" rx="3"/><path d="M12 4v16M4 12h16"/>',
  plano: '<path d="M8 6h12M8 12h12M8 18h12M4 6h.01M4 12h.01M4 18h.01"/>',
  simulados: '<circle cx="12" cy="13" r="8"/><path d="M12 9v4l2.5 2M9 2h6"/>',
  comunidade: '<circle cx="9" cy="8" r="3.2"/><path d="M3 20c0-3.3 2.7-6 6-6s6 2.7 6 6M16 5.2a3.2 3.2 0 0 1 0 5.6M18 14.5c2 .8 3 2.9 3 5.5"/>',
  evolucao: '<path d="M3 17l5-5 4 3 8-9M15 6h5v5"/>',
};
const ABAS = [['hoje', 'Hoje', true], ['plano', 'Plano', true], ['simulados', 'Simulados', true], ['comunidade', 'Comunidade', true], ['evolucao', 'Evolução', true]];
// A Comunidade ainda não existe.
const abaLigada = a => a[2];
const el = id => document.getElementById(id);
const esc = t => String(t == null ? '' : t).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const hm = m => m ? Math.floor(m / 60) + 'h' + (m % 60 ? String(m % 60).padStart(2, '0') : '') : '0h';
const minOuHoras = m => m < 60 ? m + ' min' : hm(m);
const pc = n => String(n).replace('.', ',') + '%';
const primeiro = n => String(n || '').trim().split(/\s+/)[0] || '';
const faixa = (cor, graus, cls = '') => `<div class="faixa ${cls}" style="--cor:${CORES[cor]}" role="img" aria-label="Faixa ${cor}, ${graus} de 4 graus"><div class="ponta">${[0, 1, 2, 3].map(i => `<i class="${i < graus ? 's' : ''}"></i>`).join('')}</div></div>`;
const nomeFaixa = f => 'Faixa ' + f.faixa + (f.grau ? ', ' + f.grau + 'º grau' : '');
const emDias = n => n <= 0 ? 'hoje' : n === 1 ? 'amanhã' : 'em ' + n + ' dias';
const plural = (n, um, varios) => n === 1 ? '1 ' + um : n + ' ' + varios;
const TEMPO_CONTA = 'Conta o tempo de aula, de vídeo, das perguntas, das questões, das revisões e das provas.';
const rotVolta = () => S.aba === 'hoje' ? 'Voltar para a missão' : S.aba === 'plano' ? 'Voltar para o plano' : 'Voltar';
const modoDesk = () => window.innerWidth >= 900;
let relogio;
function torrada(t) { const e = el('torrada'); e.textContent = t; e.hidden = false; clearTimeout(relogio); relogio = setTimeout(() => { e.hidden = true; }, 3800); }
function saudacao() { const h = new Date().getHours(); return h < 12 ? 'Bom dia' : h < 18 ? 'Boa tarde' : 'Boa noite'; }

// ---------- Entrada
const marca = '<span class="wm"><small>Sou</small><b>Concurseiro</b><small>e Vou Passar</small></span>';
function telaLogin() {
  return `<div class="porta">${marca}<section class="cartao"><div class="rot">Mentorias Elite</div><h1>Entrar</h1>
    <form id="f-login" novalidate>
      <label class="campo">E-mail<input id="l-email" type="email" autocomplete="username" inputmode="email" autocapitalize="none"></label>
      <label class="campo">Senha<input id="l-senha" type="password" autocomplete="current-password"></label>
      <p class="erro-f" id="l-erro" role="alert">${esc(S.erro)}</p>
      <button class="botao" type="submit">Entrar</button>
    </form>
    <small>Esqueceu a senha ou é o primeiro acesso? Peça um link novo ao atendimento.</small></section></div>`;
}
function telaMentorias() {
  const ms = S.ments || [];
  return `<div class="porta">${marca}<section class="cartao"><div class="rot">Mentorias Elite</div><h1>Em qual mentoria você vai estudar agora?</h1>
    <p>Cada mentoria tem o seu plano, a sua faixa e o seu progresso. Você troca quando quiser.</p>
    <div class="opcoes">${ms.map(m => `<button class="opcao" data-ac="ment-escolher" data-v="${esc(m.slug)}" ${m.aberta ? '' : 'disabled'}><b>${esc(m.nome)}</b><small>${esc(m.aberta ? (m.cargo || m.orgao || 'Mentoria') : 'Acesso não está ativo. Fale com o atendimento.')}</small></button>`).join('')}</div>
    <button class="botao sec" data-ac="sair">Sair</button></section></div>`;
}
function telaConvite() {
  return `<div class="porta">${marca}<section class="cartao"><div class="rot">Mentorias Elite</div><h1>Crie a sua senha</h1>
    <p class="suave">Ela vale para as próximas entradas, junto com o seu e-mail. Use pelo menos 10 caracteres.</p>
    <form id="f-convite" novalidate>
      <label class="campo">Nova senha<input id="c-senha" type="password" autocomplete="new-password"></label>
      <label class="campo">Repita a senha<input id="c-senha2" type="password" autocomplete="new-password"></label>
      <p class="erro-f" id="c-erro" role="alert"></p>
      <button class="botao" type="submit">Salvar a senha e entrar</button>
    </form></section></div>`;
}
async function entrar() {
  if (S.ocupado) return;
  const email = el('l-email').value.trim(), senha = el('l-senha').value, erro = el('l-erro');
  if (!email || !senha) { erro.textContent = 'Preencha o e-mail e a senha.'; return; }
  S.ocupado = true; erro.textContent = '';
  try { guardaSessao(await auth('/token?grant_type=password', { email, password: senha })); S.ocupado = false; S.erro = ''; inicio(); return; }
  catch (e) { erro.textContent = e.message; }
  S.ocupado = false;
}
async function criarSenha() {
  if (S.ocupado) return;
  const s1 = el('c-senha').value, s2 = el('c-senha2').value, erro = el('c-erro');
  if (s1.length < 10) { erro.textContent = 'Use pelo menos 10 caracteres.'; return; }
  if (s1 !== s2) { erro.textContent = 'As duas senhas não são iguais.'; return; }
  S.ocupado = true; erro.textContent = '';
  try {
    if (!S.conviteOk) { guardaSessao(await auth('/verify', { type: 'recovery', token_hash: CONVITE })); S.conviteOk = true; }
    await auth('/user', { password: s1 }, 'PUT', await tokenValido());
    S.ocupado = false; inicio(); torrada('Senha criada. Nas próximas vezes, entre com o seu e-mail e a senha.'); return;
  } catch (e) { erro.textContent = e.message; }
  S.ocupado = false;
}
async function sair() {
  if (SESSAO) { try { await auth('/logout?scope=local', null, 'POST', SESSAO.a); } catch (e) {} guardaSessao(null); }
  location.replace(location.pathname);
}

// ---------- Termo e boas-vindas: vêm antes de tudo, uma vez só
function telaTermo() {
  const t = S.d.entrada.termo, r = t.resultado;
  return `<div class="porta">${marca}<section class="cartao"><div class="rot">${esc(S.d.mentoria.nome)}</div><h1>${esc(t.titulo)}</h1>
      <p class="suave">Leia antes de começar. Você só precisa aceitar uma vez.</p>
      <div class="termo-texto" tabindex="0">${esc(t.texto)}</div>
      <label class="marca-c"><input type="checkbox" id="t-aceito"><span>Li e aceito o termo.</span></label>
      ${r ? `<div class="termo-extra"><h2>${esc(r.titulo)}</h2><div class="termo-texto curto" tabindex="0">${esc(r.texto)}</div>
        <label class="marca-c"><input type="checkbox" id="t-resultado"><span>Autorizo. Esta autorização é opcional e não muda o seu acesso.</span></label></div>` : ''}
      <p class="erro-f" id="t-erro" role="alert"></p>
      <button class="botao" data-ac="termo-aceitar">Aceitar e continuar</button>
      <button class="botao sec" data-ac="sair">Sair</button></section></div>`;
}
async function aceitarTermo() {
  if (S.ocupado) return;
  const erro = el('t-erro'), res = el('t-resultado');
  if (!el('t-aceito').checked) { erro.textContent = 'Marque que leu e aceita o termo para continuar.'; return; }
  S.ocupado = true; erro.textContent = '';
  try { await api('termo-aceitar', { versao: S.d.entrada.termo.versao, aceito: true, resultado: !!(res && res.checked) }); S.ocupado = false; await carregaInicio(); return; }
  catch (e) { const x = el('t-erro'); if (x) x.textContent = e.message; else torrada(e.message); }
  S.ocupado = false;
}
function telaBoas() {
  const b = S.d.entrada.boas_vindas;
  return `<div class="porta">${marca}<section class="cartao luz"><div class="rot">${esc(S.d.mentoria.nome)}</div><h1>Bem-vindo, ${esc(primeiro(S.d.eu.nome))}</h1>
      <div class="as-tela"><iframe src="${CONFIG.player}/embed/${encodeURIComponent(b.codigo || '')}" title="Vídeo de boas-vindas" allow="autoplay; fullscreen; picture-in-picture" allowfullscreen></iframe></div>
      <small>${esc(b.titulo)}${b.duracao_seg ? ' · ' + Math.max(1, Math.round(b.duracao_seg / 60)) + ' min' : ''}</small>
      <button class="botao" data-ac="boas-ok">Continuar</button></section></div>`;
}
async function boasOk() {
  if (S.ocupado) return;
  S.ocupado = true;
  try { await api('boas-vindas-ok'); S.ocupado = false; await carregaInicio(); return; } catch (e) { torrada(e.message); }
  S.ocupado = false;
}

// ---------- Rotina (primeiro acesso e aba Plano)
function rotinaCampos() {
  const tot = S.rot.reduce((a, b) => a + b, 0);
  return `<div class="linha"><h2>Horas por dia da semana</h2><b class="num">${hm(tot)} por semana</b></div>
    <div class="modelos">${Object.keys(MODELOS).map(k => `<button class="chip neutro" data-ac="modelo" data-v="${k}">${MODELOS[k][0]}</button>`).join('')}</div>
    <div>${DIAS.map((d, i) => `<div class="hora"><b>${d}</b><button data-ac="hora" data-v="${i},-30" ${S.rot[i] <= 0 ? 'disabled' : ''} aria-label="Menos 30 minutos em ${d}">−</button><span class="num">${S.rot[i] ? hm(S.rot[i]) : 'Folga'}</span><button data-ac="hora" data-v="${i},30" ${S.rot[i] >= 960 ? 'disabled' : ''} aria-label="Mais 30 minutos em ${d}">+</button></div>`).join('')}</div>`;
}
function telaPrimeiroAcesso() {
  if (!S.rot) S.rot = MODELOS.comercial[1].slice(), S.rotModelo = 'comercial';
  return `<div class="porta">${marca}<section class="cartao luz"><div class="rot">${esc(S.d.mentoria.nome)}</div><h1>Bem-vindo, ${esc(primeiro(S.d.eu.nome))}</h1>
      <p>Para montar o seu plano, diga quanto tempo você tem para estudar em cada dia da semana. Escolha um modelo e ajuste do seu jeito.</p></section>
    <section class="cartao">${rotinaCampos()}
      <small>A sua semana conta para o grau da faixa quando você faz ${S.d.numeros.pct_semana}% dessa carga. Você pode mudar a rotina quando quiser, na aba Plano.</small>
      <p class="erro-f" id="r-erro" role="alert"></p>
      <button class="botao" data-ac="rotina-salvar">Montar o meu plano</button></section></div>`;
}
async function salvarRotina() {
  if (S.ocupado) return;
  if (!S.rot.some(Boolean)) { const e = el('r-erro'); if (e) e.textContent = 'Marque pelo menos um dia de estudo.'; else torrada('Marque pelo menos um dia de estudo.'); return; }
  S.ocupado = true;
  try { await api('rotina-salvar', { minutos: S.rot, modelo: S.rotModelo }); S.rot = null; torrada('Rotina salva. Seu plano foi ajustado.'); await carregaInicio(); }
  catch (e) { torrada(e.message); }
  S.ocupado = false;
}

// ---------- Hoje
const ROTULO = { video: 'Videoaula', perguntas: 'Perguntas', questoes: 'Questões', cartoes: 'Cartões', aula: 'Aula interativa' };
const rotuloTipo = t => t.tipo === 'mistas' ? 'Questões misturadas' : t.tipo === 'revisao_dia' ? 'Revisão do dia' : t.tipo === 'diagnostico' ? 'Diagnóstico · Edital inteiro' : t.tipo === 'passo' ? `Passo ${t.passo} · aula ${t.aula} · ${t.disciplina}` : t.tipo === 'revisao' ? 'Revisão de ' + plural(t.etapa, 'dia', 'dias') + ' · ' + t.disciplina : t.tipo === 'cartoes' ? 'Cartões · Revisão do dia' : ROTULO[t.tipo] + ' · ' + t.disciplina;
const nomeTarefa = t => t.tipo === 'mistas' ? plural(t.n, 'questão', 'questões') + ' de vários assuntos'
  : t.tipo === 'revisao_dia' ? [t.n_assuntos ? plural(t.n_assuntos, 'assunto', 'assuntos') : '', t.n_cartoes ? plural(t.n_cartoes, 'cartão', 'cartões') : ''].filter(Boolean).join(' e ')
  : t.tipo === 'diagnostico' ? 'Seu ponto de partida · ' + plural(t.n, 'questão', 'questões') : t.tipo === 'video' || t.tipo === 'passo' ? t.video : t.tipo === 'cartoes' ? plural(t.n, 'cartão', 'cartões') + ' de vários assuntos'
  : `${t.assunto} · ${t.tipo === 'aula' ? plural(t.n, 'bloco', 'blocos') : t.tipo === 'perguntas' ? t.n + ' perguntas' : t.tipo === 'questoes' ? plural(t.n, 'questão', 'questões') : plural(t.n, 'item', 'itens')}`;
const tarefaHtml = t => `<button class="tarefa ${t.feita ? 'feita' : ''}" data-ac="tarefa" data-v="${t.id}">
    <span class="bola">${t.feita ? '✓' : ''}</span>
    <span><span class="tipo">${esc(rotuloTipo(t))}</span><br><span class="nome">${esc(nomeTarefa(t))}</span></span>
    <small class="num">${t.min} min</small></button>`;
// O que falta para a matéria abrir, nas palavras da tela.
const oQueFalta = e => { const dg = e.diagnostico && !e.diagnostico.feito, ps = e.passos.some(p => !p.completo); return dg && ps ? 'o diagnóstico e a metodologia' : dg ? 'o diagnóstico' : 'a metodologia'; };
function cartaoFaixa(d) {
  const f = d.faixa, s = d.semana, e = d.entrada;
  if (e.travada) {
    const n = e.passos.filter(p => p.total).length;
    return `<div class="cartao luz">${faixa(f.faixa, f.grau)}
      ${e.total ? `<div class="falta"><div class="linha"><span>Primeira vitória: concluir ${n === 3 ? 'os 3 passos' : 'a metodologia'}</span><b class="num">${e.feitas}/${e.total}</b></div><div class="trilho"><b style="width:${e.feitas / e.total * 100}%"></b></div></div>`
        : '<div class="falta"><div class="linha"><span>Primeira vitória: fazer o diagnóstico</span></div></div>'}
      <small>A matéria do edital abre quando você terminar ${oQueFalta(e)}.</small></div>`;
  }
  const semanaPct = s.meta_min ? Math.min(100, Math.round(s.feito_min / s.meta_min * 100)) : 0, ex = d.provas && d.provas.exame;
  return `<div class="cartao luz">${faixa(f.faixa, f.grau)}
    ${f.grau < 4 ? `<div class="falta"><div class="linha"><span>Próximo grau</span><b>falta 1 semana cumprida</b></div><div class="trilho"><b style="width:${semanaPct}%"></b></div></div>`
      : '<div class="falta"><div class="linha"><span>Graus</span><b>os 4 graus desta faixa estão completos</b></div></div>'}
    ${f.proxima ? `<div class="falta"><div class="linha"><span>${f.proxima === 'preta' ? 'Faixa preta, no simuladão' : 'Exame da faixa ' + f.proxima}</span><b class="num">${d.cobertura >= f.limiar ? (ex && ex.estado === 'aberto' && !ex.pelo_simuladao ? 'liberado' : 'edital suficiente') : 'faltam ' + pc(Math.round((f.limiar - d.cobertura) * 10) / 10) + ' do edital'}</b></div><div class="trilho"><b style="width:${Math.min(100, d.cobertura / f.limiar * 100)}%"></b></div></div>` : ''}
    ${ex && !ex.pelo_simuladao && (ex.estado === 'aberto' || ex.estado === 'em_andamento') ? `<button class="botao" data-ac="pv-hoje">${ex.estado === 'aberto' ? 'Fazer o exame da faixa ' + ex.faixa : 'Continuar o exame da faixa ' + ex.faixa}</button>` : ''}
  </div>`;
}
function cartaoSemana(s) {
  const dias = ['S', 'T', 'Q', 'Q', 'S', 'S', 'D'], n = s.janelas.filter(Boolean).length;
  return `<div class="cartao"><div class="linha"><h2>Sua semana</h2><small>${n === 1 ? '1 janela acesa' : n + ' janelas acesas'}</small></div>
    <div class="semana">${dias.map((x, i) => `<div><i class="${s.janelas[i] ? 's' : ''} ${i === s.hoje_i ? 'hoje' : ''}"></i>${x}</div>`).join('')}</div>
    <div class="falta"><div class="linha"><span>Tempo estudado</span><b class="num">${hm(s.feito_min)} de ${hm(s.carga_min)}</b></div><div class="trilho ${s.meta_min && s.feito_min >= s.meta_min ? 'verde' : ''}"><b style="width:${s.carga_min ? Math.min(100, s.feito_min / s.carga_min * 100) : 0}%"></b></div></div>
    <small>${TEMPO_CONTA} A semana vale com ${s.pct}% da carga, ou ${hm(s.meta_min)}.</small></div>`;
}
function cartaoMissao(d) {
  const m = d.missao, prox = m.tarefas.find(t => !t.feita);
  if (!m.tarefas.length && !m.na_fila) {
    return `<div class="cartao"><h2>Missão de hoje</h2>${d.conteudo.no_plano ? '<p>Você concluiu todos os assuntos publicados até agora. Os próximos entram na sua missão assim que forem publicados.</p>'
      : '<p>Seu plano ainda não tem assuntos publicados. Cada assunto entra na sua missão assim que a explicação e as perguntas dele ficam prontas.</p><small>O edital inteiro já aparece na aba Plano.</small>'}</div>`;
  }
  if (!m.tarefas.length) {
    return `<div class="cartao"><div class="linha"><h2>Missão de hoje</h2><span class="chip neutro">${m.pausa ? 'Pausa' : 'Folga'}</span></div><p>${m.pausa ? 'Hoje é pausa programada. O plano continua de onde parou, e a sua sequência não quebra.' : 'Hoje é folga na sua rotina. O plano continua de onde parou, sem dívida acumulada.'}</p>
      ${m.proxima ? `<small>Se quiser adiantar, esta é a próxima tarefa da fila:</small><div class="tarefas">${tarefaHtml(m.proxima)}</div>` : ''}</div>`;
  }
  return `<div class="cartao"><div class="linha"><h2>Missão de hoje</h2><small class="num">${minOuHoras(m.total_min)}</small></div>
    ${d.agenda && d.agenda.recuperacao ? `<small>Semana de recuperação: ${d.agenda.recuperacao.extra_min} minutos a mais por dia, por mais ${plural(d.agenda.recuperacao.faltam, 'dia', 'dias')}.</small>` : ''}
    <div class="tarefas">${m.tarefas.map(tarefaHtml).join('')}</div>
    ${m.revisao.adiadas.revisoes + m.revisao.adiadas.cartoes > 0 ? '<small>A revisão não passa de um terço do seu tempo de hoje. O que não coube volta amanhã, sem dívida acumulada.</small>' : ''}
    ${prox ? `<button class="botao" data-ac="tarefa" data-v="${prox.id}">${m.tarefas.some(t => t.feita) ? 'Continuar' : 'Começar'}</button>`
      : `<span class="chip ok" style="align-self:flex-start">Missão cumprida · janela de hoje acesa</span>${m.proxima ? `<button class="botao sec" data-ac="tarefa" data-v="${m.proxima.id}">Adiantar a próxima tarefa</button>` : ''}`}</div>`;
}
// As três saídas de quem ficou para trás. Servem para o cartão de quem voltou e para o botão Replanejar.
const SAIDAS = [['mesmo_ritmo', 'Seguir no mesmo ritmo', 'A fila continua de onde parou.'], ['recuperacao', 'Semana de recuperação', '30 minutos a mais por dia, por 7 dias.'], ['reduzir', 'Reduzir minha rotina', 'Você ajusta as horas de cada dia.']];
// Quem já está numa semana de recuperação não vê essa saída de novo.
const opcoes = motivo => SAIDAS.filter(o => o[0] !== 'recuperacao' || !(S.d && S.d.agenda && S.d.agenda.recuperacao)).map(o => `<button class="opcao" data-ac="replan" data-v="${o[0]},${motivo}"><b>${o[1]}</b><small>${o[2]}</small></button>`).join('');
function cartaoVolta(d) {
  const v = d.agenda && d.agenda.volta;
  // Na entrada ainda não há plano para replanejar.
  if (!v || (d.missao && d.missao.entrada)) return '';
  return `<div class="cartao luz"><div class="linha"><h2>Bem-vindo de volta</h2><span class="chip neutro">Anne · mentora de IA</span></div><p><b>Você ficou ${v.dias} dias da sua rotina sem estudar.</b></p><p>Acontece. O seu plano é uma fila: nada ficou devendo e nada do que você fez se perde. Escolha como quer seguir.</p><div class="opcoes">${opcoes('volta')}</div></div>`;
}
function folhaReplan() {
  return `<div class="veu" data-ac="replan-fecha"><div class="folha" data-ac="segura" role="dialog" aria-label="Replanejar o plano">
    <header><div><h2>Replanejar o plano</h2><small>Nada do que você já fez se perde.</small></div><button class="elo" data-ac="replan-fecha">Fechar</button></header>
    <div class="conversa"><div class="opcoes">${opcoes('pedido')}</div></div></div></div>`;
}
// O simuladão da turma, enquanto a janela dele está aberta.
function cartaoSimHoje(d) {
  const x = d.provas && d.provas.simuladao;
  if (!x) return '';
  return `<div class="cartao luz"><div class="linha"><h2>${esc(x.nome)}</h2><span class="chip ${x.estado === 'aberto' ? 'ok' : ''}">${x.estado === 'aberto' ? 'Aberto' : 'Em andamento'}</span></div>
    <p>${x.estado === 'aberto' ? 'O simuladão da turma está aberto' + (x.fecha_em ? ' e fecha ' + quandoTxt(x.fecha_em) : '') + '.' : 'Você começou o simuladão e o relógio está correndo.'}</p>
    ${x.estado === 'aberto' ? '<button class="botao sec" data-ac="aba" data-v="simulados">Ver o simuladão</button>' : `<button class="botao" data-ac="pv-abre" data-v="${x.tentativa_id}">Continuar a prova</button>`}</div>`;
}
function telaHoje() {
  const d = S.d;
  return `<div class="topo"><div><div class="rotulo">${esc(d.mentoria.nome)}</div><h1>${saudacao()}, ${esc(primeiro(d.eu.nome))}</h1></div><span class="chip">Faixa ${d.faixa.faixa}</span></div>
    <div class="col-b">${d.entrada.concluida_hoje ? `<div class="cartao" style="border-color:rgba(31,122,58,.5);background:var(--certo-fraco)"><h2>Primeira vitória</h2><p>${d.entrada.total ? 'Você concluiu a metodologia.' : 'Você fez o diagnóstico.'} A matéria do edital está aberta.</p></div>` : ''}${cartaoFaixa(d)}${cartaoSemana(d.semana)}</div>
    <div class="col-a">${cartaoSimHoje(d)}${cartaoVolta(d)}${typeof cartaoSoVideo === 'function' ? cartaoSoVideo(d) : ''}${cartaoMissao(d)}</div>`;
}

// ---------- Plano
function cabPlano(titulo) {
  return `<div class="topo"><div><div class="rotulo">Plano</div><h1>${titulo}</h1></div>
    <div class="subabas" role="tablist">${[['edital', 'Edital'], ['cal', 'Calendário'], ['rotina', 'Rotina'], ['raiox', 'Raio-X']].map(a => `<button role="tab" data-ac="sub" data-v="${a[0]}" aria-selected="${S.sub === a[0]}">${a[1]}</button>`).join('')}</div></div>`;
}
const CHIP_AS = { concluido: ['concluído', 'ok'], no_plano: ['no plano', 'neutro'], em_producao: ['em produção', 'neutro'] };
function telaPlano() {
  if (S.sub === 'rotina') return telaRotina();
  if (S.sub === 'cal') return telaCalendario();
  if (S.sub === 'raiox') return telaRaioX();
  const p = S.plano;
  if (!p) return cabPlano('Seu edital, assunto a assunto') + '<p class="espera">Carregando o edital…</p>';
  const e = p.entrada;
  return `${cabPlano(e.travada && e.total ? 'Primeiro, a metodologia' : 'Seu edital, assunto a assunto')}
  <div class="col-b">${cartaoMetodologia(e)}</div>
  <div class="col-a"><div class="cartao">
    <div class="linha"><h2>Matéria do edital</h2><small class="num">${pc(p.cobertura)} coberto</small></div>
    <div>${p.disciplinas.map(d => `
      <button class="disc" data-ac="disc" data-v="${d.id}" aria-expanded="${S.aberta === d.id}">
        <span><b>${esc(d.nome)}</b>${d.fraco ? ' <span class="chip">ponto fraco</span>' : ''}</span><small class="num">${d.concluidos} de ${d.total}</small>
        <span class="trilho"><b style="width:${d.pct}%"></b></span>
      </button>
      ${S.aberta === d.id ? `<div class="topicos">${d.assuntos.map(a => `
        <button class="topico ${a.agora ? 'agora' : ''} ${a.estado === 'em_producao' ? 'prod' : ''}" data-ac="assunto" data-v="${a.id}"><span>${esc(a.nome)}</span><span class="chip ${a.agora ? '' : CHIP_AS[a.estado][1]}">${a.agora ? 'agora' : CHIP_AS[a.estado][0]}</span></button>`).join('')}</div>` : ''}`).join('')}</div>
    <small>${e.travada ? `A matéria do edital abre quando você terminar ${oQueFalta(e)}. ` : ''}O edital coberto só anda quando você responde as perguntas de um assunto. Assunto em produção entra no plano assim que a explicação e as perguntas ficam prontas.</small>
  </div></div>`;
}
// O passo com aulas que vem logo antes deste: é ele que precisa terminar para este abrir.
const passoAntes = (ps, p) => { const a = ps.filter(x => x.n < p.n && x.total).pop(); return a ? a.n : p.n - 1; };
function cartaoMetodologia(e) {
  const tem = e.total > 0, feita = tem && e.passos.every(p => p.completo);
  const estado = p => p.completo ? (p.confirmado ? 'Você já assistiu' : 'Concluído') : p.aberto ? `${p.feitas}/${p.total}` : 'Depois do Passo ' + passoAntes(e.passos, p);
  return `<div class="cartao ${tem && !feita ? 'luz' : ''}">
    <div class="linha"><h2>Metodologia</h2><span class="chip ${!tem ? 'neutro' : feita ? 'ok' : ''}">${!tem ? 'Em preparação' : feita ? 'Concluída' : 'Em andamento'}</span></div>
    <div>${e.passos.map(p => `<button class="passo ${p.total && p.completo ? 'ok' : ''}" data-ac="passo" data-v="${p.n}" ${p.total ? '' : 'disabled'}><span class="n">${p.n}</span><span><b>${esc(p.nome)}</b><br><small>${p.total ? plural(p.total, 'aula', 'aulas') : 'Aulas em preparação'}</small></span><small class="num">${p.total ? estado(p) : ''}</small></button>`).join('')}</div>
    <small>${!tem ? 'Os três passos da metodologia entram aqui. Enquanto não entram, a matéria do edital fica aberta.' : feita ? 'Você pode rever qualquer aula quando quiser.' : 'Os passos vêm antes da matéria: é a metodologia que organiza todo o resto do seu estudo.'}</small></div>`;
}
function telaRotina() {
  if (!S.rot) S.rot = S.d.rotina.minutos.slice(), S.rotModelo = S.d.rotina.modelo;
  const tot = S.rot.reduce((a, b) => a + b, 0), mudou = S.rot.some((m, i) => m !== S.d.rotina.minutos[i]), pct = S.d.numeros.pct_semana;
  return `${cabPlano('Sua rotina de estudo')}<div class="col-full"><div class="duas">
    <div class="cartao">${rotinaCampos()}
      ${mudou ? '<button class="botao" data-ac="rotina-salvar">Salvar a rotina</button><button class="botao sec" data-ac="rotina-desfaz">Desfazer</button>' : '<small>A rotina nova vale a partir de hoje.</small>'}</div>
    <div class="coluna">
      <div class="cartao"><h2>Semana cumprida</h2><p>A semana conta para o seu grau quando você faz ${pct}% da carga que declarou.</p>
        <div class="falta"><div class="linha"><span>Nesta rotina</span><b class="num">${hm(Math.ceil(tot * pct / 100))} de ${hm(tot)}</b></div><div class="trilho"><b style="width:${pct}%"></b></div></div></div>
      <div class="cartao"><div class="linha"><h2>Pausas programadas</h2><b class="num">${S.d.agenda ? S.d.agenda.pausas_no_mes : 0} de ${S.d.agenda ? S.d.agenda.pausas_limite : 7} no mês</b></div><p>Viagem, plantão dobrado, doença. O plano pula os dias de pausa e a sua sequência não quebra.</p><button class="botao sec" data-ac="vai-mes">Marcar no calendário</button></div>
      <div class="cartao"><h2>Ficou para trás?</h2><p>Seu plano é uma fila: o que não foi feito hoje é a primeira tarefa de amanhã, sem dívida acumulada.</p>${S.d.agenda && S.d.agenda.recuperacao ? `<small>Você está numa semana de recuperação: ${S.d.agenda.recuperacao.extra_min} minutos a mais por dia, por mais ${plural(S.d.agenda.recuperacao.faltam, 'dia', 'dias')}.</small>` : ''}<button class="botao sec" data-ac="replanejar">Replanejar meu plano</button></div>
    </div></div></div>`;
}

// ---------- Calendário: a semana (com a previsão dos próximos dias) e o mês (até quatro semanas à frente)
const MESES = ['janeiro', 'fevereiro', 'março', 'abril', 'maio', 'junho', 'julho', 'agosto', 'setembro', 'outubro', 'novembro', 'dezembro'];
const bloco = t => `<div class="bloco ${t.feita ? 'ok' : ''}"><span class="tipo">${esc(rotuloTipo(t))}</span><span>${esc(nomeTarefa(t))}</span><span class="linha"><small class="num">${t.min} min</small>${t.movivel ? `<button class="elo" data-ac="cal-mover" data-v="${t.id}">Mover</button>` : ''}</span></div>`;
function calSemana(dias) {
  const c = S.cal;
  return `<div class="cal-sem">${dias.map((d, i) => {
    const tot = d.tarefas.reduce((x, t) => x + t.min, 0), hoje = d.quando === 'hoje';
    let estado = '', corpo = '';
    if (d.quando === 'passado') {
      estado = d.antes_da_matricula ? '' : d.estudou ? '<span class="chip">Janela acesa</span>' : d.pausa ? '<span class="chip neutro">Pausa</span>' : '<span class="chip neutro">Sem estudo</span>';
      corpo = `<small>${d.antes_da_matricula ? 'Antes da sua entrada na mentoria.' : d.estudou ? (d.min_feitos ? minOuHoras(d.min_feitos) + ' de estudo.' : 'Estudo registrado.') : d.pausa ? 'Pausa programada.' : 'Nada ficou devendo. A fila seguiu para o dia seguinte.'}</small>`;
    } else {
      estado = hoje ? '<span class="chip ok">Hoje</span>' : d.pausa ? '<span class="chip neutro">Pausa</span>' : !d.rotina ? '<span class="chip neutro">Folga</span>' : '';
      corpo = d.tarefas.map(bloco).join('') || `<small>${d.pausa ? 'Pausa programada. O plano continua no dia seguinte.' : !d.rotina ? 'Dia de folga na sua rotina.' : 'Sem tarefas por enquanto.'}</small>`;
    }
    return `<div class="dia ${hoje ? 'hoje' : ''} ${d.quando === 'passado' && !d.estudou ? 'quieto' : ''}"><div class="linha"><b>${DIAS[i]}</b>${estado}</div>${d.quando !== 'passado' && d.cap ? `<small class="num">${tot ? hm(tot) : '0h'} de ${hm(d.cap)}</small>` : ''}${corpo}</div>`;
  }).join('')}</div>
  <small>Os próximos dias são uma previsão: ela se ajusta conforme você estuda. Mover leva a tarefa para o dia de estudo seguinte.</small>
  ${c.recuperacao ? `<small>Semana de recuperação: ${c.recuperacao.extra_min} minutos a mais por dia, por mais ${plural(c.recuperacao.faltam, 'dia', 'dias')}.</small>` : ''}`;
}
function calMes() {
  const c = S.cal, vivos = c.mes.filter(d => d.quando !== 'longe' && d.dia.slice(0, 7) >= c.hoje.slice(0, 7)), meses = [...new Set(vivos.map(d => d.dia.slice(0, 7)))];
  const nome = m => MESES[+m.slice(5, 7) - 1];
  const cel = c.mes.map(d => {
    const n = +d.dia.slice(8), livre = d.quando === 'hoje' || d.quando === 'futuro';
    let cls = '', info = '&nbsp;';
    if (d.quando === 'passado') { cls = d.antes_da_matricula ? 'fora' : d.estudou ? 's' : d.pausa ? 'pausa' : ''; if (d.pausa && !d.estudou) info = 'pausa'; }
    else if (d.quando === 'longe') cls = 'fora';
    else { if (d.quando === 'hoje') cls = d.estudou ? 'hj s' : 'hj'; if (d.pausa) { cls += ' pausa'; info = 'pausa'; } else info = d.quando === 'hoje' ? 'hoje' : d.rotina ? hm(d.cap || d.rotina) : 'folga'; }
    return `<button class="d ${cls}" ${livre ? `data-ac="cal-pausa" data-v="${d.dia},${d.pausa ? 0 : 1}"` : 'disabled'} aria-label="Dia ${n} de ${nome(d.dia)}${d.pausa ? ', pausa marcada' : ''}"><b>${n}</b><small>${n === 1 && d.quando !== 'longe' ? nome(d.dia).slice(0, 3) : info}</small></button>`;
  }).join('');
  const maiuscula = t => t.charAt(0).toUpperCase() + t.slice(1);
  return `<div class="cartao"><div class="linha"><h2>${maiuscula(meses.map(nome).join(' e '))}</h2><small class="num">${meses.map(m => `${c.pausas.por_mes[m] || 0} de ${c.pausas.limite} pausas em ${nome(m)}`).join(' · ')}</small></div>
    <div class="cal-mes cab">${DIAS.map(d => `<span>${d}</span>`).join('')}</div>
    <div class="cal-mes">${cel}</div>
    <small>Dia aceso é dia estudado. Toque em hoje ou num dia à frente para marcar ou tirar uma pausa.</small>
    <small>O calendário mostra as próximas 4 semanas. Mais à frente, o plano se ajusta toda semana.</small></div>`;
}
function telaCalendario() {
  return `${cabPlano('Seu calendário')}<div class="col-full">
    <div class="seg interno" role="group" aria-label="Período"><button data-ac="calmodo" data-v="semana" aria-pressed="${S.calModo === 'semana'}">Esta semana</button><button data-ac="calmodo" data-v="proxima" aria-pressed="${S.calModo === 'proxima'}">Próxima</button><button data-ac="calmodo" data-v="mes" aria-pressed="${S.calModo === 'mes'}">Mês</button></div>
    ${!S.cal ? '<p class="espera">Montando o calendário…</p>' : S.calModo === 'mes' ? calMes() : calSemana(S.calModo === 'proxima' ? S.cal.proxima : S.cal.semana)}</div>`;
}

// ---------- Raio-X do edital: o que mais caiu nas provas reais da banca que a equipe conferiu
const RX_NOME = [null, 'Baixa', 'Média', 'Alta', 'Muito alta'], RX_COR = [null, '#B9C7CD', '#7CC4D9', '#FFC56B', '#FF9800'], RX_CH = [null, 'neutro', 'f2', '', 'f4'];
const RX_ORDEM = [null, 'Fica para o fim do plano.', 'Entra depois do essencial.', 'Essencial: vem logo em seguida.', 'Essencial: é por onde o seu plano começa.'];
const RX_SIT = { f: ['Concluído', 'ok'], a: ['Em andamento', 'and'], p: ['Próximo no plano', 'prox'], '': ['Mais adiante', 'neutro'] };
const rxTodos = () => S.rx.assuntos.slice().sort((a, b) => b.vezes - a.vezes);
const rxLinha = (x, rk, max) => `<button class="rx-as ${rk ? '' : 'sem'} ${x.vezes ? '' : 'zero'}" data-ac="rx-abre" data-v="${x.id}">${rk ? `<span class="rk num">${rk}</span>` : ''}<span class="nm">${esc(x.nome)}${rk ? `<small>${esc(x.disciplina)}</small>` : ''}</span><span class="vz num">${x.vezes ? x.vezes + '×' : 'não caiu'}</span>
  <span class="ba"><span class="trilho"><b style="width:${max ? x.vezes / max * 100 : 0}%;background:${RX_COR[x.faixa]}"></b></span><span class="chip ${RX_CH[x.faixa]}">${RX_NOME[x.faixa]}</span><span class="chip ${RX_SIT[x.estado][1]}">${RX_SIT[x.estado][0]}</span></span></button>`;
const rxPorque = () => `<div class="cartao"><h2>Por que o seu plano segue esta ordem</h2>
    <div class="rx-porque"><div><b>Quem tem mais questões aparece mais</b>A disciplina que pesa mais na prova volta mais vezes no seu ciclo.</div><div><b>O que mais cai vem primeiro</b>Em cada disciplina você vê primeiro os assuntos que a banca mais cobrou, depois os outros, na ordem do edital.</div><div><b>Nada fica de fora</b>Assunto que nunca caiu continua no plano, no fim da fila. O Raio-X muda a ordem, não o conteúdo.</div>${S.rx && S.rx.fraco ? `<div><b>O seu ponto fraco volta mais vezes</b>${esc((S.rx.assuntos.find(x => x.disciplina_id === S.rx.fraco) || {}).disciplina || 'A disciplina')} foi onde você acertou menos no diagnóstico. Ela ganha mais sessões no seu ciclo.</div>` : ''}</div>
    <small>Os números vêm das provas reais da banca enviadas pela equipe pedagógica. Cada questão é classificada por assunto, e uma pessoa confere. Com poucas provas, a amostra é pequena e a ordem pode mudar quando entrarem outras.</small></div>`;
function telaRaioX() {
  const r = S.rx;
  if (!r) return `${cabPlano('O que mais cai na sua prova')}<p class="espera">Montando o Raio-X…</p>`;
  if (!r.provas.length) return `${cabPlano('O que mais cai na sua prova')}<div class="col-full">
    <div class="cartao"><div class="linha"><h2>Raio-X do edital</h2><span class="chip neutro">Em preparação</span></div><p>O Raio-X aparece quando a equipe conferir as primeiras provas da banca. Enquanto isso, o seu plano segue a ordem do edital, com as disciplinas que pesam mais aparecendo mais vezes.</p></div>${rxPorque()}</div>`;
  const T = rxTodos(), tot = T.reduce((a, x) => a + x.vezes, 0), cobr = T.filter(x => x.vezes).length, max = T[0].vezes;
  const fx = [4, 3, 2, 1].map(f => { const l = T.filter(x => x.faixa === f), v = l.reduce((a, x) => a + x.vezes, 0), cob = l.filter(x => x.vezes).map(x => x.vezes);
    const de = cob.length ? Math.min(...cob) : 0, ate = cob.length ? Math.max(...cob) : 0;
    return { f, n: l.length, v, pct: tot ? Math.round(v / tot * 100) : 0, feitos: l.filter(x => x.estado === 'f').length, txt: !cob.length ? 'ainda não caiu' : f === 1 ? 'até ' + plural(ate, 'vez', 'vezes') : de === ate ? plural(de, 'vez', 'vezes') : `de ${de} a ${ate} vezes` }; }).filter(z => z.n);
  const falta = x => !S.rxFalta || x.estado !== 'f';
  const lista = (S.rxF ? T.filter(x => x.faixa === S.rxF) : T.slice(0, 10)).filter(falta);
  const discs = [...new Map(r.assuntos.map(x => [x.disciplina_id, x.disciplina])).entries()], dsel = S.rxD || discs[0][0];
  const da = T.filter(x => x.disciplina_id === dsel), dmax = Math.max(1, ...da.map(x => x.vezes)), dl = da.filter(falta), dv = da.reduce((a, x) => a + x.vezes, 0), top3 = da.slice(0, 3).reduce((a, x) => a + x.vezes, 0);
  const vazio = '<small>Você já concluiu tudo o que está aqui.</small>';
  const altas = fx.filter(z => z.f >= 3);
  return `${cabPlano('O que mais cai na sua prova')}<div class="col-full">
    <div class="cartao">
      <div class="linha"><h2>Raio-X do edital</h2></div>
      <p>Cada questão das provas anteriores da banca foi ligada a um assunto do seu edital. O que mais se repete vem primeiro no seu plano.</p>
      <div class="medidores"><div><b class="num">${r.provas.length}</b><span>${r.provas.length === 1 ? 'prova da banca analisada' : 'provas da banca analisadas'}</span></div><div><b class="num">${tot}</b><span>${tot === 1 ? 'questão classificada por assunto' : 'questões classificadas por assunto'}</span></div><div><b class="num">${cobr} de ${T.length}</b><span>assuntos já foram cobrados</span></div></div>
    </div>
    <div class="cartao">
      <h2>${altas.reduce((a, z) => a + z.n, 0)} dos ${T.length} assuntos respondem por ${altas.reduce((a, z) => a + z.pct, 0)}% das questões</h2>
      <div class="rx-pilha" role="img" aria-label="Parte das questões em cada faixa de frequência">${fx.map(z => `<i style="width:${tot ? z.v / tot * 100 : 0}%;background:${RX_COR[z.f]}"></i>`).join('')}</div>
      <div class="rx-fx">${fx.map(z => `<button style="border-top-color:${RX_COR[z.f]}" data-ac="rx-faixa" data-v="${z.f}" aria-pressed="${S.rxF === z.f}"><b>${RX_NOME[z.f]}</b><span>${z.txt}</span><span class="g num">${z.pct}%</span><span>das questões, em ${plural(z.n, 'assunto', 'assuntos')}</span><div class="trilho verde"><b style="width:${z.feitos / z.n * 100}%"></b></div><span>você concluiu ${z.feitos} de ${z.n}</span></button>`).join('')}</div>
      <small>Toque numa faixa para ver os assuntos dela.</small>
    </div>
    <div class="duas">
      <div class="cartao">
        <div class="linha"><h2>${S.rxF ? `Frequência ${RX_NOME[S.rxF].toLowerCase()}: ${plural(lista.length, 'assunto', 'assuntos')}` : T.length > 10 ? 'Os 10 assuntos mais cobrados' : 'Os assuntos, do mais cobrado ao menos cobrado'}</h2></div>
        <div class="modelos"><button class="chip ${S.rxFalta ? 'sel' : 'neutro'}" data-ac="rx-falta" aria-pressed="${S.rxFalta}">Só o que falta estudar</button>${S.rxF ? `<button class="chip neutro" data-ac="rx-faixa" data-v="${S.rxF}">Ver todas as faixas</button>` : ''}</div>
        <div>${lista.length ? lista.map((x, k) => rxLinha(x, S.rxF ? k + 1 : T.indexOf(x) + 1, max)).join('') : vazio}</div>
      </div>
      <div class="cartao">
        <h2>Por disciplina</h2>
        <div class="modelos" role="group" aria-label="Disciplina">${discs.map(d => `<button class="chip ${dsel === d[0] ? 'sel' : 'neutro'}" data-ac="rx-disc" data-v="${d[0]}" aria-pressed="${dsel === d[0]}">${esc(d[1])}</button>`).join('')}</div>
        <div class="medidores" style="grid-template-columns:1fr 1fr"><div><b class="num">${dv}</b><span>${dv === 1 ? 'questão analisada desta disciplina' : 'questões analisadas desta disciplina'}</span></div>${da.length > 3 ? `<div><b class="num">${dv ? Math.round(top3 / dv * 100) + '%' : '0%'}</b><span>delas vêm dos 3 assuntos mais cobrados</span></div>` : `<div><b class="num">${da.filter(x => x.vezes).length} de ${da.length}</b><span>assuntos desta disciplina já foram cobrados</span></div>`}</div>
        <div>${dl.length ? dl.map(x => rxLinha(x, 0, dmax)).join('') : vazio}</div>
      </div>
    </div>
    ${rxPorque()}
  </div>`;
}
function folhaRaioX() {
  const r = S.rx, x = r.assuntos.find(y => y.id === S.rxAb); if (!x) return '';
  const n = r.provas.length, pp = r.provas.map(p => x.por_prova[p.id] || 0), mx = Math.max(1, ...pp);
  return `<div class="veu" data-ac="rx-fecha"><div class="folha" data-ac="segura" role="dialog" aria-label="Detalhe do assunto">
    <header><div><small>${esc(x.disciplina)}</small><h2>${esc(x.nome)}</h2></div><button class="elo" data-ac="rx-fecha">Fechar</button></header>
    <div class="conversa">
      <div class="modelos"><span class="chip ${RX_CH[x.faixa]}">Frequência ${RX_NOME[x.faixa].toLowerCase()}</span><span class="chip ${RX_SIT[x.estado][1]}">${RX_SIT[x.estado][0]}</span></div>
      <p>${x.vezes ? `Caiu <b>${plural(x.vezes, 'vez', 'vezes')}</b> ${n === 1 ? 'na prova analisada' : `nas ${n} provas analisadas`}. ${RX_ORDEM[x.faixa]}` : `Está no edital, mas não caiu ${n === 1 ? 'na prova analisada' : `em nenhuma das ${n} provas analisadas`}. Fica para o fim do plano, e você não deixa de ver.`}</p>
      ${x.vezes ? `<div>${r.provas.map((p, j) => `<div class="rx-pv"><span>${esc(p.nome)}</span><span class="trilho"><b style="width:${pp[j] / mx * 100}%"></b></span><b class="num">${pp[j]}×</b></div>`).join('')}</div>` : ''}
      <button class="botao sec" data-ac="rx-assunto" data-v="${x.id}">Abrir o assunto</button>
    </div></div></div>`;
}

// ---------- Evolução
function telaEvolucao() {
  const e = S.evo;
  if (!e) return '<div class="topo"><div><div class="rotulo">Evolução</div><h1>Sua faixa</h1></div></div><p class="espera">Carregando…</p>';
  const f = e.faixa, sm = e.semanas;
  return `<div class="topo"><div><div class="rotulo">Evolução</div><h1>${nomeFaixa(f).replace(/^F/, 'F')}</h1></div></div>
  <div class="col-a">
    <div class="cartao luz">${faixa(f.faixa, f.grau, 'g')}
      <div class="trilha">${ORDEM.map(c => `<div class="${c === f.faixa ? 'atual' : ''}"><i style="background:${CORES[c]}"></i>${c}</div>`).join('')}</div>
      <small>Cada semana de plano cumprido vale um grau. A faixa e os graus nunca são perdidos.</small></div>
    <div class="medidores">
      <div><b class="num">${sm.fechadas ? sm.cumpridas + ' de ' + sm.fechadas : e.sequencia}</b><span>${sm.fechadas ? 'semanas de plano cumpridas' : (e.sequencia === 1 ? 'dia seguido de estudo' : 'dias seguidos de estudo')}</span></div>
      <div><b class="num">${pc(e.cobertura)}</b><span>do edital coberto, pelo peso</span></div>
      ${e.diagnostico_pct === null || e.diagnostico_pct === undefined ? `<div><b class="num">${e.assuntos.concluidos} de ${e.assuntos.total}</b><span>assuntos concluídos</span></div>` : `<div><b class="num">${e.diagnostico_pct}%</b><span>de acerto no diagnóstico</span></div>`}
    </div>
    ${cartaoSemana(e.semana)}
    ${typeof cartaoLeitura === 'function' ? cartaoLeitura(e.leitura) : ''}
  </div>
  <div class="col-b">
    <div class="cartao"><div class="linha"><h2>Suas janelas</h2><small>cada dia estudado acende uma</small></div>
      <div class="predio">${e.dias.map(x => `<i class="${x ? 's' : ''}"></i>`).join('')}</div><small>Os últimos 35 dias.</small></div>
    ${e.medidas && e.medidas.length ? `<div class="cartao"><div class="linha"><h2>Suas medidas</h2><small>do ponto de partida até hoje</small></div>
      <div class="barras">${e.medidas.map(m => `<div><span>${esc(m.tipo === 'diagnostico' ? 'Diagnóstico' : m.tipo === 'exame_faixa' ? 'Exame da faixa ' + m.faixa : m.nome)}</span><b class="num" style="text-align:right">${m.pct}%</b><span class="trilho"><b style="width:${m.pct}%"></b></span></div>`).join('')}</div>
      <small>O diagnóstico e o simuladão medem o edital inteiro. O exame de faixa mede só o que você já estudou.</small></div>` : ''}
    ${modoDesk() ? '' : `<div class="cartao"><div class="linha"><span><b>${esc(S.d.eu.nome)}</b><br><small>${esc(S.d.mentoria.nome)}</small></span><button class="pilula" data-ac="sair">Sair</button></div>${(S.ments || []).length > 1 ? '<button class="elo" data-ac="ment-trocar">Trocar de mentoria</button>' : ''}</div>`}
  </div>`;
}

// ---------- Simulados: as três medidas do aluno (diagnóstico, exame de faixa e simuladão da turma)
const barrasDiag = f => `<div class="barras">${f.disciplinas.map(d => `<div><span>${esc(d.nome)}</span><b class="num" style="text-align:right">${d.pct}%</b><span class="trilho"><b style="width:${d.pct}%"></b></span></div>`).join('')}</div>`;
const quandoTxt = iso => { const d = new Date(iso); return d.toLocaleDateString('pt-BR', { weekday: 'long', day: 'numeric', month: 'long' }) + ', às ' + d.toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' }); };
const relogioTxt = s => { s = Math.max(0, Math.floor(s)); const h = Math.floor(s / 3600), m = Math.floor(s % 3600 / 60); return (h ? h + ':' + String(m).padStart(2, '0') : m) + ':' + String(s % 60).padStart(2, '0'); };
function cartaoDiag(d) {
  return !d ? '<div class="cartao"><div class="linha"><h2>Diagnóstico</h2><span class="chip neutro">Em preparação</span></div><small>O diagnóstico desta mentoria ainda não foi publicado.</small></div>'
    : d.feito ? `<div class="cartao"><div class="linha"><h2>Diagnóstico</h2><span class="chip ok">Feito</span></div>
        <small>Seu ponto de partida por disciplina. Toda evolução é comparada com ele.</small>
        <div class="as-m"><div><b class="num">${d.resultado.pct}%</b><span>de acerto no diagnóstico</span></div><div><b class="num">${d.resultado.acertos} de ${d.resultado.itens}</b><span>questões certas</span></div></div>
        ${barrasDiag(d.resultado)}</div>`
    : `<div class="cartao luz"><div class="linha"><h2>Diagnóstico</h2><span class="chip">${d.em_andamento ? 'Em andamento' : 'A fazer'}</span></div>
        <p>${plural(d.itens, 'questão', 'questões')} do edital inteiro, no formato da prova. Ele mostra de onde você está saindo.</p>
        <button class="botao" data-ac="diag">${d.em_andamento ? 'Continuar o diagnóstico' : 'Fazer o diagnóstico'}</button></div>`;
}
function cartaoExame(s) {
  const x = s.exame;
  if (!x) return `<div class="cartao luz">${faixa('preta', s.faixa.grau)}<h2>Você está na faixa preta</h2><small>Edital inteiro coberto e meta batida no simuladão da turma.</small></div>`;
  const barra = `<div class="falta"><div class="linha"><span>Edital coberto</span><b class="num">${pc(x.cobertura)} de ${x.limiar}%</b></div><div class="trilho"><b style="width:${Math.min(100, x.cobertura / x.limiar * 100)}%"></b></div></div>`;
  if (x.pelo_simuladao) return `<div class="cartao"><div class="linha"><h2>Faixa preta</h2><span class="chip ${x.estado === 'aberto' ? '' : 'neutro'}">${x.estado === 'aberto' ? 'No próximo simuladão' : 'Faltam ' + pc(x.falta)}</span></div>
    <p>A faixa preta não tem exame. Ela sai no simuladão da turma, para quem cobriu o edital inteiro e bateu a meta de ${x.meta}% de acerto.</p>${barra}</div>`;
  const chip = { fechado: ['neutro', s.travada ? 'Depois da metodologia' : 'Faltam ' + pc(x.falta)], em_preparacao: ['neutro', 'Em preparação'], aberto: ['ok', 'Liberado'], em_andamento: ['', 'Em andamento'], amanha: ['neutro', 'Nova tentativa amanhã'] }[x.estado];
  const ult = x.ultima ? `<div class="linha"><small>Última tentativa: ${x.ultima.pct}% de acerto${x.ultima.passou ? '' : ', abaixo da meta'}.</small><button class="elo" data-ac="pv-res" data-v="${x.ultima.tentativa_id}">Ver o resultado</button></div>` : '';
  return `<div class="cartao ${x.estado === 'aberto' || x.estado === 'em_andamento' ? 'luz' : ''}"><div class="linha"><h2>Exame da faixa ${x.faixa}</h2><span class="chip ${chip[0]}">${chip[1]}</span></div>
    <p>Só do que você já estudou, misturando o recente com o antigo. Meta de ${x.meta}% de acerto.</p>
    ${x.estado === 'fechado' ? barra : ''}
    ${x.estado === 'em_preparacao' ? '<small>Você já cobriu a parte do edital que a faixa pede. As questões do seu exame estão em preparação.</small>' : ''}
    ${x.estado === 'amanha' ? '<small>Uma nova tentativa abre amanhã, com outro sorteio de questões.</small>' : ''}
    ${x.estado === 'aberto' ? `<div class="as-m"><div><b class="num">${x.itens}</b><span>itens no formato da banca</span></div><div><b class="num">${minOuHoras(x.min)}</b><span>de prova${x.pausa_min ? ', com uma pausa' : ''}</span></div></div><button class="botao" data-ac="pv-exame">Fazer o exame</button>` : ''}
    ${x.estado === 'em_andamento' ? `<button class="botao" data-ac="pv-abre" data-v="${x.tentativa_id}">Continuar o exame</button><small>O relógio da prova continua correndo.</small>` : ''}
    ${ult}</div>`;
}
function cartaoSimuladoes(s) {
  const L = s.simuladoes;
  if (!L.length) return `<div class="cartao"><div class="linha"><h2>Simuladão da turma</h2><span class="chip neutro">A marcar</span></div>
    <p>Prova inteira, igual para todos, no tempo oficial e com uma pausa. O ranking sai no fim, com primeiro nome e inicial.</p><small>A equipe avisa quando a data for marcada.</small></div>`;
  const chip = { marcado: ['neutro', 'Marcado'], aberto: ['ok', 'Aberto'], em_andamento: ['', 'Em andamento'], feito: ['ok', 'Feito'], encerrado: ['neutro', 'Encerrado'] };
  return L.map(x => `<div class="cartao ${x.estado === 'aberto' || x.estado === 'em_andamento' ? 'luz' : ''}"><div class="linha"><h2>${esc(x.nome)}</h2><span class="chip ${chip[x.estado][0]}">${chip[x.estado][1]}</span></div>
    ${x.estado === 'marcado' ? `<p>Abre ${quandoTxt(x.abre_em)}.</p>` : ''}
    ${x.estado === 'aberto' ? `<p>Prova inteira, igual para todos, no tempo oficial${x.pausa_min ? ' e com uma pausa' : ''}. O ranking sai no fim, com primeiro nome e inicial.</p>` : ''}
    ${x.estado === 'marcado' || x.estado === 'aberto' ? `<div class="as-m"><div><b class="num">${x.itens}</b><span>itens no formato da banca</span></div><div><b class="num">${minOuHoras(x.min)}</b><span>de prova</span></div></div>` : ''}
    ${x.estado === 'aberto' ? `${x.fecha_em ? `<small>Fecha ${quandoTxt(x.fecha_em)}. Comece com tempo para terminar antes disso.</small>` : ''}
      ${s.travada ? '<small>Você faz o simuladão depois de terminar a metodologia.</small>' : `<button class="botao" data-ac="pv-sim" data-v="${x.id},tela">Fazer na tela</button><button class="botao sec" data-ac="pv-sim" data-v="${x.id},papel">Imprimir e marcar aqui</button>`}` : ''}
    ${x.estado === 'em_andamento' ? `<button class="botao" data-ac="pv-abre" data-v="${x.tentativa_id}">Continuar a prova</button><small>O relógio da prova continua correndo.</small>` : ''}
    ${x.estado === 'feito' ? `<div class="as-m"><div><b class="num">${x.resultado.pct}%</b><span>de acerto na prova inteira</span></div>${s.formato.desconta ? `<div><b class="num">${x.resultado.liquida}</b><span>pontos líquidos, de ${x.itens}</span></div>` : ''}</div><button class="botao sec" data-ac="pv-res" data-v="${x.tentativa_id}">Ver o resultado e o ranking</button>` : ''}
    ${x.estado === 'encerrado' ? '<small>Este simuladão já fechou e você não fez a prova.</small>' : ''}
  </div>`).join('') + `<div class="cartao"><div class="linha"><small>${s.ranking_oculto ? 'Seu nome não aparece no ranking da turma.' : 'No ranking você aparece com o primeiro nome e a inicial.'}</small><button class="elo" data-ac="rk-nome" data-v="${s.ranking_oculto ? 0 : 1}">${s.ranking_oculto ? 'Mostrar meu nome' : 'Ocultar meu nome'}</button></div></div>`;
}
function telaSimulados() {
  const s = S.sim, topo = '<div class="topo"><div><div class="rotulo">Simulados</div><h1>Prova na tela, com relógio</h1></div></div>';
  if (!s) return topo + '<p class="espera">Carregando…</p>';
  const hist = s.historico || [];
  return `${topo}
  <div class="col-a">${cartaoExame(s)}${cartaoSimuladoes(s)}</div>
  <div class="col-b">${cartaoDiag(s.diagnostico)}
    ${hist.length ? `<div class="cartao"><div class="linha"><h2>Seus exames de faixa</h2></div>${hist.map(h => `<div class="linha"><span>Faixa ${h.faixa} · <b class="num">${h.pct}%</b> <span class="chip ${h.passou ? 'ok' : 'neutro'}">${h.passou ? 'Passou' : 'Abaixo da meta'}</span></span><button class="elo" data-ac="pv-res" data-v="${h.tentativa_id}">Ver</button></div>`).join('')}</div>` : ''}
  </div>`;
}

// ---------- A prova com relógio (exame de faixa e simuladão): na tela, item a item, ou no papel, com cartão-resposta
const PV = { tique: null, fim: 0, pausaFim: 0, emPausa: false, fila: Promise.resolve(), pend: false, entregando: false };
const pvTelaDe = p => p.pausa.em_pausa ? 'pausa' : p.modo === 'papel' ? 'cartao' : 'prova';
const pvOpcoes = q => q.tipo === 'certo_errado' ? ['C', 'E'] : (q.alternativas || []).map(o => o.letra);
function pvRelogio(p) { PV.emPausa = p.pausa.em_pausa; PV.fim = Date.now() + p.restante_seg * 1000; PV.pausaFim = Date.now() + p.pausa.restante_seg * 1000; }
function pvLiga() { clearInterval(PV.tique); PV.tique = setInterval(pvTique, 1000); pvTique(); }
function pvPara() { clearInterval(PV.tique); PV.tique = null; }
function pvTique() {
  const a = S.ass;
  if (!a || a.modo !== 'prova' || !a.pv || !['prova', 'cartao', 'pausa'].includes(a.tela)) { pvPara(); return; }
  const r = el('pv-relogio');
  if (PV.emPausa) {
    const fp = (PV.pausaFim - Date.now()) / 1000;
    if (fp <= 0) { PV.emPausa = false; pvVolta(); return; }
    if (r) r.textContent = 'Pausa · ' + relogioTxt(fp);
    return;
  }
  const s = (PV.fim - Date.now()) / 1000;
  if (r) { r.textContent = relogioTxt(s); r.classList.toggle('fim', s < 300); }
  if (s <= 0) pvEntrega(true);
}
// Redesenha a prova sem perder a posição da rolagem.
function pvRender() {
  const c = document.querySelector('.estudo .corpo'), y = c ? c.scrollTop : 0;
  render();
  const n = document.querySelector('.estudo .corpo'); if (n) n.scrollTop = y;
  pvTique();
}
function pvIntro(a) {
  const x = a.intro, fmt = S.sim && S.sim.formato;
  return `<div class="cartao luz"><h2>${esc(x.nome)}</h2>
    <p>${x.tipo === 'exame' ? `Só entram assuntos que você já concluiu. Com ${x.meta}% de acerto ou mais, você recebe a faixa ${x.faixa}.` : 'Prova inteira, igual para todos. O resultado sai separado entre o que você já estudou e o que ainda não viu, e entra no ranking da turma.'}</p>
    <div class="as-m"><div><b class="num">${x.itens}</b><span>itens no formato da banca</span></div><div><b class="num">${minOuHoras(x.min)}</b><span>de prova</span></div></div>
    <small>O relógio começa quando você toca em começar e não para se você sair do aplicativo. ${x.pausa_min ? `Você tem uma pausa de até ${x.pausa_min} minutos. ` : ''}${fmt && fmt.desconta ? 'Como na prova, item errado desconta um certo: na dúvida, deixe em branco. ' : ''}O gabarito só aparece no fim.</small>
    ${x.modo === 'papel' ? '<small>No modo papel você imprime a prova, resolve à mão e marca as respostas no cartão-resposta da tela.</small>' : ''}
    <button class="botao" data-ac="pv-comeca" ${S.ocupado ? 'disabled' : ''}>Começar a prova</button></div>`;
}
const pvMapa = a => `<div class="pv-mapa" role="group" aria-label="Itens da prova">${a.pv.itens.map((x, k) => `<button data-ac="pv-vai" data-v="${k}" class="${x.resposta ? 'm' : ''} ${k === a.i ? 'a' : ''}" aria-label="Item ${k + 1}${x.resposta ? ', marcado' : ', em branco'}">${k + 1}</button>`).join('')}</div>`;
function pvRodape(a) {
  const p = a.pv;
  return `<div class="pv-fim">${p.pausa.disponivel ? `<button class="botao sec" data-ac="pv-pausa" ${S.ocupado ? 'disabled' : ''}>Pausar · até ${p.pausa.max_min} min</button>` : ''}<button class="botao" data-ac="pv-entrega">Entregar a prova</button></div>`;
}
function pvItem(a) {
  const L = a.pv.itens, q = L[a.i], ce = q.tipo === 'certo_errado', marc = L.filter(x => x.resposta).length, sel = v => q.resposta === v ? 'sel-n' : '';
  return `<div class="linha"><small>Item ${a.i + 1} de ${L.length} · ${esc(q.disciplina)}</small><small class="num fixo">${marc} de ${L.length} marcados</small></div>
    <div class="trilho"><b style="width:${marc / L.length * 100}%"></b></div>
    ${q.apoio ? `<div class="apoio">${esc(q.apoio)}</div>` : ''}
    <p class="enun">${esc(q.enunciado)}</p>
    ${ce ? `<div class="dois">${[['C', 'Certo'], ['E', 'Errado']].map(o => `<button data-ac="pv-marca" data-v="${o[0]}" class="${sel(o[0])}" aria-pressed="${q.resposta === o[0]}">${o[1]}</button>`).join('')}</div>`
      : `<div class="alts">${q.alternativas.map(o => `<button data-ac="pv-marca" data-v="${o.letra}" class="${sel(o.letra)}" aria-pressed="${q.resposta === o.letra}"><b>${o.letra}</b><span>${esc(o.texto)}</span></button>`).join('')}</div>`}
    <small>${q.resposta ? 'Toque de novo na resposta para deixar o item em branco.' : 'Sem marcação, o item fica em branco.'}</small>
    <div class="pv-nav"><button class="botao sec" data-ac="pv-vai" data-v="${a.i - 1}" ${a.i ? '' : 'disabled'}>Anterior</button><button class="botao sec" data-ac="pv-vai" data-v="${a.i + 1}" ${a.i < L.length - 1 ? '' : 'disabled'}>Próximo</button></div>
    <div class="so-cel"><button class="elo" data-ac="pv-todos" style="align-self:flex-start">${a.mapa ? 'Esconder os itens' : 'Ver todos os itens'}</button>${a.mapa ? pvMapa(a) : ''}</div>
    ${pvRodape(a)}`;
}
function pvCartao(a) {
  const L = a.pv.itens, marc = L.filter(x => x.resposta).length;
  return `<div class="cartao"><div class="linha"><h2>Cartão-resposta</h2><small class="num" id="pv-conta">${marc} de ${L.length} marcados</small></div>
      <small>Imprima a prova, resolva no papel e marque aqui. Item sem marcação fica em branco. Toque de novo para desmarcar.</small>
      <button class="botao sec" data-ac="pv-imprime">Imprimir a prova</button></div>
    <div class="pv-cr">${L.map((q, k) => `<div><b class="num">${k + 1}</b>${pvOpcoes(q).map(o => `<button data-ac="pv-cr" data-v="${k},${o}" class="${q.resposta === o ? 'sel' : ''}" aria-pressed="${q.resposta === o}">${o}</button>`).join('')}</div>`).join('')}</div>
    ${pvRodape(a)}`;
}
const pvPausaTela = a => `<div class="feito-g"><span class="chip">Prova em pausa</span><h1>O relógio da prova está parado</h1>
    <p class="suave">As questões ficam escondidas durante a pausa. Ela dura até ${a.pv.pausa.max_min} minutos: quando acabar, o relógio volta a correr sozinho.</p></div>
  <button class="botao" data-ac="pv-volta" ${S.ocupado ? 'disabled' : ''}>Voltar para a prova</button>`;
function pvConfirma(a) {
  const L = a.pv.itens, branco = L.filter(x => !x.resposta).length;
  return `<div class="veu" data-ac="pv-nao"><div class="folha" data-ac="segura" role="dialog" aria-label="Entregar a prova">
    <header><div><h2>Entregar a prova?</h2><small>${branco ? plural(branco, 'item fica', 'itens ficam') + ' em branco.' : 'Todos os itens estão marcados.'} Depois de entregar não dá para mudar.</small></div><button class="elo" data-ac="pv-nao">Fechar</button></header>
    <div class="miolo-f" style="padding:0 18px 18px;display:flex;flex-direction:column;gap:8px"><button class="botao" data-ac="pv-entrega-ok">Entregar agora</button><button class="botao sec" data-ac="pv-nao">Voltar para a prova</button></div></div></div>`;
}
function pvGabarito(a) {
  const r = a.res;
  if (!r.gabarito) return r.gabarito_em ? `<div class="cartao"><div class="linha"><h2>Gabarito comentado</h2><span class="chip neutro">Depois que fechar</span></div><small>Sai quando o simuladão fechar, ${quandoTxt(r.gabarito_em)}, para a prova continuar igual para todos.</small></div>` : '';
  const erros = r.gabarito.filter(x => !x.acertou), lista = a.todos ? r.gabarito : erros;
  const txt = (x, v) => x.tipo === 'certo_errado' ? (v === 'C' ? 'certo' : 'errado') : 'a letra ' + v;
  return `<div class="cartao"><div class="linha"><h2>Gabarito comentado</h2><button class="elo" data-ac="pv-gab">${a.todos ? 'Só o que não acertei' : 'Ver todos os itens'}</button></div>
    ${lista.length ? '' : '<small>Você acertou todos os itens.</small>'}
    ${lista.map(x => `<div class="gab ${x.acertou ? 'c' : x.resposta === '-' ? '' : 'e'}"><div class="linha"><b>Item ${x.ordem} · ${esc(x.disciplina)}</b><span class="chip ${x.acertou ? 'ok' : 'neutro'}">${x.acertou ? 'Certa' : x.resposta === '-' ? 'Em branco' : 'Errada'}</span></div>
      <small>${esc(x.assunto)}</small>${x.apoio ? `<div class="apoio">${esc(x.apoio)}</div>` : ''}<p>${esc(x.enunciado)}</p>
      ${x.alternativas ? `<small>${x.alternativas.map(o => `<b>${o.letra})</b> ${esc(o.texto)}`).join('<br>')}</small>` : ''}
      <small><b>Gabarito: ${txt(x, x.gabarito)}.</b> ${x.resposta === '-' ? 'Você deixou em branco.' : 'Você marcou ' + txt(x, x.resposta) + '.'} ${esc(x.comentario || '')}</small></div>`).join('')}</div>`;
}
function pvFim(a) {
  const r = a.res, ex = r.tipo === 'exame_faixa';
  const cab = r.faixa_nova ? `<div class="feito-g"><div class="pv-faixa">${faixa(r.faixa_nova, 0, 'g')}</div><span class="chip ok">Faixa ${r.faixa_nova}</span><h1>${r.pct}% de acerto</h1>
      <p class="suave">Você bateu a meta de ${r.meta}% e chegou à faixa ${r.faixa_nova}. A faixa nunca é perdida.</p></div>`
    : `<div class="feito-g"><i></i><span class="chip ${r.passou ? 'ok' : 'neutro'}">${r.passou ? 'Meta batida' : 'Abaixo da meta'}</span><h1>${r.pct}% de acerto</h1>
      <p class="suave">${r.passou ? `Você bateu a meta de ${r.meta}% de acerto.` : `A meta é ${r.meta}% de acerto. Os assuntos já estudados em que você foi pior voltam para a sua revisão de amanhã.${ex ? ' Uma nova tentativa abre amanhã, com outro sorteio de questões.' : ''}`}</p></div>`;
  const e = r.estudado, rk = r.ranking;
  return `${cab}
    <div class="medidores"><div><b class="num">${r.acertos}</b><span>${r.acertos === 1 ? 'certa' : 'certas'}</span></div><div><b class="num">${r.erros}</b><span>${r.erros === 1 ? 'errada' : 'erradas'}</span></div><div><b class="num">${r.em_branco}</b><span>em branco</span></div></div>
    ${r.liquida !== null ? `<div class="cartao"><div class="linha"><span>Nota líquida, como na prova</span><b class="num">${r.liquida} de ${r.itens}</b></div><small>Na banca, cada item errado desconta um certo. A meta olha o acerto: ${r.acertos} de ${r.itens}.</small></div>` : ''}
    ${e ? `<div class="cartao"><div class="linha"><h2>O que você já estudou e o que ainda não viu</h2></div><div class="as-m"><div><b class="num">${e.ja.itens ? e.ja.pct + '%' : 'sem itens'}</b><span>de acerto no que você já estudou${e.ja.itens ? ` (${plural(e.ja.itens, 'item', 'itens')})` : ''}</span></div><div><b class="num">${e.nao.itens ? e.nao.pct + '%' : 'sem itens'}</b><span>no que você ainda não viu${e.nao.itens ? ` (${plural(e.nao.itens, 'item', 'itens')})` : ''}</span></div></div><small>A parte que você ainda não viu é esperada mais baixa. O que mede o seu estudo é a primeira.</small></div>` : ''}
    ${rk ? `<div class="cartao"><div class="linha"><h2>Ranking da turma</h2><span class="chip ${rk.final ? 'ok' : 'neutro'}">${rk.final ? 'Final' : 'Parcial'}</span></div>
      <p>Você está em <b>${rk.posicao}º</b> de ${rk.de}.</p>
      <div class="rk">${rk.lista.map(x => `<div class="${x.eu ? 'eu' : ''}"><b class="num">${x.pos}º</b><span>${esc(x.nome)}${x.eu ? ' (você)' : ''}</span><b class="num">${x.liquida !== null ? x.liquida + ' pts' : x.pct + '%'}</b></div>`).join('')}</div>
      ${rk.final ? '' : '<small>O ranking fecha junto com a prova.</small>'}</div>` : ''}
    <div class="cartao"><div class="linha"><h2>Por disciplina</h2></div>${barrasDiag(r)}</div>
    ${pvGabarito(a)}
    <button class="botao" data-ac="as-fecha">Voltar</button>`;
}
function pvTela(a) {
  if (a.erro) return `<p class="erro-f">${esc(a.erro)}</p>`;
  return a.tela === 'intro' ? pvIntro(a) : a.tela === 'prova' ? pvItem(a) : a.tela === 'cartao' ? pvCartao(a) : a.tela === 'pausa' ? pvPausaTela(a) : a.tela === 'fim' ? pvFim(a)
    : `<p class="espera">${a.tela === 'entregando' ? 'Entregando a prova…' : 'Abrindo a prova…'}</p>`;
}
function telaProva(a, anima) {
  const aberta = ['prova', 'cartao', 'pausa'].includes(a.tela), x = a.pv || a.res || a.intro || {};
  const rot = x.tipo === 'simuladao' ? 'Simuladão da turma' : 'Exame de faixa';
  return `<div class="estudo${anima}"><header><button class="voltar" data-ac="as-fecha">← ${aberta ? 'Sair (o relógio continua)' : 'Voltar'}</button>
      <div class="linha"><div><small style="color:var(--luz);font-weight:700">${rot}</small><h2 style="margin-top:4px">${esc(x.nome || '')}</h2></div>${aberta ? '<b class="pv-relogio num" id="pv-relogio" role="timer"></b>' : ''}</div></header>
    <div class="miolo"><div class="corpo">${pvTela(a)}</div><aside class="ao-lado">${a.tela === 'prova' ? `<h2>Itens da prova</h2><small>Em azul, os que você já marcou.</small>${pvMapa(a)}` : ''}</aside></div>
    ${a.confirma ? pvConfirma(a) : ''}</div>`;
}

// ---------- Prova: ações
function pvAbreTela() { vidFecha(); pvPara(); return S.ass = { modo: 'prova', tela: 'abre', intro: null, pv: null, res: null, i: 0, mapa: false, confirma: false, todos: false, erro: '', anima: true }; }
async function pvExame() {
  const a = pvAbreTela(); render();
  try {
    if (!S.sim) S.sim = await api('simulados');
    const x = S.sim.exame;
    if (!x || x.pelo_simuladao || x.estado !== 'aberto') { if (x && x.estado === 'em_andamento') return pvAbre(x.tentativa_id); throw new Error('O exame de faixa não está aberto agora.'); }
    a.intro = { tipo: 'exame', nome: 'Exame da faixa ' + x.faixa, faixa: x.faixa, itens: x.itens, min: x.min, pausa_min: x.pausa_min, meta: x.meta }; a.tela = 'intro';
  } catch (e) { a.erro = e.message; }
  if (S.ass === a) render();
}
function pvSim(v) {
  const [id, modo] = v.split(','), x = S.sim && S.sim.simuladoes.find(z => z.id === id);
  if (!x) return;
  const a = pvAbreTela();
  a.intro = { tipo: 'simuladao', id, modo, nome: x.nome, itens: x.itens, min: x.min, pausa_min: x.pausa_min, meta: x.meta }; a.tela = 'intro'; render();
}
async function pvComeca() {
  const a = S.ass, x = a.intro;
  if (S.ocupado) return;
  S.ocupado = true; render();
  try {
    const r = await api(x.tipo === 'exame' ? 'exame-iniciar' : 'simulado-iniciar', x.tipo === 'exame' ? {} : { simulado_id: x.id, modo: x.modo });
    S.ocupado = false; await pvCarrega(a, r.tentativa_id); return;
  } catch (e) { torrada(e.message); }
  S.ocupado = false;
  if (S.ass === a) render();
}
async function pvCarrega(a, tid) {
  try {
    const r = await api('prova', { tentativa_id: tid });
    if (r.concluida) { a.res = (await api('prova-resultado', { tentativa_id: tid })).resultado; a.tela = 'fim'; }
    else {
      a.pv = r.prova; a.i = Math.max(0, r.prova.itens.findIndex(x => !x.resposta)); a.tela = pvTelaDe(r.prova);
      PV.fila = Promise.resolve(); PV.pend = false; PV.entregando = false; pvRelogio(r.prova);
    }
  } catch (e) { a.erro = e.message; }
  if (S.ass !== a) return;
  render();
  if (a.pv && a.tela !== 'fim') pvLiga();
}
async function pvAbre(tid) { const a = pvAbreTela(); render(); await pvCarrega(a, tid); }
async function pvResultado(tid) {
  const a = pvAbreTela(); render();
  try { a.res = (await api('prova-resultado', { tentativa_id: tid })).resultado; a.tela = 'fim'; } catch (e) { a.erro = e.message; }
  if (S.ass === a) render();
}
// Cada marcação vai para o servidor na hora, em fila, para nada se perder se o aluno fechar o aplicativo.
function pvEnvia(rs) {
  const a = S.ass, tid = a.pv.tentativa_id;
  PV.fila = PV.fila.then(() => api('prova-marcar', { tentativa_id: tid, respostas: rs }))
    .then(r => { if (r.encerrada && S.ass === a) pvEntrega(true); })
    .catch(() => { PV.pend = true; torrada('Não consegui salvar a última marcação. Ela vai junto quando você entregar a prova.'); });
}
function pvMarca(v) {
  const a = S.ass, q = a.pv.itens[a.i];
  q.resposta = q.resposta === v ? null : v;
  pvEnvia([{ id: q.id, r: q.resposta }]); pvRender();
}
function pvMarcaCartao(v) {
  const [k, o] = v.split(','), a = S.ass, q = a.pv.itens[+k];
  q.resposta = q.resposta === o ? null : o;
  pvEnvia([{ id: q.id, r: q.resposta }]);
  // Só a linha muda na tela, para o cartão não voltar ao topo a cada toque.
  document.querySelectorAll(`[data-ac="pv-cr"][data-v^="${k},"]`).forEach(b => { const s = b.dataset.v === k + ',' + q.resposta; b.classList.toggle('sel', s); b.setAttribute('aria-pressed', s); });
  const c = el('pv-conta'); if (c) c.textContent = a.pv.itens.filter(x => x.resposta).length + ' de ' + a.pv.itens.length + ' marcados';
}
function pvVai(k) { const a = S.ass; a.i = Math.max(0, Math.min(a.pv.itens.length - 1, +k)); render(); pvTique(); }
async function pvPausa() {
  const a = S.ass;
  if (S.ocupado) return;
  S.ocupado = true;
  try {
    await PV.fila;
    const r = await api('prova-pausa', { tentativa_id: a.pv.tentativa_id });
    if (r.encerrada) { S.ocupado = false; return pvEntrega(true); }
    a.pv.restante_seg = r.restante_seg; a.pv.pausa = r.pausa; a.tela = pvTelaDe(a.pv); pvRelogio(a.pv);
  } catch (e) { torrada(e.message); }
  S.ocupado = false;
  if (S.ass === a) pvRender();
}
async function pvVolta() {
  const a = S.ass;
  if (!a || !a.pv || S.ocupado) return;
  S.ocupado = true;
  try {
    const r = await api('prova-pausa', { tentativa_id: a.pv.tentativa_id, voltar: true });
    if (r.encerrada) { S.ocupado = false; return pvEntrega(true); }
    a.pv.restante_seg = r.restante_seg; a.pv.pausa = r.pausa; a.tela = pvTelaDe(a.pv); pvRelogio(a.pv);
  } catch (e) { torrada(e.message); PV.emPausa = false; }
  S.ocupado = false;
  if (S.ass === a) pvRender();
}
async function pvEntrega(tempoAcabou) {
  const a = S.ass;
  if (!a || !a.pv || PV.entregando) return;
  PV.entregando = true; pvPara();
  const volta = pvTelaDe(a.pv), tid = a.pv.tentativa_id;
  a.confirma = false; a.tela = 'entregando'; render();
  try {
    await PV.fila;
    if (PV.pend && !tempoAcabou) { try { await api('prova-marcar', { tentativa_id: tid, respostas: a.pv.itens.map(x => ({ id: x.id, r: x.resposta || null })) }); } catch (e) { /* a entrega segue com o que o servidor já tem */ } }
    a.res = (await api('prova-entregar', { tentativa_id: tid })).resultado; a.tela = 'fim';
    if (tempoAcabou) torrada('O tempo da prova acabou. Ela foi entregue com o que estava marcado.');
    S.sim = null; atualizaFundo();
  } catch (e) { torrada(e.message); a.tela = volta; }
  PV.entregando = false;
  if (S.ass !== a) return;
  render();
  if (a.tela !== 'fim') pvLiga();
}
// A prova para imprimir: só o enunciado, numerado, com espaço para marcar. As respostas vão no cartão da tela.
function pvImprime() {
  const p = S.ass.pv;
  let d = el('impressao');
  if (!d) { d = document.createElement('div'); d.id = 'impressao'; document.body.appendChild(d); }
  d.className = '';
  let disc = '';
  d.innerHTML = `<h1>${esc(p.nome)}</h1><p>${p.itens.length} itens · ${minOuHoras(p.duracao_min)} de prova · ${esc(S.d.mentoria.nome)}. Marque as respostas no cartão-resposta do aplicativo.</p>` + p.itens.map((q, k) => {
    const cab = q.disciplina !== disc ? `<h2>${esc(q.disciplina)}</h2>` : ''; disc = q.disciplina;
    return `${cab}<div class="it">${q.apoio ? `<p class="ap">${esc(q.apoio)}</p>` : ''}<p><b>${k + 1}.</b> ${esc(q.enunciado)}</p>${q.tipo === 'certo_errado' ? '<p class="op">( ) Certo &nbsp;&nbsp; ( ) Errado</p>' : `<p class="op">${q.alternativas.map(o => `( ) <b>${o.letra})</b> ${esc(o.texto)}`).join('<br>')}</p>`}</div>`;
  }).join('');
  window.print();
}
async function nomeNoRanking(v) {
  try { const r = await api('ranking-nome', { ocultar: v === '1' }); if (S.sim) S.sim.ranking_oculto = r.ranking_oculto; torrada(r.ranking_oculto ? 'Seu nome não aparece mais no ranking.' : 'Seu nome volta a aparecer no ranking.'); }
  catch (e) { torrada(e.message); }
  S.manter = true; render();
}

// ---------- Metodologia: os três passos, em vídeo, antes da matéria
function ladoEntrada() {
  const e = S.d.entrada, s = S.d.semana;
  return `${e.total ? `<div class="cartao"><div class="linha"><h2>Metodologia</h2><b class="num">${e.feitas}/${e.total}</b></div><div class="trilho"><b style="width:${e.feitas / e.total * 100}%"></b></div>
      <small>${e.travada ? `A matéria do edital abre quando você terminar ${oQueFalta(e)}.` : 'Metodologia concluída. A matéria do edital está aberta.'}</small></div>` : ''}
    <div class="cartao"><div class="linha"><h2>Sua semana</h2><b class="num">${hm(s.feito_min)} de ${hm(s.carga_min)}</b></div><div class="trilho ${s.meta_min && s.feito_min >= s.meta_min ? 'verde' : ''}"><b style="width:${s.carga_min ? Math.min(100, s.feito_min / s.carga_min * 100) : 0}%"></b></div>
      <small>O tempo das aulas da metodologia e do diagnóstico conta na sua semana, que vale com ${s.pct}% da carga, ou ${hm(s.meta_min)}.</small></div>`;
}
function psLista(a) {
  const ps = a.met.passos, p = ps[a.n - 1];
  const tot = p.aulas.reduce((x, v) => x + Math.round((v.duracao_seg || 0) / 60), 0);
  return `<div class="linha" style="justify-content:flex-start;flex-wrap:wrap"><span class="chip ${p.completo ? 'ok' : p.aberto ? '' : 'neutro'}">${p.completo ? (p.confirmado ? 'Você já assistiu' : 'Passo concluído') : p.aberto ? `${p.feitas} de ${plural(p.total, 'aula', 'aulas')}` : 'Abre depois do Passo ' + passoAntes(ps, p)}</span></div>
    ${p.pode_confirmar ? `<div class="cartao"><h2>Já assistiu a este passo?</h2><small>Se você veio de outra turma e já assistiu às aulas de ${esc(p.nome)}, confirme aqui e siga em frente.</small><button class="botao sec" data-ac="ps-ja">Já assisti a este passo</button></div>` : ''}
    <div class="cartao ${p.aberto && !p.completo ? 'luz' : ''}"><div class="linha"><h2>Aulas</h2><small class="num">${plural(p.total, 'aula', 'aulas')}${tot ? ' · ' + minOuHoras(tot) : ''}</small></div>
      <div>${p.aulas.map((v, k) => `<button class="as-vid ${v.concluida ? 'visto' : ''}" data-ac="ps-vid" data-v="${k}" ${p.aberto ? '' : 'disabled'}><i>${v.concluida ? '✓' : '▶'}</i><span><b>${k + 1}. ${esc(v.titulo)}</b><small class="num">${v.duracao_seg ? Math.round(v.duracao_seg / 60) + ' min' : ''}${v.concluida ? ' · <span class="ja">aula assistida</span>' : v.segundos ? ' · assistido até ' + Math.floor(v.segundos / 60) + ' min' : ''}</small></span><small>${v.concluida ? 'Rever' : p.aberto ? 'Assistir' : ''}</small></button>`).join('')}</div>
      <small>${p.aberto ? 'A aula fica concluída sozinha quando você assiste até o fim. O tempo conta na sua semana.' : 'Este passo abre quando você terminar o passo anterior.'}</small></div>
    <div class="so-cel">${ladoEntrada()}</div>`;
}
function psVideo(a) {
  const v = a.met.passos[a.n - 1].aulas[a.vid];
  return `<h2>${a.vid + 1}. ${esc(v.titulo)}</h2>
    <div class="as-tela"><iframe src="${CONFIG.player}/embed/${encodeURIComponent(v.codigo || '')}" title="Aula da metodologia" allow="autoplay; fullscreen; picture-in-picture" allowfullscreen></iframe></div>
    <small class="num" id="as-tempo">${tempoVideo(v)}</small>
    <div id="as-depois">${depoisDaAula(a)}</div>`;
}
function depoisDaAula(a) {
  const ps = a.met.passos, p = ps[a.n - 1], v = p.aulas[a.vid];
  if (!v.concluida) return '<p class="nota"><b>Como esta aula conta.</b> Ela fica concluída sozinha quando você assiste até o fim, e o tempo entra nas horas da sua semana.</p>';
  const k = p.aulas.findIndex(x => !x.concluida), vistas = p.aulas.filter(x => x.concluida).length;
  if (k >= 0) return `<div class="cartao luz"><h2>Aula concluída</h2><p>${vistas} de ${plural(p.total, 'aula', 'aulas')} do Passo ${p.n}.</p><button class="botao" data-ac="ps-vid" data-v="${k}">Próxima aula</button><button class="botao sec" data-ac="ps-volta">Ver as aulas do passo</button></div>`;
  const prox = ps.find(x => x.n > p.n && x.total && !x.completo);
  return `<div class="cartao luz"><h2>Passo ${p.n} concluído</h2><p>Você terminou ${esc(p.nome)}.${prox ? ` O próximo é o Passo ${prox.n}, ${esc(prox.nome)}.` : ''}</p>
    ${prox ? `<button class="botao" data-ac="passo" data-v="${prox.n}">Ir para o Passo ${prox.n}</button>` : ''}<button class="botao ${prox ? 'sec' : ''}" data-ac="as-fecha">${rotVolta()}</button></div>`;
}

// ---------- Diagnóstico: sem gabarito durante a prova; o resultado sai no fim, por disciplina
function dgIntro() {
  const d = S.d.entrada.diagnostico;
  return `<div class="cartao luz"><h2>Seu ponto de partida</h2>
      <p>São ${plural(d.itens, 'questão', 'questões')} do edital inteiro, no formato da prova. O diagnóstico não vale nota e você ainda não precisa saber a matéria: ele mostra de onde você está saindo, e toda a sua evolução vai ser comparada com ele.</p>
      <div class="as-m"><div><b class="num">${d.itens}</b><span>${d.itens === 1 ? 'questão' : 'questões'}</span></div><div><b class="num">${minOuHoras(d.min)}</b><span>de tempo previsto</span></div></div>
      <small>Se não souber uma questão, marque "Não sei": chutar atrapalha a medida. Você pode parar e continuar depois. O resultado sai no fim, por disciplina.</small>
      <button class="botao" data-ac="dg-comeca">${d.em_andamento ? `Continuar · ${d.respondidas} de ${d.itens} respondidas` : 'Começar o diagnóstico'}</button></div>
    <div class="so-cel">${ladoEntrada()}</div>`;
}
function dgItens(a) {
  const L = a.dg.itens, q = L[a.i], feitas = L.filter(x => x.resposta !== undefined).length, ce = q.tipo === 'certo_errado', sel = v => a.sel === v ? 'sel-n' : '';
  return `<div class="linha"><small>Questão ${a.i + 1} de ${L.length} · ${ce ? 'julgue como certo ou errado' : 'marque a alternativa correta'}</small></div>
    <div class="trilho"><b style="width:${feitas / L.length * 100}%"></b></div>
    ${q.apoio ? `<div class="apoio">${esc(q.apoio)}</div>` : ''}
    <p class="enun">${esc(q.enunciado)}</p>
    ${ce ? `<div class="dois">${[['C', 'Certo'], ['E', 'Errado']].map(o => `<button data-ac="dg-sel" data-v="${o[0]}" class="${sel(o[0])}">${o[1]}</button>`).join('')}</div>`
      : `<div class="alts">${q.alternativas.map(o => `<button data-ac="dg-sel" data-v="${o.letra}" class="${sel(o.letra)}"><b>${o.letra}</b><span>${esc(o.texto)}</span></button>`).join('')}</div>`}
    <button class="botao sec ${sel('-')}" data-ac="dg-sel" data-v="-">Não sei</button>
    <button class="botao" data-ac="dg-prox" ${a.sel === null || S.ocupado ? 'disabled' : ''}>${feitas >= L.length - 1 ? 'Concluir o diagnóstico' : 'Confirmar e seguir'}</button>
    <small>O gabarito não aparece agora. O resultado sai no fim, por disciplina.</small>`;
}
function dgFim(a) {
  const f = a.dg.fim;
  return `<div class="feito-g"><i></i><span class="chip ok">Diagnóstico feito</span><h1>${f.pct}% de acerto</h1>
      <p class="suave">${f.acertos} de ${f.itens} questões certas${f.em_branco ? ` e ${f.em_branco} em branco` : ''}. Este é o seu ponto de partida: toda a sua evolução vai ser comparada com ele.</p></div>
    <div class="cartao"><div class="linha"><h2>Por disciplina</h2></div>${barrasDiag(f)}</div>
    <button class="botao" data-ac="as-fecha">${rotVolta()}</button>`;
}

// ---------- Assunto: videoaula, perguntas e resultado
const CHIP_ESTADO = { concluido: ['Assunto concluído', 'ok'], no_plano: ['No seu plano', ''], em_producao: ['Fora do plano por enquanto', 'neutro'] };
function asMedidores() {
  const d = S.d, s = d.semana, f = d.faixa;
  return `<div class="cartao"><div class="linha"><h2>Edital coberto</h2><b class="num">${pc(d.cobertura)}</b></div><div class="trilho"><b style="width:${f.limiar ? Math.min(100, d.cobertura / f.limiar * 100) : 100}%"></b></div>
      <small>Só anda quando você responde as perguntas do assunto.${f.proxima && d.cobertura < f.limiar ? ` Faltam ${pc(Math.round((f.limiar - d.cobertura) * 10) / 10)} para o exame da faixa ${f.proxima}.` : ''}</small></div>
    <div class="cartao"><div class="linha"><h2>Sua semana</h2><b class="num">${hm(s.feito_min)} de ${hm(s.carga_min)}</b></div><div class="trilho ${s.meta_min && s.feito_min >= s.meta_min ? 'verde' : ''}"><b style="width:${s.carga_min ? Math.min(100, s.feito_min / s.carga_min * 100) : 0}%"></b></div>
      <small>${TEMPO_CONTA} A semana vale com ${s.pct}% da carga, ou ${hm(s.meta_min)}.</small></div>`;
}
function asInicio(a) {
  const x = a.d.assunto, vs = a.d.videos, pacote = x.estado !== 'em_producao', feito = x.estado === 'concluido', n = S.d.numeros, au = a.d.aula;
  const tot = vs.reduce((s, v) => s + Math.round((v.duracao_seg || 0) / 60), 0);
  if (a.d.travado) return `<div class="linha" style="justify-content:flex-start;flex-wrap:wrap"><span class="chip neutro">Abre depois da metodologia</span></div>
    <div class="cartao luz"><h2>Primeiro, ${oQueFalta(S.d.entrada)}</h2><p>A matéria do edital abre quando você terminar ${oQueFalta(S.d.entrada)}. Este assunto fica esperando por você aqui.</p><button class="botao" data-ac="as-met">Continuar de onde parei</button></div>`;
  return `<div class="linha" style="justify-content:flex-start;flex-wrap:wrap"><span class="chip ${CHIP_ESTADO[x.estado][1]}">${CHIP_ESTADO[x.estado][0]}</span></div>
    ${feito ? `<div class="cartao" style="border-color:rgba(31,122,58,.5);background:var(--certo-fraco)"><h2>Assunto concluído ${x.porta === 'aula' ? 'pela aula interativa' : x.porta === 'video' ? 'pelo vídeo e pelas perguntas' : 'pelas perguntas'}</h2><p>${x.porta === 'aula' ? `Você fechou todos os blocos da aula${au ? ' e acertou ' + x.acertos + ' de ' + au.blocos + ' de primeira' : ''}.` : `Você acertou ${x.acertos} das ${n.perguntas} perguntas.`} Este assunto já conta no seu edital coberto.</p></div>` : ''}
    ${feito ? asFixacao(a) : ''}
    ${au ? `<div class="cartao ${!feito && !au.concluida ? 'luz' : ''}"><div class="linha"><h2>Aula interativa</h2>${au.concluida ? '<span class="chip ok">concluída</span>' : pacote && !feito ? '<span class="chip">É a tarefa da sua missão</span>' : `<small class="num">${plural(au.blocos, 'bloco', 'blocos')} · ${au.min} min</small>`}</div>
      <small>${plural(au.blocos, 'bloco curto', 'blocos curtos')}, com uma pergunta ao fim de cada um. Cerca de ${au.min} minutos.${au.feitos && !au.concluida ? ` Você parou no bloco ${au.feitos + 1}.` : ''}</small>
      <button class="botao ${au.concluida || feito ? 'sec' : ''}" data-ac="as-aula">${au.concluida ? 'Rever a aula' : au.feitos ? 'Continuar a aula' : 'Começar a aula'}</button>${au.concluida ? '<button class="botao sec" data-ac="as-apostila">Abrir a apostila em PDF</button>' : ''}</div>`
    : `<div class="cartao"><div class="linha"><h2>Aula interativa</h2><span class="chip neutro">Em produção</span></div><small>A aula em blocos deste assunto ainda está sendo feita. ${pacote && vs.length ? 'Enquanto isso, a videoaula é o caminho do seu plano.' : 'Quando ficar pronta, ela entra na sua missão.'}</small></div>`}
    <div class="cartao ${pacote && !feito && vs.length && !au ? 'luz' : ''}"><div class="linha"><h2>Videoaula do professor</h2>${pacote && !feito && vs.length && !au ? '<span class="chip">É o caminho do seu plano</span>' : vs.length ? `<small class="num">${vs.length === 1 ? '1 vídeo' : vs.length + ' vídeos'}${tot ? ' · ' + minOuHoras(tot) : ''}</small>` : ''}</div>
      ${vs.length ? `<div>${vs.map((v, k) => `<button class="as-vid ${v.concluida ? 'visto' : ''}" data-ac="as-vid" data-v="${k}"><i>${v.concluida ? '✓' : '▶'}</i><span><b>${esc(v.titulo)}</b><small class="num">${v.duracao_seg ? Math.round(v.duracao_seg / 60) + ' min' : ''}${v.concluida ? ' · <span class="ja">você já assistiu esta aula</span>' : v.segundos ? ' · assistido até ' + Math.floor(v.segundos / 60) + ' min' : ''}${v.outros.length ? '<br>Também trata de: ' + esc(v.outros.join(', ')) : ''}</small></span><small>${v.concluida ? 'Rever' : 'Assistir'}</small></button>`).join('')}</div>
      <small>${pacote ? 'Ao fim do vídeo vêm as perguntas do assunto. É a resposta que faz o seu edital andar.' : 'O tempo de vídeo conta na sua semana. As perguntas deste assunto estão em preparação.'}</small>`
      : '<small>Ainda não há videoaula ligada a este assunto.</small>'}</div>
    ${pacote && !feito ? `<div class="cartao"><div class="linha"><h2>${x.perguntas_em_aberto ? 'Perguntas em andamento' : 'Já sabe este assunto?'}</h2><small>${n.perguntas} perguntas</small></div><small>${x.perguntas_em_aberto ? 'Você começou as perguntas deste assunto e ainda não terminou.' : `Você pode ir direto para as perguntas. Quem acerta ${n.corte} das ${n.perguntas} conclui o assunto, com ou sem aula.`}</small><button class="botao sec" data-ac="as-perg">${x.perguntas_em_aberto ? 'Continuar as perguntas' : 'Responder as perguntas'}</button></div>` : ''}
    ${!pacote ? `<p class="nota"><b>Por que este assunto ainda não está no seu plano.</b> Um assunto só entra no plano quando tem explicação e perguntas prontas. ${vs.length ? 'A videoaula já pode ser assistida, e o assunto entra sozinho quando as perguntas chegarem.' : 'Ele entra sozinho quando ficar pronto.'}</p>` : ''}
    <div class="so-cel">${asMedidores()}</div>`;
}
// Depois de concluído, o assunto segue em três frentes: as questões no formato da banca, a revisão e os cartões.
function asFixacao(a) {
  const q = a.d.questoes, r = a.d.revisao, k = a.d.cartoes, n = S.d.numeros;
  const etapas = `<div class="linha" style="justify-content:flex-start;gap:6px;flex-wrap:wrap">${[1, 7, 30].map(e => `<span class="chip ${r.etapa === e ? '' : 'neutro'}">${plural(e, 'dia', 'dias')}</span>`).join('')}</div>`;
  return `<div class="cartao ${q.feitas ? '' : 'luz'}"><div class="linha"><h2>Questões no formato da banca</h2>${q.feitas ? `<small class="num fixo">${q.certas} de ${q.total} certas</small>` : `<small>${plural(n.questoes, 'questão', 'questões')}</small>`}</div>
      <small>${q.feitas ? (q.certas === q.total ? 'Você já respondeu as questões deste assunto e acertou todas.' : 'Você já respondeu as questões deste assunto. As que errou estão no seu caderno de erros e voltam na revisão.') : q.em_aberto ? `Você respondeu ${q.respondidas} de ${q.total} questões e ainda não terminou.` : 'Agora o assunto como ele cai na prova. As questões fixam o que você viu; o edital coberto já contou nas perguntas.'}</small>
      ${q.feitas ? '<button class="botao sec" data-ac="as-quest">Rever as minhas respostas</button>' : `<button class="botao" data-ac="as-quest">${q.em_aberto ? 'Continuar as questões' : 'Responder as questões'}</button>`}</div>
    <div class="cartao"><div class="linha"><h2>Revisão</h2>${r.id ? `<span class="chip ${r.em <= 0 ? '' : 'neutro'}">volta ${emDias(r.em)}</span>` : r.fechou ? '<span class="chip ok">ciclo completo</span>' : ''}</div>
      ${r.id ? etapas : ''}
      <small>${r.id ? 'Este assunto volta sozinho na sua revisão em 1, 7 e 30 dias. Acertando, o intervalo estica; errando, ele volta mais cedo.' : r.fechou ? 'Este assunto completou as revisões de 1, 7 e 30 dias.' : 'A revisão deste assunto entra na sua agenda em instantes.'}${k ? ` ${plural(k, 'cartão deste assunto está', 'cartões deste assunto estão')} na sua revisão.` : ''}</small>
      ${r.id && r.em <= 0 ? `<button class="botao sec" data-ac="as-rev" data-v="${r.id}">Fazer a revisão agora</button>` : ''}</div>`;
}
function asVideo(a) {
  const x = a.d.assunto, v = a.d.videos[a.vid], pacote = x.estado !== 'em_producao', feito = x.estado === 'concluido', n = S.d.numeros;
  return `<h2>${esc(v.titulo)}</h2>
    <div class="as-tela"><iframe src="${CONFIG.player}/embed/${encodeURIComponent(v.codigo || '')}" title="Videoaula" allow="autoplay; fullscreen; picture-in-picture" allowfullscreen></iframe></div>
    <small class="num" id="as-tempo">${tempoVideo(v)}</small>
    <div id="as-depois">${depoisDoVideo(v, pacote, feito, n)}</div>`;
}
const tempoVideo = v => v.concluida ? 'Aula assistida' + (v.duracao_seg ? ' · ' + Math.max(1, Math.round(v.duracao_seg / 60)) + ' min' : '') : `${Math.floor(v.segundos / 60)} min assistidos${v.duracao_seg ? ' de ' + Math.round(v.duracao_seg / 60) : ''} · o tempo conta na sua semana`;
function depoisDoVideo(v, pacote, feito, n) {
  if (v.concluida && pacote && !feito) return `<div class="cartao luz"><h2>Agora prove que aprendeu</h2><p>O vídeo explica. Quem faz o seu edital andar é a resposta. São ${n.perguntas} perguntas de certo ou errado, e com ${n.corte} certas o assunto está concluído.</p><button class="botao" data-ac="as-perg">Responder as ${n.perguntas} perguntas</button><button class="botao sec" data-ac="as-volta">Voltar ao assunto</button></div>`;
  if (v.concluida) return `<div class="cartao"><p>${feito ? 'Você já concluiu este assunto.' : 'As perguntas deste assunto estão em preparação. O tempo do vídeo já contou na sua semana, e o assunto entra no seu plano quando elas chegarem.'}</p><button class="botao sec" data-ac="as-volta">Voltar ao assunto</button></div>`;
  return `<p class="nota"><b>Como este vídeo conta.</b> O tempo assistido entra nas horas da sua semana. O edital coberto só anda com as perguntas${pacote ? ', que vêm logo depois do vídeo' : ''}.</p>`;
}
function asPerg(a) {
  const p = a.perg; if (!p) return '<p class="espera">Sorteando as perguntas…</p>';
  const q = p.lista[p.i], respondidas = p.lista.filter(x => x.resposta !== undefined), certas = respondidas.filter(x => x.acertou).length, r = q.resposta !== undefined;
  return `<div class="linha"><small>Pergunta ${p.i + 1} de ${p.lista.length} · julgue como certo ou errado</small><small class="num">${certas === 1 ? '1 certa' : certas + ' certas'}</small></div>
    <div class="trilho"><b style="width:${respondidas.length / p.lista.length * 100}%"></b></div>
    <p style="font-size:16.5px;line-height:1.55">${esc(q.enunciado)}</p>
    <div class="dois">${[[true, 'Certo'], [false, 'Errado']].map(o => `<button data-ac="as-resp" data-v="${o[0] ? 'C' : 'E'}" ${r || S.ocupado ? 'disabled' : ''} class="${r && q.resposta === o[0] ? (q.acertou ? 'sel-c' : 'sel-e') : ''}">${o[1]}</button>`).join('')}</div>
    ${r ? `<div class="gabarito ${q.acertou ? '' : 'errou'}"><b>${q.acertou ? 'Você acertou.' : 'Você errou.'}</b> O gabarito é ${q.gabarito_certo ? 'certo' : 'errado'}. ${esc(q.comentario || '')}${q.trecho_lei ? `<br><small>${esc(q.trecho_lei)}</small>` : ''}</div>
      <button class="botao" data-ac="as-prox">${respondidas.length === p.lista.length ? 'Ver o resultado' : 'Próxima pergunta'}</button>` : ''}`;
}
function asFim(a) {
  const f = a.fim, x = a.d.assunto;
  if (!f.concluiu) return `<div class="feito-g"><span class="chip">Ainda não foi desta vez</span><h1>${f.certas} de ${f.total} perguntas certas</h1><p class="suave">Para concluir o assunto é preciso acertar ${f.corte} das ${f.total}. O seu edital coberto continua em ${pc(f.cobertura_antes)}.</p></div>
    <button class="botao" data-ac="as-volta">Voltar ao assunto</button><button class="botao sec" data-ac="as-perg">Tentar as perguntas de novo</button>`;
  return `<div class="feito-g"><i></i><span class="chip ok">Assunto concluído</span><h1>${esc(x.nome)}</h1>
    <div class="as-m" style="width:100%;text-align:left"><div><b class="num">${f.certas} de ${f.total}</b><span>perguntas certas</span></div><div><b class="num">${pc(f.cobertura_antes)} → ${pc(f.cobertura_depois)}</b><span>do edital coberto</span></div></div>
    <p class="suave">${f.cartoes ? `Os seus ${plural(f.cartoes, 'cartão entra', 'cartões entram')} na revisão de amanhã, e as ${f.questoes} questões no formato da banca entram na tarefa de Questões.` : `As ${f.questoes} questões no formato da banca entram na tarefa de Questões, e o assunto volta na sua revisão de amanhã.`}</p></div>
    <button class="botao" data-ac="as-quest">Responder as ${f.questoes} questões agora</button><button class="botao sec" data-ac="as-fecha">${rotVolta()}</button>`;
}

// ---------- Questões no formato da banca e revisão do assunto (o mesmo passo a passo, com fins diferentes)
function asItens(a) {
  const L = a.lote; if (!L) return `<p class="espera">${a.erro ? esc(a.erro) : 'Separando as questões…'}</p>`;
  const q = L.lista[L.i], resp = L.lista.filter(x => x.resposta !== undefined), certas = resp.filter(x => x.acertou).length, r = q.resposta !== undefined, ce = q.tipo === 'certo_errado';
  const gab = ce ? (q.gabarito === 'C' ? 'certo' : 'errado') : 'a letra ' + q.gabarito;
  return `<div class="linha"><small>${L.tipo === 'revisao' ? 'Revisão de ' + plural(L.etapa, 'dia', 'dias') + ' · item' : 'Questão'} ${L.i + 1} de ${L.lista.length} · ${ce ? 'julgue como certo ou errado' : 'marque a alternativa correta'}</small><small class="num fixo">${plural(certas, 'certa', 'certas')}</small></div>
    <div class="trilho"><b style="width:${resp.length / L.lista.length * 100}%"></b></div>
    ${q.selo ? `<div class="linha" style="justify-content:flex-start"><span class="chip neutro">Já caiu · ${esc([q.selo.banca, q.selo.ano].filter(Boolean).join(' '))}${q.selo.cargo || q.selo.orgao ? ' · ' + esc(q.selo.cargo || q.selo.orgao) : ''}</span></div>` : ''}
    ${q.apoio ? `<div class="apoio">${esc(q.apoio)}</div>` : ''}
    <p class="enun">${esc(q.enunciado)}</p>
    ${ce ? `<div class="dois">${[['C', 'Certo'], ['E', 'Errado']].map(o => `<button data-ac="it-resp" data-v="${o[0]}" ${r || S.ocupado ? 'disabled' : ''} class="${r && q.resposta === o[0] ? (q.acertou ? 'sel-c' : 'sel-e') : ''}">${o[1]}</button>`).join('')}</div>`
      : `<div class="alts">${q.alternativas.map(o => `<button data-ac="it-resp" data-v="${o.letra}" ${r || S.ocupado ? 'disabled' : ''} class="${r && q.gabarito === o.letra ? 'sel-c' : r && q.resposta === o.letra ? 'sel-e' : ''}"><b>${o.letra}</b><span>${esc(o.texto)}</span></button>`).join('')}</div>`}
    ${r ? `<div class="gabarito ${q.acertou ? '' : 'errou'}"><b>${q.acertou ? 'Você acertou.' : 'Você errou. O item vai para o seu caderno de erros.'}</b><br>Gabarito: ${gab}. ${esc(q.comentario || '')}${q.trecho_lei ? `<br><small>${esc(q.trecho_lei)}</small>` : ''}</div>
      <button class="botao" data-ac="it-prox">${resp.length === L.lista.length && !(L.rever && L.i < L.lista.length - 1) ? 'Ver o resultado' : L.tipo === 'revisao' ? 'Próximo item' : 'Próxima questão'}</button>` : ''}`;
}
function asLoteFim(a) {
  const f = a.lote.fim, erros = f.total - f.certas, x = a.d && a.d.assunto;
  if (f.tipo === 'mista') return `<div class="feito-g"><i></i><span class="chip ok">Questões misturadas feitas</span><h1>${f.certas} de ${f.total} certas</h1>
      <p class="suave">${erros ? 'O que você errou volta primeiro na revisão do assunto.' : 'Nenhum erro desta vez.'}</p></div>
    <button class="botao" data-ac="as-fecha">${rotVolta()}</button>`;
  if (f.tipo === 'tarefa') return `<div class="feito-g"><i></i><span class="chip ok">Questões concluídas</span><h1>${f.certas} de ${f.total} certas</h1>
      <p class="suave">${erros ? `${plural(erros, 'item foi', 'itens foram')} para o seu caderno de erros e ${erros === 1 ? 'volta' : 'voltam'} na revisão.` : 'Nenhum erro desta vez.'}${f.revisao_em !== null ? ` Este assunto volta na sua revisão ${emDias(f.revisao_em)}.` : ''}</p></div>
    <button class="botao" data-ac="as-fecha">${rotVolta()}</button><button class="botao sec" data-ac="as-volta">Ver o assunto</button>`;
  const R = { esticou: ['Revisão em dia', 'ok', `O intervalo esticou: este assunto volta ${emDias(f.proxima_em)}.`], fechou: ['Ciclo completo', 'ok', 'Este assunto completou as revisões de 1, 7 e 30 dias.'],
    manteve: ['Quase lá', '', `O intervalo ficou igual: este assunto volta de novo ${emDias(f.proxima_em)}.`], encurtou: ['Precisa de reforço', '', `O intervalo encurtou: este assunto volta ${emDias(f.proxima_em)}. Vale rever a explicação antes.`] }[f.resultado];
  return `<div class="feito-g">${f.resultado === 'encurtou' ? '' : '<i></i>'}<span class="chip ${R[1]}">${R[0]}</span><h1>${f.certas} de ${f.total} certas</h1><p class="suave">${esc(x.nome)}. ${R[2]}</p></div>
    <button class="botao" data-ac="as-fecha">${rotVolta()}</button><button class="botao sec" data-ac="as-volta">${f.resultado === 'encurtou' ? 'Rever o assunto' : 'Ver o assunto'}</button>`;
}

// ---------- Cartões de revisão
function asCartoes(a) {
  const c = a.cart; if (!c) return `<p class="espera">${a.erro ? esc(a.erro) : 'Separando os cartões…'}</p>`;
  if (!c.lista.length) return `<div class="feito-g"><span class="chip neutro">Nada para hoje</span><h1>Nenhum cartão vencido</h1><p class="suave">Os cartões voltam sozinhos no dia certo.</p></div><button class="botao" data-ac="as-fecha">${rotVolta()}</button>`;
  if (c.i >= c.lista.length) return `<div class="feito-g"><i></i><span class="chip ok">Cartões de hoje feitos</span><h1>${plural(c.lista.length, 'cartão revisado', 'cartões revisados')}</h1>
      <div class="as-m" style="width:100%;text-align:left;grid-template-columns:repeat(3,1fr)"><div><b class="num">${c.notas.acertei}</b><span>acertei</span></div><div><b class="num">${c.notas.dificil}</b><span>difícil</span></div><div><b class="num">${c.notas.errei}</b><span>errei</span></div></div>
      <p class="suave">O cartão errado volta amanhã. O acertado volta mais tarde.${c.ficam ? ` Outros ${plural(c.ficam, 'cartão fica', 'cartões ficam')} para amanhã, porque a revisão não passa de um terço do seu tempo.` : ''}</p></div>
    <button class="botao" data-ac="as-fecha">${rotVolta()}</button>`;
  const k = c.lista[c.i];
  return `<div class="linha"><small>Cartão ${c.i + 1} de ${c.lista.length} · ${c.virado ? 'como você se saiu?' : 'toque para ver a resposta'}</small></div>
    <div class="trilho"><b style="width:${c.i / c.lista.length * 100}%"></b></div>
    <button class="card-f ${c.virado ? 'virado' : ''}" data-ac="ct-vira" ${c.virado ? 'disabled' : ''}><span>${esc(k.frente)}</span>${c.virado ? `<b style="color:var(--luz)">${esc(k.verso)}</b><small>${esc(k.disciplina)} · ${esc(k.assunto)}</small>` : ''}</button>
    ${c.virado ? `<div class="tres">${[['errei', 'Errei'], ['dificil', 'Difícil'], ['acertei', 'Acertei']].map(o => `<button data-ac="ct-nota" data-v="${o[0]}" ${S.ocupado ? 'disabled' : ''}>${o[1]}</button>`).join('')}</div>
      <small>O cartão errado volta mais cedo. O acertado volta mais tarde.</small>` : ''}`;
}
function telaAss() {
  const a = S.ass;
  const anima = a.anima ? '' : ' parada'; a.anima = false;
  if (a.modo === 'prova') return telaProva(a, anima);
  if (a.modo === 'mistas') return `<div class="estudo${anima}"><header><button class="voltar" data-ac="as-fecha">← Voltar</button>
      <div><small style="color:var(--luz);font-weight:700">Vários assuntos</small><h2 style="margin-top:4px">Questões misturadas</h2></div></header>
    <div class="miolo"><div class="corpo">${a.tela === 'lfim' ? asLoteFim(a) : asItens(a)}</div><aside class="ao-lado">${asMedidores()}</aside></div></div>`;
  if (a.modo === 'cartoes') return `<div class="estudo${anima}"><header><button class="voltar" data-ac="as-fecha">← Voltar</button>
      <div><small style="color:var(--luz);font-weight:700">Revisão do dia</small><h2 style="margin-top:4px">Cartões de hoje</h2></div></header>
    <div class="miolo"><div class="corpo">${asCartoes(a)}</div><aside class="ao-lado">${asMedidores()}</aside></div></div>`;
  if (a.modo === 'passo') {
    const p = a.met && a.met.passos[a.n - 1], lista = a.tela === 'lista';
    return `<div class="estudo${anima}"><header><button class="voltar" data-ac="${lista ? 'as-fecha' : 'ps-volta'}">← ${lista ? 'Voltar' : 'Voltar ao passo'}</button>
        <div><small style="color:var(--luz);font-weight:700">Metodologia · Passo ${a.n}</small><h2 style="margin-top:4px">${p ? esc(p.nome) : ''}</h2></div></header>
      <div class="miolo"><div class="corpo">${!a.met ? (a.erro ? `<p class="erro-f">${esc(a.erro)}</p>` : '<p class="espera">Abrindo o passo…</p>') : lista ? psLista(a) : psVideo(a)}</div><aside class="ao-lado">${ladoEntrada()}</aside></div></div>`;
  }
  if (a.modo === 'diag') return `<div class="estudo${anima}"><header><button class="voltar" data-ac="as-fecha">← ${a.tela === 'itens' ? 'Parar e continuar depois' : 'Voltar'}</button>
      <div><small style="color:var(--luz);font-weight:700">Diagnóstico · Edital inteiro</small><h2 style="margin-top:4px">Seu ponto de partida</h2></div></header>
    <div class="miolo"><div class="corpo">${a.erro ? `<p class="erro-f">${esc(a.erro)}</p>` : a.tela === 'intro' ? dgIntro() : a.tela === 'itens' ? dgItens(a) : a.tela === 'fim' ? dgFim(a) : '<p class="espera">Abrindo o diagnóstico…</p>'}</div><aside class="ao-lado">${ladoEntrada()}</aside></div></div>`;
  if (!a.d) return `<div class="estudo${anima}"><header><button class="voltar" data-ac="as-fecha">← Voltar</button></header><div class="miolo"><div class="corpo">${a.erro ? `<p class="erro-f">${esc(a.erro)}</p>` : '<p class="espera">Abrindo o assunto…</p>'}</div></div></div>`;
  if (a.tela === 'aula') return telaAula(a, anima);
  const ini = a.tela === 'assunto' || (a.direto && (a.tela === 'itens' || a.tela === 'lfim')), x = a.d.assunto;
  return `<div class="estudo${anima}"><header><button class="voltar" data-ac="${ini ? 'as-fecha' : 'as-volta'}">← ${ini ? 'Voltar' : 'Voltar ao assunto'}</button>
      <div><small style="color:var(--luz);font-weight:700">${esc(x.disciplina)}</small><h2 style="margin-top:4px">${esc(x.nome)}</h2></div></header>
    <div class="miolo"><div class="corpo">${{ assunto: asInicio, video: asVideo, perg: asPerg, fim: asFim, itens: asItens, lfim: asLoteFim }[a.tela](a)}</div><aside class="ao-lado">${asMedidores()}</aside></div></div>`;
}

// O player avisa o tempo do vídeo por mensagem. O app soma os segundos tocados e avisa o servidor de tempos em tempos.
const VID = { id: null, codigo: null, base: 0, vistos: new Set(), enviado: 0, duracao: 0, ultimo: 0, enviando: false };
function vidAbre(v) { VID.id = v.id; VID.codigo = v.codigo; VID.base = v.segundos; VID.vistos = new Set(); VID.enviado = 0; VID.duracao = 0; VID.ultimo = Date.now(); }
function vidFecha() { const p = VID.id ? vidEnvia(true) : null; VID.id = null; return p; }
async function vidEnvia(forca) {
  if (!VID.id || VID.enviando) return;
  const total = VID.base + VID.vistos.size;
  if (VID.vistos.size === VID.enviado || (!forca && Date.now() - VID.ultimo < 15000)) return;
  const id = VID.id, n = VID.vistos.size;
  VID.enviando = true; VID.ultimo = Date.now();
  try {
    const r = await api('video-progresso', { videoaula_id: id, segundos: total, duracao: VID.duracao || undefined });
    VID.enviado = n;
    const a = S.ass, passo = a && a.modo === 'passo' && a.met ? a.met.passos[a.n - 1] : null;
    const lista = passo ? passo.aulas : a && a.d ? a.d.videos : null, v = lista && lista.find(x => x.id === id);
    if (v) {
      const antes = v.concluida; v.segundos = r.segundos; v.concluida = r.concluida; if (!v.duracao_seg && r.duracao_seg) v.duracao_seg = r.duracao_seg;
      if (passo) passo.feitas = passo.aulas.filter(x => x.concluida).length;
      if (a.tela === 'video' && lista[a.vid] === v) {
        const t = el('as-tempo'); if (t) t.textContent = tempoVideo(v);
        if (r.concluida && !antes) {
          const dep = el('as-depois');
          if (dep) { if (passo) dep.innerHTML = depoisDaAula(a); else { const x = a.d.assunto; dep.innerHTML = depoisDoVideo(v, x.estado !== 'em_producao', x.estado === 'concluido', S.d.numeros); } }
          atualizaFundo();
        }
      }
    }
  } catch (e) {}
  VID.enviando = false;
}
window.addEventListener('message', ev => {
  if (ev.origin !== CONFIG.player || !VID.id) return;
  let m = ev.data;
  if (typeof m === 'string') { try { m = JSON.parse(m); } catch (e) { return; } }
  if (!m || !m.__smartplayer || m.type !== 'event' || (m.code && VID.codigo && m.code !== VID.codigo)) return;
  const p = m.payload || {};
  if (p.duration > 0) VID.duracao = Math.floor(p.duration);
  if ((m.event === 'timeupdate' || m.event === 'progress' || m.event === 'playing') && p.paused === false && p.currentTime >= 0) VID.vistos.add(Math.floor(p.currentTime));
  vidEnvia(m.event === 'pause' || m.event === 'ended' || p.ended === true);
});

// ---------- Desenho
function render() {
  const f = el('fone');
  if (S.tela === 'login') { f.className = 'fone cel'; f.innerHTML = telaLogin(); return; }
  if (S.tela === 'aparelhos') { f.className = 'fone cel'; f.innerHTML = telaAparelhos(); return; }
  if (S.tela === 'convite') { f.className = 'fone cel'; f.innerHTML = telaConvite(); return; }
  if (S.tela === 'mentorias') { f.className = 'fone cel'; f.innerHTML = telaMentorias(); return; }
  if (S.tela === 'carrega') { f.className = 'fone cel'; f.innerHTML = `<div class="porta">${marca}${S.erro ? `<section class="cartao"><h2>Não deu para abrir</h2><p>${esc(S.erro)}</p><button class="botao" data-ac="recarregar">Tentar de novo</button><button class="botao sec" data-ac="sair">Sair</button></section>` : '<p class="espera">Abrindo…</p>'}</div>`; return; }
  if (S.tela === 'termo') { f.className = 'fone cel'; f.innerHTML = telaTermo(); return; }
  if (S.tela === 'boas') { f.className = 'fone cel'; f.innerHTML = telaBoas(); return; }
  if (S.tela === 'rotina0') { f.className = 'fone cel'; f.innerHTML = telaPrimeiroAcesso(); return; }
  const desk = modoDesk(), d = S.d, telas = { hoje: telaHoje, plano: telaPlano, simulados: telaSimulados, evolucao: telaEvolucao, comunidade: typeof telaComunidade === 'function' ? telaComunidade : telaHoje };
  const rolagem = document.querySelector('.tela') ? document.querySelector('.tela').scrollTop : 0;
  const rolaEstudo = document.querySelector('.estudo .corpo') ? document.querySelector('.estudo .corpo').scrollTop : 0;
  const botoes = ABAS.map(a => `<button data-ac="aba" data-v="${a[0]}" ${S.aba === a[0] ? 'aria-current="page"' : ''} ${abaLigada(a) ? '' : 'disabled'}><svg viewBox="0 0 24 24" aria-hidden="true">${ICO[a[0]]}</svg>${a[1]}${abaLigada(a) ? '' : '<small>em breve</small>'}</button>`).join('');
  // A tela da videoaula não é redesenhada enquanto o vídeo toca: só o que está em volta dela muda.
  const mantemVideo = S.ass && S.ass.tela === 'video' && document.querySelector('.as-tela iframe') && S.manterVideo;
  S.manterVideo = false;
  if (mantemVideo) return;
  f.className = 'fone ' + (desk ? 'desk' : 'cel');
  f.innerHTML = `
    ${desk ? `<aside class="menu">
      <div class="marca">${marca}</div>
      <div class="curso"><b>${esc(d.mentoria.nome)}</b>${(S.ments || []).length > 1 ? '<button class="elo" data-ac="ment-trocar">trocar de mentoria</button>' : '<span class="chip neutro">Mentoria</span>'}</div>
      <nav aria-label="Abas">${botoes}</nav>
      <div class="eu">${faixa(d.faixa.faixa, d.faixa.grau)}<span><b>${esc(d.eu.nome)}</b><br><span class="suave">${nomeFaixa(d.faixa).replace(',', ' ·')}</span></span><button class="elo" data-ac="sair">Sair</button></div>
    </aside>` : ''}
    <div class="area">
      <main class="tela">${telas[S.aba]()}</main>
      ${desk ? '' : `<nav class="abas" aria-label="Abas">${botoes}</nav>`}
      ${S.ass ? telaAss() : ''}${S.replan ? folhaReplan() : ''}${S.rxAb && S.rx ? folhaRaioX() : ''}${typeof comHtml === 'function' ? comHtml() : ''}${typeof anneHtml === 'function' ? anneHtml() : ''}
    </div>`;
  if (S.manter) { document.querySelector('.tela').scrollTop = rolagem; const c = document.querySelector('.estudo .corpo'); if (c) c.scrollTop = rolaEstudo; }
  S.manter = false;
  if (typeof annePos === 'function') annePos();
  if (typeof comPos === 'function') comPos();
}

// ---------- Carga dos dados
// A ordem do primeiro acesso: termo, boas-vindas, rotina e, só então, o app.
const telaDe = d => d.entrada.termo ? 'termo' : d.entrada.boas_vindas ? 'boas' : d.rotina ? 'app' : 'rotina0';
async function carregaInicio() {
  try { S.d = await api('inicio'); S.erro = ''; S.tela = telaDe(S.d); }
  catch (e) { if (S.tela === 'login' || S.tela === 'aparelhos') return; S.erro = e.message; S.tela = 'carrega'; }
  render();
}
// Busca o início de novo. Se um termo novo foi publicado no meio do uso, o app volta para ele.
async function pegaInicio() {
  const d = await api('inicio');
  S.d = d;
  if (!d.entrada.termo) return true;
  vidFecha(); S.ass = null; S.tela = 'termo'; render();
  return false;
}
// Atualiza os números por trás (missão, semana, faixa) sem tirar o aluno de onde está.
async function atualizaFundo() {
  try { if (!(await pegaInicio())) return; if (S.aba === 'plano') { S.plano = await api('plano'); if (S.sub === 'cal') S.cal = await api('calendario'); } if (S.aba === 'evolucao') S.evo = await api('evolucao'); if (S.aba === 'simulados') S.sim = await api('simulados'); } catch (e) { return; }
  S.manter = true; S.manterVideo = true; render();
}
async function abreAba(a) {
  S.aba = a; S.ass = null; vidFecha(); render();
  try {
    if (!(await pegaInicio())) return;
    if (a === 'plano') { S.plano = await api('plano'); if (S.sub === 'cal') S.cal = await api('calendario'); if (S.sub === 'raiox') S.rx = await api('raiox'); }
    else if (a === 'evolucao') S.evo = await api('evolucao');
    else if (a === 'simulados') S.sim = await api('simulados');
    else if (a === 'comunidade' && typeof comCarrega === 'function') await comCarrega();
  } catch (e) { torrada(e.message); return; }
  if (S.aba === a && !S.ass) { S.manter = true; render(); }
}
// Em qual mentoria entrar: a guardada neste aparelho, a única que o aluno tem ou, com mais de uma e nenhuma guardada, a que ele escolher.
async function achaMentoria() {
  if (MENT_FIXA) return true;
  let ms;
  try { ms = (await api('minhas-mentorias')).mentorias; } catch (e) { return S.tela === 'carrega'; }
  S.ments = ms;
  const abertas = ms.filter(m => m.aberta);
  if (MENT_GUARDADA && abertas.some(m => m.slug === MENT_GUARDADA)) CONFIG.mentoria = MENT_GUARDADA;
  else if (abertas.length === 1) CONFIG.mentoria = abertas[0].slug;
  else if (ms.length > 1) { S.tela = 'mentorias'; render(); return false; }
  else if (ms.length === 1) CONFIG.mentoria = ms[0].slug;
  return true;
}
async function inicio() {
  if (CONVITE && !S.conviteOk) { S.tela = 'convite'; render(); return; }
  if (!SESSAO) { S.tela = 'login'; render(); return; }
  S.tela = 'carrega'; S.erro = ''; render();
  if (!(await achaMentoria())) return;
  const h = location.hash.slice(1);
  if (['plano', 'evolucao', 'simulados', 'comunidade'].includes(h)) S.aba = h;
  carregaInicio().then(() => { if (S.tela !== 'app') return; if (!abaLigada(ABAS.find(a => a[0] === S.aba))) S.aba = 'hoje'; if (S.aba !== 'hoje') abreAba(S.aba); });
}

// ---------- Metodologia e diagnóstico: ações
async function abrePasso(n, videoId) {
  vidFecha();
  const a = S.ass = { modo: 'passo', n: +n, met: null, tela: 'lista', vid: 0, erro: '', anima: true }; render();
  try { a.met = await api('metodologia'); } catch (e) { a.erro = e.message; }
  if (S.ass !== a) return;
  const p = a.met && a.met.passos[a.n - 1], k = p && videoId ? p.aulas.findIndex(v => v.id === videoId) : -1;
  if (k >= 0 && p.aberto) { abreAulaPasso(k); return; }
  render();
}
function abreAulaPasso(k) {
  const a = S.ass, p = a.met.passos[a.n - 1];
  if (!p.aberto) { torrada('Este passo abre quando você terminar o passo anterior.'); return; }
  vidFecha(); a.vid = k; a.tela = 'video'; vidAbre(p.aulas[k]); render();
}
async function voltaAoPasso() {
  const a = S.ass, envio = vidFecha(); a.tela = 'lista'; render();
  try { await envio; const m = await api('metodologia'); if (S.ass === a && a.tela === 'lista') { a.met = m; render(); } } catch (e) {}
}
async function jaAssisti() {
  const a = S.ass;
  if (S.ocupado) return;
  S.ocupado = true;
  try { await api('passo-ja-assisti', { passo: a.n }); const m = await api('metodologia'); if (S.ass === a) a.met = m; torrada(`Passo ${a.n} confirmado. Você pode seguir em frente.`); atualizaFundo(); }
  catch (e) { torrada(e.message); }
  S.ocupado = false;
  if (S.ass === a) render();
}
// Leva o aluno ao que falta para a matéria abrir: o diagnóstico ou o primeiro passo incompleto.
function irParaMetodologia() {
  const e = S.d.entrada, p = e.passos.find(x => !x.completo);
  if (e.diagnostico && !e.diagnostico.feito) abreDiag(); else if (p) abrePasso(p.n); else { S.ass = null; abreAba(S.aba); }
}
async function abreDiag() {
  vidFecha();
  const d = S.d.entrada.diagnostico;
  if (!d) { torrada('O diagnóstico desta mentoria ainda não foi publicado.'); return; }
  const a = S.ass = { modo: 'diag', tela: d.feito ? 'abre' : 'intro', dg: null, i: 0, sel: null, erro: '', anima: true }; render();
  if (d.feito) await comecaDiag();
}
async function comecaDiag() {
  const a = S.ass;
  if (S.ocupado) return;
  S.ocupado = true;
  try {
    const r = await api('diagnostico-iniciar'); a.dg = r;
    if (r.fim) a.tela = 'fim'; else { a.i = Math.max(0, r.itens.findIndex(x => x.resposta === undefined)); a.sel = null; a.tela = 'itens'; }
  } catch (e) { if (a.tela === 'abre') a.erro = e.message; else torrada(e.message); }
  S.ocupado = false;
  if (S.ass === a) render();
}
function marcaDiag(v) {
  const a = S.ass; a.sel = v;
  // Só a marcação muda na tela, para a questão não voltar ao topo a cada toque.
  document.querySelectorAll('[data-ac="dg-sel"]').forEach(b => b.classList.toggle('sel-n', b.dataset.v === v));
  const p = document.querySelector('[data-ac="dg-prox"]'); if (p) p.disabled = false;
}
async function proxDiag() {
  const a = S.ass, L = a.dg.itens, q = L[a.i];
  if (S.ocupado || a.sel === null) return;
  S.ocupado = true;
  try {
    const r = await api('diagnostico-responder', { item_id: q.id, resposta: a.sel });
    q.resposta = a.sel; a.sel = null;
    if (r.fim) { a.dg.fim = r.fim; a.tela = 'fim'; atualizaFundo(); }
    else { const k = L.findIndex(x => x.resposta === undefined); if (k < 0) { S.ocupado = false; await comecaDiag(); return; } a.i = k; }
  } catch (e) { torrada(e.message); }
  S.ocupado = false;
  if (S.ass === a) render();
}

// ---------- Calendário, pausas, replanejar, Raio-X e questões misturadas: ações
async function carregaSub() {
  const s = S.sub;
  try { if (s === 'cal') S.cal = await api('calendario'); else if (s === 'raiox') S.rx = await api('raiox'); else return; }
  catch (e) { torrada(e.message); return; }
  if (S.aba === 'plano' && S.sub === s && !S.ass) { S.manter = true; render(); }
}
async function pausaDia(v) {
  const [dia, marca] = v.split(',');
  if (S.ocupado) return;
  S.ocupado = true;
  try { S.cal = await api('pausa', { dia, marca: marca === '1' }); torrada(marca === '1' ? 'Pausa marcada. O plano pula esse dia.' : 'Pausa retirada.'); atualizaFundo(); }
  catch (e) { torrada(e.message); }
  S.ocupado = false; S.manter = true; render();
}
async function moverTarefa(id) {
  if (S.ocupado) return;
  S.ocupado = true;
  try {
    const r = await api('mover', { tarefa_id: id }); S.cal = r;
    const k = r.semana.concat(r.proxima).findIndex(d => d.dia === r.movida_para);
    torrada(k < 0 ? 'Tarefa movida para mais à frente.' : 'Tarefa movida para ' + ['segunda', 'terça', 'quarta', 'quinta', 'sexta', 'sábado', 'domingo'][k % 7] + (k > 6 ? ' da próxima semana.' : '.'));
  } catch (e) { torrada(e.message); }
  S.ocupado = false; S.manter = true; render();
}
async function replaneja(v) {
  const [saida, motivo] = v.split(',');
  if (S.ocupado) return;
  S.ocupado = true;
  try {
    await api('replanejar', { saida, motivo });
    S.replan = null;
    torrada({ mesmo_ritmo: 'Combinado. A fila continua de onde parou.', recuperacao: 'Semana de recuperação ligada: 30 minutos a mais por dia, por 7 dias.', reduzir: 'Ajuste as horas de cada dia e salve a rotina.' }[saida]);
    if (saida === 'reduzir') { S.sub = 'rotina'; S.rot = null; S.ocupado = false; abreAba('plano'); return; }
    await atualizaFundo();
  } catch (e) { torrada(e.message); }
  S.ocupado = false; S.manter = true; render();
}
async function abreMistas(n) {
  vidFecha();
  const a = S.ass = { modo: 'mistas', id: null, d: null, tela: 'itens', lote: null, erro: '', anima: true }; render();
  try { montaLote(a, await api('mistas-iniciar', { n })); if (a.lote.fim) a.tela = 'lfim'; }
  catch (e) { a.erro = e.message; }
  if (S.ass === a) render();
}

// ---------- Assunto: ações
async function abreAssunto(id, foco) {
  vidFecha();
  S.ass = { id, d: null, tela: 'assunto', vid: 0, perg: null, fim: null, erro: '', anima: true }; render();
  try { S.ass.d = await api('assunto', { assunto_id: id }); } catch (e) { if (S.ass && S.ass.id === id) { S.ass.erro = e.message; render(); } return; }
  if (!S.ass || S.ass.id !== id) return;
  if (foco && foco.videoaula_id) { const k = S.ass.d.videos.findIndex(v => v.id === foco.videoaula_id); if (k >= 0) { abreVideo(k); return; } }
  if (foco && foco.tipo === 'aula' && S.ass.d.aula) { abreAula(); return; }
  if (foco && foco.tipo === 'perguntas') { abrePerguntas(); return; }
  if (foco && foco.tipo === 'questoes') { if (S.ass.d.assunto.estado === 'concluido') { abreQuestoes(); return; } torrada('As questões abrem depois das perguntas do assunto.'); }
  render();
}
function abreVideo(k) { const a = S.ass; a.vid = k; a.tela = 'video'; vidAbre(a.d.videos[k]); render(); }
async function abrePerguntas() {
  const a = S.ass; vidFecha(); a.tela = 'perg'; a.perg = null; render();
  try {
    const r = await api('perguntas-iniciar', { assunto_id: a.id });
    const i = r.perguntas.findIndex(x => x.resposta === undefined);
    a.perg = { lista: r.perguntas, i: i < 0 ? r.perguntas.length - 1 : i };
  } catch (e) { torrada(e.message); a.tela = 'assunto'; }
  if (S.ass === a) render();
}
async function responde(v) {
  const a = S.ass, p = a.perg, q = p.lista[p.i];
  if (S.ocupado || q.resposta !== undefined) return;
  S.ocupado = true;
  try {
    const r = await api('pergunta-responder', { assunto_id: a.id, pergunta_id: q.id, resposta: v === 'C' });
    q.resposta = v === 'C'; q.acertou = r.acertou; q.gabarito_certo = r.gabarito_certo; q.comentario = r.comentario; q.trecho_lei = r.trecho_lei;
    if (r.fim) a.fim = r.fim;
  } catch (e) { torrada(e.message); }
  S.ocupado = false;
  if (S.ass === a) render();
}
async function proxima() {
  const a = S.ass, p = a.perg;
  if (p.lista.every(x => x.resposta !== undefined)) {
    if (!a.fim) { a.tela = 'assunto'; render(); return; }
    a.tela = 'fim';
    if (a.fim.concluiu) { a.d.assunto.estado = 'concluido'; a.d.assunto.acertos = a.fim.certas; a.d.assunto.porta = a.fim.porta; }
    a.d.assunto.perguntas_em_aberto = false;
    render(); atualizaFundo(); return;
  }
  p.i = p.lista.findIndex(x => x.resposta === undefined); render();
}
// Questões e revisão: o servidor sorteia os itens e guarda cada resposta; dá para parar e continuar depois.
function montaLote(a, r) {
  const i = r.itens.findIndex(x => x.resposta === undefined);
  a.lote = { tipo: r.tipo, etapa: r.etapa, lista: r.itens, i: i < 0 ? 0 : i, fim: r.fim, rever: !!r.fim };
  a.tela = r.fim && r.tipo === 'revisao' ? 'lfim' : 'itens';
}
async function abreQuestoes() {
  const a = S.ass; vidFecha(); a.tela = 'itens'; a.lote = null; a.erro = ''; a.direto = false; render();
  try { montaLote(a, await api('questoes-iniciar', { assunto_id: a.id })); } catch (e) { torrada(e.message); a.tela = 'assunto'; }
  if (S.ass === a) render();
}
async function abreRevisao(rid, assuntoId) {
  vidFecha();
  const a = S.ass = { id: assuntoId, d: null, tela: 'itens', vid: 0, perg: null, fim: null, lote: null, erro: '', anima: true, direto: true }; render();
  try { a.d = await api('assunto', { assunto_id: assuntoId }); montaLote(a, await api('revisao-iniciar', { revisao_id: rid })); }
  catch (e) { if (S.ass === a) { if (a.d) { torrada(e.message); a.tela = 'assunto'; a.direto = false; } else a.erro = e.message; } }
  if (S.ass === a) render();
}
async function respondeItem(v) {
  const a = S.ass, L = a.lote, q = L.lista[L.i];
  if (S.ocupado || q.resposta !== undefined) return;
  S.ocupado = true;
  try {
    const r = await api('item-responder', { item_id: q.id, resposta: v });
    q.resposta = v; q.acertou = r.acertou; q.gabarito = r.gabarito; q.comentario = r.comentario; q.trecho_lei = r.trecho_lei;
    if (r.fim) L.fim = r.fim;
  } catch (e) { torrada(e.message); }
  S.ocupado = false;
  if (S.ass === a) render();
}
function proximoItem() {
  const a = S.ass, L = a.lote;
  if (L.lista.every(x => x.resposta !== undefined)) {
    if (L.rever && L.i < L.lista.length - 1) { L.i++; render(); return; }
    if (!L.fim) { if (a.modo === 'mistas') ACOES['as-fecha'](); else voltaAoAssunto(); return; }
    a.tela = 'lfim'; render(); if (!L.rever) atualizaFundo(); return;
  }
  const depois = L.lista.findIndex((x, k) => k > L.i && x.resposta === undefined);
  L.i = depois >= 0 ? depois : L.lista.findIndex(x => x.resposta === undefined); render();
}
// Cartões: o aluno vira o cartão e diz como se saiu; é a avaliação dele que marca a volta do cartão.
async function abreCartoes() {
  vidFecha();
  const a = S.ass = { modo: 'cartoes', id: null, d: null, tela: 'cartoes', cart: null, erro: '', anima: true }; render();
  try { const r = await api('cartoes-hoje'); a.cart = { lista: r.cartoes, i: 0, virado: false, ficam: r.ficam, notas: { errei: 0, dificil: 0, acertei: 0 } }; }
  catch (e) { a.erro = e.message; }
  if (S.ass === a) render();
}
async function avaliaCartao(nota) {
  const a = S.ass, c = a.cart, k = c.lista[c.i];
  if (S.ocupado || !c.virado) return;
  S.ocupado = true;
  try { await api('cartao-avaliar', { cartao_id: k.id, nota }); c.notas[nota]++; c.i++; c.virado = false; }
  catch (e) { torrada(e.message); }
  S.ocupado = false;
  if (S.ass !== a) return;
  render();
  if (c.i >= c.lista.length) atualizaFundo();
}
async function voltaAoAssunto() {
  const a = S.ass; vidFecha(); a.tela = 'assunto'; a.direto = false; render();
  try { const d = await api('assunto', { assunto_id: a.id }); if (S.ass === a && a.tela === 'assunto') { a.d = d; render(); } } catch (e) {}
}

// ---------- Eventos
const ACOES = {
  'ment-escolher': v => { try { localStorage.setItem('aluno-mentoria', v); } catch (e) {} location.replace(location.pathname + location.search); },
  'ment-trocar': () => { try { localStorage.removeItem('aluno-mentoria'); } catch (e) {} MENT_GUARDADA = ''; vidFecha(); S.ass = null; S.tela = 'mentorias'; render(); },
  aba: v => { if (abaLigada(ABAS.find(a => a[0] === v))) { try { history.replaceState(null, '', location.pathname + location.search + (v === 'hoje' ? '' : '#' + v)); } catch (e) {} abreAba(v); } },
  sub: v => { S.sub = v; S.rot = null; S.manter = false; render(); carregaSub(); },
  disc: v => { S.aberta = S.aberta === v ? null : v; S.manter = true; render(); },
  assunto: v => abreAssunto(v),
  tarefa: v => {
    const m = S.d.missao, t = m.tarefas.concat(m.proxima ? [m.proxima] : []).find(x => x.id === v);
    if (!t) return;
    if (t.tipo === 'mistas') { if (t.feita) torrada('As questões misturadas de hoje já foram feitas.'); else abreMistas(t.n); }
    else if (t.tipo === 'diagnostico') abreDiag();
    else if (t.tipo === 'passo') abrePasso(t.passo, t.feita ? null : t.videoaula_id);
    else if (t.tipo === 'cartoes') { if (t.feita) torrada('Os cartões de hoje já foram revisados.'); else abreCartoes(); }
    else if (t.tipo === 'revisao') abreRevisao(t.revisao_id, t.assunto_id);
    else abreAssunto(t.assunto_id, t.feita ? null : t);
  },
  modelo: v => { S.rot = MODELOS[v][1].slice(); S.rotModelo = v; S.manter = true; render(); },
  hora: v => { const [i, d] = v.split(',').map(Number); S.rot[i] = Math.max(0, Math.min(960, S.rot[i] + d)); S.rotModelo = null; S.manter = true; render(); },
  'rotina-salvar': salvarRotina,
  'rotina-desfaz': () => { S.rot = null; S.manter = true; render(); },
  'as-vid': v => abreVideo(+v),
  'as-perg': abrePerguntas,
  'as-resp': responde,
  'as-prox': proxima,
  'as-volta': voltaAoAssunto,
  'as-quest': abreQuestoes,
  'as-rev': v => abreRevisao(v, S.ass.id),
  'it-resp': respondeItem,
  'it-prox': proximoItem,
  'ct-vira': () => { const c = S.ass && S.ass.cart; if (c && !c.virado) { c.virado = true; render(); } },
  'ct-nota': avaliaCartao,
  'as-fecha': () => { vidFecha(); pvPara(); S.ass = null; abreAba(S.aba); },
  'pv-exame': pvExame,
  'pv-hoje': () => { const x = S.d.provas && S.d.provas.exame; if (x && x.estado === 'em_andamento') pvAbre(x.tentativa_id); else pvExame(); },
  'pv-sim': pvSim,
  'pv-comeca': pvComeca,
  'pv-abre': pvAbre,
  'pv-res': pvResultado,
  'pv-marca': pvMarca,
  'pv-cr': pvMarcaCartao,
  'pv-vai': pvVai,
  'pv-todos': () => { S.ass.mapa = !S.ass.mapa; pvRender(); },
  'pv-pausa': pvPausa,
  'pv-volta': pvVolta,
  'pv-entrega': () => { S.ass.confirma = true; pvRender(); },
  'pv-nao': () => { S.ass.confirma = false; pvRender(); },
  'pv-entrega-ok': () => pvEntrega(false),
  'pv-gab': () => { S.ass.todos = !S.ass.todos; pvRender(); },
  'pv-imprime': pvImprime,
  'rk-nome': nomeNoRanking,
  calmodo: v => { S.calModo = v; S.manter = true; render(); },
  'vai-mes': () => { S.sub = 'cal'; S.calModo = 'mes'; S.rot = null; render(); carregaSub(); },
  'cal-pausa': pausaDia,
  'cal-mover': moverTarefa,
  replanejar: () => { S.replan = true; S.manter = true; render(); },
  'replan-fecha': () => { S.replan = null; S.manter = true; render(); },
  replan: replaneja,
  segura: () => {},
  'rx-faixa': v => { S.rxF = S.rxF === +v ? 0 : +v; S.manter = true; render(); },
  'rx-falta': () => { S.rxFalta = !S.rxFalta; S.manter = true; render(); },
  'rx-disc': v => { S.rxD = v; S.manter = true; render(); },
  'rx-abre': v => { S.rxAb = v; S.manter = true; render(); },
  'rx-fecha': () => { S.rxAb = null; S.manter = true; render(); },
  'rx-assunto': v => { S.rxAb = null; abreAssunto(v); },
  'termo-aceitar': aceitarTermo,
  'boas-ok': boasOk,
  passo: v => abrePasso(v),
  'ps-vid': v => abreAulaPasso(+v),
  'ps-volta': voltaAoPasso,
  'ps-ja': jaAssisti,
  'as-met': irParaMetodologia,
  diag: abreDiag,
  'dg-comeca': comecaDiag,
  'dg-sel': marcaDiag,
  'dg-prox': proxDiag,
  recarregar: inicio,
  'apar-troca': async v => {
    if (S.aparOcupado) return; S.aparOcupado = true; render();
    try { await api('aparelho-trocar', { sai: v }); S.apar = null; S.aparOcupado = false; S.tela = 'carrega'; S.erro = ''; render(); inicio(); }
    catch (e) { S.aparOcupado = false; torrada(e.message); if (S.tela === 'aparelhos') render(); }
  },
  sair,
};
document.addEventListener('click', e => {
  const b = e.target.closest('[data-ac]');
  if (!b || b.disabled) return;
  const f = ACOES[b.dataset.ac];
  if (f) f(b.dataset.v);
});
document.addEventListener('submit', e => {
  if (e.target.id === 'f-login') { e.preventDefault(); entrar(); }
  else if (e.target.id === 'f-convite') { e.preventDefault(); criarSenha(); }
});
let larguraDesk = modoDesk();
window.addEventListener('resize', () => { if (modoDesk() !== larguraDesk) { larguraDesk = modoDesk(); if (S.tela === 'app') { S.manter = true; render(); } } });
window.addEventListener('pagehide', () => vidFecha());
// Com a tela apagada o navegador atrasa o relógio da prova: ao voltar, ele é acertado na hora.
document.addEventListener('visibilitychange', () => { if (!document.hidden && PV.tique) pvTique(); });
inicio();
