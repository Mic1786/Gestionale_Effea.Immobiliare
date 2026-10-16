import { env } from "cloudflare:workers";
import { getChatGPTUser } from "../../chatgpt-auth";
import {
  AccessError, MAX_STATE_BYTES, assertRevision, authorize, mergePortalUpdate,
  normalizeEmail, sanitizeProject, validateState,
} from "../../../server/access.mjs";

export const dynamic = "force-dynamic";

type User = { id: string; email: string; name: string };
type Row = { id: string; owner_user_id: string; data_json: string; revision: number; updated_at: string };
type RouteContext = { params: Promise<{ segments: string[] }> | { segments: string[] } };
type RuntimeEnv = Cloudflare.Env & { EFFEA_OWNER_EMAIL?: string };

function json(data: unknown, status = 200) {
  return Response.json(data, { status, headers: { "Cache-Control": "private, no-store, max-age=0", "Vary": "Cookie", "X-Content-Type-Options": "nosniff" } });
}

async function identity(): Promise<User> {
  const account = await getChatGPTUser();
  if (!account) throw new AccessError("Accedi con il tuo account ChatGPT.", 401, "UNAUTHENTICATED");
  return { id: account.userId, email: account.email, name: account.displayName };
}

function runtime() {
  const configured = env as RuntimeEnv;
  if (!configured.DB || !normalizeEmail(configured.EFFEA_OWNER_EMAIL)) {
    throw new AccessError("L’archivio online è in configurazione. Riprova più tardi.", 503, "NOT_CONFIGURED");
  }
  return { db: configured.DB, ownerEmail: normalizeEmail(configured.EFFEA_OWNER_EMAIL) };
}

async function readRow(db: D1Database): Promise<Row | null> {
  return db.prepare("SELECT id, owner_user_id, data_json, revision, updated_at FROM effea_state WHERE id = ?").bind("main").first<Row>();
}

function ownerFor(row: Row | null, user: User, ownerEmail: string) {
  // A fresh database binds only the configured owner. Afterwards the stable,
  // Site-specific ID controls ownership; a submitted profile email never does.
  return row ? row.owner_user_id === user.id : normalizeEmail(user.email) === ownerEmail;
}

function readState(row: Row | null) {
  return row ? validateState(JSON.parse(row.data_json)) : null;
}

function sameOrigin(request: Request) {
  const origin = request.headers.get("Origin");
  if (origin && origin !== new URL(request.url).origin) throw new AccessError("Richiesta proveniente da un’origine non consentita.", 403, "CROSS_ORIGIN");
  if (request.headers.get("Sec-Fetch-Site") === "cross-site") throw new AccessError("Richiesta proveniente da un’origine non consentita.", 403, "CROSS_ORIGIN");
}

async function payload(request: Request) {
  const declaredLength = Number(request.headers.get("Content-Length") || 0);
  if (declaredLength > MAX_STATE_BYTES + 1024) throw new AccessError("Il salvataggio supera il limite di 5 MB.");
  if (!request.headers.get("Content-Type")?.toLowerCase().startsWith("application/json")) throw new AccessError("Invia i dati in formato JSON.");
  const body = await request.text();
  if (new TextEncoder().encode(body).byteLength > MAX_STATE_BYTES + 1024) throw new AccessError("Il salvataggio supera il limite di 5 MB.");
  try {
    const parsed = JSON.parse(body);
    if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) throw new Error("Invalid object");
    return parsed;
  } catch {
    throw new AccessError("Il salvataggio contiene JSON non valido.");
  }
}

async function saveState(db: D1Database, row: Row | null, state: unknown, user: User, expectedRevision: number) {
  assertRevision(expectedRevision, row?.revision || 0);
  const serialized = JSON.stringify(state);
  const updatedAt = new Date().toISOString();
  const result = row
    ? await db.prepare("UPDATE effea_state SET data_json = ?, revision = revision + 1, updated_at = ? WHERE id = ? AND owner_user_id = ? AND revision = ?")
      .bind(serialized, updatedAt, "main", row.owner_user_id, expectedRevision).run()
    : await db.prepare("INSERT INTO effea_state (id, owner_user_id, data_json, revision, updated_at) VALUES (?, ?, ?, ?, ?) ON CONFLICT(id) DO NOTHING")
      .bind("main", user.id, serialized, 1, updatedAt).run();
  if (!result.success) throw new AccessError("Il salvataggio non è riuscito. Riprova.", 503, "SAVE_FAILED");
  if (result.meta.changes !== 1) throw new AccessError("Un’altra sessione ha aggiornato i dati. Ricarica prima di salvare.", 409, "REVISION_CONFLICT");
  return expectedRevision + 1;
}

