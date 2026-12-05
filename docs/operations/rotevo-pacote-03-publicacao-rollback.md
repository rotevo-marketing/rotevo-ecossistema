# ROTEVO | Pacote 03 — publicação controlada e rollback

Estado: candidato preparado, NÃO autorizado para produção. Base funcional 02f4f3a272102cdbb9a4fb789a3511ec2b8576b6. Workflow 47431118513 SUCCESS (contracts e persistence), zero artefatos visuais. A alteração seguinte é exclusivamente documental e cópia SQL fiel; não requer repetir testes aprovados. A homologação visual e conferência de rascunhos/controles legados ainda são gates.

## 1. Migração candidata
Migration oficial: `supabase/migrations/20261205003300_p03_client_subtask_metadata.sql`, gerada pelo CLI no laboratório local e registrada com blob homologado `37b10071f236a41af8ac524b183349eca50892bf`. As duas cópias históricas permanecem como evidência. O guard permite somente esse arquivo exato e o CI utiliza a migration uma única vez em ambiente descartável. Não instalada em produção. Reconciliar todas as versões do histórico remoto antes de autorizar aplicação; 22 registros restaurados versus 17 arquivos anteriores no Git exigem conferência individual. Não usar db push indiscriminadamente nem migration repair para encobrir drift.

## 2. Gates de preflight (somente leitura antes da autorização)
- Confirmar SHA da branch, ancestralidade, main e SHA publicado, deployment anterior READY e domínios associados; não presumir que o estado histórico continua vigente. Preservar git.deploymentEnabled=false.
- Confirmar projeto Supabase de produção e histórico de migrations; verificar assinaturas e definições das RPCs legadas, tabela de atribuições, profiles, papéis, grants, RLS e dependências da função journey_access. Conferir se os objetos novos já existem e se correspondem ao candidato. Divergência implica parar.
- Confirmar backup recente, capacidade de restauração e janela operacional; não criar recurso pago. Confirmar compatibilidade da aplicação atual com adição de coluna/tabela/RPCs e manutenção das funções antigas. Não alterar dados reais para testar.
- Conferir interfaces em ambiente isolado, incluindo título, responsável, datas, rascunho salvo/reaberto, alternância equipe/cliente, checklist, histórico, entrega/revisão/validação, menus, calendário, avatares e responsividade. Não repetir testes automatizados já aprovados sem mudança relevante.
- Obter autorização expressa e específica para migration e publicação do SHA definitivo. Sem autorização: parar.

## 3. Execução autorizada futura
Aplicar exclusivamente a migration reconciliada, em transação, antes de disponibilizar código que exige as novas RPCs. Verificar commit da transação, histórico, coluna subtask_metadata, tabela privada de eventos, índices, RLS, grants e cinco RPCs novas; confirmar funções legadas intactas e acesso negado a anon. Não executar operações de negócio em dados reais. Se falhar, não publicar.
Após verificação positiva, avançar main somente por fast-forward se autorizado e sem drift; não force-push. Criar no máximo um deployment Production do SHA autorizado, preferencialmente staged, sem preview intermediário. Verificar READY e SHA e promover o mesmo deployment aos domínios vigentes, sem novo build. Conferir rotas essenciais e logs sem modificar dados reais. Registrar SHA, migration, deployment, aliases, horários e evidências.

## 4. Rollback
Se falhar antes de commit SQL: rollback da transação; não publicar. Se SQL aplicado e deployment falhar, manter aplicação anterior; não apagar coluna, tabela ou eventos. Se publicação apresentar regressão impeditiva, reatribuir domínios ao deployment anterior comprovado sem rebuild, com autorização de rollback incluída na janela. Manter extensão aditiva do banco, desde que compatível; se não for, interromper e preparar correção compensatória separada, com backup e avaliação de dados novos. Não executar DROP ou restauração destrutiva automática. Registrar incidente e estado real.

## 5. Limites
Nenhum SQL executado, deployment criado ou alteração em main neste preparo. Preservar mecanismos internos de rascunho e registros legados. Pacote 04 apenas documentado. Referências: https://supabase.com/docs/guides/deployment/database-migrations e https://vercel.com/docs/deployments/promoting-a-deployment.

## Atualização operacional — migration já aplicada
A aplicação exclusiva foi autorizada e concluída pelo conector Supabase. Identificador remoto definitivo: 20261205005702_p03_client_subtask_metadata.sql; substitui 20261205003300 (não aplicado). Arquivo oficial renomeado sem alterar blob 37b10071f236a41af8ac524b183349eca50892bf; guard atualizado. Histórico remoto: 23 registros; objetos e privilégios confirmados. NÃO executar novamente a migration. Os passos de aplicação SQL acima são históricos, não instruções pendentes. Próximo gate: aceite visual e autorização de publicação; nenhum deployment nesta intervenção.
