-- (numbered 013: 012 is the read-only PDF change)
-- Every student gets a number of four digits, the owner's wish of 31 Dec 2026: the office tells students apart by it.
-- Only adds: a column, two helpers, a trigger, and one small function for the student's own code. No row loses anything.

alter table public.people add column if not exists code text unique check (code ~ '^[0-9]{4}$');

-- a free number from 1000 to 9999
create or replace function app.new_code() returns text
language plpgsql volatile set search_path = '' as $$
declare c text;
begin
  if (select count(*) from public.people where code is not null) >= 8900 then raise exception 'no codes left' using errcode = 'P0001'; end if;
  loop
    c := (1000 + floor(random() * 9000))::int::text;
    exit when not exists (select 1 from public.people where code = c);
  end loop;
  return c;
end $$;

-- a student gets one when added, and keeps it for good
create or replace function app.give_code() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if tg_op = 'UPDATE' and old.code is not null then new.code := old.code; end if;
  if new.kind = 'student' and new.code is null then new.code := app.new_code(); end if;
  return new;
end $$;
drop trigger if exists give_code on public.people;
create trigger give_code before insert or update on public.people for each row execute function app.give_code();

-- the students who are there already, oldest first
do $$ declare r record; begin
  for r in select id from public.people where kind = 'student' and code is null order by created_at, id loop
    update public.people set code = app.new_code() where id = r.id;
  end loop;
end $$;

-- a student reads their own code (the office has it in admin_all)
create or replace function public.my_code() returns text
language sql stable security definer set search_path = '' as $$
  select p.code from public.people p where p.user_id = (select auth.uid())
$$;

revoke execute on function app.new_code(), app.give_code() from public, anon, authenticated;
revoke execute on function public.my_code() from public, anon;
grant execute on function public.my_code() to authenticated;
