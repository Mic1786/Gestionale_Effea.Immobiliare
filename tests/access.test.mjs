import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { authorize, validateState, sanitizeProject, mergePortalUpdate, assertRevision } from '../server/access.mjs';
import { normalizeWorkspaceState } from '../public/workspaces.js';

const owner = { id: 'owner-id', email: 'owner@example.it' };
const customer = { id: 'client-id', email: 'client@example.it' };
const project = (id, title = 'Appartamento') => ({ id, title, costs: [{ id: 'cost-1', label: 'Acquisto', amount: 100000, paid: 50000 }], people: [{ id: 'person-1', name: 'Architetta', role: 'Tecnica', email: 'reserved@example.it' }] });
function fixture(permission = 'viewer', active = true) {
  return validateState({ version: 2, profile: { name: 'Michele' }, activeWorkspaceId: 'ws-1', workspaces: [{ id: 'ws-1', name: 'Effea', kind: 'Azienda', createdAt: '2026-10-15T12:00:00.000Z', projects: [project('assigned'), project('private')], clients: [{ id: 'portal-uuid', name: 'Cliente', email: customer.email, permission, active, projectIds: ['assigned'], createdAt: '2026-10-15T12:00:00.000Z' }] }] });
}
const denies = (action, status, code) => assert.throws(action, error => error.status === status && (!code || error.code === code));

test('viewer can read assigned client profile but cannot write', () => {
  const state = fixture();
  assert.equal(authorize({ state, user: customer, ownerUserId: owner.id, clientId: 'portal-uuid' }).isOwner, false);
  denies(() => mergePortalUpdate(state, 'portal-uuid', [project('assigned', 'Cambiato')], { user: customer, ownerUserId: owner.id }), 403, 'READ_ONLY');
});

test('knowledge of client URL does not authorize another identity', () => {
  denies(() => authorize({ state: fixture('editor'), user: { id: 'other', email: 'other@example.it' }, ownerUserId: owner.id, clientId: 'portal-uuid' }), 403);
  denies(() => authorize({ state: fixture(), user: null, ownerUserId: owner.id, clientId: 'portal-uuid' }), 401);
});

test('inactive client loses both read and editor permission immediately', () => {
  denies(() => authorize({ state: fixture('editor', false), user: customer, ownerUserId: owner.id, clientId: 'portal-uuid' }), 403);
  denies(() => authorize({ state: fixture('editor', false), user: customer, ownerUserId: owner.id, clientId: 'portal-uuid', write: true }), 403);
});

test('editor changes only existing assigned projects and preserves confidential emails', () => {
  const state = fixture('editor');
  const incoming = project('assigned', 'Ristrutturato');
  incoming.people[0].email = 'attempt@example.it';
  incoming.owner_user_id = customer.id;
  const next = mergePortalUpdate(state, 'portal-uuid', [incoming], { user: customer, ownerUserId: owner.id });
  assert.equal(next.workspaces[0].projects[0].title, 'Ristrutturato');
  assert.equal(next.workspaces[0].projects[0].people[0].email, 'reserved@example.it');
  assert.equal(next.workspaces[0].projects[1].title, 'Appartamento');
  assert.equal('owner_user_id' in next.workspaces[0].projects[0], false);
  assert.equal(state.workspaces[0].projects[0].title, 'Appartamento');
  assert.deepEqual(next.workspaces[0].clients, state.workspaces[0].clients);
  denies(() => mergePortalUpdate(state, 'portal-uuid', [project('private')], { user: customer, ownerUserId: owner.id }), 403, 'PROJECT_SCOPE');
  denies(() => mergePortalUpdate(state, 'portal-uuid', [project('new-id')], { user: customer, ownerUserId: owner.id }), 403, 'PROJECT_SCOPE');
});

test('owner can inspect and edit a viewer or inactive client profile', () => {
  const state = fixture('viewer', false);
  assert.equal(authorize({ state, user: owner, ownerUserId: owner.id, clientId: 'portal-uuid', write: true }).isOwner, true);
  assert.equal(authorize({ state, user: owner, ownerUserId: owner.id }).isOwner, true);
  denies(() => authorize({ state, user: { id: 'wrong-id', email: owner.email }, ownerUserId: owner.id }), 403);
});

test('portal serialization strips people emails and unknown fields', () => {
  const clean = sanitizeProject({ ...project('assigned'), secrets: 'never serialize' }, { includeEmails: false });
  assert.equal('email' in clean.people[0], false);
  assert.equal('secrets' in clean, false);
});

