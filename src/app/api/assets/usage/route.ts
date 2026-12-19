import {administrator,failure,identity,response} from "@/lib/operations/server";
import {mediaCaps,readUsage,usageLevel} from "@/lib/media/quota";
import {mediaLimits} from "@/lib/media/policy";
import {activeBackend} from "@/lib/media/storage";

export const runtime = "nodejs";

// Painel de consumo para a equipe administradora: somente leitura, sem URLs nem nomes de arquivos.
export async function GET(request: Request) {
  const auth = await identity(request);
  if (auth.error) return auth.error;
  if (!administrator(auth.identity)) return failure(403);
  const usage = readUsage((await auth.identity.db.rpc("rotevo_media_usage",{p_client_id:null,p_project_id:null})).data);
  if (!usage) return failure(503);
  const caps = mediaCaps();
  return response({
    backend: activeBackend(), usage, caps, limits: mediaLimits(),
    level: usageLevel(usage.global_bytes, caps.globalBytes, caps.warnRatio)
  });
}
