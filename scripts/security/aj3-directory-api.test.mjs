import test from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import vm from "node:vm";
import ts from "typescript";

const id = "00000000-0000-4000-8000-000000000003";
const actor = "00000000-0000-4000-8000-000000000001";
const endpoint = "http://localhost/api/admin/lifecycle";

function fixture({role = "strategist", member = "admin", active = true, authError, sqlError} = {}) {
  const source = readFileSync(new URL("../../src/app/api/admin/lifecycle/route.ts", import.meta.url), "utf8");
  const {outputText} = ts.transpileModule(source, {compilerOptions:{module:ts.ModuleKind.CommonJS}});
  const rpc = [];
  const queries = [];
  const db = {
    async rpc(name, payload) {
      rpc.push({name,payload});
      return {error:sqlError ? {code:sqlError} : null,data:{id,status:"archived"}};
    },
    from(table) {
      const filters = [];
      const query = {
        select() {return query;},
        eq(...filter) {filters.push(filter); return query;},
        is(...filter) {filters.push(filter); return query;},
        not(...filter) {filters.push(filter); return query;},
        async order() {queries.push({table,filters}); return {data:[],error:null};},
      };
      return query;
    },
  };
  const response = (data,status=200) => Response.json(data,{status});
  const module = {exports:{}};
  vm.runInNewContext(outputText, {module,exports:module.exports,URL,require(specifier) {
    assert.equal(specifier,"@/lib/operations/server");
    return {
      identity: async () => authError ? {error:response({},authError)} : {identity:{db,userId:actor,profile:{role},member:{role:member,active}}},
      administrator: value => value.profile.role==="strategist" && value.member.role==="admin" && value.member.active,
      body: request => request.json(),
      failure: (status,message) => response({error:message},status),
      response,
      uuid: value => typeof value==="string" && /^[\da-f]{8}(?:-[\da-f]{4}){3}-[\da-f]{12}$/i.test(value),
    };
  }});
  const patch = overrides => module.exports.PATCH(new Request(endpoint,{
    method:"PATCH",body:JSON.stringify({kind:"project",id,action:"trash",expectedUpdatedAt:"2026-12-05T17:00:00Z",...overrides}),
  }));
  return {get: view => module.exports.GET(new Request(endpoint+"?view="+view)),patch,rpc,queries};
}

test("unauthenticated, client and inactive users cannot list or transition records",async()=>{
  for(const options of [{authError:401},{role:"client"},{member:"operator"},{active:false}]){
    const lab=fixture(options);
    const status=options.authError??403;
    assert.equal((await lab.get("trash")).status,status);
    assert.equal((await lab.patch()).status,status);
    assert.equal(lab.rpc.length,0);
    assert.equal(lab.queries.length,0);
  }
});

test("lifecycle list scopes both types and accepts only known views",async()=>{
  const lab=fixture();
  assert.equal((await lab.get("all")).status,400);
  assert.equal((await lab.get("trash")).status,200);
  assert.equal((await lab.get("archived")).status,200);
  assert.deepEqual(lab.queries.map(query=>[query.table,query.filters[1].length]),[
    ["clients",3],["planning_projects",3],["clients",2],["planning_projects",2],
  ]);
  for(const query of lab.queries)assert.deepEqual(query.filters[0],["status","archived"]);
});

test("purge requires explicit confirmation and every transition validates the version",async()=>{
  const lab=fixture();
  assert.equal((await lab.patch({action:"purge"})).status,400);
  assert.equal((await lab.patch({action:"purge",confirmation:"excluir"})).status,400);
  assert.equal((await lab.patch({expectedUpdatedAt:"bad"})).status,400);
  assert.equal((await lab.patch({id:"bad"})).status,400);
  assert.equal(lab.rpc.length,0);
  assert.equal((await lab.patch({action:"purge",confirmation:"EXCLUIR"})).status,200);
  assert.equal(lab.rpc[0].name,"rotevo_directory_lifecycle");
  assert.equal(lab.rpc[0].payload.p_actor,actor);
  assert.equal(lab.rpc[0].payload.p_action,"purge");
});

test("retention, protected records, missing records and invalid roles produce appropriate failure status",async()=>{
  for(const [code,status] of [["P0001",409],["23503",409],["P0002",404],["42501",403],["42703",503]]){
    const lab=fixture({sqlError:code});
    assert.equal((await lab.patch()).status,status);
  }
});
