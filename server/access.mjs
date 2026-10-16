// Client links identify a profile, never grant access. The hosting allowlist and
// authenticated identity remain required; all application permissions live here.
export const MAX_STATE_BYTES = 5_000_000;
// D1 limits a complete row to 2,000,000 bytes. Reserve space for the row's
// identity, revision, timestamp and SQLite metadata as well as the JSON value.
export const MAX_PERSISTED_STATE_BYTES = 1_900_000;
const ID = /^[a-zA-Z0-9_-]{1,100}$/;
const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const KINDS = ['Personale', 'Azienda', 'Cliente'];
const PHASES = ['Idea', 'Analisi', 'In sviluppo', 'A reddito', 'Concluso'];
const COVERS = ['assets/villa.jpg', 'assets/apartment.jpg', 'assets/country.jpg', 'assets/land.jpg'];

export class AccessError extends Error {
  constructor(message, status = 422, code = 'INVALID_DATA') {
    super(message);
    this.name = 'AccessError';
    this.status = status;
    this.code = code;
  }
}

const fail = (message, status = 422, code) => { throw new AccessError(message, status, code); };
const object = (value, label) => {
  if (!value || typeof value !== 'object' || Array.isArray(value)) fail(`${label} non valido.`);
  return value;
};
const text = (value, label, max = 300, required = false) => {
  if (value === undefined || value === null) value = '';
  if (typeof value !== 'string') fail(`${label}: inserisci un testo valido.`);
  const result = value.replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f]/g, '').trim();
  if ((required && !result) || result.length > max) fail(`${label}: lunghezza non valida.`);
  return result;
};
const identifier = (value, label = 'Identificativo') => {
  if (typeof value !== 'string' || !ID.test(value)) fail(`${label} non valido.`);
  return value;
};
const number = (value, label, max = 1e10, min = 0) => {
  if (value === undefined || value === null) value = 0;
  if (typeof value !== 'number' || !Number.isFinite(value) || value < min || value > max) fail(`${label}: numero non valido.`);
  return value;
};
const bool = (value, label, fallback = false) => {
  if (value === undefined) return fallback;
  if (typeof value !== 'boolean') fail(`${label}: valore non valido.`);
  return value;
};
const choice = (value, options, label, fallback) => {
  if (value === undefined && fallback !== undefined) return fallback;
  if (!options.includes(value)) fail(`${label}: scelta non valida.`);
  return value;
};
const array = (value, label, max) => {
  if (value === undefined) return [];
  if (!Array.isArray(value) || value.length > max) fail(`${label}: limite di ${max} elementi.`);
  return value;
};
const unique = (items, label) => {
  if (new Set(items.map(item => typeof item === 'string' ? item : item.id)).size !== items.length) fail(`${label}: identificativi duplicati.`);
  return items;
};
export const normalizeEmail = value => typeof value === 'string' ? value.trim().toLowerCase() : '';
const email = (value, label, required = false) => {
  const result = normalizeEmail(text(value, label, 200, required));
  if (result && !EMAIL.test(result)) fail(`${label}: indirizzo non valido.`);
  return result;
};
const date = (value, label) => {
  const result = text(value, label, 10);
  if (result && (!/^\d{4}-\d{2}-\d{2}$/.test(result) || !Number.isFinite(Date.parse(`${result}T00:00:00Z`)))) fail(`${label}: data non valida.`);
  return result;
};

