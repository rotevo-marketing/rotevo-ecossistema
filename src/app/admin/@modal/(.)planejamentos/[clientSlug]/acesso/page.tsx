"use client";
import {useRouter} from "next/navigation";
import AcessoClientePage from "@/app/admin/planejamentos/[clientSlug]/acesso/page";
import {RotevoTablerIcon} from "@/Components/RotevoTablerIcon";
import DialogFocus from "@/Components/ui/DialogFocus";

/** Configuração de acesso no contexto de Projetos.
 * O componente original mantém a autorização no servidor, sem duplicar credenciais. */
export default function ProjectAccessDrawer(){
 const router=useRouter();
 return <div className="fixed inset-0 z-[170] flex justify-end">
   <button type="button" aria-label="Fechar configuração de acesso" onClick={()=>router.back()} className="absolute inset-0 bg-[#101828]/50"/>
   <aside role="dialog" aria-modal="true" aria-label="Configurar acesso do cliente" className="relative z-10 h-full w-full max-w-[760px] overflow-y-auto bg-white shadow-2xl">
     <DialogFocus onClose={()=>router.back()}/>
     <div className="sticky top-0 z-20 flex items-center justify-between gap-3 border-b border-[#E3E6ED] bg-white px-4 py-2">
       <h2 className="text-base font-semibold text-[#323647]">Configurar acesso</h2>
       <button type="button" onClick={()=>router.back()} aria-label="Fechar painel de acesso" className="inline-flex size-9 items-center justify-center rounded-md border border-[#E3E6ED] text-[#525B70] hover:bg-[#F6F7FB]"><RotevoTablerIcon name="x" size={18}/></button>
     </div>
     <div className="rv3-modal-client-access"><AcessoClientePage/></div>
   </aside>
 </div>;
}
