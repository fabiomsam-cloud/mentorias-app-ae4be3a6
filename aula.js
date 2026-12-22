// Aula em blocos (aula interativa) no app do aluno. Carregado depois de app.js e usa as ferramentas dele (api, esc, S, render, torrada, ACOES).
// Um bloco por vez: leitura, lei grifada, uma peça para explorar, o mapa mental que cresce e a pergunta de fecho.
// O bloco só conta com a pergunta respondida. O gabarito vem do servidor depois da resposta.
const MOLDE = { explicacao: 'Explicação', simulador: 'Simulador', classifique: 'Classifique', linha_do_tempo: 'Linha do tempo', tabela_de_numeros: 'Tabela de números', pegadinha_da_banca: 'Pegadinha da banca', resumo: 'Resumo' };
const INCID = [null, ['Baixa', 'neutro'], ['Média', 'azul'], ['Alta', ''], ['Muito alta', 'forte']];
const dataCurta = d => d ? d.slice(8, 10) + '/' + d.slice(5, 7) : '';

// O estado da peça de cada bloco fica só na tela: explorar não vale nota.
function auPc(u, b) { return u.pc[b.id] || (u.pc[b.id] = { li: null, ci: 0, vistos: {}, resp: {}, m: null, itens: {} }); }
function auLiberado(u, b) {
  if (b.passou || !b.peca) return true;
  const p = b.peca, s = auPc(u, b), n = Object.keys(s.vistos).length;
  if (b.molde === 'simulador') return p.achar ? !!s.vistos[(p.achar[0] - 1) + '-' + (p.achar[1] - 1)] : n >= Math.min(2, p.linhas.length * p.colunas.length);
  if (b.molde === 'classifique') return Object.keys(s.resp).length === p.itens.length;
  if (b.molde === 'linha_do_tempo') return p.achar ? !!s.vistos[p.achar - 1] : n === p.marcos.length;
  if (b.molde === 'tabela_de_numeros') return n === p.linhas.length;
  return true;
}
const auFeitos = d => d.blocos.filter(b => b.passou).length;
const auCartoes = d => d.blocos.reduce((s, b) => s + b.paragrafos.filter(p => p.cartao && (p.cartao.criado || (p.cartao.sozinho && b.passou))).length, 0);
const auPrimeira = d => d.blocos.filter(b => b.pergunta.acertou === true).length;

// ---------- Leitura, lei grifada e palavra trocada
function auLeitura(u, b) {
  return `<div class="au-leitura">${b.paragrafos.map((p, k) => {
    const id = b.ordem + '-' + k, sel = u.sel === id, feito = p.cartao && (p.cartao.criado || (p.cartao.sozinho && b.passou));
    return `<button class="au-par ${sel ? 'sel' : ''}" data-ac="au-par" data-v="${id}">${p.texto}</button>
      ${sel && (p.outro_jeito || p.cartao) ? `<div class="au-acoes">${p.outro_jeito ? `<button data-ac="au-alt" data-v="${id}">${u.alt[id] ? 'Ocultar a outra explicação' : 'Explicar de outro jeito'}</button>` : ''}${p.cartao ? `<button data-ac="au-card" data-v="${id}" ${feito || S.ocupado ? 'disabled' : ''}>${feito ? 'Cartão criado' : 'Virar cartão'}</button>` : ''}</div>` : ''}
      ${u.alt[id] && p.outro_jeito ? `<div class="au-outro"><b>De outro jeito</b>${p.outro_jeito}</div>` : ''}`; }).join('')}
    <small class="au-dica">Toque num parágrafo para ver a explicação de outro jeito ou transformá-lo em cartão de revisão.</small></div>`;
}
function auLei(b, fixo) {
  const l = b.lei, tese = /^(STF|STJ|TST|TSE|S[úu]mula)/.test(l.fonte);
  // Os trechos chegam sem espaço nas pontas: o espaço volta aqui, menos antes de pontuação.
  const txt = l.trechos.map((x, k) => (k && !/^[,.;:!?)]/.test(typeof x === 'string' ? x : x.grifo) ? ' ' : '') + (typeof x === 'string' ? esc(x) : `<mark class="g g${x.forca || 1}" ${!fixo && x.como ? `role="button" tabindex="0" data-ac="au-grifo" data-v="${b.ordem}-${k}"` : ''}>${esc(x.grifo)}</mark>`)).join('');
  return `<div class="au-lei"><div class="lt"><cite>${esc(l.fonte)}</cite><span class="chip">${tese ? 'Tese grifada' : 'Lei grifada'}</span></div><p>${txt}</p>
    <small>Quanto mais forte o grifo, mais a banca insiste no trecho.${!fixo && l.trechos.some(x => x.como) ? ' Toque num grifo para ver como ela cobra.' : ''}</small></div>`;
}
function auFolhaGrifo(u) {
  if (!u.grifo) return '';
  const [o, k] = u.grifo.split('-').map(Number), b = u.d.blocos[o - 1], x = b && b.lei && b.lei.trechos[k];
  if (!x || !x.como) return '';
  return `<div class="veu" data-ac="au-fecha"><div class="folha au-folha" role="dialog" aria-label="Como a banca cobra este trecho" data-ac="au-nada">
    <div class="linha" style="align-items:flex-start"><div><small>${esc(b.lei.fonte)}</small><h2 style="margin-top:4px">${esc(x.grifo)}</h2></div><button class="elo" data-ac="au-fecha">Fechar</button></div>
    <div class="au-outro"><b>Como a banca cobra</b>${esc(x.como)}</div></div></div>`;
}
const auTroca = tr => `<div class="au-troca"><b>${esc(tr.titulo || 'A palavra que a banca trocou')}</b><p>${tr.texto}</p><div class="dp"><div><small>Na lei</small>${esc(tr.na_lei)}</div><div><small>No item</small><s>${esc(tr.no_item)}</s></div></div><small>${esc(tr.fonte)}</small></div>`;
// Depois da resposta, o trecho que a banca mexeu aparece marcado no próprio item.
function auEnunciado(q, r) {
  const e = esc(q.enunciado), t = q.troca && esc(q.troca.no_item);
  return r && t && e.includes(t) ? e.replace(t, `<span class="tx">${t}</span>`) : e;
}

