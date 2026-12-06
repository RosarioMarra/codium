-- =====================================================================
-- Codium – schema iniziale
-- Profili, classi, esercizi, test, consegne, workspace collaborativi,
-- chat, RLS, funzioni RPC e autorizzazione dei canali Realtime.
-- =====================================================================

create extension if not exists pgcrypto;

-- ---------------------------------------------------------------------
-- Tipi
-- ---------------------------------------------------------------------
create type public.app_role        as enum ('student', 'teacher');
create type public.class_role      as enum ('student', 'teacher');
create type public.workspace_role  as enum ('owner', 'editor', 'viewer');
create type public.difficulty      as enum ('easy', 'medium', 'hard');
create type public.submission_status as enum ('pending', 'passed', 'failed', 'error');

-- Codice breve leggibile (per inviti)
create or replace function public.gen_code(len int default 8)
returns text language sql volatile set search_path = '' as $$
  select string_agg(substr('ABCDEFGHJKLMNPQRSTUVWXYZ23456789', 1 + floor(random() * 32)::int, 1), '')
  from generate_series(1, len);
$$;

create or replace function public.touch_updated_at()
returns trigger language plpgsql set search_path = '' as $$
begin
  new.updated_at := now();
  return new;
end $$;

-- ---------------------------------------------------------------------
-- Profili
-- ---------------------------------------------------------------------
create table public.profiles (
  id          uuid primary key references auth.users(id) on delete cascade,
  username    text unique not null check (username ~ '^[a-zA-Z0-9_.-]{3,32}$'),
  full_name   text,
  avatar_url  text,
  bio         text,
  role        public.app_role not null default 'student',
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now()
);
create trigger profiles_touch before update on public.profiles
  for each row execute function public.touch_updated_at();

create or replace function public.handle_new_user()
returns trigger language plpgsql security definer set search_path = '' as $$
declare
  base text;
  candidate text;
  n int := 0;
begin
  base := regexp_replace(
            coalesce(new.raw_user_meta_data->>'username', split_part(new.email, '@', 1), 'user'),
            '[^a-zA-Z0-9_.-]', '', 'g');
  if length(base) < 3 then base := base || 'user'; end if;
  base := left(base, 28);
  candidate := base;
  while exists (select 1 from public.profiles where username = candidate) loop
    n := n + 1;
    candidate := base || n::text;
  end loop;

  insert into public.profiles (id, username, full_name, role)
  values (
    new.id,
    candidate,
    new.raw_user_meta_data->>'full_name',
    case when new.raw_user_meta_data->>'role' = 'teacher'
         then 'teacher'::public.app_role else 'student'::public.app_role end
  );
  return new;
end $$;

create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function public.handle_new_user();

-- ---------------------------------------------------------------------
-- Classi
-- ---------------------------------------------------------------------
create table public.classes (
  id           uuid primary key default gen_random_uuid(),
  name         text not null check (length(name) between 1 and 120),
  description  text,
  color        text not null default '#6366f1',
  join_code    text unique not null default public.gen_code(8),
  owner_id     uuid not null references public.profiles(id) on delete cascade,
  archived     boolean not null default false,
  created_at   timestamptz not null default now(),
  updated_at   timestamptz not null default now()
);
create trigger classes_touch before update on public.classes
  for each row execute function public.touch_updated_at();

create table public.class_members (
  class_id   uuid not null references public.classes(id) on delete cascade,
  user_id    uuid not null references public.profiles(id) on delete cascade,
  role       public.class_role not null default 'student',
  joined_at  timestamptz not null default now(),
  primary key (class_id, user_id)
);
create index class_members_user_idx on public.class_members(user_id);

-- Helper di autorizzazione (security definer per evitare ricorsione RLS)
create or replace function public.is_class_member(cid uuid)
returns boolean language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.class_members
                 where class_id = cid and user_id = (select auth.uid()));
$$;

create or replace function public.is_class_teacher(cid uuid)
returns boolean language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.class_members
                 where class_id = cid and user_id = (select auth.uid()) and role = 'teacher');
