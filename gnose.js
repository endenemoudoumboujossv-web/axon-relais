const $ = (sel) => document.querySelector(sel);
const esc = (value) => String(value == null ? '' : value).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const state = { data: null, agents: null };
async function fetchJson(url) {
  const response = await fetch(url, { cache: 'no-store' });
  if (!response.ok) throw new Error('HTTP ' + response.status);
  return response.json();
}
function link(url, label, cls = 'btn secondary') {
  return '<a class="' + cls + '" href="' + esc(url) + '" target="_blank" rel="noopener noreferrer">' + esc(label) + '</a>';
}
function academyState(value) {
  if (value === 'en ligne') return 'ok';
  if (value === 'à documenter') return 'warn';
  return 'off';
}
function renderAcademies() {
  $('#academyGrid').innerHTML = state.data.academies.map((item) => {
    const badge = '<span class="state-pill ' + academyState(item.state) + '">' + esc(item.state) + '</span>';
    const actions = item.url ? '<div class="opp-actions">' + link(item.url, 'Ouvrir l\'académie') + (item.secondUrl ? link(item.secondUrl, 'Version hologramme') : '') + '</div>' : '<p class="opp-kind"><strong>Aucun lien public vérifié.</strong></p>';
    return '<article class="opp-card"><div class="opp-top">' + badge + '<span class="badge">' + esc(item.provider) + '</span></div><div><h3>' + esc(item.name) + '</h3><p class="opp-kind">' + esc(item.duration) + ' · ' + esc(item.result) + '</p></div><p class="opp-limit">' + esc(item.note) + '</p>' + actions + '</article>';
  }).join('');
}
function renderCourses() {
  $('#courseGrid').innerHTML = state.data.courses.map((item) =>
    '<article class="opp-card"><div class="opp-top"><span class="badge ok">' + esc(item.cost) + '</span><span class="badge">' + esc(item.provider) + '</span></div><div><h3>' + esc(item.name) + '</h3><p class="opp-kind">' + esc(item.result) + '</p></div><dl class="opp-facts"><div><dt>Durée</dt><dd>' + esc(item.duration) + '</dd></div><div><dt>Langue</dt><dd>' + esc(item.language) + '</dd></div></dl><p class="opp-source">Source consignée le ' + esc(item.checked) + ' · vérifier les conditions avant inscription.</p><div class="opp-actions">' + link(item.url, 'Ouvrir le cours') + '</div></article>'
  ).join('');
}
function renderCertifications() {
  $('#certGrid').innerHTML = state.data.certifications.map((item) =>
    '<article class="opp-card"><div class="opp-top"><span class="badge warn">Payant · externe</span><span class="badge">' + esc(item.price) + '</span></div><div><h3>' + esc(item.name) + '</h3><p class="opp-kind">' + esc(item.duration) + ' · ' + esc(item.language) + '</p></div><p class="opp-limit">' + esc(item.note) + '</p><div class="opp-actions">' + link(item.url, 'Page officielle') + '</div></article>'
  ).join('');
}
function renderAids() {
  $('#aidGrid').innerHTML = state.data.aids.map((item) =>
    '<article class="provider-card"><div class="provider-head"><strong>' + esc(item.name) + '</strong><span class="state-pill warn">À vérifier</span></div><p>' + esc(item.organization) + ' · ' + esc(item.note) + '</p><p><a class="gnose-link" href="' + esc(item.url) + '" target="_blank" rel="noopener noreferrer">Consulter le dispositif officiel</a></p></article>'
  ).join('');
}
function renderPortals() {
  $('#portalGrid').innerHTML = state.data.openPortals.map((item) =>
    '<article class="agent-card"><span class="state-pill ok">Portail libre</span><h3>' + esc(item.name) + '</h3><p class="agent-role">' + esc(item.domain) + '</p><p class="agent-io">' + esc(item.note) + '</p><div class="opp-actions">' + link(item.url, 'Ouvrir le portail', 'gnose-link') + '</div></article>'
  ).join('');
}
const PROVIDER_META = {
  active_whatsapp: ['Actif via Twin WhatsApp', 'ok'],
  active_local: ['Local actif', 'ok'],
  configured: ['Clé serveur détectée', 'ok'],
  needs_key: ['Clé requise', 'warn'],
  key_detected: ['Clé détectée · adaptateur non branché', 'warn'],
  not_linked: ['Non lié', 'off'],
  unavailable: ['Indisponible', 'off']
};
function renderAi() {
  const providers = (state.agents && state.agents.providers ? state.agents.providers : []).map((p) => Object.assign({}, p, { status: p.status || p.state || 'unknown' }));
  $('#gnoseAiGrid').innerHTML = providers.map((provider) => {
    const meta = PROVIDER_META[provider.status] || [provider.status, 'off'];
    const env = provider.env ? ' · variable serveur : ' + provider.env : '';
    return '<article class="provider-card"><div class="provider-head"><strong>' + esc(provider.name) + '</strong><span class="state-pill ' + meta[1] + '">' + esc(meta[0]) + '</span></div><p>' + esc(provider.note) + esc(env) + '</p></article>';
  }).join('');
}
function renderPortfolio() {
  $('#portfolioGrid').innerHTML = state.data.portfolio.map((item) =>
    '<article class="opp-card"><div class="opp-top"><span class="badge">Projet existant</span><span class="badge off">Lien public</span></div><div><h3>' + esc(item.name) + '</h3><p class="opp-kind">' + esc(item.role) + '</p></div><div class="opp-actions">' + link(item.url, 'Ouvrir le projet') + '</div></article>'
  ).join('');
}
async function initGnose() {
  if (!$('#academyGrid')) return;
  try {
    state.data = await fetchJson('./gnose.json');
    try { state.agents = await fetchJson('/api/agents'); }
    catch { state.agents = await fetchJson('./agents.json'); }
    renderAcademies(); renderCourses(); renderCertifications(); renderAids(); renderPortals(); renderAi(); renderPortfolio();
    const activeProviders = (state.agents.providers || []).filter((p) => ['active_whatsapp', 'active_local', 'configured'].includes(p.status || p.state)).length;
    $('#gnoseStatus').textContent = state.data.academies.length + ' académies ou actifs pédagogiques · ' + state.data.courses.length + ' cours gratuits · ' + state.data.certifications.length + ' certifications externes payantes · ' + state.data.portfolio.length + ' projets liés. Twin et le moteur local sont les seuls actifs confirmés (' + activeProviders + ' sources). Aucun diplôme maison.';
    $('#gnoseReadiness').style.width = '66%';
  } catch (error) {
    $('#gnoseStatus').textContent = 'Référentiel indisponible : ' + error.message;
    console.error(error);
  }
}
initGnose();