// ---------- As peças de explorar, cada uma preenchida por tabela
function auSimulador(u, b) {
  const p = b.peca, s = auPc(u, b), tot = p.linhas.length * p.colunas.length, n = Object.keys(s.vistos).length, v = s.li === null ? null : p.celulas[s.li][s.ci], ok = auLiberado(u, b);
  return `<div class="au-w">
    <div><div class="rot">${esc(p.rotulo_linhas)}</div><div class="opc">${p.linhas.map((l, k) => `<button data-ac="au-sim" data-v="l${k}" aria-pressed="${s.li === k}">${esc(l)}</button>`).join('')}</div></div>
    ${p.colunas.length > 1 ? `<div><div class="rot">${esc(p.rotulo_colunas || 'Condição')}</div><div class="opc">${p.colunas.map((c, k) => `<button data-ac="au-sim" data-v="c${k}" aria-pressed="${s.ci === k}">${esc(c)}</button>`).join('')}</div></div>` : ''}
    <div class="veredito ${v ? (v.ok ? 'sim' : 'nao') : ''}" aria-live="polite">${v ? `<strong>${esc(v.ok ? p.sim : p.nao)}</strong><span>${esc(v.texto)}</span>` : `<span class="suave">${esc(p.premissa || 'Escolha uma opção para ver a resposta.')}</span>`}</div>
    <div class="matriz" style="grid-template-columns:repeat(${p.colunas.length},minmax(0,1fr))">${p.colunas.length > 1 ? p.colunas.map(c => `<span class="h">${esc(c)}</span>`).join('') : ''}
      ${p.linhas.map((l, i) => `<span class="rl">${esc(l)}</span>${p.colunas.map((c, j) => { const vis = s.vistos[i + '-' + j], x = p.celulas[i][j]; return `<span class="c ${vis ? (x.ok ? 'sim' : 'nao') : ''} ${s.li === i && s.ci === j ? 'agora' : ''}">${vis ? (x.ok ? '✓' : '✕') : ''}</span>`; }).join('')}`).join('')}</div>
    <div class="au-missao ${ok ? 'ok' : ''}">${ok ? esc(p.achou || 'Você explorou as combinações. Agora vem a pergunta do bloco.') : esc(p.missao || 'Missão: explore pelo menos duas combinações.') + ` ${n} de ${tot} combinações exploradas.`}</div></div>`;
}
function auClassifique(u, b) {
  const p = b.peca, s = auPc(u, b);
  return `<div class="au-w">${p.itens.map((x, k) => { const r = s.resp[k], ok = r !== undefined && r === x.certo;
    return `<div class="au-item ${r === undefined ? '' : ok ? 'c' : 'e'}"><div class="l"><span>${esc(x.texto)}</span>${r === undefined ? `<span class="bt"><button data-ac="au-cls" data-v="${k},1">${esc(p.sim)}</button><button data-ac="au-cls" data-v="${k},0">${esc(p.nao)}</button></span>` : `<span class="chip ${ok ? 'ok' : 'ruim'}">${esc(x.certo ? p.sim : p.nao)}</span>`}</div>${r === undefined ? '' : `<div class="porque">${ok ? 'Isso.' : 'Não era essa.'} ${esc(x.porque)}</div>`}</div>`; }).join('')}</div>`;
}
function auLinha(u, b) {
  const p = b.peca, s = auPc(u, b), m = s.m === null ? null : p.marcos[s.m], n = Object.keys(s.vistos).length, ok = auLiberado(u, b);
  return `<div class="au-w">
    <div><div class="rot">${esc(p.eixo)} · toque em cada marco</div><div class="au-marcos">${p.marcos.map((x, k) => `<button data-ac="au-marco" data-v="${k}" aria-pressed="${s.m === k}" class="${s.vistos[k] ? 'v' : ''}"><i></i><span>${esc(x.quando)}</span></button>`).join('')}</div></div>
    ${m ? `<div class="leit">${p.criterios.map((c, i) => `<div class="${m.alerta[i] ? 'al' : ''}"><small>${esc(c)}</small><b>${esc(m.leituras[i])}</b></div>`).join('')}</div>` : '<div class="veredito"><span class="suave">Escolha um marco para ver a leitura de cada critério.</span></div>'}
    <div class="au-missao ${ok ? 'ok' : ''}">${ok ? esc(p.achou || 'Você passou por todos os marcos. Agora vem a pergunta do bloco.') : esc(p.missao || 'Missão: passe por todos os marcos.') + ` ${n} de ${p.marcos.length} vistos.`}</div></div>`;
}
function auTabela(u, b) {
  const p = b.peca, s = auPc(u, b), n = Object.keys(s.vistos).length, ok = n === p.linhas.length, inc = p.linhas.some(x => x.incidencia);
  return `<div class="au-w">
    <div class="rot" style="margin:0">Tabela de números · tente lembrar antes de tocar</div>
    <div class="tn ${inc ? '' : 'sem-inc'}"><div class="cabn"><span>Situação</span><span>Número</span><span>Como contar</span><span>Onde está</span>${inc ? '<span>Incidência</span>' : ''}</div>
      ${p.linhas.map((x, k) => s.vistos[k]
        ? `<div class="ln"><span class="si">${esc(x.situacao)}</span><b class="nu">${esc(x.numero)}</b><span class="de">${esc(x.como || '')}</span><span class="fo">${esc(x.onde || '')}</span>${inc ? (x.incidencia ? `<span class="chip ${INCID[x.incidencia][1]}">${INCID[x.incidencia][0]}</span>` : '<span></span>') : ''}</div>`
        : `<button class="ln" data-ac="au-num" data-v="${k}"><span class="si">${esc(x.situacao)}</span><span class="oc">Tente lembrar e toque para conferir</span></button>`).join('')}</div>
    <div class="au-missao ${ok ? 'ok' : ''}">${ok ? 'Você conferiu todos os números. Os mais cobrados voltam primeiro na sua revisão.' : `Missão: confira os números, um de cada vez. ${n} de ${p.linhas.length} conferidos.`}</div>
    ${p.itens.length ? `<div><div class="rot">Como a banca cobra estes números</div></div>${p.itens.map((q, k) => { const r = s.itens[k], certo = r !== undefined && r === q.gabarito_certo;
      return `<div class="au-item ${r === undefined ? '' : certo ? 'c' : 'e'}"><div class="l"><span>${auEnunciado(q, r !== undefined)}</span>${r !== undefined ? `<span class="chip ${certo ? 'ok' : 'ruim'}">${q.gabarito_certo ? 'Certo' : 'Errado'}</span>` : `<span class="bt"><button data-ac="au-item" data-v="${k},1">Certo</button><button data-ac="au-item" data-v="${k},0">Errado</button></span>`}</div>${r !== undefined ? `<div class="porque">${certo ? 'Isso.' : 'Não era essa.'} ${esc(q.comentario)}</div>${q.troca && !certo ? auTroca(q.troca) : ''}` : ''}</div>`; }).join('')}` : ''}</div>`;
}
const auPeca = (u, b) => !b.peca ? '' : b.molde === 'simulador' ? auSimulador(u, b) : b.molde === 'classifique' ? auClassifique(u, b) : b.molde === 'linha_do_tempo' ? auLinha(u, b) : b.molde === 'tabela_de_numeros' ? auTabela(u, b) : '';