$$;

-- Il creatore della classe ne diventa docente
create or replace function public.handle_new_class()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  insert into public.class_members (class_id, user_id, role)
  values (new.id, new.owner_id, 'teacher')
  on conflict do nothing;
  return new;
end $$;
create trigger on_class_created after insert on public.classes
  for each row execute function public.handle_new_class();

-- Annunci di classe
create table public.announcements (
  id          uuid primary key default gen_random_uuid(),
  class_id    uuid not null references public.classes(id) on delete cascade,
  author_id   uuid not null references public.profiles(id) on delete cascade,
  title       text not null,
  body        text not null default '',
  created_at  timestamptz not null default now()
);
create index announcements_class_idx on public.announcements(class_id, created_at desc);

-- ---------------------------------------------------------------------
-- Esercizi e test
-- ---------------------------------------------------------------------
create table public.exercises (
  id            uuid primary key default gen_random_uuid(),
  class_id      uuid not null references public.classes(id) on delete cascade,
  title         text not null check (length(title) between 1 and 200),
  description   text not null default '',
  language      text not null default 'python',
  starter_code  text not null default '',
  difficulty    public.difficulty not null default 'easy',
  points        int not null default 100 check (points >= 0),
  due_at        timestamptz,
  published     boolean not null default true,
  position      int not null default 0,
  created_by    uuid not null references public.profiles(id) on delete cascade,
  created_at    timestamptz not null default now(),
  updated_at    timestamptz not null default now()
);
create index exercises_class_idx on public.exercises(class_id, position);
create trigger exercises_touch before update on public.exercises
  for each row execute function public.touch_updated_at();

-- Soluzione di riferimento: visibile solo ai docenti
create table public.exercise_solutions (
  exercise_id  uuid primary key references public.exercises(id) on delete cascade,
  code         text not null default '',
  updated_at   timestamptz not null default now()
);

create table public.test_cases (
  id               uuid primary key default gen_random_uuid(),
  exercise_id      uuid not null references public.exercises(id) on delete cascade,
  name             text not null default 'Test',
  input            text not null default '',
  expected_output  text not null default '',
  is_hidden        boolean not null default false,
  weight           int not null default 1 check (weight > 0),
  position         int not null default 0
);
create index test_cases_ex_idx on public.test_cases(exercise_id, position);

create or replace function public.exercise_class(eid uuid)
returns uuid language sql stable security definer set search_path = '' as $$
  select class_id from public.exercises where id = eid;
$$;

-- ---------------------------------------------------------------------
-- Consegne
-- ---------------------------------------------------------------------
create table public.submissions (
  id            uuid primary key default gen_random_uuid(),
  exercise_id   uuid not null references public.exercises(id) on delete cascade,
  user_id       uuid not null references public.profiles(id) on delete cascade,
  language      text not null,
  code          text not null,
  status        public.submission_status not null default 'pending',
  passed_tests  int not null default 0,
  total_tests   int not null default 0,
  score         int not null default 0,
  results       jsonb not null default '[]'::jsonb,
  feedback      text,
  grade         int,               -- voto manuale del docente (sovrascrive score)
  graded_by     uuid references public.profiles(id) on delete set null,
  graded_at     timestamptz,
  created_at    timestamptz not null default now()
);
create index submissions_ex_user_idx on public.submissions(exercise_id, user_id, created_at desc);
create index submissions_user_idx on public.submissions(user_id);

-- Gli studenti non possono modificare feedback/voto: lo fa solo l'RPC del docente
create or replace function public.guard_submission_update()
returns trigger language plpgsql set search_path = '' as $$
begin
  if not public.is_class_teacher(public.exercise_class(old.exercise_id)) then
    raise exception 'Solo i docenti possono modificare una consegna';
  end if;
  -- il docente può cambiare solo i campi di valutazione
  new.code := old.code; new.language := old.language; new.user_id := old.user_id;
  new.exercise_id := old.exercise_id; new.results := old.results;
  new.passed_tests := old.passed_tests; new.total_tests := old.total_tests;
  new.score := old.score; new.status := old.status; new.created_at := old.created_at;
  new.graded_by := (select auth.uid()); new.graded_at := now();
  return new;
