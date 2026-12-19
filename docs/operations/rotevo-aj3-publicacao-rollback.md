# Rotevo | AJ3 • Publicação controlada e rollback

## Base e autorização

- Main de referência: 17199a0e3027a11bc544455ee5cf1b52f54be18f.
- Produção de referência: a0d2947a3d3eb19470fab5ad33c7b92dca85a3a3 no deployment dpl_2P7NgwDsNrXrcGcaCCwyLoB2cYcE.
- Rollback histórico preservado: dpl_M1oCREnr2sNrCGzgNVihL6fGtGMp.
- Branch de avaliação: feat/rotevo-clientes-projetos-aj3.
- SQL avaliado em laboratório: supabase/migrations/20261205213000_directory_lifecycle.sql.
- A autorização de implementação e versionamento da branch não cobre a migração remota, o avanço de main ou a publicação.

## Preflight para a autorização futura

1. Conferir o SHA aprovado pelo responsável, o histórico de main, a produção por domínio, os deployments reutilizáveis e git.deploymentEnabled=false. Em caso de drift, reconciliar antes de publicar.
2. Conferir o catálogo real mediante autorização, incluindo os tipos e privilégios das tabelas raiz, as FKs, gatilhos, políticas, o esquema storage e o histórico de migrations. Comparar o arquivo aprovado byte a byte com o SQL a aplicar. Confirmar backup recuperável do banco e proteção dos arquivos privados.
3. Combinar uma janela de operação para aplicar exclusivamente a migration aprovada e publicar o aplicativo dependente. A migration impede a exclusão física pelo endpoint legado. As versões antigas também mantêm consultas administrativas que não filtram a lixeira, portanto não executar transições AJ3 durante a validação inicial.
4. Com autorização explícita e preflight aprovado, aplicar apenas a migration AJ3, uma vez. Não executar db push global. Conferir a versão gravada e as duas funções, os grants, a tabela de auditoria com RLS, os gatilhos e as políticas sem expor dados de negócio.
5. Com autorização explícita, usar o SHA autorizado para um deployment Production na Vercel. Se a autorização também cobrir main, usar fast-forward após verificar o ancestral. Manter git.deploymentEnabled=false. Se a Vercel deixar o deployment staged, promover o mesmo build.
6. Validar READY, SHA, aliases oficiais, login, Clientes, Projetos, abertura do editor e acesso à tela de Arquivados e Lixeira. Verificar os logs. Usar conta e registros sintéticos caso haja autorização específica para testar escritas.

## Rollback

- Antes da primeira transição AJ3 em produção, pode-se reassociar os domínios a dpl_2P7NgwDsNrXrcGcaCCwyLoB2cYcE após verificar que continua READY. O deployment dpl_M1oCREnr2sNrCGzgNVihL6fGtGMp é uma alternativa histórica com escopo funcional anterior.
- Depois de transições AJ3 reais, manter a migração e o histórico de auditoria. O build anterior não aplica os filtros novos em todos os endpoints service-role. Antes de reassociá-lo, suspender o tráfego afetado e validar um build de contingência com os filtros de lixeira e o bloqueio de exclusão legado. Não restaurar registros em massa nem remover políticas ou tabelas para contornar incompatibilidade.
- O rollback da aplicação não desfaz transições nem reconstitui registros purgados. A eventual reversão do banco requer avaliação separada, backup e autorização expressa. Preservar o vínculo pelo client_id e o histórico de retenção.

## Dependências conferidas no laboratório

| Domínio | Vínculos observados |
| --- | --- |
| Acesso e cadastro | Perfis, usuários de cliente, vínculo de equipe e workspaces. A gestão do estado do cliente não muda o vínculo client_id nem o estado dos planejamentos. |
| Planejamento | Projetos e ativos com FKs, documentos e dados operacionais no JSON. Planejamentos com publicação anterior, conteúdo de negócio ou imagem de capa são protegidos contra purga. |
| Contratos e financeiro | Contratos e faturas vinculados ao cliente, contratos ligados a projetos, faturas ligadas a projetos, registros de liquidação e links financeiros indiretos. |
| Conversas e tarefas | Mensagens, atribuições, aprovadores, submissões e eventos de checklist. A trava de purga consulta cada FK de entrada, inclusive as que poderiam apagar filhos em cascata. |
| Aprovações e notificações | Solicitações, decisões e notificações pelas cadeias de aprovação e eventos operacionais. O movimento de um cadastro preserva essas linhas. |
| Storage e Drive | Ativos privados e pastas do workspace permanecem vinculados. A migration bloqueia purga quando uma foto, capa ou objeto de capa correspondente ainda está associado. Arquivos do Google Drive continuam sob as permissões existentes. |

O catálogo do laboratório contém 18 FKs diretas, cinco CASCADE, doze RESTRICT e uma NO ACTION. A consulta recursiva percorreu também vínculos de segundo e terceiro níveis. A migration não apaga dependências, objetos ou identidades. O descarte definitivo exige confirmação explícita e um registro sem vínculos nem conteúdo protegido. Pode ser antecipado enquanto o registro estiver na lixeira. A recuperação termina após 30 dias. O histórico da operação é gravado na mesma transação. A paridade com o catálogo de produção deve ser verificada no preflight futuro.


## Contingência após a primeira transição de ciclo de vida

1. Manter a migration e o log de auditoria. Suspender tráfego público na borda, usando resposta 503 com Cache-Control no-store e sem encaminhamento à origem. Cobrir páginas, rotas de API e todos os domínios e aliases acessíveis. A contingência mantém fora do ar o build antigo, inclusive as rotas com service_role.
2. Confirmar pelo lado de fora a indisponibilidade dos aliases afetados e verificar que a origem antiga também não está acessível por caminho alternativo. Sessões com URLs Storage já emitidas seguem o TTL vigente. A capacidade de bloqueio integral da borda e os caminhos alternativos são itens do preflight autorizado de publicação.
3. Recuperar a versão AJ3 íntegra ou um hotfix descendente que mantenha as políticas, os filtros e as RPCs. Em homologação validar, no estado já gravado, que os ids arquivados e na lixeira continuam indisponíveis em consultas diretas e nas listagens, bem como que a purga não reaparece.
4. Liberar o tráfego apenas depois da verificação. Se a versão compatível estiver indisponível, manter a manutenção. A aplicação anterior sem as proteções não pode receber tráfego após transições AJ3.

O ensaio de contingência utiliza uma porta isolada, uma resposta 503 sem encaminhamento e consultas sintéticas. Não há ensaio de mudança de aliases ou bypasses na Vercel de produção.
