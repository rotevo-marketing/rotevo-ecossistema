create schema if not exists rotevo_archive;
revoke all on schema rotevo_archive from public, anon, authenticated;
create table if not exists rotevo_archive.project_reset_snapshots (
  id uuid primary key default gen_random_uuid(),
  project_id uuid not null,
  client_id uuid not null,
  project_title text not null,
  snapshot_created_at timestamptz not null default now(),
  reason text not null,
  project_data jsonb not null,
  conversation_messages jsonb not null,
  task_count integer not null,
  content_count integer not null,
  message_count integer not null,
  other_fields_md5 text not null
);
alter table rotevo_archive.project_reset_snapshots enable row level security;
revoke all on rotevo_archive.project_reset_snapshots from public, anon, authenticated;
grant usage on schema rotevo_archive to service_role;
grant select on rotevo_archive.project_reset_snapshots to service_role;
comment on table rotevo_archive.project_reset_snapshots is 'Private pre-reset recovery snapshots; never expose through API. Project and collaboration message history retained.';

