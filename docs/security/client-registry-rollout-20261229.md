# Cadastro relacional do cliente — procedimento seguro de aplicação em produção

Estado: HOMOLOGADO SOMENTE NO LABORATÓRIO (candidato local sobre `1aa5a654`). Nada foi aplicado em produção.
Qualquer passo abaixo exige autorização específica do Otávio, passo a passo (migration, backfill, deployment).

## O que muda
- Duas tabelas novas e aditivas: `client_social_accounts` e `client_planning_links` (migration `20261229120000_client_social_accounts_planning_links.sql`).
- Fonte principal de escrita: as tabelas novas. O JSON legado (`planning_projects.data.socialProfiles` / `.planningExternalLink`) nunca é alterado nem apagado.
- Fallback legado (leitura): somente para cliente SEM nenhuma linha nas tabelas novas. Removido/ocultado/desativado vira linha (inativa/removida) e por isso não reaparece.
- Primeira escrita de um cliente em modo legado executa o backfill daquele cliente (idempotente) antes de gravar.

## Ordem segura
1. Autorização expressa para migration em produção.
2. Backup/ponto de recuperação do banco hospedado (já existente no fluxo da Rotevo) e conferência de que a migration `20261229120000` é a única pendente. Não reaplicar o histórico de propostas.
3. Aplicar SOMENTE esse arquivo (apply_migration ou psql). É idempotente e não toca em dados existentes. Em seguida `NOTIFY pgrst, 'reload schema'`.
4. Conferir: RLS ativa nas duas tabelas, índices únicos criados, `select count(*)` = 0 nas duas.
5. A versão publicada atual (`0b86d3a6`) segue funcionando: ela ignora as tabelas novas.
6. Simulação do backfill (nada é gravado), com a chave de serviço somente no ambiente do operador:
   `ROTEVO_BACKFILL_CONFIRM_REMOTE=<host-do-banco> node --experimental-transform-types --import ./scripts/lab/register-alias.mjs scripts/lab/client-registry-backfill.mjs`
   Ler o relatório: contas novas, duplicidades mescladas e clientes com `conflitoDeLinks`.
7. Com autorização específica, repetir com `--apply` (opcional: o backfill também ocorre por cliente na primeira escrita). Reexecutar é seguro.
8. Com autorização específica de publicação, um único deployment da aplicação (git.deploymentEnabled=false mantido; sem deployments intermediários).
9. Pós-publicação: resolver os conflitos de link na ficha (aba Planejamento estratégico), conferir perfis/links de 2–3 clientes reais em leitura, e conteúdo existente com perfil.

## Rollback (sem perda de registros novos)
- Reverter a aplicação para o deployment anterior (rollback do Vercel). As tabelas ficam: a versão antiga as ignora e nenhum registro novo é apagado.
- Não executar `drop table`. Se a decisão for abandonar a arquitetura, exportar as tabelas antes de qualquer remoção, com autorização.
- Registros criados só nas tabelas novas não aparecem na versão antiga; permanecem íntegros para a reaplicação.

## Verificações úteis (somente leitura)
- `select client_id,count(*) filter (where active),count(*) from client_social_accounts group by 1;`
- `select client_id,status,count(*) from client_planning_links group by 1,2;` (status `conflict` = aguardando decisão)
