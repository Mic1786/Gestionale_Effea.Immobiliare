// Local workspace data only. Identity fields are presentation data, not accounts.
export const WORKSPACE_STATE_KEY = 'effea.workspaces.v2';
export const LEGACY_WORKSPACE_KEY = 'abita.workspace.v1';
export const WORKSPACE_KINDS = Object.freeze(['Personale', 'Azienda', 'Cliente']);
export const MAX_WORKSPACES = 30;
export const MAX_CLIENTS = 100;
const MAX_PROJECTS = 200;
const DEFAULT_PROFILE = Object.freeze({ name: 'Michele', surname: '', email: '', role: 'Investitore' });
const ID_PATTERN = /^[a-zA-Z0-9_-]{1,100}$/;

export class WorkspaceStateError extends Error {
  constructor(message, code = 'INVALID_STATE', cause) {
    super(message, cause ? { cause } : undefined);
    this.name = 'WorkspaceStateError';
    this.code = code;
  }
}

function fail(message, code) { throw new WorkspaceStateError(message, code); }
function isObject(value) { return value !== null && typeof value === 'object' && !Array.isArray(value); }
function text(value, label, max, required = false) {
  if (value === undefined || value === null) value = '';
  if (typeof value !== 'string') fail(`${label}: inserisci un testo valido.`, 'INVALID_FIELD');
  const cleaned = value.replace(/[\u0000-\u001f\u007f]/g, '').trim();
  if (required && !cleaned) fail(`${label}: il campo è obbligatorio.`, 'REQUIRED_FIELD');
  if (cleaned.length > max) fail(`${label}: usa al massimo ${max} caratteri.`, 'FIELD_TOO_LONG');
  return cleaned;
}
function identifier(value) {
  if (typeof value !== 'string' || !ID_PATTERN.test(value)) fail('Identificativo workspace non valido.', 'INVALID_ID');
  return value;
}
function profileData(raw = {}) {
  if (!isObject(raw)) fail('Profilo non valido.', 'INVALID_PROFILE');
  return {
    name: text(raw.name === undefined ? DEFAULT_PROFILE.name : raw.name, 'Nome', 80, true),
    surname: text(raw.surname, 'Cognome', 80),
    email: text(raw.email, 'Email', 200),
    role: text(raw.role === undefined ? DEFAULT_PROFILE.role : raw.role, 'Ruolo', 80),
  };
}
function projectsData(raw) {
  if (!Array.isArray(raw) || raw.length > MAX_PROJECTS) fail('Archivio progetti non valido: il limite è di 200 progetti per workspace.', 'INVALID_PROJECTS');
  // Project schemas are validated by the app. Do not regenerate IDs during migration.
  try { return structuredClone(raw); }
  catch (cause) { throw new WorkspaceStateError('I progetti non possono essere copiati.', 'INVALID_PROJECTS', cause); }
}
function clientData(raw, projects) {
  if (!isObject(raw)) fail('Cliente non valido.', 'INVALID_CLIENT');
  if (typeof raw.id !== 'string' || !ID_PATTERN.test(raw.id)) fail('Identificativo cliente non valido.', 'INVALID_CLIENT_ID');
  const email = text(raw.email, 'Email cliente', 200, true).toLowerCase();
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) fail('Inserisci un indirizzo email cliente valido.', 'INVALID_EMAIL');
  const permission = raw.permission === undefined ? 'viewer' : raw.permission;
  if (!['viewer', 'editor'].includes(permission)) fail('Permesso cliente non valido.', 'INVALID_PERMISSION');
  const projectIds = raw.projectIds === undefined ? [] : raw.projectIds;
  if (!Array.isArray(projectIds) || projectIds.length > MAX_PROJECTS || projectIds.some(id => typeof id !== 'string' || !ID_PATTERN.test(id)) || new Set(projectIds).size !== projectIds.length) fail('Selezione progetti cliente non valida.', 'INVALID_PROJECT_SCOPE');
  const existingIds = new Set(projects.map(project => project?.id));
  if (projectIds.some(id => !existingIds.has(id))) fail('Assegna al cliente solo progetti presenti in questo workspace.', 'INVALID_PROJECT_SCOPE');
  const active = raw.active === undefined ? true : raw.active;
  if (typeof active !== 'boolean') fail('Stato cliente non valido.', 'INVALID_CLIENT_STATUS');
  if (typeof raw.createdAt !== 'string' || !Number.isFinite(Date.parse(raw.createdAt))) fail('Data di creazione cliente non valida.', 'INVALID_DATE');
  return {
    id: raw.id, name: text(raw.name, 'Nome cliente', 120, true), email,
    company: text(raw.company, 'Azienda cliente', 120), phone: text(raw.phone, 'Telefono cliente', 60),
    description: text(raw.description, 'Note cliente', 600), permission, projectIds: [...projectIds], active, createdAt: raw.createdAt,
  };
}
function clientsData(raw, projects) {
  if (raw === undefined) return [];
  if (!Array.isArray(raw) || raw.length > MAX_CLIENTS) fail('Puoi gestire al massimo 100 clienti per workspace.', 'CLIENT_LIMIT');
  const clients = raw.map(client => clientData(client, projects));
  if (new Set(clients.map(client => client.id)).size !== clients.length) fail('L’archivio contiene identificativi cliente duplicati.', 'DUPLICATE_CLIENT_ID');
  if (new Set(clients.map(client => client.email)).size !== clients.length) fail('Questa email è già associata a un cliente del workspace.', 'DUPLICATE_CLIENT_EMAIL');
  return clients;
}
function workspaceData(raw) {
  if (!isObject(raw)) fail('Workspace non valido.', 'INVALID_WORKSPACE');
  if (!WORKSPACE_KINDS.includes(raw.kind)) fail('Scegli un tipo di workspace valido.', 'INVALID_KIND');
  if (typeof raw.createdAt !== 'string' || !Number.isFinite(Date.parse(raw.createdAt))) fail('Data di creazione workspace non valida.', 'INVALID_DATE');
  const projects = projectsData(raw.projects);
  return {
    id: identifier(raw.id),
    name: text(raw.name, 'Nome workspace', 80, true),
    kind: raw.kind,
    description: text(raw.description, 'Descrizione', 600),
    ownerName: text(raw.ownerName, 'Intestatario', 120),
    createdAt: raw.createdAt,
    projects,
    clients: clientsData(raw.clients, projects),
  };
}
function newId() {
  if (typeof globalThis.crypto?.randomUUID === 'function') return globalThis.crypto.randomUUID();
  return `workspace_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 14)}`;
}

