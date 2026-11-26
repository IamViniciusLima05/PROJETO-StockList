/* StockList — produtos, entradas e saídas, estoque mínimo e alertas */

const $ = (s) => document.querySelector(s);
const $$ = (s) => [...document.querySelectorAll(s)];
const escapar = (t) => String(t ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const banco = {
  ler(k, padrao) { try { const v = JSON.parse(localStorage.getItem(k)); return v ?? padrao; } catch { return padrao; } },
  salvar(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch { /* sem storage */ } }
};
const brl = (v) => (v || 0).toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' });
const fmtQ = (q) => Number(q).toLocaleString('pt-BR', { maximumFractionDigits: 3 });
const MOTIVOS = { entrada: ['Compra', 'Reposição', 'Devolução de cliente', 'Ajuste de inventário', 'Outro'], saida: ['Venda', 'Uso interno', 'Perda / avaria', 'Vencimento', 'Ajuste de inventário', 'Outro'] };

function exemplos() {
  const agora = Date.now(), h = 36e5;
  const prods = [
    ['Café em grãos 1 kg', 'CAF-001', 'Bebidas', 'pct', 10, 38.5, 59.9, 'Torrefação Sul', 24],
    ['Leite integral 1 L', 'LEI-010', 'Laticínios', 'un', 24, 4.2, 6.5, 'Laticínios Serra', 8],
    ['Copo descartável 300 ml', 'DES-300', 'Descartáveis', 'pct', 15, 7.9, 12, 'EmbalaTudo', 42],
    ['Açúcar refinado 1 kg', 'ACU-001', 'Mercearia', 'un', 12, 4.8, 7.2, 'Atacado Central', 0],
    ['Pão de queijo congelado', 'PQ-500', 'Congelados', 'kg', 8, 18, 34, 'Mineirinho', 5],
    ['Guardanapo 50 un', 'DES-050', 'Descartáveis', 'pct', 20, 2.1, 3.5, 'EmbalaTudo', 64],
    ['Chocolate em pó 400 g', 'CHO-400', 'Mercearia', 'un', 6, 11.4, 18.9, 'Atacado Central', 9],
    ['Croissant congelado', 'CRO-012', 'Congelados', 'cx', 4, 42, 78, 'Padaria Fina', 3],
    ['Água mineral 500 ml', 'AGU-500', 'Bebidas', 'un', 36, 1.1, 3.5, 'Fonte Clara', 96],
    ['Filtro de papel 103', 'FIL-103', 'Mercearia', 'cx', 5, 6.4, 9.9, 'Atacado Central', 12]
  ].map(([nome, cod, cat, un, min, custo, preco, forn, qtd], i) => ({ id: i + 1, nome, cod, cat, un, min, custo, preco, forn, qtd }));
  const movs = [];
  let id = 1;
  const mov = (p, tipo, qtd, motivo, horas, obs = '') => movs.push({ id: id++, prod: p, tipo, qtd, motivo, obs, data: agora - horas * h });
  mov(9, 'entrada', 48, 'Compra', 70, 'NF 4471'); mov(2, 'saida', 12, 'Venda', 50); mov(4, 'saida', 6, 'Venda', 30);
  mov(1, 'entrada', 12, 'Compra', 26, 'NF 4502'); mov(8, 'saida', 1, 'Perda / avaria', 20, 'caixa amassada');
  mov(3, 'saida', 8, 'Uso interno', 8); mov(5, 'saida', 3, 'Venda', 5); mov(4, 'saida', 4, 'Venda', 2); mov(2, 'saida', 4, 'Venda', 1);
  return { prods, movs, prox: id };
}
let dados = banco.ler('sl_dados', null) ?? exemplos();
const salvar = () => banco.salvar('sl_dados', dados);
let filtro = { busca: '', cat: '', sit: 'todos' }, ordem = { campo: 'nome', asc: true };

const situacao = (p) => (p.qtd <= 0 ? 'zerado' : p.qtd <= p.min ? 'baixo' : 'ok');

/* ---------- Desenho ---------- */
function desenharKpis() {
  const ps = dados.prods;
  const valorCusto = ps.reduce((s, p) => s + Math.max(0, p.qtd) * (p.custo || 0), 0);
  const valorVenda = ps.reduce((s, p) => s + Math.max(0, p.qtd) * (p.preco || 0), 0);
  const baixos = ps.filter((p) => situacao(p) === 'baixo').length, zer = ps.filter((p) => situacao(p) === 'zerado').length;
  const seteDias = Date.now() - 7 * 864e5;
  const saidas = dados.movs.filter((m) => m.tipo === 'saida' && m.motivo === 'Venda' && m.data >= seteDias)
    .reduce((s, m) => s + m.qtd * (dados.prods.find((p) => p.id === m.prod)?.preco || 0), 0);
  $('#kpis').innerHTML = `
    <div class="kpi"><small>Produtos cadastrados</small><b>${ps.length}</b><span>${new Set(ps.map((p) => p.cat).filter(Boolean)).size} categorias</span></div>
    <div class="kpi" style="--c:var(--verde)"><small>Valor em estoque (custo)</small><b>${brl(valorCusto)}</b><span>${brl(valorVenda)} a preço de venda</span></div>
    <div class="kpi" style="--c:#f79009"><small>Estoque baixo / zerado</small><b>${baixos} / ${zer}</b><span>precisam de reposição</span></div>
    <div class="kpi" style="--c:#7a5af8"><small>Vendas nos últimos 7 dias</small><b>${brl(saidas)}</b><span>pelas saídas do tipo venda</span></div>`;
}
function desenharAlertas() {
  const zer = dados.prods.filter((p) => situacao(p) === 'zerado'), bai = dados.prods.filter((p) => situacao(p) === 'baixo');
  const bloco = (lista, cls, ic, txt) => lista.length ? `<div class="alerta ${cls}"><span aria-hidden="true">${ic}</span><span>${txt}</span><span class="lista-alerta">${lista.map((p) => `<button data-repor="${p.id}" title="Registrar entrada">${escapar(p.nome)}</button>`).join('')}</span></div>` : '';
  $('#alertas').innerHTML = bloco(zer, 'zerado', '⛔', `${zer.length === 1 ? 'Produto sem' : `${zer.length} produtos sem`} estoque:`) + bloco(bai, '', '⚠️', `${bai.length === 1 ? 'Produto' : `${bai.length} produtos`} no mínimo ou abaixo:`);
}
function desenharLista() {
  const f = filtro.busca.toLowerCase();
  let ps = dados.prods.filter((p) => (!f || `${p.nome} ${p.cod}`.toLowerCase().includes(f)) && (!filtro.cat || p.cat === filtro.cat) && (filtro.sit === 'todos' || situacao(p) === filtro.sit));
  const chave = { nome: (p) => p.nome.toLowerCase(), qtd: (p) => p.qtd / Math.max(p.min, 1), valor: (p) => p.qtd * (p.custo || 0) }[ordem.campo];
  ps.sort((a, b) => { const x = chave(a), y = chave(b); return (x < y ? -1 : x > y ? 1 : 0) * (ordem.asc ? 1 : -1); });
  $$('[data-ord]').forEach((b) => { b.classList.toggle('ativo', b.dataset.ord === ordem.campo); b.classList.toggle('asc', ordem.asc); });
  $('#lista').innerHTML = ps.length ? ps.map((p) => {
    const s = situacao(p), pct = Math.min(100, (p.qtd / Math.max(p.min * 2, 1)) * 100);
    return `<tr class="${s}" data-id="${p.id}">
      <td class="prod"><b>${escapar(p.nome)}${s !== 'ok' ? `<span class="selo ${s}">${s === 'zerado' ? 'ZERADO' : 'BAIXO'}</span>` : ''}</b><small>${[p.cod, p.cat, p.forn].filter(Boolean).map(escapar).join(' · ')}</small></td>
      <td class="num"><span class="qtd">${fmtQ(p.qtd)} <small>${escapar(p.un)}</small></span><span class="nivel"><i style="width:${pct}%"></i></span></td>
      <td class="col-min num mono">${fmtQ(p.min)}</td>
      <td class="col-preco num mono">${brl(Math.max(0, p.qtd) * (p.custo || 0))}</td>
      <td><div class="acoes"><button class="ent" data-acao="entrada" aria-label="Entrada de ${escapar(p.nome)}" title="Entrada">+</button><button class="sai" data-acao="saida" aria-label="Saída de ${escapar(p.nome)}" title="Saída">−</button><button data-acao="editar" aria-label="Editar ${escapar(p.nome)}" title="Editar">✎</button></div></td></tr>`;
  }).join('') : `<tr><td colspan="5" class="vazio">${dados.prods.length ? 'Nenhum produto com esses filtros.' : 'Cadastre o primeiro produto em “+ Produto”.'}</td></tr>`;
}
function quando(t) {
  const min = Math.round((Date.now() - t) / 6e4);
  if (min < 1) return 'agora';
  if (min < 60) return `há ${min} min`;
  if (min < 1440) return `há ${Math.round(min / 60)} h`;
  return new Date(t).toLocaleDateString('pt-BR', { day: '2-digit', month: '2-digit' }) + ' ' + new Date(t).toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' });
}
function desenharMovs() {
  const ms = [...dados.movs].sort((a, b) => b.data - a.data).slice(0, 30);
  $('#movs').innerHTML = ms.length ? ms.map((m) => {
    const p = dados.prods.find((x) => x.id === m.prod);
    return `<li class="${m.tipo}"><span class="ic" aria-hidden="true">${m.tipo === 'entrada' ? '↓' : '↑'}</span><b>${escapar(p?.nome ?? 'Produto removido')}</b><span class="q">${m.tipo === 'entrada' ? '+' : '−'}${fmtQ(m.qtd)}</span><small>${escapar(m.motivo)}${m.obs ? ` · ${escapar(m.obs)}` : ''} · ${quando(m.data)}</small></li>`;
  }).join('') : '<li class="vazio">Nenhuma movimentação ainda.</li>';
}
function desenharCats() {
  const cats = [...new Set(dados.prods.map((p) => p.cat).filter(Boolean))].sort();
  $('#f-cat').innerHTML = '<option value="">Todas as categorias</option>' + cats.map((c) => `<option ${c === filtro.cat ? 'selected' : ''}>${escapar(c)}</option>`).join('');
  $('#cats').innerHTML = cats.map((c) => `<option value="${escapar(c)}">`).join('');
}
function desenhar() { desenharKpis(); desenharAlertas(); desenharCats(); desenharLista(); desenharMovs(); }

/* ---------- Filtros ---------- */
$('#busca').addEventListener('input', (e) => { filtro.busca = e.target.value.trim(); desenharLista(); });
$('#f-cat').addEventListener('change', (e) => { filtro.cat = e.target.value; desenharLista(); });
$$('[data-sit]').forEach((b) => b.addEventListener('click', () => { filtro.sit = b.dataset.sit; $$('[data-sit]').forEach((x) => x.setAttribute('aria-pressed', x === b)); desenharLista(); }));
$$('[data-ord]').forEach((b) => b.addEventListener('click', () => { if (ordem.campo === b.dataset.ord) ordem.asc = !ordem.asc; else { ordem.campo = b.dataset.ord; ordem.asc = b.dataset.ord !== 'valor'; } desenharLista(); }));
$('#lista').addEventListener('click', (e) => {
  const b = e.target.closest('[data-acao]'); if (!b) return;
  const p = dados.prods.find((x) => x.id === +b.closest('tr').dataset.id);
  if (b.dataset.acao === 'editar') abrirProd(p); else abrirMov(b.dataset.acao, p.id);
});
$('#alertas').addEventListener('click', (e) => { const b = e.target.closest('[data-repor]'); if (b) abrirMov('entrada', +b.dataset.repor); });

/* ---------- Produto ---------- */
let editando = null;
const CAMPOS = { nome: 'p-nome', cod: 'p-cod', cat: 'p-cat', un: 'p-un', min: 'p-min', custo: 'p-custo', preco: 'p-preco', forn: 'p-forn' };
function abrirProd(p) {
  editando = p; $('#dlg-prod').returnValue = '';
  $('#dp-titulo').textContent = p ? 'Editar produto' : 'Novo produto';
  Object.entries(CAMPOS).forEach(([k, id]) => { $('#' + id).value = p ? p[k] ?? '' : ''; });
  if (!p) { $('#p-un').value = 'un'; $('#p-min').value = 5; $('#p-ini').value = 0; }
  $('#p-ini-label').hidden = !!p;
  const ex = $('#excluir-prod'); ex.hidden = !p; ex.textContent = 'Excluir';
  $('#dlg-prod').showModal();
}
$('#novo').addEventListener('click', () => abrirProd(null));
$('#form-prod').addEventListener('submit', (e) => {
  if (e.submitter?.value !== 'salvar') return;
  const cod = $('#p-cod').value.trim().toUpperCase();
  if (cod && dados.prods.some((p) => p.cod?.toUpperCase() === cod && p !== editando)) { e.preventDefault(); toast('Já existe um produto com esse código'); }
});
$('#dlg-prod').addEventListener('close', () => {
  if ($('#dlg-prod').returnValue !== 'salvar') return;
  const d = Object.fromEntries(Object.entries(CAMPOS).map(([k, id]) => [k, $('#' + id).value.trim()]));
  ['min', 'custo', 'preco'].forEach((k) => { d[k] = parseFloat(d[k]) || 0; });
  d.cod = d.cod.toUpperCase();
  if (editando) { Object.assign(editando, d); toast('Produto atualizado'); }
  else {
    const ini = parseFloat($('#p-ini').value) || 0;
    const p = { id: Date.now(), ...d, qtd: ini };
    dados.prods.push(p);
    if (ini > 0) dados.movs.push({ id: dados.prox++, prod: p.id, tipo: 'entrada', qtd: ini, motivo: 'Estoque inicial', obs: '', data: Date.now() });
    toast('Produto cadastrado');
  }
  salvar(); desenhar();
});
$('#excluir-prod').addEventListener('click', (e) => {
  if (e.target.textContent !== 'Confirmar exclusão') { e.target.textContent = 'Confirmar exclusão'; return; }
  dados.prods = dados.prods.filter((p) => p !== editando);
  salvar(); desenhar(); $('#dlg-prod').close('excluir'); toast('Produto excluído (o histórico foi mantido)');
});

/* ---------- Movimentação ---------- */
const tipoMov = () => document.querySelector('[name=tipo]:checked')?.value;
function abrirMov(tipo, prodId) {
  if (!dados.prods.length) { toast('Cadastre um produto primeiro'); return; }
  $('#dlg-mov').returnValue = '';
  document.querySelector(`[name=tipo][value=${tipo}]`).checked = true;
  $('#m-prod').innerHTML = [...dados.prods].sort((a, b) => a.nome.localeCompare(b.nome)).map((p) => `<option value="${p.id}">${escapar(p.nome)}${p.cod ? ` (${escapar(p.cod)})` : ''}</option>`).join('');
  if (prodId) $('#m-prod').value = prodId;
  $('#m-qtd').value = ''; $('#m-obs').value = '';
  ajustarMov();
  $('#dlg-mov').showModal();
  (prodId ? $('#m-qtd') : $('#m-prod')).focus();
}
function ajustarMov() {
  const t = tipoMov(), p = dados.prods.find((x) => x.id === +$('#m-prod').value);
  $('#dm-titulo').textContent = t === 'entrada' ? 'Registrar entrada' : 'Registrar saída';
  const atual = $('#m-motivo').value;
  $('#m-motivo').innerHTML = MOTIVOS[t].map((m) => `<option ${m === atual ? 'selected' : ''}>${m}</option>`).join('');
  $('#m-salvar').className = `btn ${t === 'entrada' ? 'verde' : 'vermelho'}`;
  $('#m-info').textContent = p ? `Estoque atual: ${fmtQ(p.qtd)} ${p.un} · mínimo ${fmtQ(p.min)}` : '';
  avisoMov();
}
function avisoMov() {
  const t = tipoMov(), p = dados.prods.find((x) => x.id === +$('#m-prod').value), q = parseFloat($('#m-qtd').value) || 0;
  const av = $('#m-aviso'); av.className = 'aviso'; av.textContent = ''; av.style.color = '';
  if (!p || !q) return;
  const novo = t === 'entrada' ? p.qtd + q : p.qtd - q;
  if (novo < 0) { av.textContent = `Saída maior que o estoque (${fmtQ(p.qtd)} ${p.un}).`; av.classList.add('erro'); return; }
  av.textContent = `Estoque após: ${fmtQ(novo)} ${p.un}${novo <= p.min ? (novo === 0 ? ' — vai zerar' : ' — abaixo do mínimo') : ''}`;
  if (novo > p.min) av.style.color = 'var(--verde)';
}
$$('[name=tipo]').forEach((r) => r.addEventListener('change', ajustarMov));
$('#m-prod').addEventListener('change', ajustarMov);
$('#m-qtd').addEventListener('input', avisoMov);
$$('[data-mov]').forEach((b) => b.addEventListener('click', () => abrirMov(b.dataset.mov)));
$('#form-mov').addEventListener('submit', (e) => {
  if (e.submitter?.value !== 'salvar') return;
  const p = dados.prods.find((x) => x.id === +$('#m-prod').value), q = parseFloat($('#m-qtd').value) || 0;
  if (tipoMov() === 'saida' && q > p.qtd) { e.preventDefault(); toast('Não há estoque suficiente para essa saída'); }
});
$('#dlg-mov').addEventListener('close', () => {
  if ($('#dlg-mov').returnValue !== 'salvar') return;
  const t = tipoMov(), p = dados.prods.find((x) => x.id === +$('#m-prod').value), q = parseFloat($('#m-qtd').value);
  p.qtd = Math.round((t === 'entrada' ? p.qtd + q : p.qtd - q) * 1000) / 1000;
  dados.movs.push({ id: dados.prox++, prod: p.id, tipo: t, qtd: q, motivo: $('#m-motivo').value, obs: $('#m-obs').value.trim(), data: Date.now() });
  if (dados.movs.length > 1000) dados.movs = dados.movs.slice(-1000);
  salvar(); desenhar();
  const s = situacao(p);
  toast(s === 'zerado' ? `⛔ ${p.nome} zerou!` : s === 'baixo' && t === 'saida' ? `⚠️ ${p.nome} está no mínimo` : `${t === 'entrada' ? 'Entrada' : 'Saída'} registrada`);
});

/* ---------- Exportar ---------- */
$('#exportar').addEventListener('click', () => {
  const q = (s) => `"${String(s ?? '').replace(/"/g, '""')}"`;
  const num = (n) => String(n ?? 0).replace('.', ',');
  const linhas = [['Produto', 'Código', 'Categoria', 'Unidade', 'Estoque', 'Mínimo', 'Situação', 'Custo', 'Preço', 'Valor em estoque', 'Fornecedor'].map(q).join(';'),
    ...dados.prods.map((p) => [p.nome, p.cod, p.cat, p.un, num(p.qtd), num(p.min), { ok: 'OK', baixo: 'Baixo', zerado: 'Zerado' }[situacao(p)], num(p.custo), num(p.preco), num((Math.max(0, p.qtd) * (p.custo || 0)).toFixed(2)), p.forn].map(q).join(';'))];
  const a = document.createElement('a');
  a.href = URL.createObjectURL(new Blob(['﻿' + linhas.join('\r\n')], { type: 'text/csv;charset=utf-8' }));
  a.download = `estoque-${new Date().toISOString().slice(0, 10)}.csv`; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 1000);
  toast('Planilha do estoque baixada');
});

let timerToast;
function toast(msg) { const t = $('#toast'); (document.querySelector('dialog[open]') || document.body).append(t); t.textContent = msg; t.hidden = false; clearTimeout(timerToast); timerToast = setTimeout(() => { t.hidden = true; }, 2600); }

desenhar();