function safeClient(client: ReturnType<typeof authorize>["client"]) {
  // Notes and telephone belong to the owner's client directory, not the portal.
  return { id: client.id, name: client.name, email: client.email, company: client.company, permission: client.permission };
}

function portalData(state: ReturnType<typeof validateState>, clientId: string, user: User, ownerUserId: string, revision: number) {
  const { client, workspace, isOwner } = authorize({ state, user, ownerUserId, clientId });
  const assigned = new Set(client.projectIds);
  return {
    client: safeClient(client),
    workspace: { id: workspace.id, name: workspace.name, kind: workspace.kind },
    projects: workspace.projects.filter((project: { id: string }) => assigned.has(project.id)).map((project: unknown) => sanitizeProject(project, { includeEmails: false })),
    revision, isOwner,
  };
}

async function dispatch(request: Request, context: RouteContext, write = false) {
  try {
    if (write) sameOrigin(request);
    const user = await identity();
    const { db, ownerEmail } = runtime();
    const { segments } = await context.params;
    const row = await readRow(db);
    const isOwner = ownerFor(row, user, ownerEmail);
    const path = segments.join("/");

    if (!write && path === "me") {
      const state = readState(row);
      const portals = (state?.workspaces || []).flatMap((workspace: { name: string; clients: Array<{ id: string; name: string; email: string; active: boolean; permission: string }> }) => workspace.clients
        .filter(client => client.active && (isOwner || normalizeEmail(client.email) === normalizeEmail(user.email)))
        .map(client => ({ id: client.id, name: client.name, workspaceName: workspace.name, role: client.permission })));
      return json({ user, isOwner, portals });
    }

    if (path === "state") {
      if (!isOwner) throw new AccessError("L’archivio completo è riservato al titolare.", 403, "FORBIDDEN");
      if (!write) return json({ state: readState(row), revision: row?.revision || 0, user });
      const body = await payload(request);
      const state = validateState(body.state);
      const revision = await saveState(db, row, state, user, body.revision);
      return json({ state, revision, user });
    }

    if (segments.length === 2 && segments[0] === "portal") {
      const state = readState(row);
      if (!state || !row) throw new AccessError("Profilo cliente non disponibile.", 404, "NOT_FOUND");
      const clientId = segments[1];
      if (!write) return json(portalData(state, clientId, user, row.owner_user_id, row.revision));
      // Authorize before parsing a payload so viewers cannot use validation to
      // probe any protected project schema or mutate permission metadata.
      authorize({ state, user, ownerUserId: row.owner_user_id, clientId, write: true });
      const body = await payload(request);
      if (!Array.isArray(body.projects)) throw new AccessError("L’elenco dei progetti da aggiornare non è valido.");
      assertRevision(body.revision, row.revision);
      const next = mergePortalUpdate(state, clientId, body.projects, { user, ownerUserId: row.owner_user_id });
      const revision = await saveState(db, row, next, user, body.revision);
      return json(portalData(next, clientId, user, row.owner_user_id, revision));
    }

    return json({ error: "Operazione non disponibile.", code: "NOT_FOUND" }, 404);
  } catch (error) {
    if (error instanceof AccessError) return json({ error: error.message, code: error.code }, error.status);
    // Never return SQL, raw state, secret configuration or internal stack traces.
    console.error("Effea API request failed", error instanceof Error ? error.name : "UnknownError");
    return json({ error: "L’archivio online non è disponibile. Riprova più tardi.", code: "SERVICE_UNAVAILABLE" }, 503);
  }
}

export async function GET(request: Request, context: RouteContext) { return dispatch(request, context); }
export async function PUT(request: Request, context: RouteContext) { return dispatch(request, context, true); }
