const LS_KEY = 'axon-niche-missions-v1';
const STATUS_META = {
  a_verifier: { label: 'À vérifier', cls: 'warn' },
  en_cours: { label: 'En cours', cls: '' },
  fait: { label: 'Fait', cls: 'ok' },
  bloque: { label: 'Bloqué', cls: 'off' }
};
const ALLOWED = { a_verifier: ['en_cours', 'bloque'], en_cours: ['fait', 'bloque'], fait: [], bloque: ['en_cours'] };
const state = { items: [], filter: 'all', search: '', api: false, missions: [] };
const $ = (sel, root = document) => root.querySelector(sel);
const esc = (value) => String(value == null ? '' : value).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
function showToast(message) {
  const toast = $('#nicheToast');
  if (!toast) return;
  toast.textContent = message;
  toast.classList.add('show');
  clearTimeout(showToast.timer);
  showToast.timer = setTimeout(() => toast.classList.remove('show'), 3600);
}
async function fetchJson(url, options = {}) {
  const response = await fetch(url, Object.assign({ cache: 'no-store' }, options));
  const text = await response.text();
  let data = null;
  try { data = JSON.parse(text); } catch {}
  if (!response.ok) throw new Error((data && data.error) || ('HTTP ' + response.status));
  return data;
}
function loadLocalMissions() {
  try {
    const raw = JSON.parse(localStorage.getItem(LS_KEY) || '[]');
    return Array.isArray(raw) ? raw : [];
  } catch { return []; }
}
function saveLocalMissions() {
  try { localStorage.setItem(LS_KEY, JSON.stringify(state.missions)); }
  catch { showToast('Stockage local indisponible dans ce navigateur.'); }
}
async function detectBackend() {
  const line = $('#nicheBackendStatus');
  const bar = $('#nicheReadiness');
  try {
    const status = await fetchJson('/api/agent/status');
    if (status && status.ok && status.name === 'AXON RELAIS') {
      state.api = true;
      const loop = status.scheduler && status.scheduler.running;
      line.textContent = 'Backend local joignable : missions persistées dans data/state.json. ' + (loop ? 'Boucle de suivi active.' : 'Boucle arrêtée : lancer node server.mjs --loop pour un suivi planifié.');
      bar.style.width = loop ? '82%' : '64%';
      return;
    }
  } catch {}
  state.api = false;
  line.textContent = 'Mode statique GitHub Pages : catalogue consultable, missions stockées dans ce navigateur. Aucun agent externe ni service 24/7 actif ici.';
  bar.style.width = '42%';
}
async function loadCatalog() {
  try {
    let data = null;
    try { data = await fetchJson('./opportunities.json'); }
    catch { data = await fetchJson('/api/opportunities'); }
    state.items = Array.isArray(data.items) ? data.items : [];
    const select = $('#missionOpportunity');
    for (const item of state.items) {
      const option = document.createElement('option');
      option.value = item.id;
      option.textContent = item.name + ' — ' + item.category;
      select.appendChild(option);
    }
    renderCatalog();
  } catch (error) {
    $('#catalogError').hidden = false;
    $('#catalogSummary').textContent = 'Catalogue indisponible.';
    console.error(error);
  }
}
function renderCatalog() {
  const grid = $('#opportunityGrid');
  const query = state.search.trim().toLowerCase();
  const filtered = state.items.filter((item) => {
    const matchFilter = state.filter === 'all' || (state.filter === 'fast' ? item.fast : item.category === state.filter);
    const haystack = [item.name, item.category, item.kind, item.payout, item.limit].join(' ').toLowerCase();
    return matchFilter && (!query || haystack.includes(query));
  });
  const fastCount = state.items.filter((item) => item.fast).length;
  $('#catalogSummary').textContent = filtered.length + ' / ' + state.items.length + ' fiches affichées · ' + fastCount + ' paiements rapides · sources consultées le 27/12/2026';
  $('#catalogError').hidden = filtered.length > 0;
  if (!filtered.length) {
    grid.innerHTML = '<div class="empty-state">Aucune fiche ne correspond au filtre. Essayez « Toutes » ou une autre recherche.</div>';
    return;
  }
  grid.innerHTML = filtered.map((item) => {
    const url = String(item.url || '').startsWith('https://') ? item.url : '#';
    const source = String(item.source || '').startsWith('https://') ? item.source : url;
    const fastBadge = item.fast ? '<span class="badge ok">Paiement rapide</span>' : '<span class="badge off">Délai plus long</span>';
    return '<article class="opp-card">' +
      '<div class="opp-top"><span class="badge">' + esc(item.category) + '</span>' + fastBadge + '</div>' +
      '<div><h3>' + esc(item.name) + '</h3><p class="opp-kind">' + esc(item.kind) + '</p></div>' +
      '<dl class="opp-facts">' +
        '<div><dt>Paiement</dt><dd>' + esc(item.payout) + '</dd></div>' +
        '<div><dt>Seuil</dt><dd>' + esc(item.threshold) + '</dd></div>' +
        '<div><dt>Délai annoncé</dt><dd>' + esc(item.delay) + '</dd></div>' +
        '<div><dt>Limite connue</dt><dd>' + esc(item.limit) + '</dd></div>' +
      '</dl>' +
      '<p class="opp-limit"><strong>Vérification :</strong> ' + esc(item.verification) + '</p>' +
      '<div class="opp-actions"><a class="btn" href="' + esc(url) + '" target="_blank" rel="noopener noreferrer">Ouvrir la plateforme</a><button class="btn secondary pick-opp" type="button" data-id="' + esc(item.id) + '">En faire une mission</button></div>' +
      '<p class="opp-source">Source consultée le ' + esc(item.checked) + ' · <a href="' + esc(source) + '" target="_blank" rel="noopener noreferrer">voir la source</a></p>' +
    '</article>';
  }).join('');
}
async function loadMissions() {
  if (state.api) {
    try {
      const data = await fetchJson('/api/missions');
      state.missions = Array.isArray(data.items) ? data.items : [];
      return;
    } catch (error) {
      console.error(error);
      showToast('Backend momentanément indisponible : bascule en stockage navigateur.');
      state.api = false;
    }
  }
  state.missions = loadLocalMissions();
}
function renderMissions() {
  const list = $('#missionList');
  $('#missionCount').textContent = state.missions.length + ' mission' + (state.missions.length > 1 ? 's' : '');
  if (!state.missions.length) {
    list.innerHTML = '<div class="empty-state">Aucune mission enregistrée. Choisissez une opportunité ci-dessus ou créez une mission libre avec une preuve attendue.</div>';
    return;
  }
  list.innerHTML = state.missions.map((mission) => {
    const meta = STATUS_META[mission.status] || { label: mission.status, cls: 'off' };
    const item = state.items.find((entry) => entry.id === mission.opportunityId);
    const date = mission.createdAt ? new Date(mission.createdAt).toLocaleString('fr-FR') : '';
    const proof = mission.proof ? '<p class="mission-proof"><strong>Preuve acceptée :</strong> ' + esc(mission.proof) + '</p>' : '';
    const blocker = mission.blocker ? '<p class="mission-body"><strong>Blocage :</strong> ' + esc(mission.blocker) + '</p>' : '';
    let controls = '';
    if (mission.status === 'a_verifier') {
      controls = '<div class="mission-controls"><input class="mission-input" type="text" maxlength="600" placeholder="Motif si vous bloquez cette mission..."><button type="button" data-action="start">Démarrer</button><button type="button" data-action="block">Bloquer</button></div>';
    } else if (mission.status === 'en_cours') {
      controls = '<div class="mission-controls"><input class="mission-input" type="text" maxlength="1200" placeholder="Preuve obtenue ou motif de blocage..."><button type="button" class="primary" data-action="done">Marquer fait</button><button type="button" data-action="block">Bloquer</button></div>';
    } else if (mission.status === 'bloque') {
      controls = '<div class="mission-controls"><button type="button" data-action="resume">Reprendre</button></div>';
    }
    return '<article class="mission-card" data-id="' + esc(mission.id) + '">' +
      '<div class="mission-head"><div><h4>' + esc(mission.title) + '</h4><p class="mission-meta">' + esc(item ? item.name : 'Mission libre') + ' · créée le ' + esc(date) + ' · contrôles : ' + esc(mission.checkCount || 0) + '</p></div><span class="state-pill ' + esc(meta.cls) + '">' + esc(meta.label) + '</span></div>' +
      '<p class="mission-body"><strong>Objectif :</strong> ' + esc(mission.objective) + '</p>' +
      '<p class="mission-body"><strong>Preuve attendue :</strong> ' + esc(mission.expectedProof) + '</p>' + proof + blocker + controls +
    '</article>';
  }).join('');
}
async function submitMission(event) {
  event.preventDefault();
  const payload = {
    opportunityId: $('#missionOpportunity').value || null,
    title: $('#missionTitle').value.trim(),
    objective: $('#missionObjective').value.trim(),
    expectedProof: $('#missionProof').value.trim()
  };
  const note = $('#missionFormNote');
  if (payload.title.length < 3 || payload.objective.length < 8 || payload.expectedProof.length < 3) {
    note.textContent = 'Titre, objectif et preuve attendue sont obligatoires.';
    showToast('Mission refusée : preuve attendue obligatoire.');
    return;
  }
  try {
    if (state.api) {
      const response = await fetch('/api/missions', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(payload) });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || 'Création refusée.');
      state.missions.unshift(data.mission);
      note.textContent = 'Mission persistée côté serveur.';
    } else {
      const now = new Date();
      const id = (crypto && typeof crypto.randomUUID === 'function') ? crypto.randomUUID() : 'm-' + now.getTime() + '-' + Math.random().toString(16).slice(2);
      state.missions.unshift(Object.assign({ id, status: 'a_verifier', proof: null, blocker: null, createdAt: now.toISOString(), updatedAt: now.toISOString(), lastCheckedAt: null, checkCount: 0, nextCheckAt: new Date(now.getTime() + 15 * 60 * 1000).toISOString() }, payload));
      saveLocalMissions();
      note.textContent = 'Mission enregistrée dans ce navigateur (mode statique).';
    }
    $('#missionForm').reset();
    renderMissions();
    showToast('Mission enregistrée avec une preuve attendue.');
  } catch (error) {
    note.textContent = error.message;
    showToast('Création refusée : ' + error.message);
  }
}
async function handleAction(button) {
  const card = button.closest('.mission-card');
  const id = card && card.dataset.id;
  const mission = state.missions.find((item) => item.id === id);
  if (!mission) return;
  const action = button.dataset.action;
  const input = card.querySelector('.mission-input');
  const value = input ? input.value.trim() : '';
  const next = action === 'start' || action === 'resume' ? 'en_cours' : action === 'done' ? 'fait' : 'bloque';
  if (!(ALLOWED[mission.status] || []).includes(next)) { showToast('Transition refusée depuis ce statut.'); return; }
  if (next === 'fait' && value.length < 3) { showToast('Preuve requise : pas de preuve, pas de mission terminée.'); return; }
  if (next === 'bloque' && value.length < 3) { showToast('Indiquez le motif du blocage dans le champ.'); return; }
  try {
    if (state.api) {
      const body = { status: next };
      if (next === 'fait') body.proof = value;
      if (next === 'bloque') body.blocker = value;
      const response = await fetch('/api/missions/' + encodeURIComponent(id) + '/status', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || 'Mise à jour refusée.');
      state.missions = state.missions.map((item) => item.id === id ? data.mission : item);
    } else {
      mission.status = next;
      mission.updatedAt = new Date().toISOString();
      if (next === 'fait') { mission.proof = value; mission.blocker = null; }
      if (next === 'bloque') mission.blocker = value;
      if (next === 'en_cours') mission.blocker = null;
      saveLocalMissions();
    }
    renderMissions();
    showToast(next === 'fait' ? 'Mission terminée avec preuve.' : next === 'bloque' ? 'Mission marquée bloquée.' : 'Mission en cours.');
  } catch (error) { showToast(error.message); }
}
async function refreshMissions() {
  await loadMissions();
  renderMissions();
  showToast(state.api ? 'Journal serveur rechargé.' : 'Journal local rechargé.');
}
function bindEvents() {
  $('#filters').addEventListener('click', (event) => {
    const button = event.target.closest('.filter-btn');
    if (!button) return;
    state.filter = button.dataset.filter;
    document.querySelectorAll('#filters .filter-btn').forEach((entry) => entry.classList.toggle('active', entry === button));
    renderCatalog();
  });
  $('#nicheSearch').addEventListener('input', (event) => { state.search = event.target.value; renderCatalog(); });
  $('#opportunityGrid').addEventListener('click', (event) => {
    const button = event.target.closest('.pick-opp');
    if (!button) return;
    const item = state.items.find((entry) => entry.id === button.dataset.id);
    if (!item) return;
    $('#missionOpportunity').value = item.id;
    $('#missionTitle').value = 'Vérifier ' + item.name;
    $('#missionObjective').value = 'Lire les conditions officielles de ' + item.name + ' et noter le seuil, le délai et la limite constatée.';
    $('#missionProof').value = 'Lien officiel + capture de la condition vérifiée';
    $('#missionTitle').focus();
    document.getElementById('missions').scrollIntoView({ behavior: 'smooth', block: 'start' });
  });
  $('#missionForm').addEventListener('submit', submitMission);
  $('#missionList').addEventListener('click', (event) => {
    const button = event.target.closest('button[data-action]');
    if (button) handleAction(button);
  });
  $('#refreshMissions').addEventListener('click', refreshMissions);
}
async function initNiche() {
  if (!$('#opportunityGrid')) return;
  bindEvents();
  await detectBackend();
  await Promise.all([loadCatalog(), loadMissions()]);
  renderMissions();
}
initNiche();
