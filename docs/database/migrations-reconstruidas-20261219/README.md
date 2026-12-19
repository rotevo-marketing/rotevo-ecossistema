# Migrations remotas reconstruídas (19/12/2026)

Documentação apenas. Estes arquivos **não** estão em `supabase/migrations` e **não** devem ser executados: já constam como aplicadas em `supabase_migrations.schema_migrations` da produção. O texto foi extraído desse registro a partir de um backup restaurado em laboratório isolado (backup de 08/12/2026).

Objetivo: permitir reconstruir o banco a partir do Git e reconciliar o histórico (15 versões aplicadas sem arquivo correspondente na `main`).

| Versão aplicada | Nome |
|---|---|
| 20261016221513 | activate_team_users_secure_20261016 |
| 20261111184234 | ui3_20261111_private_planning_json_g2_restrict |
| 20261111184242 | ui3_20261111_editorial_rpc_password_workspace_hardening |
| 20261112041141 | rotevo_collaboration_messages_secure |
| 20261112050031 | rotevo_project_reset_snapshots |
| 20261112050619 | rotevo_trash_seven_day_retention |
| 20261113135109 | editorial_idea_approval_state_transition_20261113 |
| 20261113135234 | editorial_idea_approval_hold_rollback_20261113 |
| 20261114232150 | ui3_production_notification_v2 |
| 20261115000027 | ui3_production_conversation_notices |
| 20261117211154 | ui3_user_agendas_r2_20261117 |
| 20261119165924 | ui3_portal_standardization_controlled_release_20261119 |
| 20261202220732 | ui3_client_responsibility_journey_issue_40 |
| 20261204030709 | ui3_eligible_editorial_approvals_issue41 |
| 20261205201204 | aj2_notification_authors |

## Versões com arquivo na `main` sob outro timestamp (não renumeradas)

| Versão aplicada | Arquivo na `main` |
|---|---|
| 20261021001148 | 20261018122353_finance_v2_private_domain |
| 20261021001255 | 20261019125535_finance_payables_lifecycle |
| 20261021001303 | 20261020204843_operation_workspace_and_editorial |
| 20261021001314 | 20261020210903_private_operational_assets |
| 20261021001320 | 20261020233347_operation_profile_and_finance_portal |
| 20261021001329 | 20261020234445_finance_receivable_installments |
| 20261021011214 | 20261021001607_operation_editorial_visibility_hardening |

`activate_team_users_secure_20261016` (20261016221513) também existe em `supabase/releases/`.
