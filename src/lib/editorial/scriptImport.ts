// Importacao de roteiros em lote: texto colado ou arquivo CSV/TSV -> previa com validacao e deduplicacao -> itens em "idea".
// Puro e sem rede: a gravacao passa pelo mesmo fluxo e pelas mesmas validacoes do cadastro individual (/api/admin/project/update).
// Nada e aprovado, publicado ou compartilhado com o cliente; os itens nascem como ideia privada, versao 01.
export const IMPORT_LIMITS={rows:50,calendar:300,title:150,summary:1200,url:2048,field:100} as const;
export type ImportStatus="novo"|"duplicado_existente"|"duplicado_lote"|"erro";
export type ImportRow={line:number;status:ImportStatus;errors:string[];item?:ImportedItem};
export type ImportedItem={title:string;channel:string;format:string;publishDate:string;ideaSummary?:string;briefUrl?:string};
export type ExistingItem={title?:string;channel?:string;publishDate?:string;deletedAt?:string};
const norm=(v:string)=>v.trim().toLocaleLowerCase("pt-BR").normalize("NFD").replace(/\p{M}/gu,"").replace(/\s+/g," ");
const HEADERS:Record<string,keyof ImportedItem|"data_alt">={titulo:"title",tema:"title",canal:"channel",rede:"channel",formato:"format",data:"publishDate","data de publicacao":"publishDate",publicacao:"publishDate",roteiro:"ideaSummary",resumo:"ideaSummary",ideia:"ideaSummary",link:"briefUrl","link do roteiro":"briefUrl",briefing:"briefUrl"};
/** Separa linhas e colunas respeitando aspas (campos com quebra de linha e "" escapado). Delimitador: tab, ; ou , (o mais frequente no cabecalho). */
export function parseTable(text:string):string[][]{
 const src=text.replace(/^\uFEFF/,"").replace(/\r\n?/g,"\n");
 const first=src.split("\n",1)[0]??"";
 const d=[["\t",first.split("\t").length],[";",first.split(";").length],[",",first.split(",").length]].sort((a,b)=>(b[1] as number)-(a[1] as number))[0][0] as string;
 const rows:string[][]=[];let row:string[]=[],cur="",q=false;
 for(let i=0;i<src.length;i++){
  const c=src[i];
  if(q){if(c==='"'){if(src[i+1]==='"'){cur+='"';i++;}else q=false;}else cur+=c;continue;}
  if(c==='"'&&cur==="")q=true;else if(c===d){row.push(cur);cur="";}else if(c==="\n"){row.push(cur);rows.push(row);row=[];cur="";}else cur+=c;
 }
 if(cur!==""||row.length){row.push(cur);rows.push(row);}
 return rows.filter(r=>r.some(c=>c.trim()!==""));
}
function isoDate(v:string):string|null{
 const t=v.trim();let y:number,m:number,d:number,x:RegExpExecArray|null;
 if((x=/^(\d{4})-(\d{2})-(\d{2})$/.exec(t)))[y,m,d]=[+x[1],+x[2],+x[3]];
 else if((x=/^(\d{1,2})\/(\d{1,2})\/(\d{4})$/.exec(t)))[y,m,d]=[+x[3],+x[2],+x[1]];
 else return null;
 const dt=new Date(Date.UTC(y,m-1,d));if(dt.getUTCFullYear()!==y||dt.getUTCMonth()!==m-1||dt.getUTCDate()!==d||y<2020||y>2100)return null;
 return String(y)+"-"+String(m).padStart(2,"0")+"-"+String(d).padStart(2,"0");
}
const httpsUrl=(v:string)=>{if(v.length>IMPORT_LIMITS.url)return null;try{const u=new URL(v);return u.protocol==="https:"&&!u.username&&!u.password?u.toString():null;}catch{return null;}};
const strip=(v:string)=>v.replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/g,"").trim();
export const dedupeKey=(i:{title?:string;channel?:string;publishDate?:string})=>norm(i.title??"")+"|"+norm(i.channel??"")+"|"+(i.publishDate??"");
/** Valida e classifica cada linha. `knownChannels`: valores de editorialChannels. Canal desconhecido e erro (nao cria canal novo). */
export function previewImport(text:string,existing:ExistingItem[],knownChannels:readonly string[],defaults={channel:"Instagram",format:"Reels"}):{rows:ImportRow[];fatal?:string;creatable:number}{
 if(typeof text!=="string"||text.length>400000)return {rows:[],fatal:"Conteúdo grande demais para importar de uma vez.",creatable:0};
 const table=parseTable(text);if(table.length<2)return {rows:[],fatal:"Inclua uma linha de cabeçalho (título, canal, formato, data, roteiro, link) e ao menos uma linha de conteúdo.",creatable:0};
 const map=table[0].map(h=>HEADERS[norm(h)]);
 if(!map.includes("title")||!map.includes("publishDate"))return {rows:[],fatal:"O cabeçalho precisa ter as colunas “título” e “data”.",creatable:0};
 const body=table.slice(1);if(body.length>IMPORT_LIMITS.rows)return {rows:[],fatal:"Importe no máximo "+IMPORT_LIMITS.rows+" linhas por vez.",creatable:0};
 const channels=new Map(knownChannels.map(c=>[norm(c),c]));
 const live=existing.filter(e=>!e.deletedAt),seenExisting=new Set(live.map(dedupeKey)),seen=new Set<string>();
 let room=IMPORT_LIMITS.calendar-existing.length;
 const rows=body.map((cells,idx):ImportRow=>{
  const line=idx+2,get=(k:keyof ImportedItem)=>{const i=map.indexOf(k);return i<0?"":strip(cells[i]??"");};
  const errors:string[]=[];
  const title=get("title"),publishDate=isoDate(get("publishDate"));
  if(!title)errors.push("Título ausente.");else if(title.length>IMPORT_LIMITS.title)errors.push("Título acima de "+IMPORT_LIMITS.title+" caracteres.");
  if(!publishDate)errors.push("Data inválida (use AAAA-MM-DD ou DD/MM/AAAA).");
  const chRaw=get("channel"),channel=chRaw?channels.get(norm(chRaw)):defaults.channel;
  if(!channel)errors.push("Canal desconhecido: “"+chRaw.slice(0,40)+"”.");
  const format=get("format")||defaults.format;if(format.length>IMPORT_LIMITS.field)errors.push("Formato acima de "+IMPORT_LIMITS.field+" caracteres.");
  const summary=get("ideaSummary");if(summary.length>IMPORT_LIMITS.summary)errors.push("Roteiro acima de "+IMPORT_LIMITS.summary+" caracteres (use o link do roteiro).");
  const linkRaw=get("briefUrl"),link=linkRaw?httpsUrl(linkRaw):"";if(linkRaw&&!link)errors.push("Link precisa ser HTTPS válido, sem credenciais.");
  if(errors.length)return {line,status:"erro",errors};
  const item:ImportedItem={title,channel:channel as string,format,publishDate:publishDate as string,...(summary?{ideaSummary:summary}:{}),...(link?{briefUrl:link}:{})};
  const key=dedupeKey(item);
  if(seenExisting.has(key))return {line,status:"duplicado_existente",errors:["Já existe conteúdo com mesmo título, canal e data."],item};
  if(seen.has(key))return {line,status:"duplicado_lote",errors:["Repetido neste lote."],item};
  seen.add(key);
  if(room<=0)return {line,status:"erro",errors:["O projeto atingiu o limite de "+IMPORT_LIMITS.calendar+" conteúdos."]};
  room--;return {line,status:"novo",errors:[],item};
 });
 return {rows,creatable:rows.filter(r=>r.status==="novo").length};
}
/** Itens prontos para o calendario: ideia privada, versao 01, id novo. Nunca compartilhados nem aprovados. */
export function buildItems(rows:ImportRow[],newId:()=>string){
 return rows.filter(r=>r.status==="novo"&&r.item).map(r=>({id:newId(),version:"01",status:"idea" as const,visibleToClient:false,caption:"",...(r.item as ImportedItem)}));
}