// ---------- Mapa mental: cresce com a aula; cada ramo abre no bloco dele
function auChaves(d, ate) { return d.aula.mapa.ramos.flatMap((r, j) => r.bloco > ate ? [] : ['' + j, ...(r.f || []).map((x, k) => x.f ? j + '.' + k : null).filter(Boolean)]); }
function auNo(u, n, k, nivel, ate, tudo) {
  const temF = !!(n.f && n.f.length), rot = `<span>${esc(n.t)}${n.s ? `<small>${esc(n.s)}</small>` : ''}</span>`;
  if (nivel === 1 && n.bloco > ate) return `<div class="no"><span class="cx tr"><span>${esc(n.t)}<small>abre no bloco ${n.bloco}</small></span></span></div>`;
  const ab = tudo || nivel === 0 || !!u.mapa[k];
  const cx = temF && nivel > 0 && !tudo
    ? `<button class="cx n${nivel} ${ab ? 'ab' : ''} ${nivel === 1 && n.bloco === ate && !ab ? 'vez' : ''}" data-ac="au-mm" data-v="${k}" aria-expanded="${ab}">${rot}<i>${ab ? '−' : '+' + n.f.length}</i></button>`
    : `<span class="cx n${nivel} ${nivel === 1 && tudo ? 'ab' : ''}">${rot}</span>`;
  return `<div class="no">${cx}${temF && ab ? `<div class="filhos">${n.f.map((x, j) => auNo(u, x, nivel === 0 ? '' + j : k + '.' + j, nivel + 1, ate, tudo)).join('')}</div>` : ''}</div>`;
}
const auRaiz = d => ({ t: d.aula.titulo, s: d.aula.fonte, f: d.aula.mapa.ramos });
const auLembrete = l => l ? `<div class="au-mnemo"><small>Para lembrar na prova</small><b>${esc(l.frase)}</b>${l.nota ? `<small>${esc(l.nota)}</small>` : ''}</div>` : '';
function auMapa(u, b) {
  const d = u.d, rs = d.aula.mapa.ramos, fim = b.ordem === d.blocos.length;
  if (!rs.length) return fim ? auLembrete(d.aula.lembrete) : '';
  const ch = auChaves(d, b.ordem), todos = ch.length > 0 && ch.every(k => u.mapa[k]);
  return `<div class="au-w">
    <div class="mm-topo"><div class="rot">Mapa mental · toque para abrir</div>${ch.length ? `<button data-ac="au-mmtudo">${todos ? 'Fechar tudo' : 'Abrir tudo'}</button>` : ''}</div>
    <div class="mm">${auNo(u, auRaiz(d), '', 0, b.ordem, false)}</div>
    <small>${fim ? 'O mapa está completo. Ele vai inteiro, já aberto, na sua apostila em PDF.' : `O mapa cresce com a aula: ${rs.filter(r => r.bloco <= b.ordem).length} de ${rs.length} ramos liberados. No fim, ele vai completo na sua apostila em PDF.`}</small>
  </div>${fim ? auLembrete(d.aula.lembrete) : ''}`;
}

