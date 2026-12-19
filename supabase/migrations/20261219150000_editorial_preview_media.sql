-- Previa editorial: permite video curto (mp4/webm) como ativo privado de planejamento.
-- Aditiva e reversivel: apenas amplia a lista de tipos aceitos; nao altera linhas, politicas ou limites de tamanho.
-- O envio de videos grandes depende do destino de objetos homologado (R2) e continua fora desta migration.
alter table public.project_assets drop constraint if exists project_assets_mime_type_check;
alter table public.project_assets add constraint project_assets_mime_type_check
 check(mime_type in ('image/png','image/jpeg','image/webp','application/pdf','video/mp4','video/webm'));
update storage.buckets set allowed_mime_types=array['image/png','image/jpeg','image/webp','application/pdf','video/mp4','video/webm']
 where id='rotevo-private';
