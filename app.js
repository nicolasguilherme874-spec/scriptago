/* ---------- Utilidades ---------- */
// Atalho para document.querySelector: retorna o primeiro elemento com o seletor
const $ = s => document.querySelector(s);
// Lê o valor de um input a partir do seu id
const val = id => $('#' + id).value;
// Protege o texto contra HTML malicioso ao exibir dados digitados pelo usuário
const esc = s => String(s).replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
// Gera um id aleatório curto para os espaços
const uid = () => Math.random().toString(36).slice(2, 10);
// Gera o código de convite de 6 caracteres, sem letras e números parecidos (0/O, 1/I)
const codigoNovo = () => {
  const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  let c = '';
  for (let i = 0; i < 6; i++) c += chars[Math.floor(Math.random() * chars.length)];
  return c;
};
// Converte uma data para o formato AAAA-MM-DD, usado como chave da agenda
const isoDe = d => `${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,'0')}-${String(d.getDate()).padStart(2,'0')}`;
// Lista os próximos 14 dias, a partir de hoje, no formato AAAA-MM-DD
const proximosDias = (n = 14) => {
  const hoje = new Date(); hoje.setHours(0,0,0,0);
  return Array.from({length: n}, (_, i) => { const d = new Date(hoje); d.setDate(hoje.getDate() + i); return isoDe(d); });
};
// Transforma uma data em texto para exibição, por exemplo 'seg' e '08/12'
const rotuloDia = iso => {
  const [y, m, d] = iso.split('-').map(Number);
  const dt = new Date(y, m - 1, d);
  return {
    sem: dt.toLocaleDateString('pt-BR', {weekday: 'short'}).replace('.', ''),
    data: `${String(d).padStart(2,'0')}/${String(m).padStart(2,'0')}`
  };
};
// Hora atual no formato HH:MM
const agoraHHMM = () => { const a = new Date(); return `${String(a.getHours()).padStart(2,'0')}:${String(a.getMinutes()).padStart(2,'0')}`; };
// Diz se um horário de hoje já passou, para bloquear o agendamento
const jaPassou = (iso, hora) => iso === isoDe(new Date()) && hora <= agoraHHMM();
// Nome do papel como aparece na interface
const rotuloPapel = papel => papel === 'empresario' ? 'empresário' : 'cliente';

// Mostra uma mensagem curta na parte de baixo da tela, que some sozinha
function toast(texto) {
  const el = $('#toast');
  el.textContent = texto;
  el.classList.add('on');
  clearTimeout(toast.timer);
  toast.timer = setTimeout(() => el.classList.remove('on'), 2400);
}

/* ---------- Estado ----------
   Conta:  { email, nome, foto, papel: 'empresario' | 'cliente', espacoId }
   Espaço: { id, nome, segmento, codigo, agenda: { 'AAAA-MM-DD': { 'HH:MM': null | {cliente, telefone} } } }
   null = horário livre | objeto = horário agendado
   (Os dados ficam na memória. Para uso real, troque por uma API/banco como Firebase ou Supabase.) */
// Banco de dados em memória: lista de contas e lista de espaços
const db = { usuarios: [], espacos: [] };
// Estado da interface: tela atual, conta logada, papel escolhido e seleções do usuário
const ui = {
  tela: 'login',          // login | criar | google | empresario | cliente
  usuario: null,          // conta logada
  papel: null,            // papel escolhido na tela de entrada/criação
  modo: null,             // 'entrar' | 'criar'
  clienteEspacoId: null,  // espaço que o cliente está vendo
  dia: proximosDias()[0],
  horario: null           // horário escolhido pelo cliente
};
// Busca um espaço pelo id
const espacoPor = id => db.espacos.find(e => e.id === id);

/* ---------- Componentes ---------- */
// Logo exibida no topo das telas
const logo = () => `<img class="logo-img" src="logo.png" alt="Scriptago">`;

