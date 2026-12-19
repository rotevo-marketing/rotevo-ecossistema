import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {isAbsolute} from "node:path";
import {pathToFileURL} from "node:url";
import {baselineFiles} from "./ui3-sql-baseline.mjs";

const modulePath = process.env.ROTEVO_SQL_LAB_MODULE;
assert.ok(modulePath && isAbsolute(modulePath), "Forneça o módulo local do PGlite.");
const {PGlite} = await import(pathToFileURL(modulePath).href);
const db = new PGlite();
const read = path => readFileSync(new URL("../../" + path, import.meta.url), "utf8");
const migration = "supabase/migrations/20261205213000_directory_lifecycle.sql";
const ids = {
  admin: "00000000-0000-4000-8000-000000000001",
  clientUser: "00000000-0000-4000-8000-000000000002",
  company: "00000000-0000-4000-8000-000000000003",
  otherCompany: "00000000-0000-4000-8000-000000000004",
  project: "00000000-0000-4000-8000-000000000005",
  emptyProject: "00000000-0000-4000-8000-000000000006",
  demo: "00000000-0000-4000-8000-000000000007",
};

async function row(sql, args = []) {
  return (await db.query(sql, args)).rows[0];
}
async function transition(kind, id, action, expected, actor = ids.admin, confirmPurge = action === "purge") {
  const {record} = await row("select public.rotevo_directory_lifecycle($1,$2,$3,$4,$5,$6) as record", [actor, kind, id, action, expected, confirmPurge]);
  return record;
}
async function stamp(table, id) {
  return (await row("select updated_at::text as stamp from public." + table + " where id=$1", [id])).stamp;
}
async function age(table, id) {
  await db.query("update public." + table + " set trashed_at=now()-interval '31 days' where id=$1", [id]);
}