/** Whitelist project fields rather than persist arbitrary client-controlled data. */
export function sanitizeProject(raw, { includeEmails = true } = {}) {
  object(raw, 'Progetto');
  const project = {
    id: identifier(raw.id),
    title: text(raw.title, 'Titolo progetto', 120, true),
    location: text(raw.location, 'Località'),
    address: text(raw.address, 'Indirizzo'),
    type: choice(raw.type, ['Immobile', 'Terreno'], 'Tipo immobile', 'Immobile'),
    ownership: choice(raw.ownership, ['Proprio', 'Per conto terzi'], 'Proprietà', 'Proprio'),
    strategy: choice(raw.strategy, ['Rivendita', 'Affitto', 'Agenzia'], 'Strategia', 'Rivendita'),
    phase: choice(raw.phase, PHASES, 'Fase', 'Idea'),
    cover: COVERS.includes(raw.cover) ? raw.cover : COVERS[0],
    favorite: bool(raw.favorite, 'Preferito'),
    notes: text(raw.notes, 'Appunti', 15_000),
    surface: number(raw.surface, 'Superficie'),
    lot: number(raw.lot, 'Terreno'),
    duration: number(raw.duration, 'Durata', 1200),
    sale: number(raw.sale, 'Prezzo di vendita'),
    rent: number(raw.rent, 'Canone'),
    occupancy: number(raw.occupancy, 'Occupazione', 100),
    annualExpenses: number(raw.annualExpenses, 'Spese annue'),
    annualFees: number(raw.annualFees, 'Compensi annui'),
    contingencyPct: number(raw.contingencyPct, 'Imprevisti', 100),
  };
  project.costs = unique(array(raw.costs, 'Costi', 500).map(item => {
    object(item, 'Costo');
    return { id: identifier(item.id), label: text(item.label, 'Descrizione costo', 300, true), category: text(item.category, 'Categoria costo', 60), amount: number(item.amount, 'Importo costo'), paid: number(item.paid, 'Importo sostenuto') };
  }), 'Costi');
  project.tasks = unique(array(raw.tasks, 'Attività', 500).map(item => {
    object(item, 'Attività');
    return { id: identifier(item.id), title: text(item.title, 'Titolo attività', 300, true), due: date(item.due, 'Scadenza'), owner: text(item.owner, 'Responsabile', 120), done: bool(item.done, 'Attività completata') };
  }), 'Attività');
  project.people = unique(array(raw.people, 'Persone', 100).map(item => {
    object(item, 'Persona');
    const result = { id: identifier(item.id), name: text(item.name, 'Nome persona', 120, true), role: text(item.role, 'Ruolo persona', 120) };
    if (includeEmails) result.email = email(item.email, 'Email persona');
    return result;
  }), 'Persone');
  project.plan = unique(array(raw.plan, 'Elementi dello schema', 100).map(item => {
    object(item, 'Elemento dello schema');
    const w = number(item.w, 'Larghezza elemento', 85, 5);
    const h = number(item.h, 'Altezza elemento', 85, 5);
    return { id: identifier(item.id), label: text(item.label, 'Nome elemento', 80), kind: choice(item.kind, ['building', 'garden', 'pool'], 'Tipo elemento', 'building'), x: number(item.x, 'Posizione orizzontale', 100 - w), y: number(item.y, 'Posizione verticale', 93 - h), w, h };
  }), 'Schema');
  return project;
}

function sanitizeClient(raw, projectIds) {
  object(raw, 'Cliente');
  if (typeof raw.createdAt !== 'string' || raw.createdAt.length > 40 || !/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d{1,3})?(?:Z|[+-]\d{2}:\d{2})$/.test(raw.createdAt) || !Number.isFinite(Date.parse(raw.createdAt))) fail('Data di creazione cliente non valida.');
  const ids = unique(array(raw.projectIds, 'Progetti assegnati', 200).map(id => identifier(id)), 'Progetti assegnati');
  if (ids.some(id => !projectIds.has(id))) fail('Il cliente contiene progetti non presenti nel workspace.');
  return {
    id: identifier(raw.id), name: text(raw.name, 'Nome cliente', 120, true),
    email: email(raw.email, 'Email cliente', true), company: text(raw.company, 'Azienda cliente', 120),
    phone: text(raw.phone, 'Telefono cliente', 60), description: text(raw.description, 'Descrizione cliente', 600),
    permission: choice(raw.permission, ['viewer', 'editor'], 'Permesso cliente', 'viewer'),
    projectIds: ids, active: bool(raw.active, 'Accesso cliente', true), createdAt: raw.createdAt,
  };
}