// Cartão com foto, nome, e-mail e botão Sair
const cabecalhoUsuario = () => `
  <div class="card" style="display:flex;align-items:center;gap:12px">
    ${ui.usuario.foto ? `<img src="${esc(ui.usuario.foto)}" alt="" referrerpolicy="no-referrer" style="width:44px;height:44px;border-radius:50%">` : ''}
    <div style="flex:1;min-width:0">
      <b style="display:block;white-space:nowrap;overflow:hidden;text-overflow:ellipsis">${esc(ui.usuario.nome)}</b>
      <span class="muted" style="font-size:13px">${esc(ui.usuario.email)} · ${rotuloPapel(ui.usuario.papel)}</span>
    </div>
    <button class="sec" data-acao="sair" style="width:auto;margin:0;padding:8px 12px;font-size:14px">Sair</button>
  </div>`;

// Faixa horizontal com os próximos 14 dias. Com 'mostrarLivres', mostra quantos horários estão livres
const chipsDias = (espaco, mostrarLivres) => `
  <div class="chips">
    ${proximosDias().map(iso => {
      const r = rotuloDia(iso);
      const agenda = espaco.agenda[iso] || {};
      const livres = Object.values(agenda).filter(v => v === null).length;
      return `
        <button class="chip ${iso === ui.dia ? 'ativo' : ''}" data-acao="dia" data-dia="${iso}">
          <small>${r.sem}</small>${r.data}
          ${mostrarLivres ? `<small>${livres} livre${livres === 1 ? '' : 's'}</small>` : ''}
        </button>`;
    }).join('')}
  </div>`;

// Aviso exibido enquanto o Client ID do Google não foi configurado
const avisoConfig = () => GOOGLE_CLIENT_ID.startsWith('SEU_')
  ? `<p class="aviso">Configure o GOOGLE_CLIENT_ID no app.js para ativar o login.</p>` : '';

/* ---------- Telas de entrada ---------- */
// Tela inicial: entrar como empresário ou cliente, ou criar conta
const telaLogin = () => `
  ${logo()}
  <div class="card">
    <h2>Entrar</h2>
    <p class="muted">Escolha como você vai usar o Scriptago.</p>
    <button data-acao="escolherPapel" data-papel="empresario">Entrar como empresário</button>
    <button class="sec" data-acao="escolherPapel" data-papel="cliente">Entrar como cliente</button>
  </div>
  <div class="card" style="text-align:center">
    <p class="muted">Ainda não tem conta?</p>
    <button class="sec" data-acao="ir" data-tela="criar">Criar conta</button>
  </div>`;

// Tela para escolher o tipo de conta que será criada
const telaCriar = () => `
  <div class="topo"><button class="voltar" data-acao="ir" data-tela="login">← Voltar</button></div>
  ${logo()}
  <div class="card">
    <h2>Criar conta</h2>
    <p class="muted">Escolha o tipo de conta. Depois você entra com o Google.</p>
    <button data-acao="criarPapel" data-papel="empresario">Sou empresário</button>
    <button class="sec" data-acao="criarPapel" data-papel="cliente">Sou cliente</button>
  </div>`;

// Tela com o botão de login do Google. O texto muda entre entrar e criar conta
const telaGoogle = () => {
  const criando = ui.modo === 'criar';
  return `
    <div class="topo"><button class="voltar" data-acao="ir" data-tela="login">← Voltar</button></div>
    ${logo()}
    <div class="card">
      <h2>${criando ? 'Criar conta de ' : 'Entrar como '}${rotuloPapel(ui.papel)}</h2>
      <p class="muted">${criando
        ? 'Use sua conta Google para criar seu acesso.'
        : 'Use a mesma conta Google com que você criou seu acesso.'}</p>
      <div id="g-btn" style="display:flex;justify-content:center;margin-top:18px"></div>
      ${avisoConfig()}
    </div>`;
};

