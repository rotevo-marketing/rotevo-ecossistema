import type { getEditorialChannelFilters } from "@/lib/editorial/channels";
import { EditorialChannelIcon } from "./EditorialChannelIdentity";

export default function EditorialChannelFilters({ options, value, onChange, className }: {
  options: ReturnType<typeof getEditorialChannelFilters>;
  value: string;
  onChange: (value: string) => void;
  className: string;
}) {
  const isPrimary = options.primary.some(channel => channel.value === value);
  const buttonClass = (id: string) => "inline-flex min-h-9 cursor-pointer items-center gap-1.5 rounded-lg px-2.5 py-2 text-xs font-medium " +
    (value === id ? "bg-[#EDEAFF] text-[#5949D1]" : "text-[#687487] hover:bg-[#F6F7FB]");

  return (
    <div className={className} role="group" aria-label="Filtrar conteúdos por canal">
      <button type="button" aria-pressed={value === "all"} onClick={() => onChange("all")} className={buttonClass("all")}>Todos os canais</button>
      {options.primary.map(channel => (
        <button key={channel.value} type="button" aria-pressed={value === channel.value}
          onClick={() => onChange(channel.value)} className={buttonClass(channel.value)}>
          <EditorialChannelIcon value={channel.value} />
          {channel.label}
        </button>
      ))}
      {options.additional.length > 0 && (
        <select aria-label="Outros canais editoriais" value={isPrimary || value === "all" ? "" : value}
          onChange={event => onChange(event.target.value || "all")}
          className="min-h-9 max-w-full cursor-pointer rounded-lg border border-[#E3E7F0] bg-white px-2 text-xs font-medium">
          <option value="">Outros canais</option>
          {options.additional.map(channel => <option key={channel.value} value={channel.value}>{channel.label}</option>)}
        </select>
      )}
    </div>
  );
}
