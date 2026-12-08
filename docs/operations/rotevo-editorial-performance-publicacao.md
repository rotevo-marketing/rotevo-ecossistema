# Publicação independente da estabilização editorial

## Escopo e referências

Candidato homologado `beb0a035c95820b9f0e19ed789d059acc8389990`, reconciliado com a main documental `17199a0e3027a11bc544455ee5cf1b52f54be18f`. A primeira parentalidade do candidato reconciliado é a main de referência. A segunda é o candidato homologado. O arquivo de continuidade da AJ2 na main foi preservado byte a byte. A entrada nova é exclusivamente documental. O código, os testes e as migrações correspondem byte a byte ao candidato homologado.

- Produção e rollback de aplicativo `a0d2947a3d3eb19470fab5ad33c7b92dca85a3a3`, deployment `dpl_2P7NgwDsNrXrcGcaCCwyLoB2cYcE`, `READY` na preparação.
- Escopo do banco `kadvzjelkyfwouqmlxaa`. Único arquivo de publicação `supabase/migrations/20261208203000_editorial_decision_performance.sql`, blob Git `5fa08ead6d41a5df2a624604253002428a5f29c9`. Preservar `git.deploymentEnabled=false`.
- A AJ3 permanece no SHA homologado `84698955fecf9611ff1adb5d2ed59837baa838dc`, fora desta publicação e suspensa pela R05. A migration AJ3 não integra esta liberação.

## Preflight específico

Na preparação de 08/12/2026, a API de histórico do Supabase confirmou `20261114144547` como aplicada. A última versão retornada foi `20261205201204` e `20261208203000` não constava. O projeto retornou `ACTIVE_HEALTHY`, que é o estado do projeto na API e não substitui métricas de capacidade. A análise de catálogo anterior encontrou a assinatura da função, o `search_path` vazio, o `FOR UPDATE` e o uso de `40001` nas rejeições. A leitura final do catálogo e a obtenção de backup ficam para a janela autorizada. Não se executou SQL em produção para preparar este documento.

1. Confirmar a ponta da main, os dois pais do candidato, o estado do rollback, os aliases `app.rotevo.com.br`, `app.metodoepc.com.br`, `metodo-epc.vercel.app` e o blob por `git rev-parse <candidato>:supabase/migrations/20261208203000_editorial_decision_performance.sql`. Conferir que nenhuma alteração alheia entrou na janela, que a main é ancestral e que o deployment automático continua desativado.
2. Confirmar histórico remoto e equipamento operacional estável. Se a versão corretiva já constar, verificar definição, ACL e cache de esquema e interromper até reconciliar a evidência. Se a função projetada existir sem histórico correspondente, tratar como drift e interromper. Conferir se a AJ3 segue ausente.
3. Coletar somente catálogo, sem chamar RPCs de negócio. Conferir assinatura, proprietário esperado, atributos, grants efetivos, colunas e dependências das rotinas. Examinar ACLs explícitas e herança de papéis, políticas RLS e tabelas da aprovação, vínculos, eventos, notificações e leitura operacional. Em especial confirmar a capacidade de leitura de `service_role` sobre `planning_projects`, a presença das colunas selecionadas e o controle existente de execução da decisão. A comparação do corpo deve ser feita com a função existente da migração `20261114144547`, sem expor parâmetros reais. A auditoria anterior validou marcadores, não a igualdade do corpo completo.
4. Conferir atividade do banco, latência e margem de egress. Preservar uma janela de referência com rollbacks/s, volume de conflito editorial, sessões aguardando locks, CPU e ingestão de logs. A entrega técnica só prossegue após aprovação do preflight e demonstração de backup recuperável.

### Consulta de catálogo preparada para a janela

Executar sob autorização de leitura, no projeto exato, com timeout curto. Os hashes listados são do campo `prosrc` na fonte versionada. Se houver diferença de hash, comparar a definição completa em ambiente privado e autorizar somente depois de reconciliar qualquer diferença material. Após aplicar o arquivo, repetir a leitura para verificar as funções e grants esperados.

