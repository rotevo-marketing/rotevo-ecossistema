import {administrator, body, failure, identity, response, uuid} from "@/lib/operations/server";

export const runtime = "nodejs";

// Compatibility for existing callers: a confirmed removal now enters retention.
export async function DELETE(request: Request) {
  const auth = await identity(request);
  if (auth.error) return auth.error;
  if (!administrator(auth.identity)) return failure(403);
  let input;
  try {input=await body(request,4096);} catch {return failure(400);}
  if (Object.keys(input).some(key => !["projectId","expectedUpdatedAt","confirmed"].includes(key)) ||
    input.confirmed!==true || !uuid(input.projectId) || typeof input.expectedUpdatedAt!=="string" ||
    !Number.isFinite(Date.parse(input.expectedUpdatedAt))) return failure(400);
  const {error}=await auth.identity.db.rpc("rotevo_directory_lifecycle",{
    p_actor:auth.identity.userId,p_kind:"project",p_id:input.projectId,p_action:"trash",p_expected:input.expectedUpdatedAt,
  });
  if(error)return failure(error.code==="42501"?403:error.code==="P0002"?404:error.code==="P0001"?409:503);
  return response({deletedId:input.projectId});
}