try {
  await db.exec(`
    create role anon; create role authenticated; create role service_role bypassrls;
    create schema auth; create schema storage;
    create table auth.users(id uuid primary key,email text);
    create function auth.jwt() returns jsonb language sql stable as $$
      select coalesce(nullif(current_setting('request.jwt.claims',true),''),'{}')::jsonb $$;
    create function auth.uid() returns uuid language sql stable as $$ select nullif(auth.jwt()->>'sub','')::uuid $$;
    grant usage on schema public,auth,storage to anon,authenticated,service_role;
    grant execute on function auth.jwt(),auth.uid() to anon,authenticated,service_role;
    create table storage.buckets(id text primary key,name text,public boolean,file_size_limit bigint,allowed_mime_types text[]);
    create table storage.objects(id uuid default gen_random_uuid(),bucket_id text,name text);
    alter table storage.objects enable row level security;
  `);
  for (const path of [
    ...baselineFiles,
    "supabase/migrations/20261015_editorial_approvals.sql",
    "docs/security/sql/ui3-collaboration-messages-PROPOSAL-ONLY.sql",
    "supabase/migrations/20261114144547_ui3_pr15_operational_workflow_release.sql",
    "supabase/migrations/20261205005702_p03_client_subtask_metadata.sql",
    "docs/security/sql/ui3-production-notification-v2-PROPOSAL-ONLY.sql",
    "supabase/migrations/20261205015504_p04_integrated_communication.sql",
  ]) {
    try {await db.exec(read(path));}
    catch (cause) {throw new Error(path + " – " + cause.message, {cause});}
  }

  // The deployed journey helper originated in a separately approved SQL artifact.
  const journey=read("docs/security/sql/ui3-client-responsibility-journey-PROPOSAL-ONLY.sql");
  const begin=journey.indexOf("create function rotevo_workflow.client_action_journey_access");
  const end=journey.indexOf("revoke all on function rotevo_workflow.client_action_journey_access",begin);
  await db.exec(journey.slice(begin,end));
  await db.exec(read(migration));

  await db.exec(`
    insert into auth.users values ('${ids.admin}','admin@synthetic.invalid'),('${ids.clientUser}','client@synthetic.invalid');
    insert into public.clients(id,name,slug) values
      ('${ids.company}','Aurora Consultoria','aurora'),
      ('${ids.otherCompany}','Empresa Horizonte','horizonte'),
      ('${ids.demo}','Modelo','demo');
    insert into public.profiles(id, role, client_id) values
      ('${ids.admin}','strategist',null),('${ids.clientUser}','client','${ids.company}');
    insert into public.team_members(user_id,display_name,role,active) values ('${ids.admin}','Estrategista','admin',true);
    insert into public.planning_projects(id,client_id,title,slug,status,data) values
      ('${ids.project}','${ids.company}','Plano Aurora','aurora-plano','published','{"planningStructureVersion":5,"executionTimeline":[{"id":"tarefa-sintetica"}]}'),
      ('${ids.emptyProject}','${ids.otherCompany}','Vazio','vazio','draft','{"planningStructureVersion":5,"coverImageUrl":null}');
  `);

  const inputs = [ids.admin, "client", ids.company, "pause", await stamp("clients", ids.company)];
  for (const role of ["anon", "authenticated"]) {
    await db.exec("set role " + role);
    await assert.rejects(db.query("select public.rotevo_directory_lifecycle($1,$2,$3,$4,$5)", inputs), {code: "42501"});
    await assert.rejects(db.query("select 1 from public.directory_lifecycle_events"), {code: "42501"});
    await db.exec("reset role");
  }
  await assert.rejects(transition("client", ids.company, "pause", inputs[4], ids.clientUser), {code: "42501"});
  await assert.rejects(transition("client", ids.demo, "trash", await stamp("clients", ids.demo)), {code: "42501"});
  await db.exec("set role service_role");
  const paused = await transition("client", ids.company, "pause", inputs[4]);
  assert.equal(paused.status, "paused");
  await assert.rejects(transition("client", ids.company, "activate", inputs[4]), {code: "P0001"});
  assert.equal((await transition("client", ids.company, "activate", paused.updated_at)).status, "active");
  await db.exec("reset role");
  console.log("PASS: permissão da RPC e auditoria, administração ativa, demo protegido e rejeição de versão antiga.");

  let version = await stamp("planning_projects", ids.project);
  const archived = await transition("project", ids.project, "archive", version);
  assert.equal(archived.status, "archived");
  const trashed = await transition("project", ids.project, "trash", archived.updated_at);
  assert.ok(trashed.trashed_at);
  const returnToArchive = await transition("project", ids.project, "restore", trashed.updated_at);
  assert.equal(returnToArchive.status, "archived");
  assert.equal(returnToArchive.trashed_at, null);
  const returnFromArchive = await transition("project", ids.project, "restore", returnToArchive.updated_at);
  assert.equal(returnFromArchive.status, "published");
  const removedCompany = await transition("client", ids.company, "trash", await stamp("clients", ids.company));
  assert.equal(removedCompany.status, "archived");
  assert.equal((await row("select status from public.planning_projects where id=$1", [ids.project])).status, "published");
  assert.equal((await transition("client", ids.company, "restore", removedCompany.updated_at)).status, "active");
  assert.equal((await row("select data from public.planning_projects where id=$1", [ids.project])).data.executionTimeline[0].id, "tarefa-sintetica");
  console.log("PASS: pausa, reativação, arquivamento, lixeira e restauração do estado anterior, com independência entre cadastros.");

  version = await stamp("planning_projects", ids.project);
  const protectedProject = await transition("project", ids.project, "trash", version);
  await assert.rejects(transition("project", ids.project, "purge", protectedProject.updated_at, ids.admin, false), {code: "P0001"});
  await assert.rejects(transition("project", ids.project, "purge", protectedProject.updated_at), {code: "23503"});
  await assert.rejects(db.query("delete from public.planning_projects where id=$1", [ids.project]), {code: "42501"});
  await age("planning_projects", ids.project);
  await assert.rejects(transition("project", ids.project, "restore", protectedProject.updated_at), {code: "P0001"});
  await assert.rejects(transition("project", ids.project, "purge", protectedProject.updated_at), {code: "23503"});

  const empty = await transition("project", ids.emptyProject, "trash", await stamp("planning_projects", ids.emptyProject));
  await db.query("insert into public.team_project_assignments(user_id,project_id) values ($1,$2)", [ids.admin, ids.emptyProject]);
  await assert.rejects(transition("project", ids.emptyProject, "purge", empty.updated_at), {code: "23503"});
  await db.query("insert into public.client_workspaces(client_id,data) values ($1,'{}')", [ids.otherCompany]);
  await db.query("delete from public.team_project_assignments where project_id=$1", [ids.emptyProject]);
  await db.exec("set role service_role");
  assert.equal((await transition("project", ids.emptyProject, "purge", empty.updated_at)).id, ids.emptyProject);
  await db.exec("reset role");
  assert.equal(await row("select id from public.planning_projects where id=$1", [ids.emptyProject]), undefined);
  assert.equal((await row("select action from public.directory_lifecycle_events where record_id=$1 order by id desc limit 1", [ids.emptyProject])).action, "purge");

  const workspace = await transition("client", ids.otherCompany, "trash", await stamp("clients", ids.otherCompany));
  await age("clients", ids.otherCompany);
  await assert.rejects(transition("client", ids.otherCompany, "purge", workspace.updated_at), {code: "23503"});
  await db.query("delete from public.client_workspaces where client_id=$1", [ids.otherCompany]);
  await db.exec("insert into storage.objects(bucket_id,name) values ('planning-covers','horizonte/capa-sintetica.png')");
  await assert.rejects(transition("client", ids.otherCompany, "purge", workspace.updated_at), {code: "23503"});
  console.log("PASS: retenção, bloqueio de delete legado, dependência CASCADE, workspace, storage, conteúdo protegido e auditoria após purga.");

  const create = "select public.rotevo_create_v5_draft($1,$2,$3,$4,$5,$6,$7) as project";
  await db.exec("set role service_role");
  const {project} = await row(create, [null,"Empresa Sintética","empresa-sintetica","Plano 2027","empresa-sintetica-2027","Descrição sintética",{planningStructureVersion:5,coverImageUrl:"https://example.invalid/capa.png"}]);
  assert.equal(project.clientSlug, "empresa-sintetica");
  await assert.rejects(row(create, [null,"Empresa Sintética","nome-alternativo","Plano 2027","outro","",{planningStructureVersion:5}]), {code: "23505"});
  await assert.rejects(row(create, [ids.otherCompany,null,null,"Projeto bloqueado","bloqueado",null,{planningStructureVersion:5}]), {code:"P0002"});
  await assert.rejects(row(create, [null,"Empresa Revertida","empresa-revertida",null,"empresa-revertida",null,{planningStructureVersion:5}]), {code:"23502"});
  await db.exec("reset role");
  assert.equal(await row("select id from public.clients where slug='empresa-revertida'"), undefined);
  const saved = await row("select status,data,description from public.planning_projects where id=$1", [project.id]);
  assert.equal(saved.status, "draft");
  assert.equal(saved.data.planningStructureVersion, 5);
  assert.equal(saved.data.coverImageUrl, "https://example.invalid/capa.png");
  assert.equal(saved.description, "Descrição sintética");
  await db.exec(`set role authenticated; set request.jwt.claims = '{"sub":"${ids.admin}"}';`);
  assert.equal(await row("select id from public.planning_projects where id=$1", [ids.project]), undefined);
  await db.exec("reset role");
  console.log("PASS: criação V5 atômica, duplicidade, capa e descrição persistidas, cliente arquivado bloqueado e isolamento RLS da lixeira.");

  const links = (await db.query(`
    select confrelid::regclass::text as parent,conrelid::regclass::text as child,confdeltype as action
    from pg_constraint where contype='f' and confrelid in ('public.clients'::regclass,'public.planning_projects'::regclass)
    order by 1,2,3
  `)).rows;
  console.log("Vínculos diretos do laboratório:", JSON.stringify(links));

  const indirect = (await db.query(`
    with recursive related(root,relation,path,depth) as (
      select c.confrelid,c.conrelid,array[c.confrelid,c.conrelid],1
      from pg_constraint c where c.contype='f'
        and c.confrelid in ('public.clients'::regclass,'public.planning_projects'::regclass)
      union all
      select r.root,c.conrelid,r.path||c.conrelid,r.depth+1
      from related r join pg_constraint c on c.confrelid=r.relation
      where c.contype='f' and not c.conrelid=any(r.path)
    )
    select root::regclass::text as root,relation::regclass::text as relation,min(depth) as depth
    from related group by root,relation having min(depth)>1 order by 1,3,2
  `)).rows;
  assert.ok(indirect.some(link => link.relation === "rotevo_workflow.user_notifications"));
  assert.ok(indirect.some(link => link.relation === "rotevo_finance.settlements"));
  console.log("Vínculos indiretos do laboratório:", JSON.stringify(indirect));
} finally {
  await db.close();
}