```sql
begin read only;
set local statement_timeout = '3s';
set local lock_timeout = '1s';

select p.oid::regprocedure as assinatura,
       pg_get_userbyid(p.proowner) as proprietario,
       p.prosecdef, p.provolatile, p.proconfig, md5(p.prosrc) as corpo_md5,
       p.proacl,
       has_function_privilege('anon', p.oid, 'EXECUTE') as anon,
       has_function_privilege('authenticated', p.oid, 'EXECUTE') as authenticated,
       has_function_privilege('service_role', p.oid, 'EXECUTE') as service_role
from pg_proc p
join pg_namespace n on n.oid = p.pronamespace
where n.nspname = 'public'
  and p.proname in ('rotevo_editorial_workflow_decide', 'rotevo_client_operational_projects');

select n.nspname, c.relname, c.relrowsecurity,
       has_table_privilege('service_role', c.oid, 'SELECT') as service_role_select
from pg_class c
join pg_namespace n on n.oid = c.relnamespace
where (n.nspname, c.relname) in (
  ('public','planning_projects'), ('public','profiles'), ('public','client_users'),
  ('public','client_workspaces'), ('public','team_members'),
  ('public','team_project_assignments'), ('public','team_member_permissions'),
  ('public','editorial_idea_approvals'), ('public','editorial_approvals'),
  ('public','rotevo_collaboration_messages'),
  ('rotevo_workflow','editorial_designated_approvers'),
  ('rotevo_workflow','approval_requests'), ('rotevo_workflow','approval_decisions'),
  ('rotevo_workflow','operational_events'), ('rotevo_workflow','user_notifications'));

select column_name, data_type, udt_name
from information_schema.columns
where table_schema = 'public' and table_name = 'planning_projects'
  and column_name in ('id','client_id','title','slug','description','status','updated_at','data')
order by column_name;

select version, name from supabase_migrations.schema_migrations order by version desc limit 12;
commit;
```

A definição anterior de `rotevo_editorial_workflow_decide(uuid,text,text,text,text,text)` é `SECURITY DEFINER` e o MD5 de referência no Git é `dbd08d508c20829504bfe26ff61aae3a`. A nova definição preserva assinatura e `search_path` vazio, usa o MD5 `715c6d59d173f3372a6b456fea0feb4c` e mantém o caminho de clientes autenticados protegido. A nova `rotevo_client_operational_projects(uuid)` é `SECURITY INVOKER`, estável, com `search_path` vazio, sem execução para público, anon e authenticated, e executável pelo `service_role`, além de proprietário e papéis administrativos aplicáveis. Confirmar também o owner e as permissões esperadas antes de aceitar o resultado.

## Backup atualizado e recuperável

