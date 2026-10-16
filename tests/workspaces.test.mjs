import test from 'node:test';
import assert from 'node:assert/strict';
import {
  createWorkspaceState, normalizeWorkspaceState, getActiveWorkspace,
  addWorkspace, updateWorkspace, setActiveWorkspace, removeWorkspace,
  updateProfile, loadWorkspaceState, WORKSPACE_STATE_KEY, LEGACY_WORKSPACE_KEY,
  MAX_WORKSPACES,
  addClient, updateClient, revokeClient, removeClient, MAX_CLIENTS,
} from '../public/workspaces.js';

const project = { id: 'project-original', title: 'Casa sul lago', costs: [{ id: 'cost-original', amount: 120_000 }], tasks: [], people: [] };
const errorCode = code => error => error.code === code;
function storage(entries = {}) {
  const data = new Map(Object.entries(entries));
  const writes = [];
  return { data, writes, getItem: key => data.get(key) ?? null, setItem: (...args) => writes.push(args), removeItem: (...args) => writes.push(args) };
}

test('migrazione legacy conserva progetti, identificativi e archivio originale senza scritture', () => {
  const source = JSON.stringify({ version: 1, projects: [project] });
  const local = storage({ [LEGACY_WORKSPACE_KEY]: source });
  const { state, migrated, error } = loadWorkspaceState(local);
  assert.equal(error, null);
  assert.equal(migrated, true);
  assert.equal(state.version, 2);
  assert.deepEqual(getActiveWorkspace(state).projects, [project]);
  assert.equal(getActiveWorkspace(state).name, 'Effea Immobiliare');
  assert.equal(state.profile.name, 'Michele');
  assert.deepEqual(local.writes, []);
  assert.equal(local.data.get(LEGACY_WORKSPACE_KEY), source);
  assert.equal(local.data.has(WORKSPACE_STATE_KEY), false);
});

test('il formato legacy ad array è supportato e un archivio vuoto non inserisce dati demo', () => {
  for (const source of [[project], { version: 1, projects: [] }]) {
    const result = loadWorkspaceState(storage({ [LEGACY_WORKSPACE_KEY]: JSON.stringify(source) }));
    assert.equal(result.migrated, true);
    assert.equal(result.error, null);
    assert.deepEqual(getActiveWorkspace(result.state).projects, Array.isArray(source) ? source : source.projects);
  }
  assert.deepEqual(loadWorkspaceState(storage()), { state: null, migrated: false, error: null });
});

test('v2 ha precedenza sul legacy, mantiene la selezione e non scrive durante la lettura', () => {
  const first = createWorkspaceState([project]);
  const state = addWorkspace(first, { name: 'Cliente Rossi', kind: 'Cliente' });
  const local = storage({ [WORKSPACE_STATE_KEY]: JSON.stringify(state), [LEGACY_WORKSPACE_KEY]: 'corrotto' });
  const result = loadWorkspaceState(local);
  assert.equal(result.migrated, false);
  assert.equal(result.error, null);
  assert.deepEqual(result.state, state);
  assert.equal(getActiveWorkspace(result.state).name, 'Cliente Rossi');
  assert.deepEqual(local.writes, []);
});

test('un v2 corrotto non ripiega sul legacy e non viene sostituito silenziosamente', () => {
  for (const source of ['{rotto', 'null', JSON.stringify({ version: 2, workspaces: [] })]) {
    const local = storage({ [WORKSPACE_STATE_KEY]: source, [LEGACY_WORKSPACE_KEY]: JSON.stringify([project]) });
    const result = loadWorkspaceState(local);
    assert.equal(result.state, null);
    assert.equal(result.migrated, false);
    assert.ok(result.error instanceof Error);
    assert.deepEqual(local.writes, []);
    assert.equal(local.data.get(WORKSPACE_STATE_KEY), source);
  }
});

