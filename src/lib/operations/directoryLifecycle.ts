import {request} from "@/lib/operations/api";

export type DirectoryAction = "pause" | "activate" | "archive" | "trash" | "restore" | "purge";

export function changeDirectoryRecord(kind: "client" | "project", record: {id: string; updated_at: string}, action: DirectoryAction, confirmation?: string) {
  return request("/api/admin/lifecycle", "PATCH", {
    kind, id: record.id, action, expectedUpdatedAt: record.updated_at, confirmation,
  });
}

export async function resolveDirectoryPhotos(ids: string[]) {
  const unique = [...new Set(ids)];
  const results = await Promise.allSettled(Array.from({length: Math.ceil(unique.length / 100)}, (_, index) =>
    request<{links: Record<string, string>}>("/api/assets/resolve", "POST", {ids: unique.slice(index * 100, (index + 1) * 100)})));
  return Object.assign({}, ...results.flatMap(result => result.status === "fulfilled" ? [result.value.links] : [])) as Record<string,string>;
}
