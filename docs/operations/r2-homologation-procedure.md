# Procedimento de homologação do Cloudflare R2 real (NÃO executado)

Status: preparado em 19/12/2026. Nada abaixo foi executado. Exige autorização expressa do responsável, bucket de **homologação** separado do de produção e arquivos **sintéticos**. Custo esperado: dentro da camada gratuita (10 GB, sem egress); confirmar antes.

## 0. Pré-condições
- Bucket novo `rotevo-midia-hml` (privado, sem domínio público r2.dev, sem acesso público).
- Token de API do R2 restrito a esse bucket (Object Read & Write), criado pelo responsável; chaves **somente** em variáveis do ambiente de homologação, nunca no repositório nem no navegador.
- Ambiente de homologação isolado (nunca Production). Projeto/cliente sintéticos.

## 1. Configuração do bucket
1. CORS (somente o domínio de homologação):
```json
[{"AllowedOrigins":["https://<dominio-de-homologacao>"],"AllowedMethods":["PUT"],"AllowedHeaders":["content-type"],"MaxAgeSeconds":600}]
```
2. Regra de ciclo de vida: apagar objetos **não concluídos** é inviável por prefixo hoje (o objeto nasce no caminho final). Registrar como risco aceito na homologação: órfãos de envios abandonados são identificáveis por não terem linha em `project_assets` (consulta de conciliação no passo 5). Nenhuma exclusão automática de mídia real.

## 2. Variáveis (ambiente de homologação)
`ROTEVO_MEDIA_BACKEND=r2`, `ROTEVO_MEDIA_DIRECT=1`, `R2_ACCOUNT_ID`, `R2_BUCKET=rotevo-midia-hml`, `R2_ACCESS_KEY_ID`, `R2_SECRET_ACCESS_KEY`, `ROTEVO_UPLOAD_TICKET_SECRET` (≥32 caracteres aleatórios, distinto das chaves). Limites padrão: imagem 8 MB, vídeo curto 45 MB, documento 10 MB; cotas globais 8 GB, cliente 1 GB, projeto 512 MB. Não definir `ROTEVO_R2_SIMULATED_ENDPOINT`.

## 3. Roteiro de testes (arquivos sintéticos)
| # | Caso | Esperado |
|---|------|----------|
| 1 | PNG 6 MB, projeto A | init 201, PUT 200, complete 201, `storage_backend='r2'` |
| 2 | MP4 40 MB (formato Reels) | idem; formato Vídeo/Live/Podcast recusado (só link) |
| 3 | PNG 9 MB e MP4 46 MB | init 400 (acima do limite) |
| 4 | PUT com content-type diferente ou tamanho diferente | R2 recusa (403) |
| 5 | URL após 15 min | recusada (403) |
| 6 | Arquivo .png com conteúdo de texto | complete 400 e objeto removido |
| 7 | Tiquete de outro usuário / adulterado / vencido | complete 400 |
| 8 | Usuário de outro cliente tenta init/complete no projeto A | 403 |
| 9 | Repetir complete | 200, sem duplicar nem apagar |
| 10 | Exceder cota de projeto (reduzir cota no ambiente) | 413 sem gravar |
| 11 | Leitura pelo portal (URL assinada GET ≤ 1 h) | só para quem o portal autoriza; URL sem assinatura → 403 |
| 12 | `GET /api/assets/usage` | totais coerentes, só administrador |

## 4. Critérios de aceite
Todos os casos acima conforme esperado; nenhuma chave em logs, respostas ou bundle do cliente; objetos legíveis somente por URL assinada; nenhuma transferência de dado real.

## 5. Conciliação e reversão
- Órfãos: listar chaves do bucket sem `storage_path` correspondente em `project_assets` (somente leitura; limpeza manual, com autorização, apenas dos objetos sintéticos de homologação).
- Reversão imediata: `ROTEVO_MEDIA_DIRECT=0` (rotas respondem 404) e/ou `ROTEVO_MEDIA_BACKEND=supabase`. Registros com `storage_backend='r2'` continuam legíveis enquanto as credenciais existirem.

## 6. Só depois, para produção
Novo bucket/credenciais de produção, CORS do domínio oficial, autorização expressa, janela e plano de reversão acima. Migrations pendentes (`20261219170000`, `171000`, `172000`) com backup.
