"use client";
import {useState} from "react";
import Link from "next/link";
import {actionClass} from "./DirectoryControls";
import AccountMenuFrame from "@/Components/operations/AccountMenuFrame";
import AccountProfileButton,{useAccountProfile} from "@/Components/operations/AccountProfileButton";
import {supabase} from "@/lib/supabase";
import {RotevoTablerIcon} from "@/Components/RotevoTablerIcon";
import AccountAppearancePreference from "@/Components/operations/AccountAppearancePreference";
type Props={email:string;name:string;avatarUrl?:string|null;onLogout:()=>Promise<void>;onLifecycle?:(view:"archived"|"trash")=>void};
export default function AdminUserMenu({email,name,avatarUrl,onLogout,onLifecycle}:Props){
 const account=useAccountProfile();
 const profileAvatar=account.profile?account.avatar:avatarUrl;
 const [changing,setChanging]=useState(false);
 const [password,setPassword]=useState(""),[confirm,setConfirm]=useState("");
 const [busy,setBusy]=useState(false),[feedback,setFeedback]=useState("");
 const display=account.profile?.displayName||name.trim()||email.split("@")[0]||"Usuário";
 async function updatePassword(){
  if(busy)return;
  if(password.length<12){setFeedback("Use uma senha com pelo menos 12 caracteres.");return;}
  if(password!==confirm){setFeedback("As senhas não coincidem.");return;}
  setBusy(true);setFeedback("");
  try{
   const {error}=await supabase.auth.updateUser({password});
   if(error){setFeedback("Não foi possível alterar a senha. Faça login novamente e tente de novo.");return;}
   setPassword("");setConfirm("");setChanging(false);
   setFeedback("Senha atualizada. Outros dispositivos podem precisar de novo login.");
  }catch{
   setFeedback("Falha de conexão ao alterar a senha. Tente novamente.");
  }finally{
   setBusy(false);
  }
 }
 return <AccountMenuFrame name={display} email={account.profile?.email||email} avatarUrl={profileAvatar} portal="strategist">{close=> <>
   {feedback&&<p role="status" className="mt-3 text-xs text-[#525B70]">{feedback}</p>}
   {changing?<div className="mt-3 space-y-2">
     <p className="text-sm font-semibold">Alterar senha</p>
     <input type="password" autoComplete="new-password" aria-label="Nova senha" value={password} onChange={e=>setPassword(e.target.value)} placeholder="Nova senha (mín. 12 caracteres)" className="w-full rounded-lg border p-2 text-sm"/>
     <input type="password" autoComplete="new-password" aria-label="Confirmar nova senha" value={confirm} onChange={e=>setConfirm(e.target.value)} placeholder="Confirme a senha" className="w-full rounded-lg border p-2 text-sm"/>
     <div className="flex gap-2"><button type="button" disabled={busy} onClick={()=>void updatePassword()} className="rounded-lg bg-[#0B142A] px-3 py-2 text-xs text-white disabled:opacity-50">Salvar senha</button><button type="button" disabled={busy} onClick={()=>{setChanging(false);setPassword("");setConfirm("");}} className="rounded-lg border px-3 py-2 text-xs">Cancelar</button></div>
   </div>:<div className="mt-2 space-y-1"><AccountProfileButton/>
    {([{view:"archived",label:"Arquivados",icon:"archive"},{view:"trash",label:"Lixeira",icon:"trash"}] as const).map(item=>
      onLifecycle?<button type="button" key={item.view} className={actionClass} onClick={()=>{close();onLifecycle(item.view);}}><RotevoTablerIcon name={item.icon} size={18}/>{item.label}</button>:
        <Link key={item.view} href={"/admin?section="+item.view} onClick={close} className={actionClass}><RotevoTablerIcon name={item.icon} size={18}/>{item.label}</Link>)}
    <button type="button" onClick={()=>{setChanging(true);setFeedback("");}} className="flex min-h-10 w-full cursor-pointer items-center gap-3 rounded-lg px-3 py-2.5 text-left text-[13px] font-medium text-[#323647] hover:bg-[#F6F7FB] focus-visible:outline-2 focus-visible:outline-[#6C5CE7]"><RotevoTablerIcon name="key" size={18} stroke={1.7}/><span>Alterar senha</span></button>
    {process.env.NEXT_PUBLIC_ROTEVO_APPEARANCE_ENABLED==="true"&&<AccountAppearancePreference/>}
    <div className="my-1 border-t border-[#E3E7F0]"/><button type="button" onClick={()=>void onLogout()} className="flex min-h-10 w-full cursor-pointer items-center gap-3 rounded-lg px-3 py-2.5 text-left text-[13px] font-medium text-[#B33A4D] hover:bg-[#FFF4F5] focus-visible:outline-2 focus-visible:outline-[#6C5CE7]"><RotevoTablerIcon name="logout" size={18} stroke={1.7}/><span>Sair</span></button>
   </div>}
 </>}</AccountMenuFrame>;
}