1. Usar um ponto imediatamente anterior à publicação, com horário e identificação do projeto. Se houver um ponto gerenciado disponível no plano, confirmar sua retenção e recuperação em destino isolado. No plano Free, aproveitar o procedimento CLI já validado em 04/12 a partir de estação privada autorizada. Usar a conexão adequada a dump com TLS, sem registrar a URL ou a credencial. Usar a janela com menor carga, uma exportação por vez e sem paralelismo.
2. Exportar roles, esquema, dados em formato COPY e histórico de migrations conforme a referência oficial. Registrar os objetos próprios em esquemas gerenciados, incluindo customizações de Auth e Storage que a exportação padrão não inclua. Documentar início e fim de cada exportação. Havendo alterações concorrentes relevantes, garantir snapshot consistente por mecanismo aprovado ou repetir numa janela estável. Guardar o material somente em armazenamento privado, criptografado, com acesso restrito. Calcular e verificar SHA-256, tamanho e código de saída de cada artefato. O backup de 04/12 já foi restaurado, mas antecede as migrações de 05/12.
3. Restaurar com interrupção em erro e instruções da versão compatível, em cópia local isolada sem saída de rede, integrações ou usuários reais ativos. Comparar inventário de objetos, histórico de migrations, grants, funções, RLS, contagens reconciliadas de tabelas críticas e vínculos entre clientes, projetos e aprovações. Registrar resultados sem conteúdo sensível. Em eventual incompatibilidade de role gerenciada, preservar o original e documentar a adaptação na cópia de restauração. Confirmar que o laboratório é descartado ou mantido criptografado conforme a política interna.
4. A recuperação dos bytes do Storage requer cópia separada. A migração corretiva afeta funções e leituras no banco, sem escrever em objetos. Para alegar backup integral da plataforma, manter inventário e cópia privada independente dos objetos, verificar hashes e restauração em destino isolado. A comprovação pendente do Storage para a R05 da AJ3 permanece separada. [Backup e restauração por CLI](https://supabase.com/docs/guides/platform/migrating-within-supabase/backup-restore) · [Backups do banco](https://supabase.com/docs/guides/platform/backups)

## Publicação e rollback

**Guarda de execução.** Este procedimento requer autorização posterior que identifique o SHA reconciliado, a versão e o blob da única migração, o avanço fast-forward da main, a coleta do backup e do catálogo e um deployment Production. Se houver divergência de drift, backup insuficiente, carga incompatível, plano de SQL com outra migration ou perda do rollback, parar antes de modificar produção.

1. Com preflight integralmente aprovado, avançar a main somente por fast-forward, sem force-push. Criar um único deployment manual de Production com o SHA reconciliado e promover o mesmo deployment se necessário. A versão nova do aplicativo continua compatível com a função editorial anterior e usa a leitura anterior do portal somente se a nova RPC ainda estiver ausente. Verificar `READY`, SHA, os três aliases e leituras autenticadas já autorizadas. Sem recurso real de teste, limitar o smoke a leituras e telemetria, sem disparar decisões.
2. Aplicar apenas `20261208203000_editorial_decision_performance.sql`, uma vez, registrando a versão `20261208203000`. O arquivo já declara seus limites transacionais. Se for usada a CLI, confirmar primeiro que a simulação identifica exclusivamente essa versão e que os históricos foram reconciliados. Nunca usar push em lote diante de drift. Se não houver caminho que aplique o arquivo e registre a versão juntos, parar e obter autorização explícita para o procedimento específico de aplicação e registro, sem reaplicar apenas porque a anotação falhou. Confirmar por catálogo, histórico e cache da API que ambas as funções estão disponíveis, e que a projeção de leitura sai do fallback.
3. Repetir a coleta em janelas equivalentes e verificar queda de rollbacks e de exceções de negócio, disponibilidade do portal e consistência de permissões. Identificar na telemetria, em formato agregado, o tráfego marcado pela rota Next.js e o tráfego direto. Se a origem ou os resultados divergem, registrar e interromper a progressão. Dados reais de clientes ficam fora do smoke mutável.

| Momento do incidente | Contingência |
| --- | --- |
| Aplicativo novo ativo, migração ainda ausente | Promover o deployment anterior existente. O banco continua no estado anterior. O loop preexistente continua pendente. |
| Migração aplicada, erro de aplicação ou de frontend | Preferir corrigir a aplicação mantendo a migração e o histórico. Se for indispensável restaurar o deployment anterior, as leituras do portal pelo método anterior e as aprovações válidas continuam disponíveis. A rota anterior pode apresentar 503 em conflitos da função nova, embora a RPC direta já responda 409 e o loop de rollback continue interrompido. Verificar esse efeito na contingência. |
| Resultado incerto da migração, erro de banco ou divergência de grants | Interromper e verificar catálogo, histórico e logs. Não reaplicar por tentativa nem restaurar automaticamente a função que gera `40001` nos conflitos esperados. Qualquer correção do banco ou restauração exige autorização específica e reconciliação das escritas posteriores ao ponto de backup. |

## Cotas e restrição

A última captura autenticada disponível do ciclo corrente registra `Log Ingestion` de **2,59/1 GB** e egress de **4,04/5 GB**. O aviso do painel se refere ao ciclo anterior e informa condição de restrição a partir de **16/12/2026** se a organização continuar acima da cota relevante. Os conectores disponíveis não retornaram o detalhamento de faturamento e não foi localizado aviso correspondente na caixa acessível. Confirmar em **Organization → Usage/Billing** a categoria que disparou o aviso, o ciclo e a data de renovação. A política documentada de ingestão, com tolerância à cobrança até o início de 2027, não prova dispensa de restrição para outra métrica. Reduzir eventos futuros não altera o total já consumido. Manter as opções sem custo e pedir esclarecimento ao suporte da conta se a categoria continuar ambígua, sem contar com prorrogação do prazo. [Log Ingestion](https://supabase.com/docs/guides/platform/manage-your-usage/logs-ingest) · [Fair Use](https://supabase.com/docs/guides/platform/billing-faq) · [Egress](https://supabase.com/kb/faqs/platform/exceed-egress-quota)
