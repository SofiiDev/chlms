begin;

create table public.teachers (
  user_id uuid primary key references auth.users on delete cascade
);
create table public.courses (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null default auth.uid() references auth.users,
  title text not null check (length(trim(title)) between 1 and 160),
  summary text not null default '',
  created_at timestamptz not null default now()
);
create table public.enrolments (
  course_id uuid references public.courses on delete cascade,
  student_id uuid default auth.uid() references auth.users on delete cascade,
  primary key(course_id, student_id)
);
create table public.activities (
  id uuid primary key default gen_random_uuid(),
  course_id uuid not null references public.courses on delete cascade,
  kind text not null check (kind in ('lesson','assignment')),
  module text not null default 'General',
  title text not null check (length(trim(title)) between 1 and 160),
  body text not null,
  due_at timestamptz,
  created_at timestamptz not null default now()
);
create table public.submissions (
  activity_id uuid references public.activities on delete cascade,
  student_id uuid default auth.uid() references auth.users on delete cascade,
  student_name text not null check(length(trim(student_name)) between 1 and 100),
  answer text not null check(length(trim(answer)) between 1 and 20000),
  grade integer check(grade between 0 and 100),
  feedback text,
  primary key(activity_id,student_id)
);
create table public.posts (
  id uuid primary key default gen_random_uuid(),
  course_id uuid not null references public.courses on delete cascade,
  author_id uuid not null default auth.uid() references auth.users,
  author_name text not null check(length(trim(author_name)) between 1 and 100),
  body text not null check(length(trim(body)) between 1 and 3000),
  created_at timestamptz not null default now()
);
create index activities_course on public.activities(course_id,created_at);
create index posts_course on public.posts(course_id,created_at desc);
create index enrolments_student on public.enrolments(student_id);
create index submissions_student on public.submissions(student_id);
create index courses_owner on public.courses(owner_id);
alter table public.teachers enable row level security;
alter table public.courses enable row level security;
alter table public.enrolments enable row level security;
alter table public.activities enable row level security;
alter table public.submissions enable row level security;
alter table public.posts enable row level security;

-- Limit writable columns even on installations with broad default grants.
revoke all on public.teachers,public.courses,public.enrolments,public.activities,public.submissions,public.posts from public,anon,authenticated;
grant select on public.teachers,public.courses,public.enrolments,public.activities,public.submissions,public.posts to authenticated;
grant insert(title,summary), update(title,summary) on public.courses to authenticated;
grant insert(course_id) on public.enrolments to authenticated;
grant insert(course_id,kind,module,title,body,due_at),update(module,title,body,due_at) on public.activities to authenticated;
grant insert(activity_id,student_name,answer),update(grade,feedback) on public.submissions to authenticated;
grant insert(course_id,author_name,body) on public.posts to authenticated;

create policy own_teacher_record on public.teachers for select to authenticated using(user_id=(select auth.uid()));
create policy campus_catalog on public.courses for select to authenticated using(true);
create policy create_course on public.courses for insert to authenticated with check(owner_id=(select auth.uid()) and exists(select 1 from public.teachers));
create policy edit_course on public.courses for update to authenticated using(owner_id=(select auth.uid()));
create function public.teaches(cid uuid) returns boolean language sql stable security invoker set search_path='' as $$
 select exists(select 1 from public.courses where id=cid and owner_id=(select auth.uid()))
$$;
create policy see_enrolments on public.enrolments for select to authenticated using(student_id=(select auth.uid()) or public.teaches(course_id));
create policy self_enrol on public.enrolments for insert to authenticated with check(student_id=(select auth.uid()) and not public.teaches(course_id));
create function public.in_course(cid uuid) returns boolean language sql stable security invoker set search_path='' as $$
 select public.teaches(cid) or exists(select 1 from public.enrolments where course_id=cid and student_id=(select auth.uid()))
$$;
create policy read_activities on public.activities for select to authenticated using(public.in_course(course_id));
create policy add_activity on public.activities for insert to authenticated with check(public.teaches(course_id));
create policy edit_activity on public.activities for update to authenticated using(public.teaches(course_id));
create policy read_submission on public.submissions for select to authenticated using(student_id=(select auth.uid()) or exists(select 1 from public.activities a where a.id=activity_id and public.teaches(a.course_id)));
create policy submit_assignment on public.submissions for insert to authenticated with check(student_id=(select auth.uid()) and exists(select 1 from public.activities a where a.id=activity_id and a.kind='assignment' and not public.teaches(a.course_id) and public.in_course(a.course_id) and (a.due_at is null or now()<=a.due_at)));
create policy mark_assignment on public.submissions for update to authenticated using(exists(select 1 from public.activities a where a.id=activity_id and public.teaches(a.course_id)));
create policy read_discussion on public.posts for select to authenticated using(public.in_course(course_id));
create policy post_discussion on public.posts for insert to authenticated with check(author_id=(select auth.uid()) and public.in_course(course_id));
commit;