/* ---------- Telas do empresário e do cliente ---------- */
// Painel do empresário: criar espaço, convidar clientes e gerenciar horários
const telaEmpresario = () => {
  const e = espacoPor(ui.usuario.espacoId);

  if (!e) {
    return `
      ${logo()}
      ${cabecalhoUsuario()}
      <div class="card">
        <h2>Crie seu espaço</h2>
        <label>Nome do espaço</label>
        <input id="nome-espaco" placeholder="Ex.: Barbearia do João">
        <label>Segmento</label>
        <input id="seg-espaco" placeholder="Ex.: Barbearia, salão, consultório">
        <button data-acao="criarEspaco">Criar espaço</button>
      </div>`;
  }

  const agenda = e.agenda[ui.dia] || {};
  const horas = Object.keys(agenda).sort();

  const agendados = [];
  Object.keys(e.agenda).sort().forEach(dia => {
    Object.keys(e.agenda[dia]).sort().forEach(h => {
      const v = e.agenda[dia][h];
      if (v) agendados.push({dia, hora: h, ...v});
    });
  });

  return `
    ${logo()}
    ${cabecalhoUsuario()}

    <div class="card">
      <h2>${esc(e.nome)}</h2>
      <p class="muted">${esc(e.segmento)}</p>
    </div>

    <div class="card">
      <h2>Convide seus clientes</h2>
      <p class="muted">Envie este código. Seus clientes entram no app e veem seus horários livres.</p>
      <div class="codigo">${e.codigo}</div>
      <button data-acao="compartilhar">Compartilhar convite</button>
    </div>

    <div class="card">
      <h2>Horários</h2>
      <p class="muted">Escolha o dia e adicione os horários disponíveis.</p>
      ${chipsDias(e, false)}
      <label>Novo horário em ${rotuloDia(ui.dia).data}</label>
      <div class="linha">
        <input type="time" id="hora-hor">
      </div>
      <button data-acao="addHorario">Adicionar horário</button>

      <label style="margin-top:18px">Horários do dia (toque em um livre para remover)</label>
      ${horas.length ? `
        <div class="slots">
          ${horas.map(h => agenda[h]
            ? `<div class="slot ocupado">${h}</div>`
            : `<button class="slot remove" data-acao="removerHorario" data-hora="${h}">${h}</button>`
          ).join('')}
        </div>` : `<p class="vazio">Nenhum horário neste dia.</p>`}
    </div>

    <div class="card">
      <h2>Agendamentos</h2>
      ${agendados.length ? agendados.map(a => `
        <div class="item">
          <b>${rotuloDia(a.dia).data} às ${a.hora}</b>
          <div class="muted">${esc(a.cliente)} · ${esc(a.telefone)}</div>
        </div>`).join('') : `<p class="vazio">Nenhum agendamento ainda.</p>`}
    </div>`;
};

// Tela do cliente: entrar com código, ver dias e horários livres e agendar
const telaCliente = () => {
  const e = espacoPor(ui.clienteEspacoId);

  if (!e) {
    return `
      ${logo()}
      ${cabecalhoUsuario()}
      <div class="card">
        <h2>Entrar em um espaço</h2>
        <p class="muted">Digite o código que o profissional enviou.</p>
        <label>Código</label>
        <input id="codigo" maxlength="6" placeholder="Ex.: K7P2QX" style="text-transform:uppercase">
        <button data-acao="entrarCodigo">Entrar</button>
      </div>`;
  }

  const agenda = e.agenda[ui.dia] || {};
  const horas = Object.keys(agenda).sort();

  return `
    ${logo()}
    ${cabecalhoUsuario()}
    <div class="topo"><button class="voltar" data-acao="sairEspaco">← Trocar de espaço</button></div>

    <div class="card">
      <h2>${esc(e.nome)}</h2>
      <p class="muted">${esc(e.segmento)} · Escolha um dia e um horário livre</p>
    </div>

    <div class="card">
      <h2>Dias</h2>
      ${chipsDias(e, true)}

      <h2 style="margin-top:8px">Horários</h2>
      ${horas.length ? `
        <div class="slots">
          ${horas.map(h => {
            const ocupado = agenda[h] !== null || jaPassou(ui.dia, h);
            return ocupado
              ? `<div class="slot ocupado">${h}</div>`
              : `<button class="slot" data-acao="escolherHorario" data-hora="${h}">${h}</button>`;
          }).join('')}
        </div>` : `<p class="vazio">O profissional ainda não abriu horários neste dia.</p>`}
    </div>

    ${ui.horario ? `
      <div class="card">
        <h2>Confirmar ${ui.horario} · ${rotuloDia(ui.dia).data}</h2>
        <label>Seu nome</label>
        <input id="nome-cli" placeholder="Como devemos te chamar?">
        <label>Telefone</label>
        <input id="tel-cli" type="tel" placeholder="(11) 99999-9999">
        <button data-acao="confirmar">Confirmar agendamento</button>
      </div>` : ''}`;
};