test('archive validation rejects invalid scopes, duplicate IDs, permissions and nonfinite amounts', () => {
  const invalidScope = fixture();
  invalidScope.workspaces[0].clients[0].projectIds = ['missing'];
  denies(() => validateState(invalidScope), 422);
  const duplicate = fixture();
  duplicate.workspaces[0].projects.push(project('assigned'));
  denies(() => validateState(duplicate), 422);
  const invalidRole = fixture();
  invalidRole.workspaces[0].clients[0].permission = 'owner';
  denies(() => validateState(invalidRole), 422);
  const invalidAmount = fixture();
  invalidAmount.workspaces[0].projects[0].costs[0].amount = Infinity;
  denies(() => validateState(invalidAmount), 422);
});

test('revision checks reject stale and malformed writes', () => {
  assert.doesNotThrow(() => assertRevision(0, 0));
  assert.doesNotThrow(() => assertRevision(7, 7));
  denies(() => assertRevision(6, 7), 409, 'REVISION_CONFLICT');
  for (const value of [undefined, -1, 1.2, '7', Infinity]) denies(() => assertRevision(value, 7), 422);
});

test('archives exceeding D1 row capacity are rejected before persistence', () => {
  const state = fixture();
  state.workspaces[0].projects = [project('assigned'), ...Array.from({ length: 140 }, (_, index) => ({ ...project(`project-${index}`), notes: 'x'.repeat(15_000) }))];
  denies(() => validateState(state), 422, 'STATE_TOO_LARGE');
});

test('server archive roundtrips through frontend normalization and validates client metadata consistently', () => {
  const state = fixture();
  assert.deepEqual(normalizeWorkspaceState(state), state);
  assert.equal(state.workspaces[0].clients[0].createdAt, '2026-10-15T12:00:00.000Z');
  for (const [key, value] of [['company', 'x'.repeat(121)], ['description', 'x'.repeat(601)], ['phone', 'x'.repeat(61)], ['email', `${'x'.repeat(190)}@example.it`], ['createdAt', 'not-a-date']]) {
    const invalid = structuredClone(state);
    invalid.workspaces[0].clients[0][key] = value;
    denies(() => validateState(invalid), 422);
  }
  const duplicate = structuredClone(state);
  duplicate.workspaces[0].clients.push({ ...duplicate.workspaces[0].clients[0], id: 'different-uuid', email: customer.email.toUpperCase() });
  denies(() => validateState(duplicate), 422);
  const globallyDuplicated = structuredClone(state);
  globallyDuplicated.workspaces.push({ ...structuredClone(state.workspaces[0]), id: 'workspace-2' });
  denies(() => validateState(globallyDuplicated), 422);
});

