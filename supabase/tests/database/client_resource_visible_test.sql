-- Homologação em laboratório (sintético, somente leitura).
select t, case when ok then 'PASS' else 'FAIL' end resultado from (values
 ('legado sem campo permanece compartilhado', rotevo_workflow.client_resource_visible('task','{"id":"t","kind":"task"}')),
 ('project compartilha', rotevo_workflow.client_resource_visible('task','{"id":"t","kind":"task","clientVisibility":"project"}')),
 ('internal nunca sai', not rotevo_workflow.client_resource_visible('task','{"id":"t","kind":"task","clientVisibility":"internal"}')),
 ('confidential nunca sai', not rotevo_workflow.client_resource_visible('task','{"id":"t","kind":"task","clientVisibility":"confidential"}')),
 ('valor invalido nao sai', not rotevo_workflow.client_resource_visible('task','{"id":"t","kind":"task","clientVisibility":"x"}')),
 ('arquivada nao sai', not rotevo_workflow.client_resource_visible('task','{"id":"t","kind":"task","archivedAt":"2026-01-01"}')),
 ('conteudo rascunho privado', not rotevo_workflow.client_resource_visible('content','{"id":"c","visibleToClient":false}')),
 ('conteudo aprovado visivel', rotevo_workflow.client_resource_visible('content','{"id":"c","visibleToClient":true}'))
) v(t,ok);
select t, case when ok then 'PASS' else 'FAIL' end resultado from (values
 ('legado visibleToClient=false fica privado', not rotevo_workflow.client_resource_visible('task','{"id":"t","kind":"task","visibleToClient":false}')),
 ('legado visibleToClient=true segue compartilhado', rotevo_workflow.client_resource_visible('task','{"id":"t","kind":"task","visibleToClient":true}')),
 ('project com visibleToClient=false segue compartilhado', rotevo_workflow.client_resource_visible('task','{"id":"t","kind":"task","clientVisibility":"project","visibleToClient":false}'))
) v(t,ok);
