// Alisson Drive - versao web (abre no Safari do iPhone)
// Visual no estilo do Google Drive
// Criado por Alisson Lima Machado
(() => {
  const { TelegramClient, Api, StringSession, CustomFile, Buffer } = window.GramJS;
  const SALVAS = 'Mensagens Salvas';
  const $ = (id) => document.getElementById(id);
  const CFG_KEY = 'alissondrive_cfg';

  let cfg = {};
  try { cfg = JSON.parse(localStorage.getItem(CFG_KEY) || '{}'); } catch (e) { cfg = {}; }
  const salvarCfg = () => { try { localStorage.setItem(CFG_KEY, JSON.stringify(cfg)); } catch (e) {} };
  cfg.estrelas = cfg.estrelas || [];
  cfg.recentes = cfg.recentes || [];
  cfg.modo = cfg.modo || 'lista';
  cfg.ordem = cfg.ordem || 'nome';
  cfg.desc = !!cfg.desc;

  let cliente = null, telefone = '', hashCodigo = '', precisaSenha = false;
  let locais = {};            // nome da pasta -> entidade (ou 'me')
  let todos = [];             // itens de arquivo
  let mensagens = new Map();  // chave -> mensagem
  let caminho = [];           // pasta aberta (vista Arquivos)
  let vista = 'inicio';       // inicio | estrela | fotos | arquivos
  let tipo = 'todos';         // filtro por tipo (chips)
  let ocupado = false, geracao = 0, carregando = false;
  let eu = { nome: '', fone: '' };
  const thumbs = new Map();   // chave -> url da miniatura
  let filaThumbs = [], baixandoThumbs = 0;

  // ---------- ícones (desenhos de 24x24) ----------
  const P = {
    menu: 'M3 18h18v-2H3v2zm0-5h18v-2H3v2zm0-7v2h18V6H3z',
    busca: 'M15.5 14h-.79l-.28-.27A6.47 6.47 0 0 0 16 9.5 6.5 6.5 0 1 0 9.5 16c1.61 0 3.09-.59 4.23-1.57l.27.28v.79l5 4.99L20.49 19l-4.99-5zm-6 0C7.01 14 5 11.99 5 9.5S7.01 5 9.5 5 14 7.01 14 9.5 11.99 14 9.5 14z',
    casa: 'M10 20v-6h4v6h5v-8h3L12 3 2 12h3v8z',
    estrela: 'M12 17.27L18.18 21l-1.64-7.03L22 9.24l-7.19-.61L12 2 9.19 8.63 2 9.24l5.46 4.73L5.82 21z',
    estrelaV: 'M22 9.24l-7.19-.62L12 2 9.19 8.63 2 9.24l5.46 4.73L5.82 21 12 17.27 18.18 21l-1.63-7.03L22 9.24zM12 15.4l-3.76 2.27 1-4.28-3.32-2.88 4.38-.38L12 6.1l1.71 4.04 4.38.38-3.32 2.88 1 4.28L12 15.4z',
    pasta: 'M10 4H4c-1.1 0-1.99.9-1.99 2L2 18c0 1.1.9 2 2 2h16c1.1 0 2-.9 2-2V8c0-1.1-.9-2-2-2h-8l-2-2z',
    foto: 'M21 19V5c0-1.1-.9-2-2-2H5c-1.1 0-2 .9-2 2v14c0 1.1.9 2 2 2h14c1.1 0 2-.9 2-2zM8.5 13.5l2.5 3.01L14.5 12l4.5 6H5l3.5-4.5z',
    mais3: 'M12 8c1.1 0 2-.9 2-2s-.9-2-2-2-2 .9-2 2 .9 2 2 2zm0 2c-1.1 0-2 .9-2 2s.9 2 2 2 2-.9 2-2-.9-2-2-2zm0 6c-1.1 0-2 .9-2 2s.9 2 2 2 2-.9 2-2-.9-2-2-2z',
    voltar: 'M20 11H7.83l5.59-5.59L12 4l-8 8 8 8 1.41-1.41L7.83 13H20v-2z',
    lista: 'M3 14h4v-4H3v4zm0 5h4v-4H3v4zM3 9h4V5H3v4zm5 5h13v-4H8v4zm0 5h13v-4H8v4zM8 5v4h13V5H8z',
    grade: 'M3 3v8h8V3H3zm6 6H5V5h4v4zm-6 4v8h8v-8H3zm6 6H5v-4h4v4zm4-16v8h8V3h-8zm6 6h-4V5h4v4zm-6 4v8h8v-8h-8zm6 6h-4v-4h4v4z',
    mais: 'M19 13h-6v6h-2v-6H5v-2h6V5h2v6h6v2z',
    atualizar: 'M17.65 6.35A7.96 7.96 0 0 0 12 4c-4.42 0-7.99 3.58-7.99 8s3.57 8 7.99 8c3.73 0 6.84-2.55 7.73-6h-2.08A5.99 5.99 0 0 1 12 18c-3.31 0-6-2.69-6-6s2.69-6 6-6c1.66 0 3.14.69 4.22 1.78L13 11h7V4l-2.35 2.35z',
    enviar: 'M9 16h6v-6h4l-7-7-7 7h4zm-4 2h14v2H5z',
    baixar: 'M19 9h-4V3H9v6H5l7 7 7-7zM5 18v2h14v-2H5z',
    abrir: 'M19 19H5V5h7V3H5a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h14c1.1 0 2-.9 2-2v-7h-2v7zM14 3v2h3.59l-9.83 9.83 1.41 1.41L19 6.41V10h2V3h-7z',
    info: 'M12 2C6.48 2 2 6.48 2 12s4.48 10 10 10 10-4.48 10-10S17.52 2 12 2zm1 15h-2v-6h2v6zm0-8h-2V7h2v2z',
    sair: 'M17 7l-1.41 1.41L18.17 11H8v2h10.17l-2.58 2.58L17 17l5-5zM4 5h8V3H4c-1.1 0-2 .9-2 2v14c0 1.1.9 2 2 2h8v-2H4V5z',
    nuvem: 'M19.35 10.04A7.49 7.49 0 0 0 12 4C9.11 4 6.6 5.64 5.35 8.04A5.99 5.99 0 0 0 0 14c0 3.31 2.69 6 6 6h13c2.76 0 5-2.24 5-5 0-2.64-2.05-4.78-4.65-4.96z',
    camera: 'M12 15.2a3.2 3.2 0 1 0 0-6.4 3.2 3.2 0 0 0 0 6.4zM9 2 7.17 4H4c-1.1 0-2 .9-2 2v12c0 1.1.9 2 2 2h16c1.1 0 2-.9 2-2V6c0-1.1-.9-2-2-2h-3.17L15 2H9zm3 15c-2.76 0-5-2.24-5-5s2.24-5 5-5 5 2.24 5 5-2.24 5-5 5z',
    fechar: 'M19 6.41 17.59 5 12 10.59 6.41 5 5 6.41 10.59 12 5 17.59 6.41 19 12 13.41 17.59 19 19 17.59 13.41 12z',
    seta: 'M4 12l1.41 1.41L11 7.83V20h2V7.83l5.58 5.59L20 12l-8-8-8 8z',
    relogio: 'M11.99 2C6.47 2 2 6.48 2 12s4.47 10 9.99 10C17.52 22 22 17.52 22 12S17.52 2 11.99 2zM12 20c-4.42 0-8-3.58-8-8s3.58-8 8-8 8 3.58 8 8-3.58 8-8 8zm.5-13H11v6l5.25 3.15.75-1.23-4.5-2.67z',
    local: 'M20 6h-8l-2-2H4c-1.1 0-1.99.9-1.99 2L2 18c0 1.1.9 2 2 2h16c1.1 0 2-.9 2-2V8c0-1.1-.9-2-2-2zm-6 10H6v-2h8v2zm4-4H6v-2h12v2z',
    ordenar: 'M3 18h6v-2H3v2zM3 6v2h18V6H3zm0 7h12v-2H3v2z',
  };
  const svg = (nome, cor) => `<svg viewBox="0 0 24 24"${cor ? ` style="color:${cor}"` : ''}><path d="${P[nome]}"/></svg>`;

  // ícone colorido de cada tipo de arquivo (igual ao Drive)
  const TIPOS = {
    pdf: ['#EA4335', 'PDF'], doc: ['#4285F4', ''], planilha: ['#0F9D58', ''], slide: ['#F4B400', ''],
    foto: ['#EA4335', ''], video: ['#EA4335', ''], audio: ['#A142F4', ''], zip: ['#5F6368', 'ZIP'],
    apk: ['#34A853', 'APK'], texto: ['#4285F4', ''], outro: ['#5F6368', ''],
  };
  function tipoDe(i) {
    const e = i.ext;
    if (i.cat === 'fotos') return 'foto';
    if (i.cat === 'videos') return 'video';
    if (i.cat === 'audios') return 'audio';
    if (e === 'pdf') return 'pdf';
    if (['doc', 'docx', 'odt', 'rtf'].includes(e)) return 'doc';
    if (['xls', 'xlsx', 'ods', 'csv'].includes(e)) return 'planilha';
    if (['ppt', 'pptx', 'odp'].includes(e)) return 'slide';
    if (['zip', 'rar', '7z', 'tar', 'gz'].includes(e)) return 'zip';
    if (e === 'apk') return 'apk';
    if (['txt', 'md', 'json', 'xml', 'html'].includes(e)) return 'texto';
    return 'outro';
  }
  const DESENHO = {
    doc: '<path fill="#fff" d="M7 7h10v1.6H7zm0 3.2h10v1.6H7zm0 3.2h10V15H7zm0 3.2h6.5v1.6H7z"/>',
    texto: '<path fill="#fff" d="M7 7h10v1.6H7zm0 3.2h10v1.6H7zm0 3.2h10V15H7z"/>',
    planilha: '<path fill="#fff" d="M6.5 7h11v10h-11zm1.5 1.5v2h3v-2zm4.5 0v2h3.5v-2zM8 12v1.5h3V12zm4.5 0v1.5h3.5V12zm-4.5 3v.5h3V15zm4.5 0v.5h3.5V15z"/>',
    slide: '<path fill="#fff" d="M6 8h12v8H6zm1.6 1.6v4.8h8.8V9.6z"/>',
    foto: '<path fill="#fff" d="M6 17l3.2-4.2 2.3 2.8 3.2-4.1L18.5 17z"/><circle fill="#fff" cx="9" cy="8.6" r="1.6"/>',
    video: '<path fill="#fff" d="M9.5 7.5v9l7-4.5z"/>',
    audio: '<path fill="#fff" d="M13 6v7.6a2.6 2.6 0 1 0 1.6 2.4V9H17V6z"/>',
    outro: '<path fill="#fff" d="M8 6h5.5L17 9.5V18H8zm5 1v3h3z"/>',
  };
  function iconeTipo(t, tam) {
    const [cor, letras] = TIPOS[t];
    const dentro = letras
      ? `<text x="12" y="15.2" text-anchor="middle" font-size="${letras.length > 2 ? 7.2 : 9}" font-weight="700" font-family="Arial,sans-serif" fill="#fff">${letras}</text>`
      : DESENHO[t];
    return `<svg viewBox="0 0 24 24" style="width:${tam}px;height:${tam}px"><rect x="1.5" y="1.5" width="21" height="21" rx="4" fill="${cor}"/>${dentro}</svg>`;
  }
  const iconePasta = (tam) => `<svg viewBox="0 0 24 24" style="width:${tam}px;height:${tam}px;color:#5F6368"><path d="${P.pasta}"/></svg>`;

  // ---------- telas e avisos ----------
  function tela(id) { document.querySelectorAll('.tela').forEach((t) => t.classList.toggle('ativa', t.id === 't-' + id)); }
  function aviso(txt) { document.querySelectorAll('[data-aviso]').forEach((a) => { a.textContent = txt; }); }

  let caixaAviso = null, timerAviso = null;
  function balao(txt, pct, fixo) {
    if (!caixaAviso) {
      caixaAviso = document.createElement('div'); caixaAviso.className = 'aviso-baixo';
      caixaAviso.innerHTML = '<div class="t"></div><div class="prog"><i></i></div>';
      document.body.append(caixaAviso);
    }
    caixaAviso.querySelector('.t').textContent = txt;
    const prog = caixaAviso.querySelector('.prog');
    prog.classList.toggle('oculto', pct == null);
    if (pct != null) prog.querySelector('i').style.width = pct + '%';
    caixaAviso.classList.remove('oculto');
    clearTimeout(timerAviso);
    if (!fixo) timerAviso = setTimeout(() => caixaAviso.classList.add('oculto'), 3500);
  }
  function mensagemErro(e) {
    const m = (e && (e.errorMessage || e.message)) || String(e);
    if (/FLOOD_WAIT/.test(m)) return 'O Telegram pediu para esperar um pouco. Tente depois.';
    if (/PHONE_CODE_INVALID/.test(m)) return 'Código errado. Confira e tente de novo.';
    if (/PHONE_CODE_EXPIRED/.test(m)) { $('codigo').disabled = true; $('b-entrar').disabled = true; return 'O código venceu. Toque em Enviar código de novo.'; }
    if (/PASSWORD_HASH_INVALID/.test(m)) return 'Senha de duas etapas errada.';
    if (/PHONE_NUMBER_INVALID/.test(m)) return 'Número inválido. Coloque o DDD. Ex.: 86 99999-9999';
    if (/API_ID_INVALID/.test(m)) { cfg.api_id = ''; cfg.api_hash = ''; salvarCfg(); tela('chave'); return 'A chave (api_id / api_hash) está errada. Digite de novo.'; }
    return 'Erro: ' + m;
  }
  async function seguro(fn) {
    try { await fn(); }
    catch (e) {
      const txt = mensagemErro(e);
      aviso(txt);
      if ($('t-principal').classList.contains('ativa')) balao(txt);
      console.error(e);
    }
  }

  // ---------- conexao e login ----------
  async function conectar() {
    tela('inicio');
    aviso('Conectando ao Telegram...');
    if (cliente) { try { await cliente.disconnect(); } catch (e) {} }
    cliente = new TelegramClient(new StringSession(cfg.sessao || ''), parseInt(cfg.api_id, 10), cfg.api_hash, {
      connectionRetries: 5, useWSS: true, deviceModel: 'Alisson Drive (Web)', systemVersion: navigator.platform || 'Web', appVersion: '2.0',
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
    if (!/^\d+$/.test(id) || hash.length !== 32) { aviso('Confira: o api_id tem só números e o api_hash tem 32 letras/números.'); return; }
    cfg.api_id = id; cfg.api_hash = hash; cfg.sessao = '';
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
    desenharTudo();
    try {
      const me = await cliente.getMe();
      eu = { nome: [me.firstName, me.lastName].filter(Boolean).join(' ') || 'Você', fone: me.phone ? '+' + me.phone : '' };
      $('b-conta').textContent = (eu.nome[0] || 'A').toUpperCase();
    } catch (e) {}
    await carregarLocais();
    await carregar();
  }

  async function sair() {
    if (!confirm('Quer mesmo sair da sua conta do Telegram neste aparelho?\nDepois vai precisar do código de novo.')) return;
    await seguro(async () => {
      try { await cliente.invoke(new Api.auth.LogOut()); } catch (e) {}
      cfg.sessao = ''; salvarCfg();
      todos = []; mensagens.clear(); caminho = [];
      await conectar();
    });
  }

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

  function tamanho(n) {
    n = Number(n || 0);
    const un = ['B', 'KB', 'MB', 'GB', 'TB'];
    let i = 0;
    while (n >= 1024 && i < 4) { n /= 1024; i++; }
    return i === 0 ? `${n.toFixed(0)} B` : `${n.toFixed(1).replace('.', ',')} ${un[i]}`;
  }
  const MESES = ['jan.', 'fev.', 'mar.', 'abr.', 'mai.', 'jun.', 'jul.', 'ago.', 'set.', 'out.', 'nov.', 'dez.'];
  const MESES_L = ['Janeiro', 'Fevereiro', 'Março', 'Abril', 'Maio', 'Junho', 'Julho', 'Agosto', 'Setembro', 'Outubro', 'Novembro', 'Dezembro'];
  function dataCurta(seg) {
    const d = new Date(seg * 1000), hoje = new Date();
    if (d.toDateString() === hoje.toDateString()) return 'hoje, ' + String(d.getHours()).padStart(2, '0') + ':' + String(d.getMinutes()).padStart(2, '0');
    return `${d.getDate()} de ${MESES[d.getMonth()]}` + (d.getFullYear() !== hoje.getFullYear() ? ` de ${d.getFullYear()}` : '');
  }
  function dataLonga(seg) {
    const d = new Date(seg * 1000), z = (x) => String(x).padStart(2, '0');
    return `${z(d.getDate())}/${z(d.getMonth() + 1)}/${d.getFullYear()} às ${z(d.getHours())}:${z(d.getMinutes())}`;
  }

  function item(m, pasta) {
    const cat = categoria(m);
    const extTg = ((m.file && m.file.ext) || '').replace('.', '');
    // o Alisson Drive do PC escreve o caminho do arquivo na legenda
    const legenda = (m.message || '').trim();
    let partes = [];
    if (legenda.startsWith('/') && !legenda.includes('\n') && legenda.length < 400) partes = legenda.split('/').filter(Boolean);
    const sub = partes.slice(0, -1);
    const padrao = { fotos: 'foto', videos: 'video', audios: 'audio' }[cat] || 'arquivo';
    const nome = (partes.length ? partes[partes.length - 1] : null) || (m.file && m.file.name) || `${padrao}_${m.id}${extTg ? '.' + extTg : ''}`;
    const ext = (nome.includes('.') ? nome.split('.').pop() : extTg).toLowerCase();
    const temThumb = !!m.photo || !!(m.document && m.document.thumbs && m.document.thumbs.length);
    const i = { nome, ext, chave: `${m.chatId}:${m.id}`, cat, data: m.date, pasta, sub,
      bytes: Number((m.file && m.file.size) || 0), temThumb, mime: (m.file && m.file.mimeType) || '' };
    i.tipo = tipoDe(i);
    return i;
  }

  async function carregar() {
    const minha = ++geracao;
    carregando = true; $('carga').classList.add('on');
    const novos = []; const msgs = new Map();
    try {
      for (const [pasta, alvo] of Object.entries(locais)) {
        for await (const m of cliente.iterMessages(alvo, { limit: 3000 })) {
          if (minha !== geracao) return;
          if (!m.media || m.media instanceof Api.MessageMediaWebPage || !m.file || m.sticker) continue;
          const it = item(m, pasta);
          novos.push(it); msgs.set(it.chave, m);
          if (novos.length % 150 === 0) balao(`Carregando arquivos... ${novos.length}`, null, true);
        }
      }
    } finally {
      if (minha === geracao) { carregando = false; $('carga').classList.remove('on'); }
    }
    novos.sort((a, b) => b.data - a.data);
    todos = novos; mensagens = msgs;
    if (caminho.length && !(caminho[0] in locais)) caminho = [];
    if (caixaAviso) caixaAviso.classList.add('oculto');
    desenharTudo();
  }

  const igual = (a, b) => a.length === b.length && a.every((x, i) => x === b[i]);
  const ondeTxt = (i) => [i.pasta, ...i.sub].join(' › ');
  const temEstrela = (chave) => cfg.estrelas.includes(chave);
  const porChave = (chave) => todos.find((i) => i.chave === chave);

  // filtros de tipo (chips)
  const CHIPS = [['todos', 'Todos'], ['pastas', 'Pastas'], ['fotos', 'Fotos'], ['videos', 'Vídeos'], ['pdf', 'PDFs'],
    ['docs', 'Documentos'], ['planilha', 'Planilhas'], ['audios', 'Áudios']];
  function passaTipo(i) {
    if (tipo === 'todos') return true;
    if (tipo === 'pastas') return false;
    if (tipo === 'pdf') return i.tipo === 'pdf';
    if (tipo === 'planilha') return i.tipo === 'planilha';
    if (tipo === 'docs') return i.cat === 'docs' && i.tipo !== 'pdf' && i.tipo !== 'planilha';
    return i.cat === tipo;
  }

  function ordenar(lista) {
    const f = cfg.ordem === 'data' ? (a, b) => a.data - b.data
      : cfg.ordem === 'tamanho' ? (a, b) => a.bytes - b.bytes
        : (a, b) => a.nome.localeCompare(b.nome, 'pt', { numeric: true, sensitivity: 'base' });
    const r = [...lista].sort(f);
    // por data e tamanho o padrão é do maior para o menor
    const inverter = cfg.ordem === 'nome' ? cfg.desc : !cfg.desc;
    return inverter ? r.reverse() : r;
  }

  // ---------- desenho da tela ----------
  const el = (tag, cls, html) => { const e = document.createElement(tag); if (cls) e.className = cls; if (html != null) e.innerHTML = html; return e; };
  const esc = (t) => String(t).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));

  function desenharTudo() {
    desenharNav();
    desenharLateral();
    desenharChips();
    desenharConteudo();
  }

  function desenharNav() {
    const nav = $('nav'); nav.innerHTML = '';
    [['inicio', 'Início', 'casa'], ['estrela', 'Com estrela', 'estrela'], ['fotos', 'Fotos', 'foto'], ['arquivos', 'Arquivos', 'pasta']].forEach(([id, txt, ic]) => {
      const b = el('button', vista === id ? 'on' : '', `<i>${svg(id === 'estrela' && vista !== id ? 'estrelaV' : ic)}</i>${txt}`);
      b.onclick = () => irPara(id);
      nav.append(b);
    });
  }

  function irPara(id) {
    if (vista === id && id === 'arquivos' && caminho.length) caminho = [];
    vista = id;
    $('busca').value = ''; $('b-limpar').classList.add('oculto');
    if (id === 'fotos') tipo = 'todos';
    desenharTudo();
    window.scrollTo(0, 0);
  }

  function desenharChips() {
    const c = $('chips'); c.innerHTML = '';
    c.classList.toggle('oculto', vista === 'fotos');
    CHIPS.forEach(([id, txt]) => {
      if (id === 'pastas' && vista !== 'arquivos') return;
      const b = el('button', 'chip' + (tipo === id ? ' on' : ''));
      b.textContent = txt;
      b.onclick = () => { tipo = tipo === id ? 'todos' : id; desenharChips(); desenharConteudo(); };
      c.append(b);
    });
  }

  function cabecalho(titulo, opts = {}) {
    const s = el('div', 'secao');
    const h = el('h2');
    if (opts.voltar) {
      const v = el('button', 'icobtn', svg('voltar')); v.style.marginLeft = '-12px';
      v.onclick = opts.voltar; h.append(v);
    }
    h.append(el('span', '', esc(titulo)));
    s.append(h);
    if (opts.ordem) {
      const nomes = { nome: 'Nome', data: 'Modificado', tamanho: 'Tamanho' };
      const o = el('button', 'ordem' + ((cfg.ordem === 'nome' ? cfg.desc : !cfg.desc) ? ' desc' : ''), `${nomes[cfg.ordem]} ${svg('seta')}`);
      o.onclick = menuOrdem; s.append(o);
    }
    const m = el('button', 'icobtn', svg(cfg.modo === 'lista' ? 'grade' : 'lista'));
    m.setAttribute('aria-label', 'Mudar visualização');
    m.onclick = () => { cfg.modo = cfg.modo === 'lista' ? 'grade' : 'lista'; salvarCfg(); desenharConteudo(); };
    s.append(m);
    return s;
  }

  function vazio(icone, txt) { return el('div', 'vazio', svg(icone) + esc(txt)); }

  function desenharConteudo() {
    const c = $('conteudo'); c.innerHTML = '';
    const busca = $('busca').value.trim().toLowerCase();
    const semSalvas = (i) => i.pasta !== SALVAS;

    if (busca) {
      const r = todos.filter((i) => passaTipo(i) && (i.nome + ' ' + ondeTxt(i)).toLowerCase().includes(busca));
      c.append(cabecalho(`Resultados para "${$('busca').value.trim()}"`, { ordem: true }));
      if (!r.length) c.append(vazio('busca', 'Nenhum arquivo encontrado.'));
      else c.append(listaItens(ordenar(r).slice(0, 500).map((i) => ({ i, onde: true }))));
      return;
    }

    if (vista === 'inicio') {
      if (tipo === 'todos') {
        c.append(el('div', 'secao', '<h2><span>Pastas sugeridas</span></h2>'));
        const ps = el('div', 'pastas-sug');
        const cont = contarPastas([]);
        Object.keys(locais).filter((n) => n !== SALVAS).forEach((n) => {
          const b = el('button', 'cartao-pasta', `${iconePasta(24)}<div><b>${esc(n)}</b><small>${cont.get(n) || 0} arquivo(s)</small></div>`);
          b.onclick = () => { vista = 'arquivos'; caminho = [n]; tipo = 'todos'; desenharTudo(); window.scrollTo(0, 0); };
          ps.append(b);
        });
        if (!ps.children.length && !carregando) ps.append(el('div', 'info', 'Nenhuma pasta ainda.'));
        c.append(ps);
      }
      c.append(cabecalho('Arquivos sugeridos'));
      const vistos = new Set(); const lista = [];
      cfg.recentes.forEach((k) => { const i = porChave(k); if (i && passaTipo(i)) { vistos.add(k); lista.push({ i, motivo: 'Você abriu recentemente' }); } });
      todos.filter(semSalvas).forEach((i) => {
        if (lista.length >= 40 || vistos.has(i.chave) || !passaTipo(i)) return;
        lista.push({ i, motivo: 'Adicionado ' + dataCurta(i.data) });
      });
      if (!lista.length) c.append(vazio('nuvem', carregando ? 'Carregando seus arquivos...' : 'Nenhum arquivo por aqui ainda.'));
      else c.append(listaItens(lista));
      return;
    }

    if (vista === 'estrela') {
      c.append(cabecalho('Com estrela', { ordem: true }));
      const r = cfg.estrelas.map(porChave).filter((i) => i && passaTipo(i));
      if (!r.length) c.append(vazio('estrelaV', 'Nenhum arquivo com estrela.\nToque nos três pontinhos de um arquivo e escolha "Adicionar estrela".'));
      else c.append(listaItens(ordenar(r).map((i) => ({ i, onde: true }))));
      return;
    }

    if (vista === 'fotos') {
      const r = todos.filter((i) => i.cat === 'fotos' || i.cat === 'videos');
      if (!r.length) { c.append(vazio('foto', carregando ? 'Carregando suas fotos...' : 'Nenhuma foto ou vídeo ainda.')); return; }
      let mesAtual = '', grade = null;
      r.forEach((i) => {
        const d = new Date(i.data * 1000), mes = `${MESES_L[d.getMonth()]} de ${d.getFullYear()}`;
        if (mes !== mesAtual) { mesAtual = mes; c.append(el('div', 'mes', mes)); grade = el('div', 'mosaico'); c.append(grade); }
        const q = el('div', i.cat === 'videos' ? 'vid' : '');
        const t = thumbs.get(i.chave);
        if (t) q.style.backgroundImage = `url(${t})`;
        else { q.innerHTML = iconeTipo(i.tipo, 36); if (i.temThumb) { q.dataset.chave = i.chave; observador.observe(q); } }
        q.onclick = () => abrirArquivo(i);
        grade.append(q);
      });
      return;
    }

    // vista Arquivos (Meu Drive)
    const titulo = caminho.length ? caminho[caminho.length - 1] : 'Meu Drive';
    if (caminho.length) {
      const tr = el('div', 'trilha');
      ['Meu Drive', ...caminho].forEach((p, k) => {
        if (k) tr.append(el('span', '', '›'));
        const b = el('button'); b.textContent = p;
        b.onclick = () => { caminho = caminho.slice(0, k); desenharConteudo(); };
        tr.append(b);
      });
      c.append(tr);
    }
    c.append(cabecalho(titulo, { ordem: true, voltar: caminho.length ? () => { caminho = caminho.slice(0, -1); desenharConteudo(); } : null }));

    const dentro = (i) => { const cam = [i.pasta, ...i.sub]; return caminho.length ? igual(cam.slice(0, caminho.length), caminho) : semSalvas(i); };
    if (tipo !== 'todos' && tipo !== 'pastas') {
      const r = todos.filter((i) => dentro(i) && passaTipo(i));
      if (!r.length) c.append(vazio('busca', 'Nenhum arquivo deste tipo aqui.'));
      else c.append(listaItens(ordenar(r).map((i) => ({ i, onde: true }))));
      return;
    }
    const cont = contarPastas(caminho);
    let nomes = [...cont.keys()].sort((a, b) => a.localeCompare(b, 'pt', { numeric: true, sensitivity: 'base' }));
    if (cfg.ordem === 'nome' && cfg.desc) nomes.reverse();
    if (!caminho.length && nomes.includes(SALVAS)) { nomes = nomes.filter((n) => n !== SALVAS); nomes.push(SALVAS); }
    const arqs = tipo === 'pastas' ? [] : ordenar(todos.filter((i) => igual([i.pasta, ...i.sub], caminho)));
    if (!nomes.length && !arqs.length) { c.append(vazio('pasta', carregando ? 'Carregando...' : 'Esta pasta está vazia.\nToque em "Novo" para enviar um arquivo.')); return; }
    c.append(listaItens([...nomes.map((n) => ({ pasta: n, qtd: cont.get(n) })), ...arqs.map((i) => ({ i }))]));
  }

  // quantos arquivos há em cada pasta logo abaixo do caminho dado
  function contarPastas(cam) {
    const m = new Map();
    if (!cam.length) Object.keys(locais).forEach((n) => m.set(n, 0));
    for (const i of todos) {
      const c = [i.pasta, ...i.sub];
      if (!igual(c.slice(0, cam.length), cam) || c.length === cam.length) continue;
      const n = c[cam.length]; m.set(n, (m.get(n) || 0) + 1);
    }
    return m;
  }

  // ---------- lista e grade ----------
  const observador = new IntersectionObserver((ents) => {
    ents.forEach((e) => { if (e.isIntersecting) { observador.unobserve(e.target); pedirThumb(e.target); } });
  }, { rootMargin: '300px' });

  function listaItens(linhas) {
    const grade = cfg.modo === 'grade';
    const box = el('div', grade ? 'grade' : 'lista');
    const frag = document.createDocumentFragment();
    for (const l of linhas) {
      if (l.pasta != null) {
        const abrirP = () => { caminho = [...caminho, l.pasta]; tipo = tipo === 'pastas' ? 'todos' : tipo; desenharChips(); desenharConteudo(); window.scrollTo(0, 0); };
        const d = grade
          ? el('div', 'cartao pasta', `<div class="cab">${iconePasta(22)}<div class="nome"><span>${esc(l.pasta)}</span></div></div>`)
          : el('div', 'linha', `<div class="ico">${iconePasta(26)}</div><div class="txt"><div class="nome"><span>${esc(l.pasta)}</span></div><div class="info">${l.qtd} arquivo(s)</div></div>`);
        d.onclick = abrirP;
        frag.append(d);
        continue;
      }
      const i = l.i;
      const estrela = temEstrela(i.chave) ? svg('estrela') : '';
      const info = l.motivo || [l.onde ? ondeTxt(i) : null, `Modificado em ${dataCurta(i.data)}`, tamanho(i.bytes)].filter(Boolean).join(' · ');
      const t = thumbs.get(i.chave);
      let d, alvoThumb;
      if (grade) {
        d = el('div', 'cartao', `<div class="cab">${iconeTipo(i.tipo, 20).replace('<svg', '<svg class="tp"')}<div class="nome"><span>${esc(i.nome)}</span>${estrela}</div></div><div class="vis">${t ? '' : iconeTipo(i.tipo, 56)}</div>`);
        alvoThumb = d.querySelector('.vis');
      } else {
        d = el('div', 'linha', `<div class="ico">${t ? '' : iconeTipo(i.tipo, 34)}</div><div class="txt"><div class="nome"><span>${esc(i.nome)}</span>${estrela}</div><div class="info">${esc(info)}</div></div>`);
        alvoThumb = d.querySelector('.ico');
      }
      if (t) alvoThumb.style.backgroundImage = `url(${t})`;
      else if (i.temThumb) { alvoThumb.dataset.chave = i.chave; observador.observe(alvoThumb); }
      const m3 = el('button', 'icobtn', svg('mais3'));
      m3.setAttribute('aria-label', 'Mais opções');
      m3.onclick = (e) => { e.stopPropagation(); menuArquivo(i); };
      (grade ? d.querySelector('.cab') : d).append(m3);
      d.onclick = () => abrirArquivo(i);
      frag.append(d);
    }
    box.append(frag);
    return box;
  }

  // ---------- miniaturas ----------
  function escolherThumb(m) {
    const t = (m.photo ? m.photo.sizes : (m.document && m.document.thumbs)) || [];
    const boas = t.filter((s) => s instanceof Api.PhotoSize || s instanceof Api.PhotoCachedSize || s instanceof Api.PhotoSizeProgressive)
      .sort((a, b) => (a.w || 0) - (b.w || 0));
    if (!boas.length) return null;
    return boas.find((s) => (s.w || 0) >= 160) || boas[boas.length - 1];
  }
  function pedirThumb(div) { filaThumbs.push(div); proxThumb(); }
  async function proxThumb() {
    while (baixandoThumbs < 3 && filaThumbs.length) {
      const div = filaThumbs.shift();
      const chave = div.dataset.chave, m = mensagens.get(chave);
      if (!m) continue;
      if (thumbs.has(chave)) { pintarThumb(div, chave); continue; }
      const tam = escolherThumb(m);
      if (!tam) continue;
      baixandoThumbs++;
      cliente.downloadMedia(m, { thumb: tam }).then((buf) => {
        if (buf && buf.length) {
          thumbs.set(chave, URL.createObjectURL(new Blob([buf], { type: 'image/jpeg' })));
          pintarThumb(div, chave);
        }
      }).catch(() => {}).finally(() => { baixandoThumbs--; proxThumb(); });
    }
  }
  function pintarThumb(div, chave) {
    if (div.isConnected && div.dataset.chave === chave) { div.innerHTML = ''; div.style.backgroundImage = `url(${thumbs.get(chave)})`; }
  }

  // ---------- folhas de opções ----------
  function folha(cabHtml, opcoes, extra) {
    const fundo = el('div', 'fundo');
    const f = el('div', 'folha', '<div class="puxa"></div>');
    if (cabHtml) f.append(el('div', 'cab', cabHtml));
    if (extra) f.append(extra);
    opcoes.forEach(([ic, txt, fn, cls]) => {
      const b = el('button', 'opc' + (cls ? ' ' + cls : ''), `${svg(ic)}<span>${esc(txt)}</span>`);
      b.onclick = () => { fundo.remove(); fn(); };
      f.append(b);
    });
    fundo.onclick = (e) => { if (e.target === fundo) fundo.remove(); };
    fundo.append(f); document.body.append(fundo);
    return fundo;
  }

  function alternarEstrela(i) {
    if (temEstrela(i.chave)) { cfg.estrelas = cfg.estrelas.filter((k) => k !== i.chave); balao('Estrela removida.'); }
    else { cfg.estrelas.unshift(i.chave); balao('Adicionado a "Com estrela".'); }
    salvarCfg(); desenharConteudo();
  }

  function menuArquivo(i) {
    const est = temEstrela(i.chave);
    folha(`${iconeTipo(i.tipo, 32)}<div class="t"><b>${esc(i.nome)}</b><small>${esc(ondeTxt(i))}</small></div>`, [
      ['abrir', 'Abrir', () => abrirArquivo(i)],
      ['baixar', 'Salvar no aparelho', () => abrirArquivo(i, true)],
      [est ? 'estrela' : 'estrelaV', est ? 'Remover estrela' : 'Adicionar estrela', () => alternarEstrela(i)],
      ['local', 'Mostrar local do arquivo', () => { vista = 'arquivos'; tipo = 'todos'; caminho = [i.pasta, ...i.sub]; $('busca').value = ''; desenharTudo(); window.scrollTo(0, 0); }],
      ['info', 'Detalhes', () => detalhes(i)],
    ]);
  }

  function detalhes(i) {
    const d = el('div', 'det', `<b>Tipo</b>${esc(i.ext ? i.ext.toUpperCase() : i.cat)}<b>Tamanho</b>${tamanho(i.bytes)}<b>Local</b>${esc(ondeTxt(i))}<b>Enviado em</b>${dataLonga(i.data)}`);
    folha(`${iconeTipo(i.tipo, 32)}<div class="t"><b>${esc(i.nome)}</b><small>Detalhes</small></div>`, [], d);
  }

  function menuOrdem() {
    const marca = (k) => (cfg.ordem === k ? ' ✓' : '');
    const escolher = (k) => () => { if (cfg.ordem === k) cfg.desc = !cfg.desc; else { cfg.ordem = k; cfg.desc = false; } salvarCfg(); desenharConteudo(); };
    folha('<div class="t"><b>Ordenar por</b><small>Tocar de novo inverte a ordem</small></div>', [
      ['ordenar', 'Nome' + marca('nome'), escolher('nome')],
      ['relogio', 'Data de modificação' + marca('data'), escolher('data')],
      ['nuvem', 'Tamanho' + marca('tamanho'), escolher('tamanho')],
    ]);
  }

  function destino() {
    if (vista === 'arquivos' && caminho.length && caminho[0] in locais) return { pasta: caminho[0], sub: caminho.slice(1) };
    return { pasta: Object.keys(locais).find((n) => n.toLowerCase().startsWith('alisson drive')) || SALVAS, sub: [] };
  }

  function menuNovo() {
    if (ocupado) { balao('Espere terminar o que está em andamento.'); return; }
    const d = destino();
    folha(`<div class="t"><b>Novo</b><small>Vai para: ${esc([d.pasta, ...d.sub].join(' › '))}</small></div>`, [
      ['enviar', 'Enviar arquivo', () => $('arquivo').click()],
      ['camera', 'Enviar foto ou vídeo', () => $('midia').click()],
    ]);
  }

  function menuConta() {
    const tot = todos.reduce((s, i) => s + i.bytes, 0);
    folha(`<div class="avatar" style="width:40px;height:40px;font-size:18px;margin:0">${esc((eu.nome[0] || 'A').toUpperCase())}</div><div class="t"><b>${esc(eu.nome || 'Sua conta')}</b><small>${esc(eu.fone)} · ${todos.length} arquivos · ${tamanho(tot)}</small></div>`, [
      ['atualizar', 'Atualizar arquivos', () => seguro(async () => { await carregarLocais(); await carregar(); })],
      ['sair', 'Sair da conta', sair, 'vermelho'],
    ]);
  }

  // itens do menu lateral (gaveta no celular, barra fixa no computador)
  function montarMenu(g, fechar) {
    const op = (ic, txt, fn, on) => { const b = el('button', 'opc' + (on ? ' on' : ''), `${svg(ic)}<span>${esc(txt)}</span>`); b.onclick = () => { fechar(); fn(); }; g.append(b); };
    const naPasta = (n) => vista === 'arquivos' && caminho[0] === n && !$('busca').value;
    op('casa', 'Início', () => irPara('inicio'), vista === 'inicio');
    op('pasta', 'Meu Drive', () => { caminho = []; irPara('arquivos'); }, vista === 'arquivos' && !caminho.length);
    op('estrelaV', 'Com estrela', () => irPara('estrela'), vista === 'estrela');
    op('foto', 'Fotos e vídeos', () => irPara('fotos'), vista === 'fotos');
    g.append(el('hr'));
    Object.keys(locais).forEach((n) => op(n === SALVAS ? 'nuvem' : 'pasta', n, () => { vista = 'arquivos'; caminho = [n]; tipo = 'todos'; $('busca').value = ''; desenharTudo(); window.scrollTo(0, 0); }, naPasta(n)));
    g.append(el('hr'));
    op('atualizar', 'Atualizar', () => seguro(async () => { await carregarLocais(); await carregar(); }));
    const tot = todos.reduce((s, i) => s + i.bytes, 0);
    g.append(el('div', 'armaz', `<b style="color:#1F1F1F;font-weight:500">Armazenamento</b><div class="barra"><i></i></div>${todos.length} arquivos · ${tamanho(tot)} usados<br>Guardado no Telegram, sem limite de espaço`));
    const esp = el('div'); esp.style.flex = '1'; g.append(esp);
    g.append(el('div', 'rodape', 'Criado por Alisson Lima Machado'));
  }

  function gaveta() {
    const fundo = el('div', 'fundo'); fundo.style.alignItems = 'stretch'; fundo.style.justifyContent = 'flex-start';
    const g = el('div', 'gaveta', '<div class="marca"><img src="icon-192.png" alt=""><span>Alisson Drive</span></div>');
    montarMenu(g, () => fundo.remove());
    g.style.overflowY = 'auto';
    fundo.onclick = (e) => { if (e.target === fundo) fundo.remove(); };
    fundo.append(g); document.body.append(fundo);
  }

  // barra lateral fixa, igual ao Google Drive no computador
  function desenharLateral() {
    const g = $('lateral'); g.innerHTML = '<div class="marca"><img src="icon-192.png" alt=""><span>Alisson Drive</span></div>';
    const novo = el('button', 'novo-lat', svg('mais') + 'Novo'); novo.onclick = menuNovo; g.append(novo);
    montarMenu(g, () => {});
  }

  // ---------- abrir / baixar ----------
  const baixados = new Map(); // chave -> url do arquivo (enquanto a página estiver aberta)
  function marcarRecente(i) {
    cfg.recentes = [i.chave, ...cfg.recentes.filter((k) => k !== i.chave)].slice(0, 12);
    salvarCfg();
  }
  async function abrirArquivo(i, salvar) {
    marcarRecente(i);
    if (baixados.has(i.chave)) { salvar ? salvarNoAparelho(i, baixados.get(i.chave)) : visor(i, baixados.get(i.chave)); return; }
    if (ocupado) { balao('Espere terminar o que está em andamento.'); return; }
    const m = mensagens.get(i.chave); if (!m) return;
    ocupado = true;
    await seguro(async () => {
      balao(`Baixando "${i.nome}"...`, 0, true);
      const buf = await cliente.downloadMedia(m, {
        progressCallback: (a, t) => { const pct = t ? Math.floor(Number(a) * 100 / Number(t)) : 0; balao(`Baixando "${i.nome}"... ${pct}%`, pct, true); },
      });
      const tipoMime = i.mime || (m.photo ? 'image/jpeg' : 'application/octet-stream');
      const url = URL.createObjectURL(new Blob([buf], { type: tipoMime }));
      baixados.set(i.chave, url);
      caixaAviso && caixaAviso.classList.add('oculto');
      salvar ? salvarNoAparelho(i, url) : visor(i, url);
    });
    ocupado = false;
  }
  function salvarNoAparelho(i, url) {
    const a = document.createElement('a'); a.href = url; a.download = i.nome; document.body.append(a); a.click(); a.remove();
    balao(`"${i.nome}" salvo. No iPhone, ele fica no app Arquivos > Downloads.`);
  }

  function visor(i, url) {
    const v = el('div', 'visor');
    const barra = el('div', 'barra-v');
    const fechar = el('button', 'icobtn', svg('voltar')); fechar.onclick = () => { v.remove(); desenharConteudo(); };
    const est = el('button', 'icobtn', svg(temEstrela(i.chave) ? 'estrela' : 'estrelaV'));
    est.onclick = () => { alternarEstrela(i); est.innerHTML = svg(temEstrela(i.chave) ? 'estrela' : 'estrelaV'); };
    const bx = el('button', 'icobtn', svg('baixar')); bx.onclick = () => salvarNoAparelho(i, url);
    const ab = el('a', 'icobtn', svg('abrir')); ab.href = url; ab.target = '_blank'; ab.rel = 'noopener';
    const mn = el('button', 'icobtn', svg('info')); mn.onclick = () => detalhes(i);
    barra.append(fechar, el('b', '', esc(i.nome)), est, bx, ab, mn);
    const corpo = el('div', 'corpo');
    if (i.cat === 'fotos') { const img = el('img'); img.src = url; corpo.append(img); }
    else if (i.cat === 'videos') { const vd = el('video'); vd.src = url; vd.controls = true; vd.playsInline = true; vd.autoplay = true; corpo.append(vd); }
    else if (i.cat === 'audios') { const a = el('audio'); a.src = url; a.controls = true; a.autoplay = true; corpo.append(a); }
    else if (i.tipo === 'pdf' || i.tipo === 'texto') { const f = el('iframe'); f.src = url; f.style.cssText = 'width:100%;height:100%;border:0;background:#fff;border-radius:4px'; corpo.append(f); }
    else {
      const s = el('div', 'sem', `${iconeTipo(i.tipo, 96)}<div>${esc(i.nome)}<br><small style="color:#aaa">${tamanho(i.bytes)}</small></div>`);
      const b = el('a', 'btn', 'Abrir com outro app'); b.href = url; b.target = '_blank'; b.rel = 'noopener';
      const b2 = el('button', 'btn claro', 'Salvar no aparelho'); b2.style.padding = '0 26px'; b2.onclick = () => salvarNoAparelho(i, url);
      s.append(b, b2); corpo.append(s);
    }
    v.append(barra, corpo); document.body.append(v);
  }

  // ---------- enviar ----------
  async function enviar(input) {
    const arquivos = [...input.files];
    input.value = '';
    if (!arquivos.length) return;
    const { pasta, sub } = destino();
    const alvo = locais[pasta] || 'me';
    ocupado = true;
    try {
      for (let k = 0; k < arquivos.length; k++) {
        const f = arquivos[k];
        const buf = Buffer.from(await f.arrayBuffer());
        const legenda = alvo === 'me' ? '' : '/' + [...sub, f.name].join('/');
        await cliente.sendFile(alvo, {
          file: new CustomFile(f.name, f.size, '', buf), caption: legenda, forceDocument: true, workers: 4,
          progressCallback: (p) => { const pct = Math.floor((p || 0) * 100); balao(`Enviando ${k + 1} de ${arquivos.length} para "${pasta}"... ${pct}%`, pct, true); },
        });
      }
    } finally { ocupado = false; }
    balao('Enviado! Já aparece também no Alisson Drive do PC.');
    await carregar();
  }
  $('arquivo').onchange = () => seguro(() => enviar($('arquivo')));
  $('midia').onchange = () => seguro(() => enviar($('midia')));

  // ---------- botões fixos ----------
  $('b-menu').innerHTML = svg('menu'); $('b-menu').onclick = gaveta;
  $('b-limpar').innerHTML = svg('fechar');
  $('b-limpar').onclick = () => { $('busca').value = ''; $('b-limpar').classList.add('oculto'); desenharConteudo(); };
  $('b-novo').innerHTML = svg('mais') + 'Novo'; $('b-novo').onclick = menuNovo;
  $('b-conta').onclick = menuConta;
  let timerBusca = null;
  $('busca').oninput = () => {
    $('b-limpar').classList.toggle('oculto', !$('busca').value);
    clearTimeout(timerBusca); timerBusca = setTimeout(desenharConteudo, 200);
  };
  // botão voltar do celular/navegador fecha janelas e sobe de pasta
  history.pushState({ ad: 1 }, '');
  window.addEventListener('popstate', () => {
    const aberto = document.querySelector('.visor, .fundo');
    if (aberto) aberto.remove();
    else if (vista === 'arquivos' && caminho.length) { caminho = caminho.slice(0, -1); desenharConteudo(); }
    else if (vista !== 'inicio') irPara('inicio');
    else { history.back(); return; }
    history.pushState({ ad: 1 }, '');
  });

  // ---------- começo ----------
  if (!cfg.api_id || !cfg.api_hash) { aviso(''); tela('chave'); }
  else seguro(conectar);
})();
