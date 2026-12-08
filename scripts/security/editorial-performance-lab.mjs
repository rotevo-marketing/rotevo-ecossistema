import assert from "node:assert/strict";
import {spawn} from "node:child_process";
import {createHmac} from "node:crypto";
import {readFileSync} from "node:fs";
import {createRequire} from "node:module";
import {dirname,resolve} from "node:path";
import {setTimeout as delay} from "node:timers/promises";

assert.equal(process.env.ROTEVO_PERF_LAB,"YES_LOCAL_ONLY");
const port=Number(process.env.ROTEVO_PERF_PG_PORT??55321);
const httpPort=Number(process.env.ROTEVO_PERF_HTTP_PORT??55322);
const {Client}=createRequire(resolve(process.env.ROTEVO_PERF_NODE_MODULES,"package.json"))("pg");
const project="b0000000-0000-4000-8000-000000000003";
const tenant="f0000000-0000-4000-8000-000000000001";
const clientA="a0000000-0000-4000-8000-000000000001";
const clientB="a0000000-0000-4000-8000-000000000002";
const password="synthetic-local-laboratory-signing-key-only";
const connect=async(database)=>{
 const client=new Client({host:"127.0.0.1",port,user:"postgres",database,connectionTimeoutMillis:5000,query_timeout:10000});
 await client.connect();
 return client;
};
function expand(file){
 return readFileSync(file,"utf8").split("\n").map(line=>line.startsWith("\\ir ")
  ?expand(resolve(dirname(file),line.slice(4)))
  :line.startsWith("\\set ")?"":line).join("\n");
}
const fixture=expand("scripts/security/db-ui3-editorial-workflow-isolated.sql");
const release=readFileSync("supabase/migrations/20261114144547_ui3_pr15_operational_workflow_release.sql","utf8");
const rpcStart=release.indexOf("create or replace function public.rotevo_editorial_workflow_decide(");
const baseline=release.slice(rpcStart,release.indexOf(" to authenticated;",rpcStart)+" to authenticated;".length);
const migration=readFileSync("supabase/migrations/20261208203000_editorial_decision_performance.sql","utf8");
const admin=await connect("postgres");
const suffix=String(process.pid);
const oldDb="rotevo_perf_before_"+suffix;
const newDb="rotevo_perf_after_"+suffix;
const postgrestProcesses=[];
const bearer=(sub,claims={})=>{
 const encode=x=>Buffer.from(JSON.stringify(x)).toString("base64url");
 const value=encode({alg:"HS256",typ:"JWT"})+"."+encode({sub,role:"authenticated",exp:Math.floor(Date.now()/1000)+600,app_metadata:claims});
 return value+"."+createHmac("sha256",password).update(value).digest("base64url");
};

async function prepare(database,sql){
 await admin.query("create database "+database);
 const db=await connect(database);
 try{
  await db.query(fixture);
  await db.query(`
   alter table public.planning_projects add column title text default 'Synthetic';
   alter table public.planning_projects add column slug text;
   alter table public.planning_projects add column description text;
   alter table public.planning_projects add column status text default 'draft';
   create or replace function auth.uid() returns uuid language sql stable as
   $$ select coalesce(nullif(current_setting('request.jwt.claim.sub',true),''),
                      nullif(current_setting('request.jwt.claims',true),'')::jsonb->>'sub')::uuid $$;
   grant select on public.planning_projects to service_role;
  `);
  await db.query("delete from public.client_users where user_id=$1",["a0000000-0000-4000-8000-000000000004"]);
  await db.query(sql);
  const privateDocument=Array.from({length:1500},(_,i)=>"synthetic-private-document-"+i);
  await db.query("update planning_projects set data=jsonb_build_object('documents',$2::jsonb,'ecosystem2027',jsonb_build_object('body',$2::jsonb),'editorialCalendar',$3::jsonb) where id=$1",[
   project,JSON.stringify(privateDocument),JSON.stringify([
    {id:"fresh",version:"10",status:"idea_pending",visibleToClient:true},
    {id:"missing-request",version:"11",status:"idea",visibleToClient:true},
    {id:"second",version:"12",status:"awaiting_client",visibleToClient:true},
   ]),
  ]);
 }finally{await db.end();}
}