test('isolated Worker API enforces identity, scopes, revocation, CSRF and D1 revision conflicts', async () => {
  // This worker has a fresh ephemeral D1 database and no connection to a
  // developer's preview server or its persistent data. Only the auth adapter is
  // substituted; deployed authentication continues to come from Sites.
  const [{ build }, { Miniflare, Log, LogLevel }] = await Promise.all([import('esbuild'), import('miniflare')]);
  const projectRoot = fileURLToPath(new URL('../', import.meta.url));
  const built = await build({
    stdin: { contents: `import { GET, PUT } from './app/api/[...segments]/route.ts'; export default { async fetch(request) { globalThis.__effeaTestRequest = request; const segments = new URL(request.url).pathname.slice(5).split('/'); return (request.method === 'PUT' ? PUT : GET)(request, { params: Promise.resolve({ segments }) }); } };`, resolveDir: projectRoot, loader: 'ts' },
    bundle: true, write: false, format: 'esm', platform: 'neutral', target: 'es2022', external: ['cloudflare:workers'],
    plugins: [{ name: 'isolated-sites-auth', setup(bundler) {
      bundler.onResolve({ filter: /chatgpt-auth$/ }, () => ({ path: 'sites-auth-test', namespace: 'isolated-auth' }));
      bundler.onLoad({ filter: /.*/, namespace: 'isolated-auth' }, () => ({ contents: `export async function getChatGPTUser() { const headers = globalThis.__effeaTestRequest.headers; const userId = headers.get('test-user-id'), email = headers.get('test-user-email'); return userId && email ? { userId, email, displayName: email } : null; }`, loader: 'js' }));
    } }],
  });
  const worker = new Miniflare({ modules: true, script: built.outputFiles[0].text, compatibilityDate: '2026-05-15', d1Databases: { DB: 'effea-isolated-test' }, bindings: { EFFEA_OWNER_EMAIL: owner.email }, log: new Log(LogLevel.ERROR) });
  try {
    const database = await worker.getD1Database('DB');
    // Run the checked-in migration rather than recreate an approximate schema.
    const migrationDirectory = new URL('../drizzle/', import.meta.url);
    const { readdir } = await import('node:fs/promises');
    for (const filename of (await readdir(migrationDirectory)).filter(filename => filename.endsWith('.sql')).sort()) {
      const migration = await readFile(new URL(filename, migrationDirectory), 'utf8');
      for (const statement of migration.split('--> statement-breakpoint').map(statement => statement.trim()).filter(Boolean)) await database.prepare(statement).run();
    }
    async function call(path, { user = owner, method = 'GET', body, origin } = {}) {
      const headers = {};
      if (user) Object.assign(headers, { 'test-user-id': user.id, 'test-user-email': user.email });
      if (body !== undefined) headers['Content-Type'] = 'application/json';
      if (origin) headers.Origin = origin;
      const response = await worker.dispatchFetch(`https://effea.test/api/${path}`, { method, headers, ...(body === undefined ? {} : { body: JSON.stringify(body) }) });
      return { status: response.status, data: await response.json(), cacheControl: response.headers.get('Cache-Control') };
    }
    assert.equal((await call('me', { user: null })).status, 401);
    assert.deepEqual((await call('state')).data.state, null);
    assert.equal((await call('me')).data.isOwner, true);
    assert.equal((await call('me', { user: customer })).data.isOwner, false);
    assert.equal((await call('state', { user: customer })).status, 403);
    assert.equal((await call('state', { method: 'PUT', body: { state: fixture(), revision: 0 }, origin: 'https://attacker.example' })).status, 403);
    const saved = await call('state', { method: 'PUT', body: { state: fixture(), revision: 0 } });
    assert.equal(saved.status, 200);
    assert.equal(saved.data.revision, 1);
    assert.match(saved.cacheControl, /private, no-store/);
    assert.equal((await call('state', { method: 'PUT', body: { state: fixture(), revision: 0 } })).status, 409);
    assert.equal((await call('me', { user: { id: 'impersonator', email: owner.email } })).data.isOwner, false);
    const visible = await call('portal/portal-uuid', { user: customer });
    assert.equal(visible.status, 200);
    assert.equal(visible.data.projects.length, 1);
    assert.equal(visible.data.projects[0].id, 'assigned');
    assert.equal('email' in visible.data.projects[0].people[0], false);
    assert.equal('description' in visible.data.client, false);
    assert.equal('phone' in visible.data.client, false);
    assert.equal('profile' in visible.data, false);
    assert.equal((await call('portal/portal-uuid', { user: customer, method: 'PUT', body: { projects: [project('assigned')], revision: 1 } })).status, 403);
    const unrelated = { id: 'unrelated', email: 'unrelated@example.it' };
    assert.equal((await call('portal/portal-uuid', { user: unrelated })).status, 403);
    assert.equal((await call('me', { user: unrelated })).data.portals.length, 0);
    assert.equal((await call('state', { method: 'PUT', body: { state: fixture('editor'), revision: 1 } })).data.revision, 2);
    assert.equal((await call('portal/portal-uuid', { user: customer, method: 'PUT', body: { projects: [project('private')], revision: 2 } })).status, 403);
    const attempts = await Promise.all(['Primo aggiornamento', 'Secondo aggiornamento'].map(title => call('portal/portal-uuid', { user: customer, method: 'PUT', body: { projects: [project('assigned', title)], revision: 2 } })));
    assert.deepEqual(attempts.map(result => result.status).sort(), [200, 409]);
    const current = await call('state');
    assert.equal(current.data.revision, 3);
    assert.equal(current.data.state.workspaces[0].projects[0].people[0].email, 'reserved@example.it');
    assert.equal(current.data.state.workspaces[0].projects[1].title, 'Appartamento');
    current.data.state.workspaces[0].clients[0].active = false;
    assert.equal((await call('state', { method: 'PUT', body: { state: current.data.state, revision: 3 } })).data.revision, 4);
    assert.equal((await call('portal/portal-uuid', { user: customer })).status, 403);
    assert.equal((await call('me', { user: customer })).data.portals.length, 0);
    assert.equal((await call('portal/portal-uuid')).status, 200);
  } finally {
    await worker.dispose();
  }
});
