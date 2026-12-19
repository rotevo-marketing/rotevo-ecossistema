import {authorizeProject,failure,identity,response,uuid} from "@/lib/operations/server";
import {workspaceForClient} from "@/lib/operations/model";
import {projectForClient,type PrivateProjectRow} from "@/lib/security/projectForClient";

export const runtime = "nodejs";

// "Ver como cliente": mesma projecao do Portal (projectForClient), somente leitura, para a equipe autorizada.
// Nao personifica o cliente e nao expoe sessao, tokens, financeiro nem URLs de arquivos.
export async function GET(request: Request) {
  const auth = await identity(request);
  if (auth.error) return auth.error;
  const {identity:me} = auth;
  const clientId = new URL(request.url).searchParams.get("clientId");
  if (!uuid(clientId)) return failure(400);
  if (me.profile.role !== "strategist" || !me.member?.active) return failure(403);
  const [rows, workspace, client] = await Promise.all([
    me.db.from("planning_projects").select("id,client_id,title,slug,description,status,updated_at,data").eq("client_id", clientId).is("trashed_at", null).neq("status", "archived").order("updated_at", {ascending:false}),
    me.db.from("client_workspaces").select("data").eq("client_id", clientId).maybeSingle(),
    me.db.from("clients").select("name,status").eq("id", clientId).maybeSingle()
  ]);
  if (rows.error || workspace.error || client.error) return failure(503);
  if (!client.data) return failure(404);
  const modules = workspaceForClient(workspace.data?.data).modules;
  const authorized: PrivateProjectRow[] = [];
  for (const row of (rows.data ?? []) as PrivateProjectRow[]) if (await authorizeProject(me, row.id)) authorized.push(row);
  return response({
    client: {name: client.data.name, status: client.data.status}, modules,
    projects: authorized.map(p => projectForClient(p, modules))
  });
}
