import {RotevoTablerIcon} from "@/Components/RotevoTablerIcon";
import {splitClientActionInstructions} from "@/lib/workflow/clientActionsContract";

export default function ClientActionInstructions({value}:{value:string}){
 const {instructions,reference,script}=splitClientActionInstructions(value);
 const materials=[
  {url:reference,label:"Acessar referência",icon:"link" as const},
  {url:script,label:"Acessar roteiro",icon:"file-text" as const},
 ].filter(material=>material.url);
 return <>
  <div><h4 className="text-sm font-semibold">Instruções</h4><p className="mt-2 whitespace-pre-wrap break-words text-sm leading-relaxed text-[#525B70]">{instructions}</p></div>
  {materials.length>0&&<section aria-label="Materiais de apoio" className="space-y-2">
   <h4 className="text-xs font-semibold">Materiais de apoio</h4>
   <div className="flex flex-wrap gap-2">{materials.map(material=><a key={material.label} href={material.url}
    target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-2 rounded-lg border border-[#E3E7F0] px-3 py-2 text-xs font-medium text-[#0060B9] underline underline-offset-2 hover:text-[#0073EA] focus-visible:outline-2 focus-visible:outline-[#0060B9] focus-visible:outline-offset-2 dark:text-[#93C5FD] hover:bg-[#F7F5FF]">
    <RotevoTablerIcon name={material.icon} size={15}/>{material.label}
   </a>)}</div>
  </section>}
 </>;
}