// Liga o nome de cada tela à função que a desenha
const telas = {
  login: telaLogin,
  criar: telaCriar,
  google: telaGoogle,
  empresario: telaEmpresario,
  cliente: telaCliente
};

// Telas que podem ser vistas sem estar logado
const telasPublicas = ['login', 'criar', 'google'];

// Redesenha a tela atual. Sem login, volta para a tela de entrada
function render() {
  if (!ui.usuario && !telasPublicas.includes(ui.tela)) ui.tela = 'login';
  $('#app').innerHTML = telas[ui.tela]();
  if (ui.tela === 'google') iniciarGoogle();
}

/* ---------- Login com Google ---------- */
/* Coloque aqui o Client ID criado no Google Cloud Console (tipo "Aplicativo da Web") */
const GOOGLE_CLIENT_ID = 'SEU_CLIENT_ID.apps.googleusercontent.com';

// Prepara o botão de login do Google com o Client ID
function iniciarGoogle() {
  if (GOOGLE_CLIENT_ID.startsWith('SEU_') || !window.google?.accounts?.id) return;
  google.accounts.id.initialize({ client_id: GOOGLE_CLIENT_ID, callback: tratarCredencial });
  const botao = $('#g-btn');
  if (botao) google.accounts.id.renderButton(botao, {
    theme: 'filled_black', size: 'large', shape: 'pill', text: 'continue_with', width: 300
  });
}

// Recebe a resposta do Google após o login e cria ou abre a conta
function tratarCredencial(resposta) {
  // Lê os dados do token (JWT) para exibição. Em produção, valide o token no backend.
  const b64 = resposta.credential.split('.')[1].replace(/-/g, '+').replace(/_/g, '/');
  const bytes = Uint8Array.from(atob(b64), c => c.charCodeAt(0));
  const p = JSON.parse(new TextDecoder().decode(bytes));

  const conta = db.usuarios.find(u => u.email === p.email && u.papel === ui.papel);

  if (ui.modo === 'criar') {
    if (conta) return toast(`Você já tem uma conta de ${rotuloPapel(ui.papel)}. Use "Entrar".`);
    const nova = { email: p.email, nome: p.name, foto: p.picture || '', papel: ui.papel, espacoId: null };
    db.usuarios.push(nova);
    entrar(nova);
    return toast('Conta criada!');
  }

  if (!conta) return toast(`Conta não encontrada. Crie uma conta de ${rotuloPapel(ui.papel)}.`);
  entrar(conta);
  toast(`Olá, ${p.given_name || p.name}!`);
}

// Abre a conta logada na tela correspondente ao seu papel
function entrar(conta) {
  ui.usuario = conta;
  ui.clienteEspacoId = null;
  ui.horario = null;
  ui.tela = conta.papel;   // empresário vai para o painel; cliente, para a busca de espaço
  render();
}

// Ao carregar a página, prepara o botão do Google se estiver na tela de google
window.addEventListener('load', () => { if (ui.tela === 'google') iniciarGoogle(); });

