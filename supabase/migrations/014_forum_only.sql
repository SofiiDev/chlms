-- 014: sin mensajes directos. Las comunicaciones del curso son solo por el foro.
-- Se bloquea enviar mensajes nuevos; los mensajes anteriores quedan guardados (no se borran).
begin;
revoke insert,update on public.messages from authenticated;
drop policy if exists send_message on public.messages;
drop policy if exists mark_read on public.messages;
commit;