// ---------- A pergunta de fecho do bloco
function auCobra(u, b) {
  const n = u.d.blocos.length, ult = b.ordem === n;
  if (!auLiberado(u, b)) return `<div class="au-cobra"><div class="au-trava">A pergunta deste bloco aparece quando você cumprir a missão acima.</div></div>`;
  const naSegunda = !!b.segunda && (u.vez2[b.id] || b.segunda.resposta !== undefined);
  const q = naSegunda ? b.segunda : b.pergunta, r = q.resposta !== undefined, oj = b.paragrafos[0].outro_jeito;
  const prox = `<button class="botao" data-ac="au-prox">${ult ? 'Concluir a aula' : 'Próximo bloco'}</button>`;
  return `<div class="au-cobra"><div class="rot">${naSegunda ? 'Segunda chance' : ult ? 'Antes de concluir' : 'Antes de seguir'} · julgue como certo ou errado</div>
    <p class="au-enun">${auEnunciado(q, r)}</p>
    <div class="dois">${[[true, 'Certo'], [false, 'Errado']].map(o => `<button data-ac="au-resp" data-v="${o[0] ? 'C' : 'E'}" ${r || S.ocupado ? 'disabled' : ''} class="${r && q.resposta === o[0] ? (q.acertou ? 'sel-c' : 'sel-e') : ''}">${o[1]}</button>`).join('')}</div>
    ${r ? `<div class="gabarito ${q.acertou ? '' : 'errou'}"><b>${q.acertou ? 'Certo, é isso.' : 'Você marcou a resposta errada.'}</b> ${esc(q.comentario || '')}</div>` : ''}
    ${r && q.troca ? (!q.acertou || u.troca[q.id] ? auTroca(q.troca) : `<button class="au-link" data-ac="au-troca" data-v="${q.id}">Ver a palavra que a banca trocou</button>`) : ''}
    ${r && !q.acertou && !naSegunda ? `${oj ? `<div class="au-outro"><b>De outro jeito</b>${oj}</div>` : ''}<button class="botao sec" data-ac="au-outra">Tentar outra pergunta</button>` : ''}
    ${r && !q.acertou && naSegunda ? '<small>Este bloco volta primeiro na revisão do assunto.</small>' : ''}
    ${b.passou ? prox : ''}</div>`;
}
function auBloco(a) {
  const u = a.au, d = u.d, b = d.blocos[u.i];
  return `<article class="cartao au-bloco">
    <div class="linha" style="flex-wrap:wrap"><span class="chip ${b.molde === 'pegadinha_da_banca' ? '' : 'azul'}">Bloco ${b.ordem} de ${d.blocos.length} · ${MOLDE[b.molde]}</span>${d.aula.revisada ? `<span class="au-selo"><i></i>Conferido em ${dataCurta(d.aula.revisada)} por professor revisor</span>` : ''}</div>
    <h2>${esc(b.titulo)}</h2>
    ${auLeitura(u, b)}${b.lei ? auLei(b) : ''}${auPeca(u, b)}${auMapa(u, b)}${auCobra(u, b)}
  </article>`;
}
function auLado(a) {
  const u = a.au, d = u.d, feitos = auFeitos(d), max = Math.min(feitos, d.blocos.length - 1), pronta = d.progresso.concluida;
  return `<div class="cartao"><h2>Sua aula</h2><div class="au-lista">${d.blocos.map((b, i) => `<button data-ac="au-vai" data-v="${i}" ${i > max ? 'disabled' : ''} class="${b.passou ? 'f' : i === u.i && !u.fim ? 'a' : ''}"><i>${b.passou ? '✓' : i + 1}</i><span>${esc(b.titulo)}</span></button>`).join('')}</div></div>
    <div class="cartao"><div class="as-m"><div><b class="num">${auPrimeira(d)} de ${feitos}</b><span>acertos de primeira</span></div><div><b class="num">${auCartoes(d)}</b><span>cartões desta aula na revisão</span></div></div>
      <small>Cada bloco concluído vira um cartão de revisão. Toque num parágrafo para criar outros.</small></div>
    <div class="cartao"><h2>Apostila em PDF</h2><small>${pronta ? 'Mapa mental completo, o texto dos blocos com a lei grifada, os quadros, as questões, o gabarito comentado e os cartões.' : `Libera quando você concluir os ${d.blocos.length} blocos: mapa mental completo, lei grifada, quadros, questões, gabarito comentado e cartões.`}</small>${pronta ? '<button class="botao pet" data-ac="au-apostila">Abrir a apostila</button>' : ''}</div>`;
}
function auFim(a) {
  const u = a.au, d = u.d, f = u.fim || {}, n = d.blocos.length, erros = d.blocos.filter(b => b.pergunta.acertou === false).map(b => b.ordem);
  const concl = f.concluiu_assunto || f.ja_concluido || d.progresso.assunto_concluido, nq = S.d.numeros.questoes;
  return `<div class="feito-g"><i></i><span class="chip ok">Aula concluída</span><h1>${esc(d.aula.titulo)}</h1>
      <div class="as-m" style="width:100%;text-align:left">${f.min ? `<div><b class="num">${f.min} min</b><span>de estudo nesta aula</span></div>` : ''}<div><b class="num">${auPrimeira(d)} de ${n}</b><span>acertos de primeira</span></div><div><b class="num">${f.cartoes != null ? f.cartoes : auCartoes(d)}</b><span>cartões na sua revisão</span></div>${f.concluiu_assunto ? `<div><b class="num">${pc(f.cobertura_antes)} → ${pc(f.cobertura_depois)}</b><span>do edital coberto</span></div>` : ''}</div>
      ${concl ? `<div><small>Este assunto volta sozinho na sua revisão</small><div class="linha" style="justify-content:center;gap:6px;margin-top:8px;flex-wrap:wrap"><span class="chip azul">amanhã</span><span class="chip azul">em 7 dias</span><span class="chip azul">em 30 dias</span></div></div>` : ''}
      ${erros.length ? `<small>${erros.length === 1 ? 'O bloco em que você errou de primeira volta antes: ' + erros[0] + '.' : 'Os blocos em que você errou de primeira voltam antes: ' + erros.slice(0, -1).join(', ') + ' e ' + erros[erros.length - 1] + '.'}</small>` : ''}
      ${f.sem_pacote ? '<p class="nota" style="text-align:left"><b>As questões deste assunto estão em preparação.</b> O tempo da aula já contou na sua semana. O assunto entra no seu edital coberto assim que elas chegarem, sem você precisar refazer a aula.</p>' : ''}</div>
    <div class="au-pdf"><span class="ic" aria-hidden="true">PDF</span><div><h2>Sua apostila deste assunto está pronta</h2><small>Mapa mental completo, o texto dos blocos com a lei grifada, os quadros, as questões, o gabarito comentado e os cartões de revisão.</small></div>
      <div class="bts"><button class="botao pet" data-ac="au-apostila">Ver a apostila</button></div></div>
    ${concl ? `<button class="botao" data-ac="au-quest">Responder as ${nq} questões agora</button>` : ''}<button class="botao sec" data-ac="as-fecha">${rotVolta()}</button><button class="botao sec" data-ac="au-vai" data-v="0">Rever a aula</button>`;
}