end $$;
create trigger submissions_guard before update on public.submissions
  for each row execute function public.guard_submission_update();

-- ---------------------------------------------------------------------
-- Workspace collaborativi (progetti multi-file)
-- ---------------------------------------------------------------------
create table public.workspaces (
  id           uuid primary key default gen_random_uuid(),
  name         text not null check (length(name) between 1 and 120),
  description  text,
  owner_id     uuid not null references public.profiles(id) on delete cascade,
  class_id     uuid references public.classes(id) on delete set null,
  language     text not null default 'python',
  invite_code  text unique not null default public.gen_code(10),
  is_public    boolean not null default false,
  created_at   timestamptz not null default now(),
  updated_at   timestamptz not null default now()
);
create trigger workspaces_touch before update on public.workspaces
  for each row execute function public.touch_updated_at();

create table public.workspace_members (
  workspace_id  uuid not null references public.workspaces(id) on delete cascade,
  user_id       uuid not null references public.profiles(id) on delete cascade,
  role          public.workspace_role not null default 'editor',
  joined_at     timestamptz not null default now(),
  primary key (workspace_id, user_id)
);
create index workspace_members_user_idx on public.workspace_members(user_id);

create table public.workspace_files (
  id            uuid primary key default gen_random_uuid(),
  workspace_id  uuid not null references public.workspaces(id) on delete cascade,
  path          text not null check (path ~ '^[^/][^\\]*$' and length(path) <= 255),
  content       text not null default '',
  updated_by    uuid references public.profiles(id) on delete set null,
  created_at    timestamptz not null default now(),
  updated_at    timestamptz not null default now(),
  unique (workspace_id, path)
);
create trigger workspace_files_touch before update on public.workspace_files
  for each row execute function public.touch_updated_at();

create table public.messages (
  id            uuid primary key default gen_random_uuid(),
  workspace_id  uuid not null references public.workspaces(id) on delete cascade,
  user_id       uuid not null references public.profiles(id) on delete cascade,
  body          text not null check (length(body) between 1 and 4000),
  created_at    timestamptz not null default now()
);
create index messages_ws_idx on public.messages(workspace_id, created_at);

create or replace function public.workspace_role_of(wid uuid)
returns public.workspace_role language sql stable security definer set search_path = '' as $$
  select role from public.workspace_members
  where workspace_id = wid and user_id = (select auth.uid());
$$;

create or replace function public.can_read_workspace(wid uuid)
returns boolean language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.workspace_members
                 where workspace_id = wid and user_id = (select auth.uid()))
      or exists (select 1 from public.workspaces where id = wid and is_public);
$$;

create or replace function public.can_edit_workspace(wid uuid)
returns boolean language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.workspace_members
                 where workspace_id = wid and user_id = (select auth.uid())
                   and role in ('owner', 'editor'));
$$;

create or replace function public.handle_new_workspace()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  insert into public.workspace_members (workspace_id, user_id, role)
  values (new.id, new.owner_id, 'owner') on conflict do nothing;
  return new;
end $$;
create trigger on_workspace_created after insert on public.workspaces
  for each row execute function public.handle_new_workspace();

-- ---------------------------------------------------------------------
-- RLS
-- ---------------------------------------------------------------------
alter table public.profiles           enable row level security;
alter table public.classes            enable row level security;
alter table public.class_members      enable row level security;
alter table public.announcements      enable row level security;
alter table public.exercises          enable row level security;
alter table public.exercise_solutions enable row level security;
alter table public.test_cases         enable row level security;
alter table public.submissions        enable row level security;
alter table public.workspaces         enable row level security;
alter table public.workspace_members  enable row level security;
alter table public.workspace_files    enable row level security;
alter table public.messages           enable row level security;

-- profiles
create policy "profili visibili agli utenti autenticati" on public.profiles
  for select to authenticated using (true);
