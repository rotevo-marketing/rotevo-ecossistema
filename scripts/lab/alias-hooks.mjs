import {pathToFileURL} from "node:url";
import {existsSync} from "node:fs";
import path from "node:path";
const root=path.resolve(import.meta.dirname,"../../src");
/** Resolve o alias "@/..." para src/... com extensao .ts/.tsx (somente para scripts operacionais). */
export async function resolve(specifier,context,next){
 if(specifier.startsWith("@/")){
  const base=path.join(root,specifier.slice(2));
  for(const ext of [".ts",".tsx","/index.ts"])if(existsSync(base+ext))return next(pathToFileURL(base+ext).href,context);
 }
 return next(specifier,context);
}
