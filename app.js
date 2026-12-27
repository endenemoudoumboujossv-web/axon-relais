const $ = (sel, root = document) => root.querySelector(sel);
const $$ = (sel, root = document) => [...root.querySelectorAll(sel)];

const FALLBACK_CONNECTORS = [
  { id:'twin', name:'Twin', family:'Assistant', status:'active', route:'Canal WhatsApp courant (Twin)', missing:'La page web n’a pas accès au compte personnel.' },
  { id:'gemini', name:'Gemini', family:'IA', status:'not_configured', route:'API Google Gemini', missing:'Clé API officielle côté serveur.' },
  { id:'chatgpt', name:'ChatGPT', family:'IA', status:'not_configured', route:'API officielle OpenAI', missing:'Clé API officielle côté serveur.' },
  { id:'claude', name:'Claude', family:'IA', status:'not_configured', route:'API officielle Anthropic', missing:'Clé API officielle côté serveur.' },
  { id:'perplexity', name:'Perplexity', family:'IA', status:'not_configured', route:'API officielle Perplexity', missing:'Clé API officielle côté serveur.' },
  { id:'grok', name:'Grok', family:'IA', status:'not_configured', route:'API officielle xAI', missing:'Clé API officielle côté serveur.' }
];

const STATUS_META = {
  active: { label:'Actif', cls:'ok' },
  needs_auth: { label:'À autoriser', cls:'warn' },
  not_configured: { label:'Clé requise', cls:'warn' },
  local: { label:'Local', cls:'warn' },
  unavailable: { label:'Indisponible', cls:'off' }
};

const CHANNEL_LABELS = {
  'import-manuel':'Import manuel',
  'whatsapp-business':'WhatsApp Business',
  'facebook-instagram':'Facebook / Instagram',
  'tiktok':'TikTok',
  'vk':'VK',
  'zoom':'Zoom',
  'demonstration':'Démonstration'
};

function showToast(message) {
  const el = $('#toast');
  if (!el) return;
  el.textContent = message;
  el.classList.add('show');
  clearTimeout(showToast._t);
  showToast._t = setTimeout(() => el.classList.remove('show'), 3200);
}

async function fetchJSON(url, options = {}) {
  const response = await fetch(url, options);
  const text = await response.text();
  let data;
  try { data = text ? JSON.parse(text) : {}; } catch { throw new Error('Réponse non JSON'); }
  if (!response.ok) throw new Error(data.error || `HTTP ${response.status}`);
  return data;
}

function statusBadge(status) {
  const meta = STATUS_META[status] || { label: status || 'Inconnu', cls: 'off' };
  const span = document.createElement('span');
  span.className = `badge ${meta.cls}`;
  span.textContent = meta.label;
  return span;
}

function formatDate(value) {
  const date = value ? new Date(value) : new Date();
  if (Number.isNaN(date.getTime())) return '';
  return date.toLocaleString('fr-FR', { day:'2-digit', month:'2-digit', hour:'2-digit', minute:'2-digit' });
}

function buildLocalDeliberation(payload) {
  const question = (payload.question || '').trim();
  const objective = payload.objective || 'décider';
  const short = question.length > 170 ? `${question.slice(0, 167)}…` : question;
  return {
    mode: 'demo-static',
    demo: true,
    notice: 'Démonstration locale déterministe : aucune IA externe n’a été interrogée. Les participants restent donc « à autoriser » ou « non configurés ».',
    generatedAt: new Date().toISOString(),
    objective,
    synthesis: {
      decision: `Traiter « ${short} » comme une décision à preuves : rendre le livrable vérifiable avant d’ajouter un nouvel outil ou une nouvelle promesse.`,
      risks: [
        'Confondre une réponse d’IA avec une preuve opérationnelle.',
        'Annoncer une connexion, une conformité ou un revenu avant un test réel.',
        'Multiplier les projets sans responsable ni date de livraison.'
      ],
      nextStep: `Pour l’objectif « ${objective} », commencer par une action mesurable, la tester devant le demandeur, puis consigner la preuve et la limite restante.`
    },
    providers: (payload.providers || []).map(id => ({ id, name: id, status: 'not_configured', statusLabel: 'Non interrogé' }))
  };
}

async function loadConnectors() {
  try {
    const data = await fetchJSON('/api/connectors');
    return Array.isArray(data) ? data : data.connectors;
  } catch {
    try {
      const response = await fetch('./connectors.json');
      if (!response.ok) throw new Error('JSON local indisponible');
      return await response.json();
    } catch {
      return FALLBACK_CONNECTORS;
    }
  }
}

