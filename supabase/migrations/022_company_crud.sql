-- 022: administración completa del panel de empresa (requiere 019 y 021).
--  · Renombrar o eliminar la empresa (eliminarla pide escribir su nombre; los cursos y el avance de cada
--    persona no se tocan). Crear empresas sigue siendo tarea del operador del campus: así nadie puede
--    armarse una empresa para espiar el avance de correos ajenos.
--  · Responsables: ver, sumar (por correo de una cuenta existente) y quitar, sin dejar la empresa sin ninguno.
--  · Empleados: editar todos sus datos (también el correo), cambiar sector o puesto en lote y quitar en lote.
--  · Sectores y puestos: renombrar o borrar en todos los empleados y planes a la vez.
begin;

create or replace function public.org_rename(oid uuid, new_name text) returns void
language plpgsql security definer set search_path='' as $$
begin
  if not public.manages_org(oid) then raise exception 'No administrás esta empresa'; end if;
  if length(trim(coalesce(new_name,''))) not between 1 and 120 then raise exception 'El nombre debe tener entre 1 y 120 caracteres'; end if;
  update public.organizations set name=trim(new_name) where id=oid;
end $$;

create or replace function public.org_delete(oid uuid, confirm_name text) returns void
language plpgsql security definer set search_path='' as $$
declare n text;
begin
  if not public.manages_org(oid) then raise exception 'No administrás esta empresa'; end if;
  select name into n from public.organizations where id=oid;
  if trim(coalesce(confirm_name,''))<>n then raise exception 'Escribí el nombre exacto de la empresa para confirmar'; end if;
  delete from public.organizations where id=oid;
end $$;

-- ---------- Responsables ----------
create or replace function public.org_admin_list(oid uuid)
returns table(user_id uuid, email text, is_me boolean)
language plpgsql stable security definer set search_path='' as $$
#variable_conflict use_column
begin
  if not public.manages_org(oid) then raise exception 'No administrás esta empresa'; end if;
  return query select a.user_id, coalesce(u.email,'(cuenta sin correo)')::text, a.user_id=(select auth.uid())
    from public.org_admins a left join auth.users u on u.id=a.user_id where a.org_id=oid order by u.email;
end $$;

create or replace function public.org_add_admin(oid uuid, admin_email text) returns void
language plpgsql security definer set search_path='' as $$
declare uid uuid;
begin
  if not public.manages_org(oid) then raise exception 'No administrás esta empresa'; end if;
  select id into uid from auth.users where lower(email)=lower(trim(admin_email)) and coalesce(is_anonymous,false)=false limit 1;
  if uid is null then raise exception 'No hay ninguna cuenta del campus con ese correo: pedile que se registre primero'; end if;
  if (select count(*) from public.org_admins where org_id=oid)>=20 then raise exception 'Una empresa puede tener hasta 20 responsables'; end if;
  insert into public.org_admins(org_id,user_id) values(oid,uid) on conflict do nothing;
end $$;

create or replace function public.org_remove_admin(oid uuid, admin_id uuid) returns void
language plpgsql security definer set search_path='' as $$
begin
  if not public.manages_org(oid) then raise exception 'No administrás esta empresa'; end if;
  if (select count(*) from public.org_admins where org_id=oid)<=1 then raise exception 'La empresa tiene que tener al menos un responsable'; end if;
  delete from public.org_admins where org_id=oid and user_id=admin_id;
end $$;

-- ---------- Empleados ----------
-- Reemplaza todos los datos de un empleado (los vacíos se guardan vacíos). Si cambia el correo, también en los planes.
create or replace function public.org_update_member(oid uuid, old_email text, new_email text, member_name text, member_area text, member_role text)
returns void language plpgsql security definer set search_path='' as $$
declare a text:=lower(trim(old_email)); b text:=lower(trim(new_email));
begin
  if not public.manages_org(oid) then raise exception 'No administrás esta empresa'; end if;
  if b !~ '^[^@\s]+@[^@\s]+\.[^@\s]+$' or length(b)>200 then raise exception 'Correo inválido: %',b; end if;
  if a<>b and exists(select 1 from public.org_members where org_id=oid and email=b) then raise exception 'Ya hay otra persona con el correo %',b; end if;
  update public.org_members set email=b,full_name=left(trim(coalesce(member_name,'')),100),
    area=left(trim(coalesce(member_area,'')),80),role_title=left(trim(coalesce(member_role,'')),80)
  where org_id=oid and email=a;
  if not found then raise exception 'Esa persona ya no está en la nómina'; end if;
  if a<>b then
    update public.org_plans set emails=array_replace(emails,a,b),updated_at=now() where org_id=oid and a=any(emails);
  end if;
