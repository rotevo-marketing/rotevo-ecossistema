"use client";

import {useEffect, useState} from "react";
import {request} from "@/lib/operations/api";
import {changeDirectoryRecord, type DirectoryAction} from "@/lib/operations/directoryLifecycle";
import DialogFocus from "@/Components/ui/DialogFocus";
import {actionClass, DirectoryMenu, tableClass} from "./DirectoryControls";

type Entry = {id: string; name: string; updated_at: string; trashed_at: string | null};
type Entries = {clients: Entry[]; projects: Entry[]};
const date = new Intl.DateTimeFormat("pt-BR", {dateStyle: "short", timeStyle: "short", timeZone: "America/Sao_Paulo"});

export default function DirectoryLifecycle({view, onChange}: {view: "archived" | "trash"; onChange: () => void}) {
  const [entries, setEntries] = useState<Entries | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [purgeTarget,setPurgeTarget] = useState<{kind:"client"|"project";row:Entry}|null>(null);
  const [confirmation,setConfirmation] = useState("");

  async function load() {
    setError("");
    try {setEntries(await request<Entries>("/api/admin/lifecycle?view=" + view));}
    catch (cause) {setError(cause instanceof Error ? cause.message : "Falha ao carregar os registros.");}
  }
  useEffect(() => {void Promise.resolve().then(load);}, [view]); // eslint-disable-line react-hooks/exhaustive-deps

  async function change(kind: "client" | "project", row: Entry, action: DirectoryAction, confirmation?: string) {
    if (busy) return;
    if (action === "trash" && !window.confirm("Mover este registro para a lixeira por 30 dias?")) return;
    if (action === "purge" && confirmation !== "EXCLUIR") return;
    setBusy(true); setNotice(""); setError("");
    try {
      await changeDirectoryRecord(kind, row, action, confirmation ?? undefined);
      setPurgeTarget(null);
      setNotice("Registro atualizado.");
      await load();
      onChange();
    } catch (cause) {setError(cause instanceof Error ? cause.message : "Falha ao atualizar o registro.");}
    finally {setBusy(false);}
  }

  return <section className="mt-4 min-w-0 space-y-3">
    <p className="text-sm text-[#525B70]">{view === "trash" ? "A recuperação fica disponível por 30 dias. A exclusão definitiva pode ser solicitada antes ou depois desse prazo, mediante confirmação e conferência de vínculos." : "Os registros arquivados podem ser recuperados a qualquer momento."}</p>
    {error && !purgeTarget && <div role="alert" className="rounded bg-red-50 p-3 text-sm text-red-800">{error} <button className="underline" type="button" onClick={() => void load()}>Atualizar lista</button></div>}
    {notice && <p role="status" className="text-sm text-emerald-800">{notice}</p>}
    {purgeTarget&&<div className="fixed inset-0 z-[200] grid place-items-center bg-slate-900/45 p-4">
      <form role="dialog" aria-modal="true" aria-labelledby="directory-purge-title" className="w-full max-w-md space-y-4 rounded-xl bg-white p-5 shadow-xl"
        onSubmit={event=>{event.preventDefault();void change(purgeTarget.kind,purgeTarget.row,"purge",confirmation);}}>
        <DialogFocus onClose={()=>{if(!busy)setPurgeTarget(null);}}/>
        <h2 id="directory-purge-title" className="text-lg font-semibold">Excluir definitivamente</h2>
        <p className="text-sm">A exclusão de <strong>{purgeTarget.row.name}</strong> é irreversível. Registros protegidos ou vinculados são preservados.</p>
        {error&&<p role="alert" className="rounded bg-red-50 p-2 text-sm text-red-800">{error}</p>}
        <label className="block text-sm">Digite EXCLUIR para confirmar<input className="mt-1 block w-full rounded border border-slate-300 p-2" value={confirmation} autoComplete="off" onChange={event=>setConfirmation(event.target.value)}/></label>
        <div className="flex justify-end gap-2">
          <button type="button" className="rounded border border-slate-300 px-3 py-2" disabled={busy} onClick={()=>{setPurgeTarget(null);setError("");}}>Cancelar</button>
          <button type="submit" className="rounded bg-red-700 px-3 py-2 text-white disabled:opacity-50" disabled={busy||confirmation!=="EXCLUIR"}>Confirmar exclusão</button>
        </div>
      </form>
    </div>}
    {!entries && !error && <p role="status">Carregando registros…</p>}
    {entries && (["clients", "projects"] as const).map(group => <section key={group} className="rounded-md border border-[#E3E6ED] bg-white">
      <h2 className="px-3 py-2 text-sm font-semibold">{group === "clients" ? "Clientes" : "Planejamentos"}</h2>
      {entries[group].length ? <div className="overflow-x-auto">
        <table className={tableClass}>
          <thead><tr><th scope="col"><span className="sr-only">Ações</span></th><th scope="col">Nome</th><th scope="col">Situação</th><th scope="col">{view === "trash" ? "Recuperável até" : "Última atualização"}</th></tr></thead>
          <tbody>{entries[group].map(row => {
            const expires = row.trashed_at ? Date.parse(row.trashed_at) + 30 * 86400000 : null;
            const expired = expires !== null && Date.now() >= expires;
            const kind = group === "clients" ? "client" : "project";
            return <tr key={row.id}><td className="w-14"><DirectoryMenu label={"Mais ações para " + row.name}>{close => <>
              {(!expired || view === "archived") && <button type="button" className={actionClass} disabled={busy} onClick={() => {close(); void change(kind, row, "restore");}}>Recuperar</button>}
              {view === "archived" && <button type="button" className={actionClass} disabled={busy} onClick={() => {close(); void change(kind, row, "trash");}}>Mover para a lixeira</button>}
              {view === "trash" && <button type="button" className={actionClass + " text-red-700"} disabled={busy} onClick={() => {close(); setConfirmation(""); setError(""); setPurgeTarget({kind,row});}}>Excluir definitivamente</button>}
            </>}</DirectoryMenu></td><td>{row.name}</td><td><span className="inline-flex rounded bg-[#676879] px-2 py-1 text-xs font-semibold text-white">{view==="trash"?"Na lixeira":"Arquivado"}</span></td><td><time dateTime={new Date(expires ?? row.updated_at).toISOString()}>{date.format(new Date(expires ?? row.updated_at))}</time></td></tr>;
          })}</tbody>
        </table>
      </div> : <p className="px-3 pb-3 text-sm text-[#525B70]">Nenhum registro.</p>}
    </section>)}
  </section>;
}
