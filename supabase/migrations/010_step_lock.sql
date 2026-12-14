-- 010: avance paso a paso dentro del curso.
-- Con step_lock activado (por defecto), el alumnado no puede abrir una actividad hasta completar la anterior:
-- marcar la lección, terminar el ejercicio, enviar la entrega o rendir el examen.
begin;
alter table public.courses add column if not exists step_lock boolean not null default true;
grant insert(step_lock),update(step_lock) on public.courses to authenticated;
commit;
