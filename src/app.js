// Alisson Drive - versao web (abre no Safari do iPhone)
// Criado por Alisson Lima Machado
(() => {
  const { TelegramClient, Api, StringSession, CustomFile, Buffer } = window.GramJS;
  const SALVAS = 'Mensagens Salvas';
  const $ = (id) => document.getElementById(id);
  const CFG_KEY = 'alissondrive_cfg';

  let cfg = {};
  try { cfg = JSON.parse(localStorage.getItem(CFG_KEY) || '{}'); } catch (e) { cfg = {}; }
  const salvarCfg = () => { try { localStorage.setItem(CFG_KEY, JSON.stringify(cfg)); } catch (e) {} };

  let cliente = null, telefone = '', hashCodigo = '', precisaSenha = false;
  let locais = {};            // nome da pasta -> entidade (ou 'me')
  let todos = [];             // itens de arquivo
  let mensagens = new Map();  // chave -> mensagem
  let caminho = [];           // pasta aberta
  let aba = 'todos';
  let ocupado = false, geracao = 0;
  const thumbs = new Map();   // chave -> url da miniatura
  let filaThumbs = [], baixandoThumbs = 0;

  // ---------- telas e avisos ----------
  function tela(id) {
    document.querySelectorAll('.tela').forEach((t) => t.classList.toggle('ativa', t.id === 't-' + id));
  }
  let avisoPadrao = '';
  function aviso(txt) { document.querySelectorAll('[data-aviso]').forEach((a) => { a.textContent = txt; }); }

  async function seguro(fn) {
    try { await fn(); }
    catch (e) {
      const m = (e && (e.errorMessage || e.message)) || String(e);
      if (/FLOOD_WAIT/.test(m)) aviso('O Telegram pediu para esperar um pouco. Tente depois.');
      else if (/PHONE_CODE_INVALID/.test(m)) aviso('Código errado. Confira e tente de novo.');
      else if (/PHONE_CODE_EXPIRED/.test(m)) { aviso('O código venceu. Toque em Enviar código de novo.'); $('codigo').disabled = true; $('b-entrar').disabled = true; }
      else if (/PASSWORD_HASH_INVALID/.test(m)) aviso('Senha de duas etapas errada.');
      else if (/PHONE_NUMBER_INVALID/.test(m)) aviso('Número inválido. Coloque o DDD. Ex.: 86 99999-9999');
      else if (/API_ID_INVALID/.test(m)) { aviso('A chave (api_id / api_hash) está errada. Digite de novo.'); cfg = {}; salvarCfg(); tela('chave'); }
      else aviso('Erro: ' + m);
      console.error(e);
    }
  }

  // ---------- conexao ----------
  async function conectar() {
    tela('inicio');
    aviso('Conectando ao Telegram...');
    if (cliente) { try { await cliente.disconnect(); } catch (e) {} }
    cliente = new TelegramClient(new StringSession(cfg.sessao || ''), parseInt(cfg.api_id, 10), cfg.api_hash, {
      connectionRetries: 5, useWSS: true, deviceModel: 'Alisson Drive (Web)', systemVersion: navigator.platform || 'Web', appVersion: '1.0',
    });
    cliente.setLogLevel && cliente.setLogLevel('error');
    await cliente.connect();
    if (await cliente.checkAuthorization()) {
      await posLogin();
    } else {
      $('codigo').disabled = true; $('b-entrar').disabled = true; $('senha').classList.add('oculto');
      precisaSenha = false;
      aviso('Digite o número do seu Telegram e toque em Enviar código.');
      tela('login');
    }
  }

  $('b-chave').onclick = () => seguro(async () => {
    const id = $('api_id').value.trim(), hash = $('api_hash').value.trim();
    if (!/^\d+$/.test(id) || hash.length !== 32) {
      aviso('Confira: o api_id tem só números e o api_hash tem 32 letras/números.');
      return;
    }
    cfg = { api_id: id, api_hash: hash, sessao: '' };
    salvarCfg();
    await conectar();
  });

  $('b-codigo').onclick = () => seguro(async () => {
    const bruto = $('telefone').value.trim();
    let dig = bruto.replace(/\D/g, '');
    if (!bruto.startsWith('+') && (dig.length === 10 || dig.length === 11)) dig = '55' + dig;
    if (dig.length < 10) { aviso('Número incompleto. Coloque o DDD. Ex.: 86 99999-9999'); return; }
    telefone = '+' + dig;
    aviso('Pedindo o código...');
    const r = await cliente.sendCode({ apiId: parseInt(cfg.api_id, 10), apiHash: cfg.api_hash }, telefone);
    hashCodigo = r.phoneCodeHash;
    $('codigo').disabled = false; $('b-entrar').disabled = false;
    precisaSenha = false; $('senha').classList.add('oculto');
    aviso('Código enviado! Ele chega como mensagem dentro do app do Telegram.');
    $('codigo').focus();
  });

  $('b-entrar').onclick = () => seguro(async () => {
    aviso('Entrando...');
    if (precisaSenha) {
      const senha = $('senha').value;
      if (!senha) { aviso('Digite a senha de duas etapas.'); return; }
      await cliente.signInWithPassword({ apiId: parseInt(cfg.api_id, 10), apiHash: cfg.api_hash },
        { password: async () => senha, onError: async (e) => { throw e; } });
    } else {
      try {
        await cliente.invoke(new Api.auth.SignIn({ phoneNumber: telefone, phoneCodeHash: hashCodigo, phoneCode: $('codigo').value.trim() }));
      } catch (e) {
        if ((e.errorMessage || '') === 'SESSION_PASSWORD_NEEDED') {
          precisaSenha = true; $('senha').classList.remove('oculto'); $('senha').focus();
          aviso('Sua conta tem senha de duas etapas. Digite a senha e toque em Entrar.');
          return;
        }
        throw e;
      }
    }
    await posLogin();
  });

  async function posLogin() {
    cfg.sessao = cliente.session.save();
    salvarCfg();
    tela('principal');
    aviso('Carregando...');
    await carregarLocais();
    await carregar();
  }

  $('b-sair').onclick = () => seguro(async () => {
    if (!confirm('Quer mesmo sair da sua conta do Telegram neste site?\nDepois vai precisar do código de novo.')) return;
    try { await cliente.invoke(new Api.auth.LogOut()); } catch (e) {}
    cfg.sessao = ''; salvarCfg();
    todos = []; mensagens.clear(); caminho = [];
    await conectar();
  });

  // ---------- pastas e arquivos ----------
  async function carregarLocais() {
    const novos = {};
    for await (const d of cliente.iterDialogs({ limit: 400 })) {
      const ent = d.entity;
      if (ent instanceof Api.Channel && ent.creator) {
        let nome = (d.title || d.name || 'Canal').trim().replace(/\//g, '-');
        const base = nome; let n = 2;
        while (novos[nome] || nome === SALVAS) nome = `${base} (${n++})`;
        novos[nome] = ent;
      }
    }
    locais = {};
    Object.keys(novos).sort((a, b) => a.localeCompare(b, 'pt', { sensitivity: 'base' })).forEach((k) => { locais[k] = novos[k]; });
    locais[SALVAS] = 'me';
  }

  function categoria(m) {
    const mime = (m.file && m.file.mimeType) || '';
    if (m.photo || mime.startsWith('image')) return 'fotos';
    if (mime.startsWith('video')) return 'videos';
    if (mime.startsWith('audio')) return 'audios';
    return 'docs';
  }
  const ICONES = { fotos: ['IMG', '#F28C33'], videos: ['VID', '#D94D66'], audios: ['AUD', '#8C59D9'], docs: ['DOC', '#338CE6'] };

  function tamanho(n) {
    n = Number(n || 0);
    const un = ['B', 'KB', 'MB', 'GB'];
    let i = 0;
    while (n >= 1024 && i < 3) { n /= 1024; i++; }
    return i === 0 ? `${n.toFixed(0)} B` : `${n.toFixed(1).replace('.', ',')} ${un[i]}`;
  }
  function quando(seg) {
    const d = new Date(seg * 1000), z = (x) => String(x).padStart(2, '0');
    return `${z(d.getDate())}/${z(d.getMonth() + 1)}/${d.getFullYear()} ${z(d.getHours())}:${z(d.getMinutes())}`;
  }

  function item(m, pasta) {
    const cat = categoria(m);
    const ext = (m.file && m.file.ext) || '';
    // o Alisson Drive do PC escreve o caminho do arquivo na legenda
    const legenda = (m.message || '').trim();
    let partes = [];
    if (legenda.startsWith('/') && !legenda.includes('\n') && legenda.length < 400) partes = legenda.split('/').filter(Boolean);
    const sub = partes.slice(0, -1);
    const padrao = { fotos: 'foto', videos: 'video', audios: 'audio' }[cat] || 'arquivo';
    const nome = (partes.length ? partes[partes.length - 1] : null) || (m.file && m.file.name) || `${padrao}_${m.id}${ext}`;
    let [icone, cor] = ICONES[cat];
    if (cat === 'docs') { const e = (nome.split('.').length > 1 ? nome.split('.').pop() : '').slice(0, 4).toUpperCase(); if (e) icone = e; }
    const temThumb = !!m.photo || !!(m.document && m.document.thumbs && m.document.thumbs.length);
    return { nome, icone, cor, chave: `${m.chatId}:${m.id}`, cat, data: m.date, pasta, sub,
      tam: tamanho(m.file && m.file.size), quando: quando(m.date), temThumb, mime: (m.file && m.file.mimeType) || '' };
  }

  async function carregar() {
    const minha = ++geracao;
    aviso('Carregando arquivos...');
    const novos = []; const msgs = new Map();
    for (const [pasta, alvo] of Object.entries(locais)) {
      for await (const m of cliente.iterMessages(alvo, { limit: 3000 })) {
        if (minha !== geracao) return;
        if (!m.media || m.media instanceof Api.MessageMediaWebPage || !m.file || m.sticker) continue;
        const it = item(m, pasta);
        novos.push(it); msgs.set(it.chave, m);
        if (novos.length % 100 === 0) aviso(`Carregando arquivos... ${novos.length} (${pasta})`);
      }
    }
    novos.sort((a, b) => b.data - a.data);
    todos = novos; mensagens = msgs;
    if (caminho.length && !(caminho[0] in locais)) caminho = [];
    filtrar();
  }

  const igual = (a, b) => a.length === b.length && a.every((x, i) => x === b[i]);

  function filtrar() {
    const busca = $('busca').value.trim().toLowerCase();
    $('trilha').textContent = ['Início', ...caminho].join('  >  ');
    $('b-voltar').disabled = !caminho.length;
    const dentro = (i) => {
      const c = [i.pasta, ...i.sub];
      return caminho.length ? igual(c.slice(0, caminho.length), caminho) : i.pasta !== SALVAS;
    };
    const linhas = [];
    if (busca || aba !== 'todos') {
      for (const i of todos) {
        if (!dentro(i) || (aba !== 'todos' && i.cat !== aba)) continue;
        const onde = [i.pasta, ...i.sub].join('/');
        if (busca && !(i.nome + ' ' + onde).toLowerCase().includes(busca)) continue;
        linhas.push({ tipo: 'arq', i, info: `${onde}   |   ${i.tam}   |   ${i.quando}` });
      }
      avisoPadrao = linhas.length ? `${linhas.length} arquivo(s). Toque para abrir.` : 'Nenhum arquivo encontrado.';
    } else {
      const pastas = new Map(); const arqs = [];
      if (!caminho.length) {
        Object.keys(locais).forEach((n) => pastas.set(n, 0));
        todos.forEach((i) => pastas.set(i.pasta, (pastas.get(i.pasta) || 0) + 1));
      } else {
        for (const i of todos) {
          const c = [i.pasta, ...i.sub];
          if (!igual(c.slice(0, caminho.length), caminho)) continue;
          if (c.length === caminho.length) arqs.push(i);
          else { const n = c[caminho.length]; pastas.set(n, (pastas.get(n) || 0) + 1); }
        }
      }
      let nomes = [...pastas.keys()].sort((a, b) => a.localeCompare(b, 'pt', { sensitivity: 'base' }));
      if (!caminho.length && nomes.includes(SALVAS)) { nomes = nomes.filter((n) => n !== SALVAS); nomes.push(SALVAS); }
      nomes.forEach((n) => linhas.push({ tipo: 'pasta', nome: n, info: `${pastas.get(n)} arquivo(s)` }));
      arqs.forEach((i) => linhas.push({ tipo: 'arq', i, info: `${i.tam}   |   ${i.quando}` }));
      const p = [];
      if (nomes.length) p.push(`${nomes.length} pasta(s)`);
      if (arqs.length) p.push(`${arqs.length} arquivo(s)`);
      avisoPadrao = p.length ? p.join(', ') + '. Toque para abrir.' : 'Pasta vazia.';
    }
    desenhar(linhas);
    if (!ocupado) aviso(avisoPadrao);
  }

  // ---------- desenhar a lista ----------
  const observador = new IntersectionObserver((ents) => {
    ents.forEach((e) => { if (e.isIntersecting) { observador.unobserve(e.target); pedirThumb(e.target); } });
  }, { rootMargin: '200px' });

  function desenhar(linhas) {
    const lista = $('lista');
    lista.innerHTML = '';
    const frag = document.createDocumentFragment();
    for (const l of linhas) {
      const div = document.createElement('div');
      div.className = 'item';
      const ico = document.createElement('div'); ico.className = 'ico';
      const txt = document.createElement('div'); txt.className = 'txt';
      const nome = document.createElement('div'); nome.className = 'nome';
      const info = document.createElement('div'); info.className = 'info';
      info.textContent = l.info;
      if (l.tipo === 'pasta') {
        ico.textContent = 'PASTA'; ico.style.background = '#FAB826'; ico.style.fontSize = '10px';
        nome.textContent = l.nome;
        div.onclick = () => { caminho = [...caminho, l.nome]; $('busca').value = ''; filtrar(); window.scrollTo(0, 0); };
      } else {
        const i = l.i;
        nome.textContent = i.nome;
        const t = thumbs.get(i.chave);
        if (t) { ico.style.backgroundImage = `url(${t})`; }
        else { ico.textContent = i.icone; ico.style.background = i.cor; }
        if (!t && i.temThumb) { div.dataset.chave = i.chave; observador.observe(div); }
        div.onclick = () => abrirArquivo(i);
      }
      txt.append(nome, info); div.append(ico, txt); frag.append(div);
    }
    lista.append(frag);
  }

  // ---------- miniaturas ----------
  function escolherThumb(m) {
    const t = (m.photo ? m.photo.sizes : (m.document && m.document.thumbs)) || [];
    const boas = t.filter((s) => s instanceof Api.PhotoSize || s instanceof Api.PhotoCachedSize || s instanceof Api.PhotoSizeProgressive)
      .sort((a, b) => (a.w || 0) - (b.w || 0));
    if (!boas.length) return null;
    return boas.find((s) => (s.w || 0) >= 90) || boas[boas.length - 1];
  }
  function pedirThumb(div) { filaThumbs.push(div); proxThumb(); }
  async function proxThumb() {
    while (baixandoThumbs < 3 && filaThumbs.length) {
      const div = filaThumbs.shift();
      const chave = div.dataset.chave, m = mensagens.get(chave);
      if (!m || thumbs.has(chave)) continue;
      const tam = escolherThumb(m);
      if (!tam) continue;
      baixandoThumbs++;
      cliente.downloadMedia(m, { thumb: tam }).then((buf) => {
        if (buf && buf.length) {
          const url = URL.createObjectURL(new Blob([buf], { type: 'image/jpeg' }));
          thumbs.set(chave, url);
          if (div.isConnected && div.dataset.chave === chave) {
            const ico = div.querySelector('.ico');
            ico.textContent = ''; ico.style.background = ''; ico.style.backgroundImage = `url(${url})`;
          }
        }
      }).catch(() => {}).finally(() => { baixandoThumbs--; proxThumb(); });
    }
  }

  // ---------- abrir / baixar ----------
  const baixados = new Map(); // chave -> url do arquivo (enquanto a página estiver aberta)
  async function abrirArquivo(i) {
    if (baixados.has(i.chave)) { mostrar(i, baixados.get(i.chave)); return; }
    if (ocupado) { aviso('Espere terminar o que está em andamento.'); return; }
    const m = mensagens.get(i.chave); if (!m) return;
    ocupado = true;
    await seguro(async () => {
      aviso(`Baixando "${i.nome}"... 0%`);
      const buf = await cliente.downloadMedia(m, {
        progressCallback: (a, t) => { const pct = t ? Math.floor(Number(a) * 100 / Number(t)) : 0; aviso(`Baixando "${i.nome}"... ${pct}%`); },
      });
      const tipo = i.mime || (m.photo ? 'image/jpeg' : 'application/octet-stream');
      const url = URL.createObjectURL(new Blob([buf], { type: tipo }));
      baixados.set(i.chave, url);
      aviso(avisoPadrao);
      mostrar(i, url);
    });
    ocupado = false;
  }

  function mostrar(i, url) {
    const fundo = document.createElement('div'); fundo.className = 'fundo-modal';
    const modal = document.createElement('div'); modal.className = 'modal';
    const h = document.createElement('h3'); h.textContent = i.nome;
    modal.append(h);
    if (i.cat === 'fotos') { const img = document.createElement('img'); img.src = url; modal.append(img); }
    else if (i.cat === 'videos') { const v = document.createElement('video'); v.src = url; v.controls = true; v.playsInline = true; modal.append(v); }
    else if (i.cat === 'audios') { const a = document.createElement('audio'); a.src = url; a.controls = true; modal.append(a); }
    const abrir = document.createElement('a'); abrir.className = 'btn'; abrir.href = url; abrir.target = '_blank'; abrir.rel = 'noopener';
    abrir.textContent = 'Abrir';
    const salvar = document.createElement('a'); salvar.className = 'btn cinza'; salvar.href = url; salvar.download = i.nome;
    salvar.textContent = 'Salvar no aparelho';
    const fechar = document.createElement('button'); fechar.className = 'btn cinza'; fechar.textContent = 'Fechar';
    fechar.onclick = () => fundo.remove();
    fundo.onclick = (e) => { if (e.target === fundo) fundo.remove(); };
    modal.append(abrir, salvar, fechar); fundo.append(modal); document.body.append(fundo);
  }

  // ---------- enviar ----------
  $('b-enviar').onclick = () => { if (ocupado) { aviso('Espere terminar o que está em andamento.'); return; } $('arquivo').click(); };
  $('arquivo').onchange = () => seguro(async () => {
    const arquivos = [...$('arquivo').files];
    $('arquivo').value = '';
    if (!arquivos.length) return;
    let pasta, sub;
    if (caminho.length && caminho[0] in locais) { pasta = caminho[0]; sub = caminho.slice(1); }
    else { pasta = Object.keys(locais).find((n) => n.toLowerCase().startsWith('alisson drive')) || SALVAS; sub = []; }
    const alvo = locais[pasta] || 'me';
    ocupado = true;
    try {
      for (let k = 0; k < arquivos.length; k++) {
        const f = arquivos[k];
        const buf = Buffer.from(await f.arrayBuffer());
        const legenda = alvo === 'me' ? '' : '/' + [...sub, f.name].join('/');
        await cliente.sendFile(alvo, {
          file: new CustomFile(f.name, f.size, '', buf), caption: legenda, forceDocument: true, workers: 4,
          progressCallback: (p) => aviso(`Enviando ${k + 1} de ${arquivos.length} para "${pasta}": ${Math.floor((p || 0) * 100)}%`),
        });
      }
    } finally { ocupado = false; }
    aviso('Enviado! Ele já aparece também no Alisson Drive do PC.');
    await carregar();
  });

  // ---------- botões ----------
  $('b-voltar').onclick = () => { if (caminho.length) { caminho = caminho.slice(0, -1); $('busca').value = ''; filtrar(); } };
  $('b-atualizar').onclick = () => seguro(carregar);
  $('busca').oninput = () => filtrar();
  document.querySelectorAll('#abas button').forEach((b) => {
    b.onclick = () => {
      aba = b.dataset.aba;
      document.querySelectorAll('#abas button').forEach((x) => x.classList.toggle('on', x === b));
      filtrar();
    };
  });

  // ---------- começo ----------
  if (!cfg.api_id || !cfg.api_hash) { aviso(''); tela('chave'); }
  else seguro(conectar);
})();
