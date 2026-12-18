-- Supabase gives everybody every right on whatever is made in "public". Nothing that is there now was left open, and this keeps it so for what comes later.
-- Already part of schema.sql: this file is only for a database that was made before it.

-- what is made later starts closed as well: whoever needs a right to it gets it by name
alter default privileges in schema public revoke all on tables from anon, authenticated;
alter default privileges in schema public revoke all on sequences from anon, authenticated;
alter default privileges in schema public revoke all on functions from anon, authenticated;
alter default privileges revoke execute on functions from public;
