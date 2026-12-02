import { execFileSync } from "node:child_process";
import { ESLint } from "eslint";
import { relative, resolve } from "node:path";
const base=process.argv[2]??"c78d593df4ea9a7bc509db45bbaf0ac41a703c58";
const git=args=>execFileSync("git",args,{encoding:"utf8"});
const paths=git(["diff","--name-only",base,"--","src"]).trim().split(/\r?\n/).filter(path=>/\.tsx?$/.test(path));
const eslint=new ESLint();
const results=await eslint.lintFiles(paths);
console.log((await eslint.loadFormatter("stylish")).format(results));
const key=message=>JSON.stringify([message.ruleId,message.severity,message.message.split("\n")[0]]);
for(const result of results){
 const path=relative(resolve(),result.filePath).replaceAll("\\","/");
 if(!paths.includes(path))throw new Error("Unexpected ESLint path "+result.filePath);
 const exists=git(["ls-tree",base,"--",path]).length>0;
 const previous=exists?(await eslint.lintText(git(["show",base+":"+path]),{filePath:path}))[0].messages.map(key):[];
 for(const message of result.messages){
  const index=previous.indexOf(key(message));
  if(index<0)throw new Error("New ESLint diagnostic in "+path+" at line "+message.line);
  previous.splice(index,1);
 }
}
console.log("No new ESLint diagnostics against deployed baseline.");
