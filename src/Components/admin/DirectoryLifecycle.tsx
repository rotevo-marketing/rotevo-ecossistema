"use client";

import {useEffect, useState} from "react";
import {request} from "@/lib/operations/api";
import {changeDirectoryRecord, type DirectoryAction} from "@/lib/operations/directoryLifecycle";
import {actionClass, DirectoryMenu, tableClass} from "./DirectoryControls";

type Entry = {id: string; name: string; updated_at: string; trashed_at: string | null};
type Entries = {clients: Entry[]; projects: Entry[]};
const date = new Intl.DateTimeFormat("pt-BR", {dateStyle: "short", timeStyle: "short", timeZone: "America/Sao_Paulo"});

export default function DirectoryLifecycle({view, onChange}: {view: "archived" | "trash"; onChange: () => void}) {
  const [entries, setEntries] = useState<Entries | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");

  async function load() {
    setError("");
    try {setEntries(await request<Entries>("/api/admin/lifecycle?view=" + view));}
    catch (cause) {setError(cause instanceof Error ? cause.message : "Falha ao carregar os registros.");}
  }
  useEffect(() => {void Promise.resolve().then(load);}, [view]); // eslint-disable-line react-hooks/exhaustive-deps

  async function change(kind: "client" | "project", row: Entry, action: DirectoryAction) {
    if (busy) return;
    if (action === "trash" && !window.confirm("Mover este registro para a lixeira por 30 dias?")) return;
    const confirmation = action === "purge" ? window.prompt("Digite EXCLUIR para confirmar a exclusão definitiva.") : undefined;
    if (action === "purge" && confirmation !== "EXCLUIR") return;
    setBusy(true); setNotice(""); setError("");
    try {
      await changeDirectoryRecord(kind, row, action, confirmation ?? undefined);
      setNotice("Registro atualizado.");
      await load();
      onChange();
    } catch (cause) {setError(cause instanceof Error ? cause.message : "Falha ao atualizar o registro.");}
    finally {setBusy(false);}
  }

  return <section className="mt-4 min-w-0 space-y-3">
    <p className="text-sm text-[#525B70]">{view === "trash" ? "Os registros podem ser recuperados nos primeiros 30 dias. Após o prazo, a exclusão definitiva depende da conferência de vínculos." : "Os registros arquivados podem ser recuperados a qualquer momento."}</p>
    {error && <div role="alert" className="rounded bg-red-50 p-3 text-sm text-red-800">{error} <button className="underline" type="button" onClick={() => void load()}>Atualizar lista</button></div>}
    {notice && <p role="status" className="text-sm text-emerald-800">{notice}</p>}
    {!entries && !error && <p role="status">Carregando registros…</p>}
    {entries && (["clients", "projects"] as const).map(group => <section key={group} className="rounded-md border border-[#E3E6ED] bg-white">
      <h2 className="px-3 py-2 text-sm font-semibold">{group === "clients" ? "Clientes" : "Planejamentos"}</h2>
      {entries[group].length ? <div className="overflow-x-auto">
        <table className={tableClass}>
          <thead><tr><th scope="col"><span className="sr-only">Ações</span></th><th scope="col">Nome</th><th scope="col">Situação</th><th scope="col">{view === "trash" ? "Recuperável até" : "Última atualização"}</th></tr></thead>
          <tbody>{entries[group].map(row => {
            const expires = row.trashed_at ? Date.parse(row.trashed_at) + 30 * 86400000 : null;
            const purge = expires !== null && Date.now() >= expires;
            const kind = group === "clients" ? "client" : "project";
            return <tr key={row.id}><td className="w-14"><DirectoryMenu label={"Mais ações para " + row.name}>{close => <>
              {(!purge || view === "archived") && <button type="button" className={actionClass} disabled={busy} onClick={() => {close(); void change(kind, row, "restore");}}>Recuperar</button>}
              {view === "archived" && <button type="button" className={actionClass} disabled={busy} onClick={() => {close(); void change(kind, row, "trash");}}>Mover para a lixeira</button>}
              {purge && <button type="button" className={actionClass + " text-red-700"} disabled={busy} onClick={() => {close(); void change(kind, row, "purge");}}>Excluir definitivamente</button>}
            </>}</DirectoryMenu></td><td>{row.name}</td><td><span className="inline-flex rounded bg-[#676879] px-2 py-1 text-xs font-semibold text-white">{view==="trash"?"Na lixeira":"Arquivado"}</span></td><td><time dateTime={new Date(expires ?? row.updated_at).toISOString()}>{date.format(new Date(expires ?? row.updated_at))}</time></td></tr>;
          })}</tbody>
        </table>
      </div> : <p className="px-3 pb-3 text-sm text-[#525B70]">Nenhum registro.</p>}
    </section>)}
  </section>;
}