test('archivio legacy malformato o accesso negato segnala errore senza inizializzare dati', () => {
  const sources = ['{rotto', '{}', '{"projects":null}', '{"projects":{}}'];
  for (const source of sources) assert.ok(loadWorkspaceState(storage({ [LEGACY_WORKSPACE_KEY]: source })).error);
  const result = loadWorkspaceState({ getItem() { throw Error('Accesso negato'); } });
  assert.equal(result.state, null);
  assert.equal(result.error.code, 'STORAGE_READ_FAILED');
});

test('creazione e cambio workspace isolano i progetti e preservano gli input', () => {
  const original = createWorkspaceState([project]);
  const originalJSON = JSON.stringify(original);
  const firstId = original.activeWorkspaceId;
  const added = addWorkspace(original, { name: '  Casa personale  ', kind: 'Personale', description: ' Acquisto ', ownerName: ' Michele ' });
  assert.equal(getActiveWorkspace(added).name, 'Casa personale');
  assert.equal(getActiveWorkspace(added).description, 'Acquisto');
  assert.equal(getActiveWorkspace(added).ownerName, 'Michele');
  assert.deepEqual(getActiveWorkspace(added).projects, []);
  getActiveWorkspace(added).projects.push({ id: 'other-project', title: 'Appartamento' });
  const switched = setActiveWorkspace(added, firstId);
  assert.deepEqual(getActiveWorkspace(switched).projects, [project]);
  assert.equal(JSON.stringify(original), originalJSON);
  assert.equal(getActiveWorkspace(added).projects.length, 1);
  assert.equal(getActiveWorkspace(switched), switched.workspaces[0]);
});

test('la normalizzazione produce copie indipendenti e rifiuta ID duplicati o attivo mancante', () => {
  const state = addWorkspace(createWorkspaceState([project]), { name: 'Secondo' });
  const normalized = normalizeWorkspaceState(state);
  normalized.workspaces[0].projects[0].costs[0].amount = 1;
  assert.equal(state.workspaces[0].projects[0].costs[0].amount, 120_000);
  const duplicate = structuredClone(state);
  duplicate.workspaces[1].id = duplicate.workspaces[0].id;
  assert.throws(() => normalizeWorkspaceState(duplicate), errorCode('DUPLICATE_ID'));
  assert.throws(() => normalizeWorkspaceState({ ...state, activeWorkspaceId: 'missing' }), errorCode('MISSING_ACTIVE'));
  assert.throws(() => normalizeWorkspaceState({ ...state, version: 1 }), errorCode('INVALID_VERSION'));
  assert.throws(() => setActiveWorkspace(state, 'missing'), errorCode('WORKSPACE_NOT_FOUND'));
});

test('metadati workspace aggiornati senza cambiare ID, progetti, data o input', () => {
  const state = createWorkspaceState([project]);
  const snapshot = structuredClone(state);
  const next = updateWorkspace(state, state.activeWorkspaceId, {
    name: '  Effea Holding ', kind: 'Cliente', description: 'Conto terzi', ownerName: ' Rossi ', id: 'other', projects: [], createdAt: '1900-01-01',
  });
  assert.equal(getActiveWorkspace(next).name, 'Effea Holding');
  assert.equal(getActiveWorkspace(next).kind, 'Cliente');
  assert.equal(next.activeWorkspaceId, snapshot.activeWorkspaceId);
  assert.equal(getActiveWorkspace(next).createdAt, getActiveWorkspace(snapshot).createdAt);
  assert.deepEqual(getActiveWorkspace(next).projects, [project]);
  assert.deepEqual(state, snapshot);
  assert.throws(() => updateWorkspace(state, 'missing', { name: 'X' }), errorCode('WORKSPACE_NOT_FOUND'));
});

