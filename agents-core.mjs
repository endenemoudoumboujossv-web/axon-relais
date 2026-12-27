import fs from 'node:fs';
import path from 'node:path';
import { randomUUID } from 'node:crypto';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
export const AGENT_VERSION = '1.0.0';
export const MISSION_STATUSES = ['a_verifier', 'en_cours', 'fait', 'bloque'];
const ALLOWED_TRANSITIONS = {
  a_verifier: ['en_cours', 'bloque'],
  en_cours: ['fait', 'bloque'],
  fait: [],
  bloque: ['en_cours']
};

function iso(date) { return date.toISOString(); }
function cleanText(value, max) { return typeof value === 'string' ? value.trim().slice(0, max) : ''; }

function defaultState() {
  return {
    version: 1,
    createdAt: new Date().toISOString(),
    scheduler: { ticks: 0, lastTickAt: null, intervalMs: null },
    missions: []
  };
}

export function createAgentRuntime(options = {}) {
  const rootDir = options.rootDir || __dirname;
  const dataDir = options.dataDir || process.env.AXON_DATA_DIR || path.join(rootDir, 'data');
  const env = options.env || process.env;
  const clock = options.now || (() => new Date());
  const fetchImpl = options.fetchImpl || globalThis.fetch;
  const stateFile = path.join(dataDir, 'state.json');
  fs.mkdirSync(dataDir, { recursive: true });
  let loopTimer = null;
  let loopIntervalMs = null;

  const readJsonFile = (name) => JSON.parse(fs.readFileSync(path.join(rootDir, name), 'utf8'));
  const loadOpportunities = () => readJsonFile('opportunities.json');
  const loadAgents = () => readJsonFile('agents.json');

  function loadState() {
    if (!fs.existsSync(stateFile)) return defaultState();
    try {
      const parsed = JSON.parse(fs.readFileSync(stateFile, 'utf8'));
      if (!parsed || typeof parsed !== 'object') return defaultState();
      return {
        version: 1,
        createdAt: parsed.createdAt || iso(clock()),
        scheduler: Object.assign({ ticks: 0, lastTickAt: null, intervalMs: null }, parsed.scheduler || {}),
        missions: Array.isArray(parsed.missions) ? parsed.missions : []
      };
    } catch {
      return defaultState();
    }
  }

  let state = loadState();
  function saveState() {
    const tmp = stateFile + '.tmp';
    fs.writeFileSync(tmp, JSON.stringify(state, null, 2), 'utf8');
    fs.renameSync(tmp, stateFile);
  }

  function providerStatuses() {
    const doc = loadAgents();
    return doc.providers.map((provider) => {
      const configured = Boolean(provider.env && env[provider.env]);
      let status = provider.state;
      if (provider.env && configured) status = provider.id === 'gemini' ? 'configured' : 'key_detected';
      return Object.assign({}, provider, {
        status,
        secretPresent: Boolean(provider.env && configured)
      });
    });
  }

  function getAgentsPayload() {
    const doc = loadAgents();
    const providers = providerStatuses();
    const byId = new Map(providers.map((p) => [p.id, p]));
    const agents = doc.agents.map((agent) => {
      const provider = byId.get(agent.provider);
      return Object.assign({}, agent, { providerStatus: provider ? provider.status : 'unknown' });
    });
    return {
      updatedAt: doc.updatedAt,
      purpose: doc.purpose,
      rules: doc.rules,
      providers,
      agents
    };
  }

  function getStatus() {
    const providers = providerStatuses();
    const configured = providers.filter((p) => p.status === 'configured').map((p) => p.id);
    return {
      ok: true,
      name: 'AXON RELAIS',
      version: AGENT_VERSION,
      mode: 'local-first',
      alwaysOn: Boolean(loopTimer),
      note: 'Le mode local est deterministe. Un hebergeur ou un processus --loop est requis pour un service permanent.',
      providersConfigured: configured,
      scheduler: {
        running: Boolean(loopTimer),
        intervalMs: loopTimer ? loopIntervalMs : state.scheduler.intervalMs,
        ticks: state.scheduler.ticks || 0,
        lastTickAt: state.scheduler.lastTickAt || null
      },
      missions: state.missions.length,
      storage: 'json-local'
    };
  }

  function validateNewMission(body) {
    if (!body || typeof body !== 'object') return { error: 'Corps JSON attendu.' };
    const title = cleanText(body.title, 140);
    const objective = cleanText(body.objective, 2400);
    const expectedProof = cleanText(body.expectedProof, 600);
    const opportunityId = cleanText(body.opportunityId, 80) || null;
    if (title.length < 3) return { error: 'Le titre doit contenir au moins 3 caracteres.' };
    if (objective.length < 8) return { error: 'L\'objectif doit contenir au moins 8 caracteres.' };
    if (expectedProof.length < 3) return { error: 'La preuve attendue est obligatoire pour creer la mission.' };
    if (opportunityId) {
      const found = loadOpportunities().items.some((item) => item.id === opportunityId);
      if (!found) return { error: 'Opportunite inconnue.' };
    }
    return { title, objective, expectedProof, opportunityId };
  }

  function createMission(body) {
    const valid = validateNewMission(body);
    if (valid.error) return { status: 400, payload: { error: valid.error } };
    const now = clock();
    const mission = {
      id: randomUUID(),
      title: valid.title,
      objective: valid.objective,
      expectedProof: valid.expectedProof,
      opportunityId: valid.opportunityId,
      status: 'a_verifier',
      proof: null,
      blocker: null,
      createdAt: iso(now),
      updatedAt: iso(now),
      lastCheckedAt: null,
      checkCount: 0,
      nextCheckAt: iso(new Date(now.getTime() + 15 * 60 * 1000))
    };
    state.missions.unshift(mission);
    saveState();
    return { status: 201, payload: { mission, mode: loopTimer ? 'loop' : 'local' } };
  }

  function updateMission(id, body) {
    const mission = state.missions.find((item) => item.id === id);
    if (!mission) return { status: 404, payload: { error: 'Mission introuvable.' } };
    if (!body || typeof body !== 'object') return { status: 400, payload: { error: 'Corps JSON attendu.' } };
    const nextStatus = cleanText(body.status, 30);
    if (!MISSION_STATUSES.includes(nextStatus)) {
      return { status: 400, payload: { error: 'Statut invalide. Utilisez a_verifier, en_cours, fait ou bloque.' } };
    }
    if (mission.status === nextStatus) {
      return { status: 200, payload: { mission, unchanged: true } };
    }
    const allowed = ALLOWED_TRANSITIONS[mission.status] || [];
    if (!allowed.includes(nextStatus)) {
      return { status: 409, payload: { error: 'Transition refusee: ' + mission.status + ' -> ' + nextStatus + '.' } };
    }
    if (nextStatus === 'fait') {
      const proof = cleanText(body.proof, 1200);
      if (proof.length < 3) {
        return { status: 400, payload: { error: 'Preuve requise: pas de preuve, pas de mission terminee.' } };
      }
      mission.proof = proof;
      mission.blocker = null;
    }
    if (nextStatus === 'bloque') {
      const blocker = cleanText(body.blocker, 600);
      if (blocker.length < 3) {
        return { status: 400, payload: { error: 'Indiquez le blocage constate.' } };
      }
      mission.blocker = blocker;
    }
    mission.status = nextStatus;
    mission.updatedAt = iso(clock());
    if (nextStatus === 'en_cours') mission.blocker = null;
    saveState();
    return { status: 200, payload: { mission } };
  }

  function runTick() {
    const now = clock();
    const nowMs = now.getTime();
    let checked = 0;
    for (const mission of state.missions) {
      if (!['a_verifier', 'en_cours'].includes(mission.status)) continue;
      const due = !mission.nextCheckAt || Date.parse(mission.nextCheckAt) <= nowMs;
      if (!due) continue;
      mission.lastCheckedAt = iso(now);
      mission.checkCount = (mission.checkCount || 0) + 1;
      mission.nextCheckAt = iso(new Date(nowMs + 60 * 60 * 1000));
      checked += 1;
    }
    state.scheduler.ticks = (state.scheduler.ticks || 0) + 1;
    state.scheduler.lastTickAt = iso(now);
    state.scheduler.intervalMs = loopTimer ? loopIntervalMs : state.scheduler.intervalMs;
    saveState();
    return {
      ok: true,
      ranAt: iso(now),
      checked,
      pending: state.missions.filter((m) => ['a_verifier', 'en_cours'].includes(m.status)).length,
      ticks: state.scheduler.ticks,
      note: 'Controle de suivi uniquement: aucune IA externe appelee, aucun message envoye.'
    };
  }

  async function planWithGemini(task) {
    const key = env.GEMINI_API_KEY;
    if (!key) {
      return { status: 503, payload: { error: 'GEMINI_API_KEY absente cote serveur. Aucun appel IA effectue.' } };
    }
    if (typeof fetchImpl !== 'function') {
      return { status: 501, payload: { error: 'fetch indisponible dans ce runtime Node.' } };
    }
    const model = env.GEMINI_MODEL || 'gemini-2.5-flash';
    const prompt = 'Tu es l\'agent Analyste de AXON RELAIS. Transforme la demande suivante en plan de 4 etapes maximum. Pour chaque etape: action, livrable, preuve attendue. Refuse toute promesse de revenu ou de resultat non garanti. Ne propose aucune action illegale, mensongere ou intrusive. Reponds en francais. Demande: ' + task;
    const url = 'https://generativelanguage.googleapis.com/v1beta/models/' + encodeURIComponent(model) + ':generateContent?key=' + encodeURIComponent(key);
    try {
      const response = await fetchImpl(url, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ contents: [{ role: 'user', parts: [{ text: prompt }] }], generationConfig: { temperature: 0.2, maxOutputTokens: 700 } })
      });
      const text = await response.text();
      let data = null;
      try { data = JSON.parse(text); } catch {}
      if (!response.ok) {
        const message = data && data.error && data.error.message ? String(data.error.message).slice(0, 240) : 'HTTP ' + response.status;
        return { status: 502, payload: { error: 'Appel Gemini echoue: ' + message } };
      }
      const parts = data && data.candidates && data.candidates[0] && data.candidates[0].content && data.candidates[0].content.parts;
      const plan = Array.isArray(parts) ? parts.map((p) => p.text || '').join('').trim() : '';
      if (!plan) return { status: 502, payload: { error: 'Reponse Gemini vide.' } };
      state.scheduler.lastAiCallAt = iso(clock());
      saveState();
      return { status: 200, payload: { ok: true, provider: 'gemini', model, plan, note: 'Reponse brute d\'un modele externe: verifier avant usage.' } };
    } catch (error) {
      return { status: 502, payload: { error: 'Appel Gemini impossible: ' + String(error.message || error).slice(0, 200) } };
    }
  }

  function startLoop(intervalMs) {
    const safeInterval = Math.max(30_000, Number(intervalMs) || 900_000);
    if (loopTimer) clearInterval(loopTimer);
    loopIntervalMs = safeInterval;
    state.scheduler.intervalMs = safeInterval;
    loopTimer = setInterval(() => {
      try { runTick(); } catch (error) { console.error('Tick AXON impossible:', error.message || error); }
    }, safeInterval);
    if (typeof loopTimer.unref === 'function') loopTimer.unref();
    return loopTimer;
  }

  function stopLoop() {
    if (loopTimer) clearInterval(loopTimer);
    loopTimer = null;
    return true;
  }

  async function handleRequest(method, pathname, readJson) {
    if (pathname === '/api/opportunities' && method === 'GET') {
      return { status: 200, payload: loadOpportunities() };
    }
    if (pathname === '/api/agents' && method === 'GET') {
      return { status: 200, payload: getAgentsPayload() };
    }
    if ((pathname === '/api/agent/status' || pathname === '/api/status') && method === 'GET') {
      return { status: 200, payload: getStatus() };
    }
    if (pathname === '/api/missions' && method === 'GET') {
      return { status: 200, payload: { items: state.missions, count: state.missions.length } };
    }
    if (pathname === '/api/missions' && method === 'POST') {
      let body;
      try { body = await readJson(); }
      catch (error) {
        if (error && error.code === 'BODY_TOO_LARGE') return { status: 413, payload: { error: 'Mission trop volumineuse.' } };
        return { status: 400, payload: { error: 'Corps JSON invalide ou vide.' } };
      }
      return createMission(body);
    }
    const missionMatch = pathname.match(/^\/api\/missions\/([0-9a-f-]{36})\/status$/i);
    if (missionMatch && method === 'POST') {
      let body;
      try { body = await readJson(); }
      catch { return { status: 400, payload: { error: 'Corps JSON invalide ou vide.' } }; }
      return updateMission(missionMatch[1], body);
    }
    if (pathname === '/api/tick' && method === 'POST') {
      return { status: 200, payload: runTick() };
    }
    if (pathname === '/api/ai/plan' && method === 'POST') {
      let body;
      try { body = await readJson(); }
      catch { return { status: 400, payload: { error: 'Corps JSON invalide ou vide.' } }; }
      const task = cleanText(body.task, 1800);
      if (task.length < 8) return { status: 400, payload: { error: 'Decrivez la tache en 8 caracteres minimum.' } };
      return planWithGemini(task);
    }
    return null;
  }

  return {
    stateFile,
    loadState: () => state,
    getStatus,
    getAgentsPayload,
    loadOpportunities,
    createMission,
    updateMission,
    runTick,
    planWithGemini,
    startLoop,
    stopLoop,
    handleRequest
  };
}