async function serve(database,listen){
 const binary=resolve(process.env.ROTEVO_PERF_POSTGREST);
 const child=spawn(binary,{env:{...process.env,
  PGRST_DB_URI:`postgresql://rotevo_perf_authenticator@127.0.0.1:${port}/${database}`,
  PGRST_DB_SCHEMAS:"public",PGRST_DB_ANON_ROLE:"anon",PGRST_DB_POOL:"12",PGRST_JWT_SECRET:password,
  PGRST_SERVER_HOST:"127.0.0.1",PGRST_SERVER_PORT:String(listen),
 },stdio:["ignore","ignore","pipe"]});
 postgrestProcesses.push(child);
 let serverError="";
 child.stderr.on("data",value=>{serverError=(serverError+value).slice(-5000);});
 for(let n=0;n<80;n++){
  try{const response=await fetch(`http://127.0.0.1:${listen}/`,{signal:AbortSignal.timeout(500)});if(response.ok)return;}
  catch{}
  if(child.exitCode!==null)break;
  await delay(50);
 }
 throw Error("PostgREST did not start: "+serverError);
}

async function decide(listen,contentId,version,sub=clientA,token=bearer(sub),phase="idea",timeout=8000){
 const started=performance.now();
 const response=await fetch(`http://127.0.0.1:${listen}/rpc/rotevo_editorial_workflow_decide`,{
  signal:AbortSignal.timeout(timeout),method:"POST",headers:{Connection:"close","Content-Type":"application/json",Authorization:"Bearer "+token},
  body:JSON.stringify({p_project_id:project,p_content_id:contentId,p_content_version:version,
   p_phase:phase,p_decision:"approved",p_adjustment_body:null}),
 });
 const body=await response.json();
 return {status:response.status,code:body.code??null,message:body.message??null,decision:body.decision??null,ms:performance.now()-started};
}

async function compareUnderLock(database){
 const db=await connect(database);
 const workers=await Promise.all(Array.from({length:8},()=>connect(database)));
 try{
  for(const worker of workers){
   await worker.query("select set_config('request.jwt.claim.sub',$1,false)",[clientA]);
   await worker.query("set role authenticated");
  }
  await db.query("begin");
  await db.query("select id from planning_projects where id=$1 for update",[project]);
  const started=performance.now();
  const unlock=delay(500).then(()=>db.query("commit"));
  const results=await Promise.all(workers.map(async (worker,index)=>{
   const items=[];
   for(let iteration=0;iteration<12;iteration++){
    const start=performance.now();
    let code=null;
    try{
     const result=await worker.query("select public.rotevo_editorial_workflow_decide($1,$2,$3,'idea','approved',null) as decision",
      [project,index%2?"fresh":"missing-request",index%2?"old":"11"]);
     code=result.rows[0].decision.code;
    }catch(error){code=error.code;}
    items.push({code,ms:performance.now()-start});
   }
   return items;
  })).then(items=>items.flat());
  const elapsed=performance.now()-started;
  await unlock;
  const ms=results.map(x=>x.ms).sort((a,b)=>a-b);
  return {requests:results.length,parallel:8,heldLockMs:500,elapsedMs:Math.round(elapsed),
   p50Ms:Math.round(ms[47]),p95Ms:Math.round(ms[91]),
   databaseExceptions:results.filter(x=>x.code==="40001").length,
   expectedResults:results.filter(x=>x.code==="ROTEVO_EDITORIAL_CONFLICT").length};
 }finally{await Promise.all([db,...workers].map(client=>client.end()));}
}

async function singleHttpWindow(database,listen){
 const db=await connect(database);
 try{
  await db.query("set stats_fetch_consistency = none");
  const rollbackCount=async()=>Number((await db.query(
   "select xact_rollback from pg_stat_database where datname=current_database()"
  )).rows[0].xact_rollback);
  const initial=await rollbackCount();
  const started=performance.now();
  let response;
  try{response=await decide(listen,"fresh","old",clientA,bearer(clientA),"idea",1200);}
  catch(error){if(error.name!=="TimeoutError")throw error;response={status:null,code:null};}
  await delay(Math.max(0,1200-(performance.now()-started)));
  return {windowMs:1200,httpRequests:1,httpStatus:response.status,code:response.code,rollbacksObserved:await rollbackCount()-initial};
 }finally{await db.end();}
}