/** Return a validated, detached copy; malformed v2 data is never silently replaced. */
export function normalizeWorkspaceState(raw) {
  if (!isObject(raw) || raw.version !== 2) fail('Formato archivio workspace non valido.', 'INVALID_VERSION');
  if (!Array.isArray(raw.workspaces) || !raw.workspaces.length || raw.workspaces.length > MAX_WORKSPACES) fail('L’archivio deve contenere da 1 a 30 workspace.', 'INVALID_WORKSPACES');
  const workspaces = raw.workspaces.map(workspaceData);
  if (new Set(workspaces.map(workspace => workspace.id)).size !== workspaces.length) fail('L’archivio contiene identificativi workspace duplicati.', 'DUPLICATE_ID');
  const activeWorkspaceId = identifier(raw.activeWorkspaceId);
  if (!workspaces.some(workspace => workspace.id === activeWorkspaceId)) fail('Il workspace attivo non è presente nell’archivio.', 'MISSING_ACTIVE');
  return { version: 2, profile: profileData(raw.profile), activeWorkspaceId, workspaces };
}

/** Migrate the old project array without touching the original stored archive. */
export function createWorkspaceState(legacyProjects = [], profile = {}) {
  const id = newId();
  return normalizeWorkspaceState({
    version: 2,
    profile,
    activeWorkspaceId: id,
    workspaces: [{ id, name: 'Effea Immobiliare', kind: 'Azienda', description: '', ownerName: '', createdAt: new Date().toISOString(), projects: legacyProjects }],
  });
}

/** Return the canonical workspace reference, suitable for the app's project editor. */
export function getActiveWorkspace(state) {
  const workspace = state?.workspaces?.find(item => item.id === state.activeWorkspaceId);
  if (!workspace) fail('Workspace attivo non disponibile.', 'MISSING_ACTIVE');
  return workspace;
}

/** All mutations return detached state and leave their inputs unchanged. */
export function addWorkspace(state, { name, kind = 'Personale', description = '', ownerName = '' } = {}) {
  const next = normalizeWorkspaceState(state);
  if (next.workspaces.length >= MAX_WORKSPACES) fail('Puoi creare al massimo 30 workspace.', 'WORKSPACE_LIMIT');
  let id = newId();
  while (next.workspaces.some(workspace => workspace.id === id)) id = newId();
  next.workspaces.push(workspaceData({ id, name, kind, description, ownerName, createdAt: new Date().toISOString(), projects: [] }));
  next.activeWorkspaceId = id;
  return next;
}

export function updateWorkspace(state, id, patch = {}) {
  const next = normalizeWorkspaceState(state);
  if (!isObject(patch)) fail('Modifiche workspace non valide.', 'INVALID_PATCH');
  const index = next.workspaces.findIndex(workspace => workspace.id === id);
  if (index < 0) fail('Workspace non trovato.', 'WORKSPACE_NOT_FOUND');
  const allowed = ['name', 'kind', 'description', 'ownerName'];
  const changes = Object.fromEntries(allowed.filter(key => Object.hasOwn(patch, key)).map(key => [key, patch[key]]));
  next.workspaces[index] = workspaceData({ ...next.workspaces[index], ...changes });
  return next;
}

export function setActiveWorkspace(state, id) {
  const next = normalizeWorkspaceState(state);
  if (!next.workspaces.some(workspace => workspace.id === id)) fail('Workspace non trovato.', 'WORKSPACE_NOT_FOUND');
  next.activeWorkspaceId = id;
  return next;
}

