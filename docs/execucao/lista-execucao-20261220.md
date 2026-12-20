# Lista de execução vinculada aos PDFs 01–03 e à autorização de 20/12/2026

Legenda: IMPLEMENTADO (código + verificação local) · PARCIAL · PENDENTE. Branch `candidato/evolucao-integrada-20261220`. Nada publicado.

| # | Item | Fonte | Estado |
|---|------|-------|--------|
| 1 | Poppins única; chips leves; foco visível | Aut. §2 | IMPLEMENTADO (verificado no lab) |
| 2 | Cliente como entidade principal nos rótulos | Aut. §4, Doc 03 P1 | PARCIAL (rótulos de Tarefas, Campanhas, Conteúdo, Operação; formulários internos pendentes) |
| 3 | Aprovação exige versão e material; erros específicos | Doc 03 P0, Aut. §8 | IMPLEMENTADO (gate no salvar; mensagens no Portal) |
| 4 | Planejamento por link externo (cadastrar, editar, copiar, abrir, liberar) + Portal | Aut. §5 | IMPLEMENTADO (testado no lab) |
| 5 | Diretório da Equipe: avatar R2 não derruba mais a consulta | Doc 03 P0 | IMPLEMENTADO (causa provável; confirmar em produção após publicação) |
| 6 | Ambiente do cliente: abas Campanhas e Financeiro | Aut. §6 | PARCIAL (faltam Cadastro, Serviços, Contratos detalhados, Arquivos, Histórico) |
| 7 | Estados vazios orientativos no Portal (Contrato, Financeiro) | Doc 02 p.26–27 | IMPLEMENTADO |
| 8 | Agenda semanal às 07:00 | Doc 02 p.1.2 | IMPLEMENTADO |
| 9 | Contadores com escopo explícito (minhas) | Doc 03 P0 | PARCIAL (rótulo; unificação de fonte pendente) |
| 10 | Visão Geral: busca global, criação rápida, indicadores de carteira, vencimentos | Aut. §3 | PENDENTE |
| 11 | Central de Tarefas: formulário simples, dependências, subtarefas com responsável/prazo, compartilhamento seletivo | Aut. §7 | PENDENTE |
| 12 | Campanhas × tarefas × criativos | Aut. §9 | PENDENTE (vínculos básicos já existem) |
| 13 | Financeiro: agrupar abas, serviços, integração ao Portal | Aut. §10–11 | PENDENTE (prévia local existe; conexão exige flag/ambiente) |
| 14 | Modelos de conteúdo, legendas por canal, duplicação, histórico de versões | Aut. §8 | PENDENTE |
| 15 | Onboarding, Reuniões, Notificações, Configurações, desempenho | Aut. §12 | PENDENTE |
| 16 | Migrations locais reversíveis | Aut. §13 | Nenhuma necessária até aqui |

## Correção de escopo (20/12/2026 13:59Z) — formulário de criação de conteúdo
- O formulário completo permanece, com todos os campos estratégicos, editoriais, criativos e operacionais. Nada é eliminado.
- A criação rápida (se implementada) será apenas opcional, para ideias e rascunhos. A proposta de "três campos" do Documento 03 fica revogada como substituição.
- Melhoria prevista: seções, hierarquia visual, campos condicionais, agrupamentos e melhor uso do espaço, sem remover informação.