function initIndex() {
  const form = $('#deliberateForm');
  if (!form) return;
  const statusLine = $('#backendStatusLine');
  const readinessBar = $('#readinessBar');

  fetch('/api/health')
    .then(r => r.ok ? r.json() : Promise.reject(new Error('non joignable')))
    .then(data => {
      statusLine.textContent = `Backend local actif — ${data.name} ${data.version}, mode ${data.mode}. Le front et le serveur sont joignables sur cette machine.`;
      readinessBar.style.width = '68%';
    })
    .catch(() => {
      statusLine.textContent = 'Front statique : backend non joignable depuis cette page. La délibération sera générée en démonstration locale, sans IA externe.';
      readinessBar.style.width = '20%';
    });

  form.addEventListener('submit', async (event) => {
    event.preventDefault();
    const button = $('#deliberateBtn');
    const question = $('#question').value.trim();
    const providers = $$('#providerList input:checked').map(input => input.value);
    const objective = $('#objective').value;
    if (question.length < 8) { showToast('Écrivez une question un peu plus précise.'); return; }
    if (!providers.length) { showToast('Sélectionnez au moins un participant.'); return; }

    button.disabled = true;
    button.textContent = 'Délibération en cours…';
    let data;
    let fromBackend = true;
    try {
      data = await fetchJSON('/api/deliberate', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ question, providers, objective })
      });
    } catch {
      fromBackend = false;
      data = buildLocalDeliberation({ question, providers, objective });
    } finally {
      button.disabled = false;
      button.textContent = 'Lancer la délibération';
    }
    renderDeliberation(data, { fromBackend, question, providers, objective });
  });
}

function renderDeliberation(data, request) {
  const result = $('#result');
  const grid = $('#synthesisGrid');
  const responseWrap = $('#providerResponses');
  const badges = $('#resultBadges');
  const notice = $('#resultNotice');
  const nextStep = $('#nextStep');

  grid.replaceChildren();
  responseWrap.replaceChildren();
  badges.replaceChildren();

  const modeBadge = document.createElement('span');
  modeBadge.className = 'badge warn';
  modeBadge.textContent = data.demo ? 'Démonstration — pas de réponse IA externe' : 'Délibération';
  badges.append(modeBadge);

  const sourceBadge = document.createElement('span');
  sourceBadge.className = `badge ${request.fromBackend ? 'ok' : 'off'}`;
  sourceBadge.textContent = request.fromBackend ? 'Backend Node testé' : 'Calcul local statique';
  badges.append(sourceBadge);

  const copyBtn = document.createElement('button');
  copyBtn.type = 'button';
  copyBtn.className = 'btn secondary small';
  copyBtn.textContent = 'Copier la question structurée';
  copyBtn.addEventListener('click', async () => {
    const text = `Question : ${request.question}\nObjectif : ${request.objective}\nParticipants souhaités : ${request.providers.join(', ')}\nConsigne : distingue faits vérifiés, hypothèses et actions à tester.`;
    try { await navigator.clipboard.writeText(text); showToast('Question structurée copiée.'); }
    catch { showToast('Copie impossible dans ce navigateur.'); }
  });
  badges.append(copyBtn);

  notice.textContent = data.notice || 'Aucune réponse externe réelle n’est affichée.';

  const synthesis = data.synthesis || {};
  const blocks = [
    ['Cap proposé', synthesis.decision || 'À définir.'],
    ['Points de vigilance', synthesis.risks || []],
    ['Prochaine action', synthesis.nextStep || 'À définir.']
  ];
  for (const [title, content] of blocks) {
    const mini = document.createElement('div');
    mini.className = 'mini';
    const h4 = document.createElement('h4');
    h4.textContent = title;
    mini.append(h4);
    if (Array.isArray(content)) {
      const ul = document.createElement('ul');
      content.forEach(item => { const li = document.createElement('li'); li.textContent = item; ul.append(li); });
      mini.append(ul);
    } else {
      const p = document.createElement('p');
      p.textContent = content;
      mini.append(p);
    }
    grid.append(mini);
  }

  const providers = data.providers || [];
  providers.forEach(provider => {
    const chip = document.createElement('span');
    chip.className = 'badge off';
    const status = provider.statusLabel || (STATUS_META[provider.status]?.label || provider.status || 'non interrogé');
    chip.textContent = `${provider.name} · ${status}`;
    responseWrap.append(chip);
  });
  nextStep.textContent = data.demo
    ? 'Cette sortie teste le parcours complet sans inventer de réponses extérieures. Pour une délibération réelle, configurez les adaptateurs officiels côté serveur.'
    : 'Synthèse produite à partir des réponses autorisées et conservées par le backend.';

  result.classList.add('visible');
  result.scrollIntoView({ behavior:'smooth', block:'nearest' });
}