export function removeWorkspace(state, id) {
  const next = normalizeWorkspaceState(state);
  const workspace = next.workspaces.find(item => item.id === id);
  if (!workspace) fail('Workspace non trovato.', 'WORKSPACE_NOT_FOUND');
  if (next.workspaces.length === 1) fail('Mantieni almeno un workspace.', 'LAST_WORKSPACE');
  if (workspace.projects.length) fail('Puoi eliminare solo un workspace senza progetti.', 'WORKSPACE_NOT_EMPTY');
  if (workspace.clients.some(client => client.active)) fail('Revoca l’accesso ai clienti prima di eliminare il workspace.', 'WORKSPACE_HAS_ACTIVE_CLIENTS');
  next.workspaces = next.workspaces.filter(item => item.id !== id);
  if (next.activeWorkspaceId === id) next.activeWorkspaceId = next.workspaces[0].id;
  return next;
}

export function updateProfile(state, patch = {}) {
  const next = normalizeWorkspaceState(state);
  if (!isObject(patch)) fail('Modifiche profilo non valide.', 'INVALID_PATCH');
  const allowed = ['name', 'surname', 'email', 'role'];
  const changes = Object.fromEntries(allowed.filter(key => Object.hasOwn(patch, key)).map(key => [key, patch[key]]));
  next.profile = profileData({ ...next.profile, ...changes });
  return next;
}

function workspaceForClient(state, workspaceId) {
  const workspace = state.workspaces.find(item => item.id === workspaceId);
  if (!workspace) fail('Workspace non trovato.', 'WORKSPACE_NOT_FOUND');
  return workspace;
}

/** Client grants are local records; the server must enforce owner authorization. */
export function addClient(state, workspaceId, payload = {}) {
  const next = normalizeWorkspaceState(state);
  if (!isObject(payload)) fail('Dati cliente non validi.', 'INVALID_CLIENT');
  const workspace = workspaceForClient(next, workspaceId);
  if (workspace.clients.length >= MAX_CLIENTS) fail('Puoi gestire al massimo 100 clienti per workspace.', 'CLIENT_LIMIT');
  let id = newId();
  while (workspace.clients.some(client => client.id === id)) id = newId();
  const client = clientData({ ...payload, id, createdAt: new Date().toISOString() }, workspace.projects);
  if (workspace.clients.some(item => item.email === client.email)) fail('Questa email è già associata a un cliente del workspace.', 'DUPLICATE_CLIENT_EMAIL');
  workspace.clients.push(client);
  return next;
}

export function updateClient(state, workspaceId, clientId, patch = {}) {
  const next = normalizeWorkspaceState(state);
  if (!isObject(patch)) fail('Modifiche cliente non valide.', 'INVALID_PATCH');
  const workspace = workspaceForClient(next, workspaceId);
  const index = workspace.clients.findIndex(client => client.id === clientId);
  if (index < 0) fail('Cliente non trovato.', 'CLIENT_NOT_FOUND');
  const allowed = ['name', 'email', 'company', 'phone', 'description', 'permission', 'projectIds', 'active'];
  const changes = Object.fromEntries(allowed.filter(key => Object.hasOwn(patch, key)).map(key => [key, patch[key]]));
  const client = clientData({ ...workspace.clients[index], ...changes }, workspace.projects);
  if (workspace.clients.some((item, itemIndex) => itemIndex !== index && item.email === client.email)) fail('Questa email è già associata a un cliente del workspace.', 'DUPLICATE_CLIENT_EMAIL');
  workspace.clients[index] = client;
  return next;
}

export function revokeClient(state, workspaceId, clientId) {
  return updateClient(state, workspaceId, clientId, { active: false });
}

// Keep the client record and project history when access is removed.
export const removeClient = revokeClient;

/**
 * Read only: caller decides when to persist successful migration.
 * No data => state:null. Any storage/format error => state:null + error.
 * A broken v2 archive never falls back to legacy and is never overwritten here.
 */
export function loadWorkspaceState(storage, { legacyKey = LEGACY_WORKSPACE_KEY, stateKey = WORKSPACE_STATE_KEY } = {}) {
  try {
    const current = storage.getItem(stateKey);
    if (current !== null) return { state: normalizeWorkspaceState(JSON.parse(current)), migrated: false, error: null };
    const legacy = storage.getItem(legacyKey);
    if (legacy === null) return { state: null, migrated: false, error: null };
    const parsed = JSON.parse(legacy);
    const projects = Array.isArray(parsed) ? parsed : parsed?.projects;
    if (!Array.isArray(projects)) fail('Formato archivio progetti precedente non valido.', 'INVALID_PROJECTS');
    return { state: createWorkspaceState(projects), migrated: true, error: null };
  } catch (cause) {
    const error = cause instanceof WorkspaceStateError ? cause : new WorkspaceStateError('Non è stato possibile leggere l’archivio locale.', 'STORAGE_READ_FAILED', cause);
    return { state: null, migrated: false, error };
  }
}