// ---------- Apostila: sai da mesma ficha; na tela aparece em folhas e, na impressão, vira o PDF
function auQuadro(b) {
  const p = b.peca; if (!p) return '';
  if (b.molde === 'simulador') return `<table><tr><th>${esc(p.rotulo_linhas)}</th>${p.colunas.map(c => `<th>${esc(c)}</th>`).join('')}</tr>${p.linhas.map((l, i) => `<tr><td>${esc(l)}</td>${p.colunas.map((c, j) => `<td class="${p.celulas[i][j].ok ? 's' : 'n'}">${esc(p.celulas[i][j].ok ? p.sim : p.nao)}</td>`).join('')}</tr>`).join('')}</table>`;
  if (b.molde === 'classifique') return `<table><tr><th>Item</th><th>Resposta</th><th>Por quê</th></tr>${p.itens.map(x => `<tr><td>${esc(x.texto)}</td><td class="${x.certo ? 's' : 'n'}">${esc(x.certo ? p.sim : p.nao)}</td><td>${esc(x.porque)}</td></tr>`).join('')}</table>`;
  if (b.molde === 'linha_do_tempo') return `<table><tr><th>${esc(p.eixo)}</th>${p.criterios.map(c => `<th>${esc(c)}</th>`).join('')}</tr>${p.marcos.map(m => `<tr><td>${esc(m.quando)}</td>${m.leituras.map((x, i) => `<td class="${m.alerta[i] ? 'n' : ''}">${esc(x)}</td>`).join('')}</tr>`).join('')}</table>`;
  if (b.molde === 'tabela_de_numeros') { const inc = p.linhas.some(x => x.incidencia);
    return `<table><tr><th>Situação</th><th>Número</th><th>Como contar</th><th>Onde está</th>${inc ? '<th>Incidência</th>' : ''}</tr>${p.linhas.map(x => `<tr><td>${esc(x.situacao)}</td><td><b>${esc(x.numero)}</b></td><td>${esc(x.como || '')}</td><td>${esc(x.onde || '')}</td>${inc ? `<td>${x.incidencia ? `<span class="chip ${INCID[x.incidencia][1]}">${INCID[x.incidencia][0]}</span>` : ''}</td>` : ''}</tr>`).join('')}</table>`; }
  return '';
}
function auApostilaHtml(ap) {
  const ce = g => g ? 'Certo' : 'Errado', qs = [], aula = ap.aula;
  ap.blocos.forEach(b => [b.pergunta, b.segunda].concat(b.peca && b.peca.itens && b.molde === 'tabela_de_numeros' ? b.peca.itens : []).forEach(q => qs.push([b.ordem, q])));
  const corpo = ap.blocos.filter(b => b.molde !== 'resumo'), u = { mapa: {} }, cpf = ap.aluno.cpf ? ' · CPF ' + esc(String(ap.aluno.cpf).replace(/^(\d{3})(\d{3})(\d{3})(\d{2})$/, '$1.$2.$3-$4')) : '';
  let n = 0; const sec = t => `<h2>${++n}. ${t}</h2>`;
  return `<div class="au-ap">
    <section class="pg capa">
      <div class="au-wm"><small>Sou</small>Concurseiro<small>e Vou Passar</small></div>
      <div><span class="chip">Apostila da aula interativa</span><h1>${esc(aula.titulo)}</h1><p>${esc(aula.disciplina)}${aula.fonte ? ' · ' + esc(aula.fonte) : ''}</p></div>
      <ol>${aula.mapa.ramos.length ? '<li>Mapa mental completo</li>' : ''}<li>O assunto, bloco a bloco, com a lei grifada e os quadros</li><li>${qs.length} questões para você resolver</li><li>Gabarito comentado, em página separada</li><li>${ap.cartoes.length} cartões de revisão</li></ol>
      <div class="au-pe"><span>Uso pessoal de ${esc(ap.aluno.nome)}${cpf}</span><span>${aula.revisada ? 'Conferida por professor revisor em ' + dataCurta(aula.revisada) + '/' + aula.revisada.slice(0, 4) : ''}</span></div>
    </section>
    ${aula.mapa.ramos.length ? `<section class="pg">${sec('Mapa mental completo')}<div class="mm">${auNo(u, { t: aula.titulo, s: aula.fonte, f: aula.mapa.ramos }, '', 0, 99, true)}</div>${auLembrete(aula.lembrete)}</section>` : ''}
    <section class="pg">${sec('O assunto, bloco a bloco')}${corpo.map((b, i) => `<div class="bl"><h3>${n}.${i + 1} ${esc(b.titulo)}</h3>${b.paragrafos.map(p => `<p>${p.apostila || p.texto}</p>`).join('')}${b.lei ? auLei(b, true) : ''}${auQuadro(b)}${b.paragrafos[0].outro_jeito ? `<div class="au-outro"><b>Em outras palavras</b>${b.paragrafos[0].outro_jeito}</div>` : ''}</div>`).join('')}</section>
    <section class="pg">${sec('Questões')}<p>As mesmas perguntas da aula, na ordem dos blocos. Julgue cada item como certo ou errado e só depois confira o gabarito, que vem na página seguinte.</p>${qs.map((q, k) => `<div class="qc qq"><div class="en"><b>${k + 1}.</b> ${esc(q[1].enunciado)}</div><div class="mk"><span><i></i>Certo</span><span><i></i>Errado</span></div></div>`).join('')}</section>
    <section class="pg">${sec('Gabarito comentado')}<table class="gr"><tr>${qs.map((q, k) => `<th>${k + 1}</th>`).join('')}</tr><tr>${qs.map(q => `<td>${ce(q[1].gabarito_certo)[0]}</td>`).join('')}</tr></table><p class="suave">C = certo, E = errado.</p>${qs.map((q, k) => `<div class="qc"><div class="ga"><b>${k + 1}. ${ce(q[1].gabarito_certo)}.</b> ${esc(q[1].comentario || '')}${q[1].troca ? ` Na lei: <b>${esc(q[1].troca.na_lei)}</b>. No item: <s>${esc(q[1].troca.no_item)}</s>.` : ''} <span class="num">(bloco ${q[0]})</span></div></div>`).join('')}</section>
    <section class="pg">${sec('Cartões de revisão')}<p>Tampe a coluna da direita e responda em voz alta.</p><table><tr><th>Pergunta</th><th>Resposta</th></tr>${ap.cartoes.map(c => `<tr><td>${esc(c.frente)}</td><td>${esc(c.verso)}</td></tr>`).join('')}</table></section>
  </div>`;
}

