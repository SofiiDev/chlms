-- 016: lecciones y tareas armadas con bloques (títulos, párrafos, imágenes, videos, documentos de Drive,
-- secciones, columnas y desplegables). El texto plano se sigue guardando en «body».
begin;
alter table public.activities add column if not exists blocks jsonb
  check (blocks is null or (jsonb_typeof(blocks)='array' and octet_length(blocks::text)<=400000));
grant insert(blocks),update(blocks) on public.activities to authenticated;
commit;
