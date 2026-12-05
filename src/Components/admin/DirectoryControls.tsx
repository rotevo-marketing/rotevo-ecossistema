"use client";

import {useEffect, useId, useRef, useState, type ReactNode} from "react";
import {createPortal} from "react-dom";
import {RotevoTablerIcon, type RotevoIconName} from "@/Components/RotevoTablerIcon";

export const fieldClass = "min-h-9 min-w-0 rounded-md border border-[#DDE1EA] bg-white px-3 text-sm";
export const actionClass = "flex w-full items-center gap-2 rounded px-3 py-2 text-left text-sm hover:bg-[#F6F7FB] focus-visible:bg-[#E8F2FF] disabled:opacity-50";
export const tableClass = "min-w-[620px] w-full text-left text-sm [&_th]:bg-[#F6F7FB] [&_th]:font-semibold [&_td]:border-t [&_td]:border-[#E3E6ED] [&_:is(td,th)]:px-3 [&_:is(td,th)]:py-2 [&_tbody_tr:hover]:bg-[#FAFBFE]";

export function DirectoryMetrics({items, selected, onSelect}: {
  items: {id: string; label: string; value: number | string; icon?:RotevoIconName; tone?:string}[];
  selected: string;
  onSelect: (value: string) => void;
}) {
  return <div className="grid grid-cols-2 gap-2 sm:flex sm:flex-wrap" role="group" aria-label="Indicadores e filtros">
    {items.map(item => <button key={item.id} type="button" aria-pressed={selected === item.id}
      onClick={() => onSelect(item.id)}
      className="flex min-h-12 items-center gap-2 rounded-md border border-[#E3E6ED] border-l-[3px] bg-white px-3 py-1.5 text-left hover:bg-[#F6F7FB] aria-pressed:outline aria-pressed:outline-[#0073EA] sm:min-w-32" style={{borderLeftColor:item.tone}}>
      {item.icon&&<RotevoTablerIcon name={item.icon} size={16} className="shrink-0"/>}
      <span><strong className="mr-2 text-base tabular-nums">{item.value}</strong><span className="text-xs text-[#525B70]">{item.label}</span></span>
    </button>)}
  </div>;
}

export function ContactAvatar({name, url}: {name: string; url?: string | null}) {
  const [failedUrl,setFailedUrl] = useState<string | null>(null);
  return <span className="inline-flex size-8 shrink-0 items-center justify-center overflow-hidden rounded-full bg-[#EEE8FF] text-xs font-semibold text-[#5123C5]">
    {/* Signed avatars are served directly to preserve expiry and authorization. */}
    {/* eslint-disable-next-line @next/next/no-img-element */}
    {url && failedUrl !== url ? <img src={url} alt="" referrerPolicy="no-referrer" onError={() => setFailedUrl(url)} className="size-full object-cover"/> :
      <span aria-hidden="true">{name.trim().split(/\s+/).slice(0, 2).map(part => part.charAt(0)).join("").toUpperCase()}</span>}
  </span>;
}

export function DirectoryMenu({label, children}: {label: string; children: (close: () => void) => ReactNode}) {
  const id = useId();
  const trigger = useRef<HTMLButtonElement>(null);
  const panel = useRef<HTMLDivElement>(null);
  const [position, setPosition] = useState<{top: number; left: number; above: boolean} | null>(null);
  const close = () => {setPosition(null); document.getElementById(id + "-trigger")?.focus();};

  useEffect(() => {
    if (!position) return;
    panel.current?.querySelector<HTMLElement>("a,button:not(:disabled)")?.focus();
    function outside(event: PointerEvent) {
      const node = event.target;
      if (node instanceof Node && !panel.current?.contains(node) && !trigger.current?.contains(node)) setPosition(null);
    }
    function keyboard(event: KeyboardEvent) {
      if (event.key === "Escape") {event.preventDefault(); setPosition(null); trigger.current?.focus();}
    }
    function dismiss() {setPosition(null);}
    document.addEventListener("pointerdown", outside);
    document.addEventListener("keydown", keyboard);
    document.addEventListener("scroll", dismiss, true);
    window.addEventListener("resize", dismiss);
    return () => {
      document.removeEventListener("pointerdown", outside);
      document.removeEventListener("keydown", keyboard);
      document.removeEventListener("scroll", dismiss, true);
      window.removeEventListener("resize", dismiss);
    };
  }, [position]);

  return <>
    <button ref={trigger} id={id+"-trigger"} type="button" aria-label={label} aria-expanded={!!position} aria-controls={position ? id : undefined}
      className="inline-flex size-9 items-center justify-center rounded-md text-[#525B70] hover:bg-[#E8F2FF] focus-visible:outline-[#0073EA]"
      onClick={event => {
        if (position) {close(); return;}
        const rect = event.currentTarget.getBoundingClientRect();
        const above = window.innerHeight - rect.bottom < 250 && rect.top > 250;
        setPosition({left: Math.max(8, Math.min(rect.left, window.innerWidth - 240)), top: above ? rect.top - 4 : rect.bottom + 4, above});
      }}>
      <RotevoTablerIcon name="dots" size={20}/>
    </button>
    {position && createPortal(<div ref={panel} id={id} role="group" aria-label={label}
      className="fixed z-[180] w-56 rounded-md border border-[#E3E6ED] bg-white p-1 text-[#323647] shadow-xl"
      style={{top: position.top, left: position.left, transform: position.above ? "translateY(-100%)" : undefined}}>
      {children(close)}
    </div>, document.body)}
  </>;
}