test('profilo locale aggiorna solo i campi previsti con limiti e testo ripulito', () => {
  const state = createWorkspaceState([project]);
  const next = updateProfile(state, { name: '  Anna ', surname: ' Rossi ', email: ' anna\u0000@example.it\n ', role: ' Imprenditrice ', admin: true });
  assert.deepEqual(next.profile, { name: 'Anna', surname: 'Rossi', email: 'anna@example.it', role: 'Imprenditrice' });
  assert.deepEqual(state.profile, { name: 'Michele', surname: '', email: '', role: 'Investitore' });
  assert.deepEqual(getActiveWorkspace(next).projects, [project]);
  assert.throws(() => updateProfile(state, { name: '  ' }), errorCode('REQUIRED_FIELD'));
  assert.throws(() => updateProfile(state, { name: 'x'.repeat(81) }), errorCode('FIELD_TOO_LONG'));
  assert.throws(() => updateProfile(state, { email: 'x'.repeat(201) }), errorCode('FIELD_TOO_LONG'));
  assert.throws(() => updateProfile(state, { surname: {} }), errorCode('INVALID_FIELD'));
});

test('limiti e campi workspace impediscono creazioni o aggiornamenti non validi', () => {
  const state = createWorkspaceState([]);
  for (const name of ['', '  ', '\u0000']) assert.throws(() => addWorkspace(state, { name }), errorCode('REQUIRED_FIELD'));
  assert.throws(() => addWorkspace(state, { name: 'x'.repeat(81) }), errorCode('FIELD_TOO_LONG'));
  assert.throws(() => addWorkspace(state, { name: 'X', kind: 'Altro' }), errorCode('INVALID_KIND'));
  assert.throws(() => updateWorkspace(state, state.activeWorkspaceId, { name: ' ' }), errorCode('REQUIRED_FIELD'));
  assert.throws(() => createWorkspaceState(Array(201).fill(project)), errorCode('INVALID_PROJECTS'));
  let full = state;
  for (let index = 1; index < MAX_WORKSPACES; index++) full = addWorkspace(full, { name: `Spazio ${index}` });
  assert.equal(full.workspaces.length, 30);
  assert.throws(() => addWorkspace(full, { name: 'Eccesso' }), errorCode('WORKSPACE_LIMIT'));
  assert.equal(state.workspaces.length, 1);
});

test('eliminazione solo di spazi vuoti, mai l’ultimo, con selezione coerente', () => {
  const state = createWorkspaceState([project]);
  assert.throws(() => removeWorkspace(state, state.activeWorkspaceId), errorCode('LAST_WORKSPACE'));
  const added = addWorkspace(state, { name: 'Vuoto' });
  const emptyId = added.activeWorkspaceId;
  assert.throws(() => removeWorkspace(added, state.activeWorkspaceId), errorCode('WORKSPACE_NOT_EMPTY'));
  const removed = removeWorkspace(added, emptyId);
  assert.equal(removed.workspaces.length, 1);
  assert.equal(removed.activeWorkspaceId, state.activeWorkspaceId);
  assert.deepEqual(getActiveWorkspace(removed).projects, [project]);
  assert.equal(added.workspaces.length, 2);
  const third = addWorkspace(added, { name: 'Altro vuoto' });
  const removedInactive = removeWorkspace(third, emptyId);
  assert.equal(removedInactive.activeWorkspaceId, third.activeWorkspaceId);
  assert.throws(() => removeWorkspace(added, 'missing'), errorCode('WORKSPACE_NOT_FOUND'));
});

test('clienti aggiunti al solo workspace scelto, con email normalizzata e lettura predefinita', () => {
  const original = createWorkspaceState([project]);
  const second = addWorkspace(original, { name: 'Altro workspace' });
  const next = addClient(second, original.activeWorkspaceId, { name: ' Cliente Rossi ', email: ' ROSSI@Example.IT ', projectIds: [project.id], company: ' Rossi SRL ' });
  const client = next.workspaces[0].clients[0];
  assert.equal(client.name, 'Cliente Rossi');
  assert.equal(client.email, 'rossi@example.it');
  assert.equal(client.permission, 'viewer');
  assert.equal(client.active, true);
  assert.equal(client.company, 'Rossi SRL');
  assert.deepEqual(client.projectIds, [project.id]);
  assert.equal(next.workspaces[1].clients.length, 0);
  assert.equal(second.workspaces[0].clients.length, 0);
  assert.equal(next.activeWorkspaceId, second.activeWorkspaceId);
  const sameEmailOtherWorkspace = addClient(next, next.activeWorkspaceId, { name: 'Rossi altro', email: client.email });
  assert.deepEqual(getActiveWorkspace(sameEmailOtherWorkspace).clients[0].projectIds, []);
});