// ---------- A tela
function telaAula(a, anima) {
  const u = a.au, x = a.d && a.d.assunto;
  const topo = (rot, tit, extra) => `<header><button class="voltar" data-ac="${u && u.apost ? 'au-ap-fecha' : 'as-volta'}">← ${u && u.apost ? 'Voltar à aula' : 'Voltar ao assunto'}</button>
      <div class="linha"><div><small style="color:var(--luz);font-weight:700">${esc(rot)}</small><h2 style="margin-top:4px">${esc(tit)}</h2></div>${extra || ''}</div>`;
  if (!u || !u.d) return `<div class="estudo au${anima}">${topo(x ? x.disciplina + ' · aula interativa' : 'Aula interativa', x ? x.nome : '')}</header><div class="miolo"><div class="corpo">${u && u.erro ? `<p class="erro-f">${esc(u.erro)}</p>` : '<p class="espera">Abrindo a aula…</p>'}</div></div></div>`;
  const d = u.d;
  if (u.apost) return `<div class="estudo au${anima}">${topo('Apostila em PDF', d.aula.titulo, u.apost === true ? '' : '<button class="botao pet au-baixar" data-ac="au-pdf">Baixar em PDF</button>')}</header>
    <div class="miolo au-solo"><div class="corpo">${u.apost === true ? '<p class="espera">Montando a apostila…</p>' : auApostilaHtml(u.apost)}</div></div></div>`;
  const feitos = auFeitos(d), max = Math.min(feitos, d.blocos.length - 1);
  return `<div class="estudo au${anima}">${topo(d.aula.disciplina + ' · aula interativa', d.aula.titulo, `<span class="chip neutro num">${plural(d.blocos.length, 'bloco', 'blocos')} · ${d.aula.min} min</span>`)}
      <div class="au-trilho" role="group" aria-label="Blocos">${d.blocos.map((b, i) => `<button data-ac="au-vai" data-v="${i}" ${i > max ? 'disabled' : ''} class="${b.passou ? 'f' : i === u.i && !u.fim ? 'a' : ''}" aria-label="Bloco ${i + 1}: ${esc(b.titulo)}"></button>`).join('')}</div></header>
    <div class="miolo"><div class="corpo">${u.fim ? auFim(a) : auBloco(a)}</div><aside class="ao-lado">${auLado(a)}</aside></div>${auFolhaGrifo(u)}</div>`;
}