end $$;

-- Quita varias personas (y las saca de los planes donde estaban elegidas por nombre). Devuelve cuántas quitó.
create or replace function public.org_remove_members(oid uuid, member_emails text[]) returns int
language plpgsql security definer set search_path='' as $$
declare n int; mails text[];
begin
  if not public.manages_org(oid) then raise exception 'No administrás esta empresa'; end if;
  select coalesce(array_agg(lower(trim(e))),'{}') into mails from unnest(coalesce(member_emails,'{}')) e;
  delete from public.org_members where org_id=oid and email=any(mails);
  get diagnostics n=row_count;
  update public.org_plans p set emails=(select coalesce(array_agg(e),'{}') from unnest(p.emails) e where not e=any(mails)),updated_at=now()
    where p.org_id=oid and p.emails && mails;
  return n;
end $$;

-- La baja individual de 019 ahora también limpia los planes.
create or replace function public.org_remove_member(oid uuid, member_email text) returns void
language plpgsql security definer set search_path='' as $$
begin
  perform public.org_remove_members(oid,array[member_email]);
end $$;

-- Cambia el sector (field='area') o el puesto (field='role') de varias personas.
create or replace function public.org_set_members_field(oid uuid, member_emails text[], field text, new_value text) returns int
language plpgsql security definer set search_path='' as $$
declare n int; v text:=left(trim(coalesce(new_value,'')),80);
begin
  if not public.manages_org(oid) then raise exception 'No administrás esta empresa'; end if;
  if field='area' then
    update public.org_members set area=v where org_id=oid and email=any(select lower(trim(e)) from unnest(member_emails) e);
  elsif field='role' then
    update public.org_members set role_title=v where org_id=oid and email=any(select lower(trim(e)) from unnest(member_emails) e);
  else raise exception 'Campo inválido'; end if;
  get diagnostics n=row_count;
  return n;
end $$;

-- ---------- Sectores y puestos ----------
-- Renombra (o borra, si new_value está vacío) un sector o puesto en todos los empleados y planes.
create or replace function public.org_rename_label(oid uuid, kind text, old_value text, new_value text) returns int
language plpgsql security definer set search_path='' as $$
declare n int; o text:=trim(coalesce(old_value,'')); v text:=left(trim(coalesce(new_value,'')),80);
begin
  if not public.manages_org(oid) then raise exception 'No administrás esta empresa'; end if;
  if o='' then raise exception 'Elegí qué renombrar'; end if;
  if kind='area' then
    update public.org_members set area=v where org_id=oid and area=o;
    get diagnostics n=row_count;
    update public.org_plans set areas=case when v='' then array_remove(areas,o)
      else (select array_agg(distinct x) from unnest(array_replace(areas,o,v)) x) end,updated_at=now()
      where org_id=oid and o=any(areas);
  elsif kind='role' then
    update public.org_members set role_title=v where org_id=oid and role_title=o;
    get diagnostics n=row_count;
    update public.org_plans set roles=case when v='' then array_remove(roles,o)
      else (select array_agg(distinct x) from unnest(array_replace(roles,o,v)) x) end,updated_at=now()
      where org_id=oid and o=any(roles);
  else raise exception 'Tipo inválido'; end if;
  return n;
end $$;

revoke all on function public.org_rename(uuid,text),public.org_delete(uuid,text),public.org_admin_list(uuid),public.org_add_admin(uuid,text),
  public.org_remove_admin(uuid,uuid),public.org_update_member(uuid,text,text,text,text,text),public.org_remove_members(uuid,text[]),
  public.org_remove_member(uuid,text),public.org_set_members_field(uuid,text[],text,text),public.org_rename_label(uuid,text,text,text) from public,anon;
grant execute on function public.org_rename(uuid,text),public.org_delete(uuid,text),public.org_admin_list(uuid),public.org_add_admin(uuid,text),
  public.org_remove_admin(uuid,uuid),public.org_update_member(uuid,text,text,text,text,text),public.org_remove_members(uuid,text[]),
  public.org_remove_member(uuid,text),public.org_set_members_field(uuid,text[],text,text),public.org_rename_label(uuid,text,text,text) to authenticated;
commit;