function localMessageStore() {
  try { return JSON.parse(localStorage.getItem('axon-relais-messages') || '[]'); }
  catch { return []; }
}

function saveLocalMessage(message) {
  const all = localMessageStore();
  all.unshift(message);
  try { localStorage.setItem('axon-relais-messages', JSON.stringify(all.slice(0, 50))); } catch {}
}

async function loadMessages() {
  try {
    const data = await fetchJSON('/api/messages');
    return Array.isArray(data) ? data : data.messages || [];
  } catch {
    return localMessageStore();
  }
}

function initMessages() {
  const form = $('#messageForm');
  if (!form) return;
  const list = $('#messageList');
  const detail = $('#inboxDetail');
  let messages = [];

  function selectMessage(message) {
    $$('.message-item', list).forEach(el => el.classList.toggle('active', el.dataset.id === message.id));
    detail.hidden = false;
    $('#detailChannel').textContent = CHANNEL_LABELS[message.channel] || message.channel || 'Canal';
    $('#detailDate').textContent = formatDate(message.createdAt);
    $('#detailAuthor').textContent = message.author || 'Contact';
    $('#detailBody').textContent = message.body || '';
  }

  function renderMessages() {
    list.replaceChildren();
    const items = messages.length ? messages : [{
      id:'welcome-demo',
      channel:'demonstration',
      author:'AXON RELAIS · message d’accueil',
      body:'La boîte est prête. Ajoutez un message de test à gauche pour vérifier le flux. Aucun message réel n’est présenté comme reçu si aucun canal n’est connecté.',
      createdAt:new Date().toISOString(),
      status:'demo'
    }];
    items.forEach(message => {
      const item = document.createElement('button');
      item.type = 'button';
      item.className = 'message-item';
      item.dataset.id = message.id;
      item.style.textAlign = 'left';
      item.style.width = '100%';
      const meta = document.createElement('div');
      meta.className = 'message-meta';
      const channel = document.createElement('span');
      channel.textContent = CHANNEL_LABELS[message.channel] || message.channel || 'Canal';
      const date = document.createElement('span');
      date.textContent = formatDate(message.createdAt);
      meta.append(channel, date);
      const strong = document.createElement('strong');
      strong.textContent = message.author || 'Contact';
      const preview = document.createElement('p');
      preview.textContent = message.body || '';
      item.append(meta, strong, preview);
      item.addEventListener('click', () => selectMessage(message));
      list.append(item);
    });
    selectMessage(items[0]);
  }

  form.addEventListener('submit', async (event) => {
    event.preventDefault();
    const channel = $('#msgChannel').value;
    const author = $('#msgAuthor').value.trim();
    const body = $('#msgBody').value.trim();
    if (!author || !body) { showToast('Nom et message sont requis.'); return; }
    const payload = { channel, author, body };
    let message;
    try {
      const data = await fetchJSON('/api/messages', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload)
      });
      message = data.message || data;
    } catch {
      message = { ...payload, id:`local-${Date.now()}`, createdAt:new Date().toISOString(), status:'demo' };
      saveLocalMessage(message);
    }
    messages.unshift(message);
    renderMessages();
    form.reset();
    showToast('Message de démonstration ajouté.');
  });

  loadMessages().then(data => { messages = data; renderMessages(); });
}

async function initConnectors() {
  const rows = $('#connectorRows');
  if (!rows) return;
  const summary = $('#connectorSummary');
  const connectors = await loadConnectors();
  rows.replaceChildren();

  connectors.forEach(connector => {
    const tr = document.createElement('tr');
    const nameTd = document.createElement('td');
    const strong = document.createElement('strong');
    strong.textContent = connector.name;
    nameTd.append(strong);
    const familyTd = document.createElement('td');
    familyTd.textContent = connector.family || '—';
    const statusTd = document.createElement('td');
    statusTd.append(statusBadge(connector.status));
    const routeTd = document.createElement('td');
    routeTd.textContent = connector.route || '—';
    const missingTd = document.createElement('td');
    missingTd.textContent = connector.missing || '—';
    tr.append(nameTd, familyTd, statusTd, routeTd, missingTd);
    rows.append(tr);
  });

  const counts = connectors.reduce((acc, item) => {
    acc[item.status] = (acc[item.status] || 0) + 1;
    return acc;
  }, {});
  summary.textContent = `${connectors.length} services cartographiés · ${counts.active || 0} actifs via Twin · ${counts.needs_auth || 0} à autoriser · ${counts.not_configured || 0} clés requises · ${counts.local || 0} locaux · ${counts.unavailable || 0} indisponibles.`;
}

initIndex();
initMessages();
initConnectors();