create policy "modifica del proprio profilo" on public.profiles
  for update to authenticated using (id = (select auth.uid())) with check (id = (select auth.uid()));

-- classes
create policy "classi visibili ai membri" on public.classes
  for select to authenticated using (public.is_class_member(id) or owner_id = (select auth.uid()));
create policy "creazione classi" on public.classes
  for insert to authenticated with check (owner_id = (select auth.uid()));
create policy "modifica classi (docenti)" on public.classes
  for update to authenticated using (public.is_class_teacher(id)) with check (public.is_class_teacher(id));
create policy "eliminazione classi (proprietario)" on public.classes
  for delete to authenticated using (owner_id = (select auth.uid()));

-- class_members
create policy "membri visibili ai membri" on public.class_members
  for select to authenticated using (public.is_class_member(class_id));
create policy "docenti gestiscono membri" on public.class_members
  for update to authenticated using (public.is_class_teacher(class_id)) with check (public.is_class_teacher(class_id));
create policy "uscita o rimozione membri" on public.class_members
  for delete to authenticated using (user_id = (select auth.uid()) or public.is_class_teacher(class_id));
-- l'iscrizione avviene tramite RPC join_class()

-- announcements
create policy "annunci visibili ai membri" on public.announcements
  for select to authenticated using (public.is_class_member(class_id));
create policy "annunci scritti dai docenti" on public.announcements
  for insert to authenticated with check (public.is_class_teacher(class_id) and author_id = (select auth.uid()));
create policy "annunci eliminati dai docenti" on public.announcements
  for delete to authenticated using (public.is_class_teacher(class_id));

-- exercises
create policy "esercizi visibili ai membri" on public.exercises
  for select to authenticated
  using (public.is_class_teacher(class_id) or (published and public.is_class_member(class_id)));
create policy "esercizi creati dai docenti" on public.exercises
  for insert to authenticated with check (public.is_class_teacher(class_id) and created_by = (select auth.uid()));
create policy "esercizi modificati dai docenti" on public.exercises
  for update to authenticated using (public.is_class_teacher(class_id)) with check (public.is_class_teacher(class_id));
create policy "esercizi eliminati dai docenti" on public.exercises
  for delete to authenticated using (public.is_class_teacher(class_id));

-- exercise_solutions (solo docenti)
create policy "soluzioni solo docenti" on public.exercise_solutions
  for all to authenticated
  using (public.is_class_teacher(public.exercise_class(exercise_id)))
  with check (public.is_class_teacher(public.exercise_class(exercise_id)));

-- test_cases: gli studenti vedono solo i test pubblici
create policy "test visibili" on public.test_cases
  for select to authenticated
  using (
    public.is_class_teacher(public.exercise_class(exercise_id))
    or (not is_hidden and public.is_class_member(public.exercise_class(exercise_id)))
  );
create policy "test gestiti dai docenti" on public.test_cases
  for all to authenticated
  using (public.is_class_teacher(public.exercise_class(exercise_id)))
  with check (public.is_class_teacher(public.exercise_class(exercise_id)));

-- submissions
create policy "consegne visibili all'autore e ai docenti" on public.submissions
  for select to authenticated
  using (user_id = (select auth.uid()) or public.is_class_teacher(public.exercise_class(exercise_id)));
create policy "consegna da parte dei membri" on public.submissions
  for insert to authenticated
  with check (user_id = (select auth.uid()) and public.is_class_member(public.exercise_class(exercise_id))
              and feedback is null and grade is null);
create policy "valutazione da parte dei docenti" on public.submissions
  for update to authenticated
  using (public.is_class_teacher(public.exercise_class(exercise_id)))
  with check (public.is_class_teacher(public.exercise_class(exercise_id)));

-- workspaces
create policy "workspace visibili" on public.workspaces
  for select to authenticated using (public.can_read_workspace(id) or owner_id = (select auth.uid()));
create policy "creazione workspace" on public.workspaces
  for insert to authenticated with check (owner_id = (select auth.uid()));