try{
 const role=await admin.query("select 1 from pg_roles where rolname='rotevo_perf_authenticator'");
 assert.equal(role.rowCount,0,"Use a fresh disposable cluster");
 await admin.query("create role rotevo_perf_authenticator login noinherit");
 await prepare(oldDb,baseline);
 await prepare(newDb,migration);
 await admin.query("grant anon,authenticated to rotevo_perf_authenticator");
 const before=await compareUnderLock(oldDb);
 const after=await compareUnderLock(newDb);
 assert.equal(before.databaseExceptions,96,JSON.stringify({before,after}));
 assert.equal(after.expectedResults,96,JSON.stringify({before,after}));
 assert.equal(after.databaseExceptions,0);
 assert.ok(after.elapsedMs<before.elapsedMs,"Expected invalid decisions to bypass the held project lock");
 await serve(oldDb,httpPort);
 const beforeHttp=await singleHttpWindow(oldDb,httpPort);
 postgrestProcesses[0].kill("SIGKILL");
 await serve(newDb,httpPort+1);
 const afterHttp=await singleHttpWindow(newDb,httpPort+1);
 assert.equal(afterHttp.httpStatus,409);
 assert.equal(afterHttp.code,"ROTEVO_EDITORIAL_CONFLICT");
 assert.equal(afterHttp.rollbacksObserved,0);
 assert.ok(beforeHttp.rollbacksObserved>1||beforeHttp.httpStatus!==null);
 console.error("Verifying RPC authorization and concurrent commits");
 const foreign=await decide(httpPort+1,"fresh","10",clientB);
 assert.equal(foreign.status,403);
 const reset=await decide(httpPort+1,"fresh","10",clientA,bearer(clientA,{rotevo_password_reset_required:true}));
 assert.equal(reset.status,403);
 const db=await connect(newDb);
 try{
  const beforeWrite=await db.query("select data from planning_projects where id=$1",[project]);
  assert.equal(beforeWrite.rows[0].data.editorialCalendar[0].status,"idea_pending");
  await db.query("begin; set local role service_role");
  const projection=await db.query("select id,data from public.rotevo_client_operational_projects($1)",[tenant]);
  await db.query("commit");
  assert.deepEqual(projection.rows.map(x=>x.id),[project]);
  assert.equal(projection.rows[0].data.ecosystem2027,true);
  assert.equal("documents" in projection.rows[0].data,false);
  assert.deepEqual(projection.rows[0].data.editorialCalendar,beforeWrite.rows[0].data.editorialCalendar);
  await db.query("begin; set local role authenticated");
  await assert.rejects(db.query("select * from public.rotevo_client_operational_projects($1)",[tenant]),{code:"42501"});
  await db.query("rollback");
  const concurrent=await Promise.all(Array.from({length:24},()=>decide(httpPort+1,"fresh","10")));
  assert.equal(concurrent.filter(x=>x.status===200&&x.decision==="approved").length,1);
  assert.equal(concurrent.filter(x=>x.status===409&&x.code==="ROTEVO_EDITORIAL_CONFLICT").length,23);
  const replay=await decide(httpPort+1,"fresh","10");
  assert.equal(replay.status,409);
  const second=await decide(httpPort+1,"second","12",clientA,bearer(clientA),"final");
  assert.equal(second.status,200);
  const persisted=await db.query("select count(*)::integer as n from rotevo_workflow.operational_events where project_id=$1 and resource_id='fresh'",[project]);
  assert.equal(persisted.rows[0].n,1);
  const pg=await db.query("show server_version");
  console.log(JSON.stringify({postgres:pg.rows[0].server_version,postgrest:"14.18",before,after,beforeHttp,afterHttp,
   concurrency:{attempts:24,accepted:1,conflicts:23,events:1},
   projection:{fullJsonBytes:Buffer.byteLength(JSON.stringify(beforeWrite.rows[0].data)),projectedJsonBytes:Buffer.byteLength(JSON.stringify(projection.rows[0].data))},
   verification:["same fixture","cross-tenant denied","password reset denied","direct RPC verified","service-only projection","separate version and phase succeed"]},null,2));
 }finally{await db.end();}
}finally{
 for(const child of postgrestProcesses)child.kill("SIGKILL");
 await admin.query("drop database if exists "+oldDb+" with (force)");
 await admin.query("drop database if exists "+newDb+" with (force)");
 await admin.query("drop role if exists rotevo_perf_authenticator");
 await admin.end();
}