test('aggiornamenti e revoca cliente preservano ID, storia e input, senza cancellazione distruttiva', () => {
  const state = createWorkspaceState([project]);
  const added = addClient(state, state.activeWorkspaceId, { name: 'Rossi', email: 'rossi@example.it' });
  const client = getActiveWorkspace(added).clients[0];
  const changed = updateClient(added, added.activeWorkspaceId, client.id, { permission: 'editor', projectIds: [project.id], id: 'override', createdAt: '1900-01-01', phone: ' 3331234567 ' });
  const updated = getActiveWorkspace(changed).clients[0];
  assert.equal(updated.permission, 'editor');
  assert.deepEqual(updated.projectIds, [project.id]);
  assert.equal(updated.phone, '3331234567');
  assert.equal(updated.id, client.id);
  assert.equal(updated.createdAt, client.createdAt);
  assert.equal(client.permission, 'viewer');
  for (const revoke of [revokeClient, removeClient]) {
    const revoked = revoke(changed, changed.activeWorkspaceId, client.id);
    assert.equal(getActiveWorkspace(revoked).clients.length, 1);
    assert.equal(getActiveWorkspace(revoked).clients[0].active, false);
    assert.deepEqual(getActiveWorkspace(revoked).clients[0].projectIds, [project.id]);
    assert.equal(getActiveWorkspace(changed).clients[0].active, true);
    assert.throws(() => addClient(revoked, revoked.activeWorkspaceId, { name: 'Altro', email: client.email }), errorCode('DUPLICATE_CLIENT_EMAIL'));
  }
  assert.equal(getActiveWorkspace(updateClient(changed, changed.activeWorkspaceId, client.id, { active: true })).clients[0].active, true);
});

test('migrazione e modifica metadati mantengono le schede clienti e gli scopi', () => {
  const state = createWorkspaceState([project]);
  assert.deepEqual(getActiveWorkspace(state).clients, []);
  const added = addClient(state, state.activeWorkspaceId, { name: 'Cliente', email: 'cliente@example.it', projectIds: [project.id] });
  const renamed = updateWorkspace(added, added.activeWorkspaceId, { name: 'Nuovo nome' });
  const profiled = updateProfile(renamed, { name: 'Anna' });
  assert.deepEqual(getActiveWorkspace(profiled).clients, getActiveWorkspace(added).clients);
  const existingV2 = structuredClone(state);
  delete existingV2.workspaces[0].clients;
  assert.deepEqual(getActiveWorkspace(normalizeWorkspaceState(existingV2)).clients, []);
  const stored = storage({ [WORKSPACE_STATE_KEY]: JSON.stringify(profiled) });
  assert.deepEqual(loadWorkspaceState(stored).state, profiled);
});

