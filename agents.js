const state = { api: false, status: null, registry: null };
const $ = (sel) => document.querySelector(sel);
const esc = (value) => String(value == null ? '' : value).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const STATE_META = {
  active_whatsapp: { label: 'Actif via Twin WhatsApp', cls: 'ok' },
  active_local: { label: 'Local actif', cls: 'ok' },
  configured: { label: 'Prêt : clé serveur détectée', cls: 'ok' },
  needs_key: { label: 'Clé requise', cls: 'warn' },
  key_detected: { label: 'Clé détectée · adaptateur non branché', cls: 'warn' },
  not_linked: { label: 'Non lié', cls: 'off' },
  unavailable: { label: 'Indisponible', cls: 'off' },
  unknown: { label: 'Inconnu', cls: 'off' }
};
function metaFor(status) { return STATE_META[status] || { label: status || 'Inconnu', cls: 'off' }; }
function showToast(message) {
  const toast = $('#agentToast');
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
async function detectBackend() {
  const line = $('#agentStatusLine');
  const bar = $('#agentReadiness');
  try {
    const status = await fetchJson('/api/agent/status');
    if (status && status.ok && status.name === 'AXON RELAIS') {
      state.api = true;
      state.status = status;
      const loop = status.scheduler && status.scheduler.running;
      const configured = Array.isArray(status.providersConfigured) ? status.providersConfigured : [];
      line.textContent = 'Backend joignable. ' + (loop ? 'Boucle de suivi active (dernier contrôle : ' + (status.scheduler.lastTickAt || 'en attente') + ').' : 'Boucle arrêtée : lancer node server.mjs --loop pour le suivi planifié.') + ' Fournisseurs prêts : ' + (configured.length ? configured.join(', ') : 'aucun') + '.';
      bar.style.width = loop ? '78%' : '58%';
      return;
    }
  } catch {}
  state.api = false;
  state.status = null;
  line.textContent = 'Mode statique GitHub Pages : registre consultable, aucun agent externe ni service 24/7 actif ici. Le backend Node doit tourner sur une machine ou un hébergeur.';
  bar.style.width = '42%';
}
async function loadRegistry() {
  try {
    if (state.api) {
      state.registry = await fetchJson('/api/agents');
      return;
    }
    state.registry = await fetchJson('./agents.json');
  } catch (error) {
    $('#agentsSummary').textContent = 'Registre indisponible : ' + error.message;
    console.error(error);
  }
}
function renderAgents() {
  if (!state.registry) return;
  const providers = (state.registry.providers || []).map((provider) => Object.assign({}, provider, { status: provider.status || provider.state || 'unknown' }));
  const providerById = new Map(providers.map((provider) => [provider.id, provider]));
  const agents = state.registry.agents || [];
  const activeAgents = agents.filter((agent) => ['active_whatsapp', 'active_local', 'configured'].includes(agent.providerStatus || (providerById.get(agent.provider) || {}).status || (providerById.get(agent.provider) || {}).state));
  const waitingAgents = agents.filter((agent) => ['needs_key', 'key_detected', 'not_linked', 'unavailable'].includes(agent.providerStatus || (providerById.get(agent.provider) || {}).status || (providerById.get(agent.provider) || {}).state));
  $('#agentsSummary').textContent = agents.length + ' rôles · ' + activeAgents.length + ' actifs via Twin ou le moteur local · ' + waitingAgents.length + ' en attente de clé ou de liaison';
  $('#agentGrid').innerHTML = agents.map((agent) => {
    const provider = providerById.get(agent.provider) || {};
    const status = agent.providerStatus || provider.status || provider.state || 'unknown';
    const meta = metaFor(status);
    return '<article class="agent-card"><span class="state-pill ' + esc(meta.cls) + '">' + esc(meta.label) + '</span><h3>' + esc(agent.name) + '</h3><p class="agent-role">' + esc(agent.role) + '</p><p class="agent-io"><strong>Entrée :</strong> ' + esc(agent.input) + '<br><strong>Sortie :</strong> ' + esc(agent.output) + '</p><p class="agent-note">' + esc(provider.name || agent.provider) + ' · ' + esc(agent.statusNote) + '</p></article>';
  }).join('');
  $('#providerGrid').innerHTML = providers.map((provider) => {
    const meta = metaFor(provider.status);
    const envLine = provider.env ? '<p><strong>Variable serveur :</strong> ' + esc(provider.env) + (provider.secretPresent ? ' (présente, valeur jamais affichée)' : ' (absente)') + '</p>' : '';
    return '<article class="provider-card"><div class="provider-head"><strong>' + esc(provider.name) + '</strong><span class="state-pill ' + esc(meta.cls) + '">' + esc(meta.label) + '</span></div><p>' + esc(provider.note) + '</p>' + envLine + '</article>';
  }).join('');
  updateAiPanel(providers);
}
function updateAiPanel(providers) {
  const note = $('#aiModeNote');
  const button = $('#aiPlanBtn');
  const gemini = providers.find((provider) => provider.id === 'gemini');
  const ready = state.api && gemini && ['configured', 'key_detected'].includes(gemini.status || gemini.state);
  if (!state.api) {
    note.textContent = 'Mode statique : aucun backend joignable. L\'appel IA est désactivé; aucune clé ne doit être saisie dans le navigateur.';
    button.disabled = true;
  } else if (ready && gemini.status === 'configured') {
    note.textContent = 'Clé Gemini détectée côté serveur. L\'appel réel n\'est tenté qu\'après votre clic. N\'envoyez aucune donnée personnelle, aucun secret ni mot de passe.';
    button.disabled = false;
  } else {
    note.textContent = 'Backend joignable, mais GEMINI_API_KEY est absente. Aucun appel IA n\'est effectué ni simulé.';
    button.disabled = true;
  }
}
async function requestPlan() {
  const task = $('#aiTask').value.trim();
  const output = $('#aiPlanOutput');
  const button = $('#aiPlanBtn');
  if (task.length < 8) { showToast('Décrivez la tâche en 8 caractères minimum.'); return; }
  button.disabled = true;
  output.hidden = false;
  output.textContent = 'Appel Gemini en cours...';
  try {
    const data = await fetchJson('/api/ai/plan', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ task }) });
    output.textContent = data.plan + '\n\n' + (data.note || '');
    showToast('Réponse Gemini reçue : à vérifier avant usage.');
  } catch (error) {
    output.textContent = 'Aucun plan généré : ' + error.message;
    showToast('Appel IA non réalisé : ' + error.message);
  } finally { button.disabled = false; }
}
async function initAgents() {
  if (!$('#agentGrid')) return;
  $('#aiPlanBtn').addEventListener('click', requestPlan);
  await detectBackend();
  await loadRegistry();
  renderAgents();
}
initAgents();
