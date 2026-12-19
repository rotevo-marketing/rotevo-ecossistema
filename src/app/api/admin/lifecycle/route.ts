import {administrator, body, failure, identity, response, uuid} from "@/lib/operations/server";

export const runtime = "nodejs";

export async function GET(request: Request) {
  const auth = await identity(request);
  if (auth.error) return auth.error;
  if (!administrator(auth.identity)) return failure(403);
  const view = new URL(request.url).searchParams.get("view");
  if (view !== "archived" && view !== "trash") return failure(400);
  const {db} = auth.identity;
  const clients = db.from("clients").select("id,name,status,updated_at,trashed_at").eq("status", "archived");
  const projects = db.from("planning_projects").select("id,name:title,status,updated_at,trashed_at").eq("status", "archived");
  const [clientRows, projectRows] = await Promise.all([
    (view === "trash" ? clients.not("trashed_at", "is", null) : clients.is("trashed_at", null)).order("updated_at", {ascending: false}),
    (view === "trash" ? projects.not("trashed_at", "is", null) : projects.is("trashed_at", null)).order("updated_at", {ascending: false}),
  ]);
  if (clientRows.error || projectRows.error) return failure(503);
  return response({clients: clientRows.data, projects: projectRows.data});
}

export async function PATCH(request: Request) {
  const auth = await identity(request);
  if (auth.error) return auth.error;
  if (!administrator(auth.identity)) return failure(403);
  let input;
  try {input = await body(request, 4096);} catch {return failure(400);}
  const {kind, id, action, expectedUpdatedAt, confirmation} = input;
  if ((kind !== "client" && kind !== "project") || !uuid(id) ||
    typeof expectedUpdatedAt !== "string" || !Number.isFinite(Date.parse(expectedUpdatedAt)) ||
    typeof action !== "string" || !["pause", "activate", "archive", "trash", "restore", "purge"].includes(action) ||
    (action === "purge" && confirmation !== "EXCLUIR")) return failure(400);

  const result = await auth.identity.db.rpc("rotevo_directory_lifecycle", {
    p_actor: auth.identity.userId, p_kind: kind, p_id: id, p_action: action, p_expected: expectedUpdatedAt,
    ...(action === "purge" ? {p_confirm_purge: confirmation === "EXCLUIR"} : {}),
  });
  if (result.error) {
    switch (result.error.code) {
      case "42501": return failure(403);
      case "P0002": return failure(404);
      case "23503": return failure(409, "Este registro possui dados vinculados ou conteúdo protegido.");
      case "P0001": return failure(409, "O registro mudou, o prazo de recuperação terminou ou a ação ainda não está disponível. Atualize a lista.");
      default: return failure(503, "O ciclo de vida está indisponível. Tente novamente.");
    }
  }
  return response({record: result.data});
}
