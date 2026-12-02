"use client";

import { useEffect, useState } from "react";
import EditorialManager from "@/Components/admin/EditorialManager";
import ClientContent from "@/Components/cliente/ClientContent";
import ClientEditorialMiniCalendar from "@/Components/cliente/ClientEditorialMiniCalendar";
import type { EditorialItem } from "@/Components/cliente/EditorialCalendar";
import { editorialChannels } from "@/lib/editorial/channels";

const month = new Intl.DateTimeFormat("en-CA", { timeZone: "America/Sao_Paulo", year: "numeric", month: "2-digit" }).format(new Date());
const items: EditorialItem[] = editorialChannels.map((channel, index) => ({
  id: "channel-" + index,
  title: channel.label + (index === 0 ? " · Título sintético longo para conferir o truncamento dentro do calendário" : " · Conteúdo sintético"),
  channel: channel.value,
  format: "Publicação",
  publishDate: month + "-" + String(index < 4 ? 3 : index + 2).padStart(2, "0"),
  status: index === 4 ? "awaiting_client" : "scheduled",
  priority: index === 4 ? "high" : "normal",
  version: "01",
  visibleToClient: true,
}));
items.push({ ...items[0], id: "private", title: "Canário privado", channel: "Tráfego pago", publishDate: month + "-22", visibleToClient: false });

export default function EditorialChannelsFixture() {
  const [projects, setProjects] = useState([{
    id: "00000000-0000-4000-8000-000000000001",
    title: "Projeto demonstrativo",
    updated_at: "2026-01-01T00:00:00Z",
    clients: { id: "synthetic-client", name: "Cliente sintético", slug: "sintetico" },
    data: { editorialCalendar: items },
  }]);
  const [view, setView] = useState("");
  const [miniSelection, setMiniSelection] = useState("");
  useEffect(() => {
    const saved = localStorage.getItem("editorial-channels-fixture");
    if (saved) setProjects(JSON.parse(saved));
    setView(new URLSearchParams(location.search).get("view") || "strategist");
  }, []);

  return (
    <main className="rv-ui3 rv-ui2 mx-auto w-full max-w-[1360px] p-3 sm:p-6">
      <h1 className="mb-4 text-xl font-semibold">{view === "strategist" ? "Painel do Estrategista" : "Portal do Cliente"}</h1>
      {view === "strategist" && <EditorialManager projects={projects} onChanged={(id, data, updated_at) => {
        const next = projects.map(project => project.id === id ? { ...project, data: { editorialCalendar: data?.editorialCalendar ?? [] }, updated_at } : project);
        localStorage.setItem("editorial-channels-fixture", JSON.stringify(next));
        setProjects(next);
      }} />}
      {view === "client" && <ClientContent projects={projects} />}
      {view === "mini" && <ClientEditorialMiniCalendar
        items={projects[0].data.editorialCalendar.filter(item => item.visibleToClient).map(item => ({ ...item, projectId: projects[0].id }))}
        onSelect={(_project, id) => setMiniSelection(id)} />}
      {miniSelection && <p role="status">{miniSelection}</p>}
    </main>
  );
}
