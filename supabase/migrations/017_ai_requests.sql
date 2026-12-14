-- 017: registro de pedidos al asistente de IA (para el límite por hora y para ver el consumo).
-- Solo lo usa la función ai-assist con la clave de servicio; los clientes no pueden leerla ni escribirla.
begin;
create table if not exists public.ai_requests(
  id bigint generated always as identity primary key,
  user_id uuid not null references auth.users on delete cascade,
  course_id uuid references public.courses on delete set null,
  action text not null,
  input_tokens int not null default 0,
  output_tokens int not null default 0,
  created_at timestamptz not null default now()
);
create index if not exists ai_requests_user_time on public.ai_requests(user_id,created_at desc);
alter table public.ai_requests enable row level security;
revoke all on public.ai_requests from public,anon,authenticated;
commit;