test('permessi, email e scopi cliente non validi sono respinti prima di cambiare stato', () => {
  const state = createWorkspaceState([project]);
  const valid = { name: 'Rossi', email: 'rossi@example.it' };
  for (const email of ['', 'rossi', 'a@', 'a@@b.it', 'a b@example.it', 'a@example']) {
    assert.throws(() => addClient(state, state.activeWorkspaceId, { ...valid, email }));
  }
  assert.throws(() => addClient(state, state.activeWorkspaceId, { ...valid, permission: 'owner' }), errorCode('INVALID_PERMISSION'));
  for (const projectIds of [['missing'], [project.id, project.id], 'all', ['<script>']]) {
    assert.throws(() => addClient(state, state.activeWorkspaceId, { ...valid, projectIds }), errorCode('INVALID_PROJECT_SCOPE'));
  }
  assert.throws(() => addClient(state, state.activeWorkspaceId, { ...valid, active: 'true' }), errorCode('INVALID_CLIENT_STATUS'));
  assert.throws(() => addClient(state, state.activeWorkspaceId, { ...valid, name: ' ' }), errorCode('REQUIRED_FIELD'));
  const added = addClient(state, state.activeWorkspaceId, valid);
  const client = getActiveWorkspace(added).clients[0];
  assert.throws(() => addClient(added, added.activeWorkspaceId, { name: 'Altro Rossi', email: 'ROSSI@example.IT' }), errorCode('DUPLICATE_CLIENT_EMAIL'));
  assert.throws(() => updateClient(added, added.activeWorkspaceId, client.id, { projectIds: ['missing'] }), errorCode('INVALID_PROJECT_SCOPE'));
  assert.throws(() => updateClient(added, added.activeWorkspaceId, 'missing', {}), errorCode('CLIENT_NOT_FOUND'));
  assert.throws(() => addClient(added, 'missing', valid), errorCode('WORKSPACE_NOT_FOUND'));
  const other = addWorkspace(added, { name: 'Altro spazio' });
  assert.throws(() => addClient(other, other.activeWorkspaceId, { ...valid, projectIds: [project.id] }), errorCode('INVALID_PROJECT_SCOPE'));
});

test('archivi clienti corrotti, duplicati o eccessivi sono rifiutati', () => {
  const state = createWorkspaceState([project]);
  const added = addClient(state, state.activeWorkspaceId, { name: 'Cliente', email: 'cliente@example.it' });
  const workspace = getActiveWorkspace(added);
  const duplicate = structuredClone(added);
  duplicate.workspaces[0].clients.push({ ...workspace.clients[0], email: 'altro@example.it' });
  assert.throws(() => normalizeWorkspaceState(duplicate), errorCode('DUPLICATE_CLIENT_ID'));
  const invalidId = structuredClone(added);
  invalidId.workspaces[0].clients[0].id = '../invalid';
  assert.throws(() => normalizeWorkspaceState(invalidId), errorCode('INVALID_CLIENT_ID'));
  const duplicateEmail = structuredClone(added);
  duplicateEmail.workspaces[0].clients.push({ ...workspace.clients[0], id: 'other', email: 'CLIENTE@example.IT' });
  assert.throws(() => normalizeWorkspaceState(duplicateEmail), errorCode('DUPLICATE_CLIENT_EMAIL'));
  const full = structuredClone(added);
  full.workspaces[0].clients = Array.from({ length: MAX_CLIENTS }, (_, index) => ({ ...workspace.clients[0], id: `client-${index}`, email: `client-${index}@example.it` }));
  assert.throws(() => addClient(full, full.activeWorkspaceId, { name: 'Eccesso', email: 'eccesso@example.it' }), errorCode('CLIENT_LIMIT'));
  full.workspaces[0].clients.push({ ...workspace.clients[0], id: 'excess', email: 'excess@example.it' });
  assert.throws(() => normalizeWorkspaceState(full), errorCode('CLIENT_LIMIT'));
});

test('un workspace vuoto con clienti attivi richiede la revoca prima dell’eliminazione', () => {
  const first = createWorkspaceState([]);
  const state = addWorkspace(first, { name: 'Spazio cliente' });
  const added = addClient(state, state.activeWorkspaceId, { name: 'Cliente', email: 'cliente@example.it' });
  const client = getActiveWorkspace(added).clients[0];
  assert.throws(() => removeWorkspace(added, added.activeWorkspaceId), errorCode('WORKSPACE_HAS_ACTIVE_CLIENTS'));
  assert.equal(getActiveWorkspace(added).clients[0].active, true);
  assert.equal(added.workspaces.length, 2);
  const revoked = revokeClient(added, added.activeWorkspaceId, client.id);
  const removed = removeWorkspace(revoked, revoked.activeWorkspaceId);
  assert.equal(removed.workspaces.length, 1);
  assert.equal(removed.activeWorkspaceId, first.activeWorkspaceId);
});