// ---------- Ações
const auFica = () => { S.manter = true; render(); };
async function abreAula() {
  const a = S.ass; vidFecha(); a.tela = 'aula';
  const u = a.au = { d: null, i: 0, sel: null, alt: {}, mapa: {}, pc: {}, vez2: {}, troca: {}, fim: null, grifo: null, apost: null, erro: '' };
  render();
  try {
    u.d = await api('aula', { assunto_id: a.id });
    const k = u.d.blocos.findIndex(b => !b.passou);
    u.i = k < 0 ? 0 : k;
  } catch (e) { u.erro = e.message; }
  if (S.ass === a && a.au === u) render();
}
async function auResponde(v) {
  const a = S.ass, u = a.au, b = u.d.blocos[u.i];
  const naSegunda = !!b.segunda && (u.vez2[b.id] || b.segunda.resposta !== undefined), q = naSegunda ? b.segunda : b.pergunta;
  if (S.ocupado || q.resposta !== undefined) return;
  S.ocupado = true;
  try {
    const r = await api('aula-responder', { bloco_id: b.id, assunto_id: a.id, resposta: v === 'C' });
    q.resposta = v === 'C'; q.acertou = r.acertou; q.gabarito_certo = r.gabarito_certo; q.comentario = r.comentario; q.troca = r.troca;
    b.passou = r.passou;
    if (r.segunda) b.segunda = r.segunda;
    if (r.fim) { u.fimDados = r.fim; u.d.progresso.concluida = true; if (r.fim.concluiu_assunto) { u.d.progresso.assunto_concluido = true; if (a.d) { a.d.assunto.estado = 'concluido'; a.d.assunto.porta = 'aula'; a.d.assunto.acertos = r.fim.primeira; } } }
  } catch (e) { torrada(e.message); }
  S.ocupado = false;
  if (S.ass === a) auFica();
}
async function auVirar(v) {
  const a = S.ass, u = a.au, [o, k] = v.split('-').map(Number), p = u.d.blocos[o - 1].paragrafos[k];
  if (S.ocupado || !p.cartao || p.cartao.criado) return;
  S.ocupado = true;
  try { await api('aula-cartao', { cartao_id: p.cartao.id }); p.cartao.criado = true; torrada('Cartão criado. Ele entra na sua revisão de amanhã.'); } catch (e) { torrada(e.message); }
  S.ocupado = false;
  if (S.ass === a) auFica();
}
async function auAbreApostila() {
  const a = S.ass, u = a.au;
  u.apost = true; render();
  try { u.apost = await api('aula-apostila', { assunto_id: a.id }); } catch (e) { u.apost = null; torrada(e.message); }
  if (S.ass === a) render();
}
function auImprime() {
  const u = S.ass.au; if (!u.apost || u.apost === true) return;
  let d = el('impressao');
  if (!d) { d = document.createElement('div'); d.id = 'impressao'; document.body.appendChild(d); }
  d.className = 'au-imp'; d.innerHTML = auApostilaHtml(u.apost);
  window.print();
}
Object.assign(ACOES, {
  'as-aula': abreAula,
  'au-par': v => { const u = S.ass.au; u.sel = u.sel === v ? null : v; auFica(); },
  'au-alt': v => { const u = S.ass.au; u.alt[v] = !u.alt[v]; auFica(); },
  'au-card': auVirar,
  'au-grifo': v => { S.ass.au.grifo = v; auFica(); },
  'au-fecha': () => { S.ass.au.grifo = null; auFica(); },
  'au-sim': v => { const u = S.ass.au, b = u.d.blocos[u.i], s = auPc(u, b); if (v[0] === 'l') s.li = +v.slice(1); else s.ci = +v.slice(1); if (s.li !== null) s.vistos[s.li + '-' + s.ci] = 1; auFica(); },
  'au-cls': v => { const u = S.ass.au, [k, r] = v.split(',').map(Number); auPc(u, u.d.blocos[u.i]).resp[k] = r === 1; auFica(); },
  'au-marco': v => { const u = S.ass.au, s = auPc(u, u.d.blocos[u.i]); s.m = +v; s.vistos[+v] = 1; auFica(); },
  'au-num': v => { const u = S.ass.au; auPc(u, u.d.blocos[u.i]).vistos[+v] = 1; auFica(); },
  'au-item': v => { const u = S.ass.au, [k, r] = v.split(',').map(Number); auPc(u, u.d.blocos[u.i]).itens[k] = r === 1; auFica(); },
  'au-mm': v => { const u = S.ass.au; u.mapa[v] = !u.mapa[v]; auFica(); },
  'au-mmtudo': () => { const u = S.ass.au, ch = auChaves(u.d, u.d.blocos[u.i].ordem), abre = !ch.every(k => u.mapa[k]); ch.forEach(k => { u.mapa[k] = abre; }); auFica(); },
  'au-troca': v => { S.ass.au.troca[v] = true; auFica(); },
  'au-outra': () => { const u = S.ass.au; u.vez2[u.d.blocos[u.i].id] = true; auFica(); },
  'au-resp': auResponde,
  'au-vai': v => { const u = S.ass.au, d = u.d, max = Math.min(auFeitos(d), d.blocos.length - 1); if (+v > max) return; u.i = +v; u.fim = null; u.sel = null; u.grifo = null; render(); },
  'au-prox': () => {
    const u = S.ass.au, d = u.d;
    if (u.i === d.blocos.length - 1) { u.fim = u.fimDados || {}; render(); if (u.fimDados) atualizaFundo(); }
    else { u.i++; u.sel = null; render(); }
  },
  'au-apostila': auAbreApostila,
  'as-apostila': async () => { await abreAula(); const a = S.ass; if (a && a.au && a.au.d) auAbreApostila(); },
  'au-ap-fecha': () => { S.ass.au.apost = null; render(); },
  'au-pdf': auImprime,
  'au-quest': async () => { const a = S.ass; try { a.d = await api('assunto', { assunto_id: a.id }); } catch (e) { torrada(e.message); return; } if (S.ass === a) abreQuestoes(); },
});
document.addEventListener('keydown', e => { if ((e.key === 'Enter' || e.key === ' ') && e.target.matches && e.target.matches('mark[data-ac]')) { e.preventDefault(); e.target.click(); } });