create policy "modifica workspace (owner)" on public.workspaces
  for update to authenticated using (public.workspace_role_of(id) = 'owner') with check (public.workspace_role_of(id) = 'owner');
create policy "eliminazione workspace (owner)" on public.workspaces
  for delete to authenticated using (owner_id = (select auth.uid()));

-- workspace_members
create policy "membri workspace visibili" on public.workspace_members
  for select to authenticated using (public.can_read_workspace(workspace_id));
create policy "owner gestisce i ruoli" on public.workspace_members
  for update to authenticated using (public.workspace_role_of(workspace_id) = 'owner')
  with check (public.workspace_role_of(workspace_id) = 'owner' and role <> 'owner');
create policy "uscita o rimozione dal workspace" on public.workspace_members
  for delete to authenticated
  using ((user_id = (select auth.uid()) and role <> 'owner') or public.workspace_role_of(workspace_id) = 'owner');

-- workspace_files
create policy "file leggibili" on public.workspace_files
  for select to authenticated using (public.can_read_workspace(workspace_id));
create policy "file creati dagli editor" on public.workspace_files
  for insert to authenticated with check (public.can_edit_workspace(workspace_id));
create policy "file modificati dagli editor" on public.workspace_files
  for update to authenticated using (public.can_edit_workspace(workspace_id)) with check (public.can_edit_workspace(workspace_id));
create policy "file eliminati dagli editor" on public.workspace_files
  for delete to authenticated using (public.can_edit_workspace(workspace_id));

-- messages
create policy "chat leggibile dai membri" on public.messages
  for select to authenticated using (public.workspace_role_of(workspace_id) is not null);
create policy "chat scrivibile dai membri" on public.messages
  for insert to authenticated
  with check (user_id = (select auth.uid()) and public.workspace_role_of(workspace_id) is not null);
create policy "eliminazione propri messaggi" on public.messages
  for delete to authenticated using (user_id = (select auth.uid()));

-- ---------------------------------------------------------------------
-- RPC
-- ---------------------------------------------------------------------
create or replace function public.join_class(code text)
returns uuid language plpgsql security definer set search_path = '' as $$
declare cid uuid;
begin
  if (select auth.uid()) is null then raise exception 'Non autenticato'; end if;
  select id into cid from public.classes where join_code = upper(trim(code)) and not archived;
  if cid is null then raise exception 'Codice classe non valido'; end if;
  insert into public.class_members (class_id, user_id, role)
  values (cid, (select auth.uid()), 'student') on conflict do nothing;
  return cid;
end $$;

create or replace function public.regenerate_join_code(cid uuid)
returns text language plpgsql security definer set search_path = '' as $$
declare c text;
begin
  if not public.is_class_teacher(cid) then raise exception 'Non autorizzato'; end if;
  c := public.gen_code(8);
  update public.classes set join_code = c where id = cid;
  return c;
end $$;

create or replace function public.join_workspace(code text)
returns uuid language plpgsql security definer set search_path = '' as $$
declare wid uuid;
begin
  if (select auth.uid()) is null then raise exception 'Non autenticato'; end if;
  select id into wid from public.workspaces where invite_code = upper(trim(code));
  if wid is null then raise exception 'Codice invito non valido'; end if;
  insert into public.workspace_members (workspace_id, user_id, role)
  values (wid, (select auth.uid()), 'editor') on conflict do nothing;
  return wid;
end $$;

create or replace function public.invite_to_workspace(wid uuid, uname text, r public.workspace_role default 'editor')
returns void language plpgsql security definer set search_path = '' as $$
declare uid uuid;
begin
  if public.workspace_role_of(wid) is distinct from 'owner' then raise exception 'Non autorizzato'; end if;
  if r = 'owner' then raise exception 'Ruolo non valido'; end if;
  select id into uid from public.profiles where username = uname;
  if uid is null then raise exception 'Utente "%" non trovato', uname; end if;
  insert into public.workspace_members (workspace_id, user_id, role)
  values (wid, uid, r)
  on conflict (workspace_id, user_id) do update set role = excluded.role
  where public.workspace_members.role <> 'owner';