/* ---------- Ações ---------- */
// Funções chamadas pelos botões. Cada botão tem data-acao com o nome de uma destas funções
const acoes = {
  // Troca de tela. 'd.tela' vem do atributo data-tela do botão
  ir(d) {
    ui.tela = d.tela;
    ui.horario = null;
    render();
  },

  // Usuário escolheu 'Entrar como...': segue para o login do Google no modo entrar
  escolherPapel(d) {
    ui.modo = 'entrar';
    ui.papel = d.papel;
    ui.tela = 'google';
    render();
  },

  // Usuário escolheu o tipo de conta: segue para o login do Google no modo criar
  criarPapel(d) {
    ui.modo = 'criar';
    ui.papel = d.papel;
    ui.tela = 'google';
    render();
  },

  // Encerra a sessão e volta para a tela de entrada
  sair() {
    ui.usuario = null;
    ui.clienteEspacoId = null;
    ui.horario = null;
    ui.tela = 'login';
    window.google?.accounts?.id?.disableAutoSelect();
    render();
  },

  // Cria o espaço do empresário com código de convite e vincula à conta
  criarEspaco() {
    const nome = val('nome-espaco').trim();
    if (!nome) return toast('Informe o nome do espaço');
    const espaco = {
      id: uid(),
      nome,
      segmento: val('seg-espaco').trim() || 'Geral',
      codigo: codigoNovo(),
      agenda: {}
    };
    db.espacos.push(espaco);
    ui.usuario.espacoId = espaco.id;
    toast('Espaço criado!');
    render();
  },

  // Adiciona um horário livre no dia selecionado
  addHorario() {
    const e = espacoPor(ui.usuario.espacoId);
    const hora = val('hora-hor');
    if (!hora) return toast('Escolha um horário');
    const dia = e.agenda[ui.dia] || (e.agenda[ui.dia] = {});
    if (hora in dia) return toast('Esse horário já existe');
    dia[hora] = null;
    render();
  },

  // Remove um horário livre. Horários agendados não podem ser removidos
  removerHorario(d) {
    const e = espacoPor(ui.usuario.espacoId);
    delete e.agenda[ui.dia][d.hora];
    render();
  },

  // Seleciona outro dia na faixa de datas
  dia(d) {
    ui.dia = d.dia;
    ui.horario = null;
    render();
  },

  // Cliente digita o código do convite e entra no espaço
  entrarCodigo() {
    const codigo = val('codigo').trim().toUpperCase();
    const e = db.espacos.find(x => x.codigo === codigo);
    if (!e) return toast('Código não encontrado');
    ui.clienteEspacoId = e.id;
    ui.horario = null;
    render();
  },

  // Cliente sai do espaço atual e volta para digitar outro código
  sairEspaco() {
    ui.clienteEspacoId = null;
    ui.horario = null;
    render();
  },

  // Cliente escolhe um horário livre; aparece o formulário de confirmação
  escolherHorario(d) {
    if (jaPassou(ui.dia, d.hora)) return toast('Esse horário já passou');
    ui.horario = d.hora;
    render();
    $('#nome-cli')?.scrollIntoView({behavior: 'smooth', block: 'center'});
  },

  // Salva o agendamento do cliente no horário escolhido
  confirmar() {
    const e = espacoPor(ui.clienteEspacoId);
    const nome = val('nome-cli').trim();
    const telefone = val('tel-cli').trim();
    if (!nome || !telefone) return toast('Preencha nome e telefone');
    if (e.agenda[ui.dia]?.[ui.horario] !== null) return toast('Horário indisponível');
    e.agenda[ui.dia][ui.horario] = {cliente: nome, telefone};
    ui.horario = null;
    toast('Agendamento confirmado!');
    render();
  },

  // Compartilha o convite pelo menu do celular ou copia o texto
  async compartilhar() {
    const e = espacoPor(ui.usuario.espacoId);
    const texto = `Agende seu horário em ${e.nome} pelo Scriptago. Código: ${e.codigo}`;
    if (navigator.share) {
      try { await navigator.share({text: texto}); } catch (_) {}
    } else {
      try {
        await navigator.clipboard.writeText(texto);
        toast('Convite copiado!');
      } catch (_) {
        toast('Código: ' + e.codigo);
      }
    }
  }
};

/* ---------- Eventos ---------- */
// Um único ouvinte de clique para todos os botões com data-acao
document.addEventListener('click', ev => {
  const el = ev.target.closest('[data-acao]');
  if (!el) return;
  const fn = acoes[el.dataset.acao];
  if (fn) fn(el.dataset);
});

render();