/** Validate and detach the entire owner archive, including all permission data. */
export function validateState(raw) {
  object(raw, 'Archivio');
  let encoded;
  try { encoded = JSON.stringify(raw); } catch { fail('Archivio non serializzabile.'); }
  if (new TextEncoder().encode(encoded).byteLength > MAX_STATE_BYTES) fail('L’archivio supera il limite di 5 MB.');
  if (raw.version !== 2) fail('Versione archivio non valida.');
  object(raw.profile, 'Profilo');
  const profile = {
    name: text(raw.profile.name, 'Nome', 80, true), surname: text(raw.profile.surname, 'Cognome', 80),
    email: email(raw.profile.email, 'Email profilo'), role: text(raw.profile.role, 'Ruolo', 80),
  };
  const workspaces = unique(array(raw.workspaces, 'Workspace', 30).map(item => {
    object(item, 'Workspace');
    if (typeof item.createdAt !== 'string' || item.createdAt.length > 40 || !Number.isFinite(Date.parse(item.createdAt))) fail('Data di creazione workspace non valida.');
    const projects = unique(array(item.projects, 'Progetti', 200).map(project => sanitizeProject(project)), 'Progetti');
    const clients = unique(array(item.clients, 'Clienti', 100).map(client => sanitizeClient(client, new Set(projects.map(project => project.id)))), 'Clienti');
    if (new Set(clients.map(client => client.email)).size !== clients.length) fail('Questa email è già associata a un cliente del workspace.');
    return {
      id: identifier(item.id), name: text(item.name, 'Nome workspace', 80, true),
      kind: choice(item.kind, KINDS, 'Tipo workspace'), description: text(item.description, 'Descrizione workspace', 600),
      ownerName: text(item.ownerName, 'Intestatario', 120), createdAt: item.createdAt, projects,
      clients,
    };
  }), 'Workspace');
  if (!workspaces.length) fail('Mantieni almeno un workspace.');
  unique(workspaces.flatMap(workspace => workspace.clients), 'Clienti');
  const activeWorkspaceId = identifier(raw.activeWorkspaceId);
  if (!workspaces.some(workspace => workspace.id === activeWorkspaceId)) fail('Workspace attivo non presente.');
  const state = { version: 2, profile, activeWorkspaceId, workspaces };
  if (new TextEncoder().encode(JSON.stringify(state)).byteLength > MAX_PERSISTED_STATE_BYTES) fail('L’archivio online supera la dimensione massima di 1,9 MB.', 422, 'STATE_TOO_LARGE');
  return state;
}

/** Auth identity is always supplied by the server; the URL grants no rights. */
export function authorize({ state, user, ownerUserId, clientId, write = false }) {
  if (!user?.id || !normalizeEmail(user.email)) fail('Accedi con il tuo account.', 401, 'UNAUTHENTICATED');
  const isOwner = Boolean(ownerUserId && user.id === ownerUserId);
  if (!clientId) {
    if (!isOwner) fail('Questa operazione è riservata al titolare.', 403, 'FORBIDDEN');
    return { isOwner, workspace: null, client: null };
  }
  const workspace = state?.workspaces?.find(item => item.clients?.some(client => client.id === clientId));
  const client = workspace?.clients?.find(item => item.id === clientId);
  if (!workspace || !client) fail('Profilo cliente non disponibile.', 404, 'NOT_FOUND');
  if (!isOwner && (!client.active || normalizeEmail(client.email) !== normalizeEmail(user.email))) fail('Non hai accesso a questo profilo cliente.', 403, 'FORBIDDEN');
  if (write && !isOwner && client.permission !== 'editor') fail('Il tuo accesso è in sola visualizzazione.', 403, 'READ_ONLY');
  return { isOwner, workspace, client };
}

export function assertRevision(expected, actual) {
  if (!Number.isSafeInteger(expected) || expected < 0) fail('Versione del salvataggio non valida.');
  if (expected !== actual) fail('Il progetto è stato aggiornato. Ricarica i dati prima di salvare.', 409, 'REVISION_CONFLICT');
}

/** Merge only assigned existing projects; client payloads cannot alter grants. */
export function mergePortalUpdate(state, clientId, updates, { user, ownerUserId }) {
  const access = authorize({ state, user, ownerUserId, clientId, write: true });
  const incoming = unique(array(updates, 'Progetti aggiornati', 200).map(project => sanitizeProject(project, { includeEmails: false })), 'Progetti aggiornati');
  const assigned = new Set(access.client.projectIds);
  const existing = new Map(access.workspace.projects.map(project => [project.id, project]));
  for (const project of incoming) {
    if (!assigned.has(project.id) || !existing.has(project.id)) fail('Puoi modificare soltanto i progetti assegnati.', 403, 'PROJECT_SCOPE');
    const originalPeople = new Map(existing.get(project.id).people.map(person => [person.id, person]));
    project.people = project.people.map(person => ({ ...person, email: originalPeople.get(person.id)?.email || '' }));
  }
  const next = structuredClone(state);
  const workspace = next.workspaces.find(item => item.id === access.workspace.id);
  const replacements = new Map(incoming.map(project => [project.id, project]));
  workspace.projects = workspace.projects.map(project => replacements.get(project.id) || project);
  return validateState(next);
}