end $$;

create or replace function public.add_class_member(cid uuid, uname text, r public.class_role default 'student')
returns void language plpgsql security definer set search_path = '' as $$
declare uid uuid;
begin
  if not public.is_class_teacher(cid) then raise exception 'Non autorizzato'; end if;
  select id into uid from public.profiles where username = uname;
  if uid is null then raise exception 'Utente "%" non trovato', uname; end if;
  insert into public.class_members (class_id, user_id, role) values (cid, uid, r)
  on conflict (class_id, user_id) do update set role = excluded.role;
end $$;

-- Duplica un workspace (fork) per l'utente corrente
create or replace function public.fork_workspace(wid uuid)
returns uuid language plpgsql security definer set search_path = '' as $$
declare nid uuid;
begin
  if not public.can_read_workspace(wid) then raise exception 'Non autorizzato'; end if;
  insert into public.workspaces (name, description, owner_id, language)
  select name || ' (copia)', description, (select auth.uid()), language
  from public.workspaces where id = wid
  returning id into nid;
  insert into public.workspace_files (workspace_id, path, content, updated_by)
  select nid, path, content, (select auth.uid()) from public.workspace_files where workspace_id = wid;
  return nid;
end $$;

-- Classifica di una classe: miglior punteggio per esercizio, sommato
create or replace function public.class_leaderboard(cid uuid)
returns table (user_id uuid, username text, full_name text, total_score bigint, solved bigint)
language sql stable security definer set search_path = '' as $$
  with best as (
    select s.user_id, s.exercise_id,
           max(coalesce(s.grade, s.score)) as best_score,
           bool_or(s.status = 'passed') as ok
    from public.submissions s
    join public.exercises e on e.id = s.exercise_id
    where e.class_id = cid
    group by s.user_id, s.exercise_id
  )
  select p.id, p.username, p.full_name,
         coalesce(sum(b.best_score), 0)::bigint,
         count(*) filter (where b.ok)::bigint
  from public.class_members m
  join public.profiles p on p.id = m.user_id
  left join best b on b.user_id = m.user_id
  where m.class_id = cid and m.role = 'student' and public.is_class_member(cid)
  group by p.id, p.username, p.full_name
  order by 4 desc, 5 desc, p.username;
$$;

-- Restrizione esecuzione: solo utenti autenticati
revoke execute on function public.join_class(text), public.regenerate_join_code(uuid),
  public.join_workspace(text), public.invite_to_workspace(uuid, text, public.workspace_role),
  public.add_class_member(uuid, text, public.class_role), public.fork_workspace(uuid),
  public.class_leaderboard(uuid)
  from public, anon;
grant execute on function public.join_class(text), public.regenerate_join_code(uuid),
  public.join_workspace(text), public.invite_to_workspace(uuid, text, public.workspace_role),
  public.add_class_member(uuid, text, public.class_role), public.fork_workspace(uuid),
  public.class_leaderboard(uuid)
  to authenticated;

-- ---------------------------------------------------------------------
-- Realtime
-- ---------------------------------------------------------------------
alter publication supabase_realtime add table public.messages;
alter publication supabase_realtime add table public.workspace_files;
alter publication supabase_realtime add table public.announcements;
alter publication supabase_realtime add table public.submissions;

-- Canali privati "ws:<uuid>" (editing collaborativo Yjs + presenza):
-- accessibili solo ai membri del workspace.
create or replace function public.can_join_ws_topic(t text)
returns boolean language plpgsql stable security definer set search_path = '' as $$
declare wid uuid;
begin
  if t is null or left(t, 3) <> 'ws:' then return false; end if;
  begin
    wid := substr(t, 4)::uuid;
  exception when others then
    return false;
  end;
  return public.workspace_role_of(wid) is not null;
end $$;

create policy "ws realtime lettura" on realtime.messages
  for select to authenticated using (public.can_join_ws_topic(realtime.topic()));
create policy "ws realtime scrittura" on realtime.messages
  for insert to authenticated with check (public.can_join_ws_topic(realtime.topic()));
