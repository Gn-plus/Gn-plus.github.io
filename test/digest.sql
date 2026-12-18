-- Everything the platform has in a database, one line each: the same here and on the real project?
select string_agg(line, e'\n' order by line collate "C") as lines from (
  select 'function ' || p.oid::regprocedure || ' ' || md5(p.prosrc) || case when p.prosecdef then ' definer ' else ' invoker ' end || p.provolatile::text || ' ' || coalesce(array_to_string(p.proconfig, ','), '-') || ' runs: ' ||
    coalesce((select string_agg(r, ',' order by r collate "C") from unnest(array['anon', 'authenticated', 'service_role']) r where has_function_privilege(r, p.oid, 'execute')), 'nobody') as line
  from pg_proc p where p.pronamespace in ('app'::regnamespace, 'public'::regnamespace)
  union all
  select 'column ' || a.attrelid::regclass || '.' || a.attname || ' ' || format_type(a.atttypid, a.atttypmod) || case when a.attnotnull then ' not null' else '' end || coalesce(' ' || pg_get_expr(d.adbin, d.adrelid), '')
  from pg_attribute a join pg_class c on c.oid = a.attrelid left join pg_attrdef d on d.adrelid = a.attrelid and d.adnum = a.attnum
  where c.relnamespace = 'public'::regnamespace and c.relkind = 'r' and a.attnum > 0 and not a.attisdropped
  union all
  select 'table ' || c.oid::regclass || case when c.relrowsecurity then ' guarded' else ' OPEN' end || ' ' || coalesce((select string_agg(r || ':' || v, ',' order by r collate "C", v collate "C")
    from unnest(array['anon', 'authenticated', 'service_role']) r, unnest(array['select', 'insert', 'update', 'delete']) v where has_table_privilege(r, c.oid, v)), '-')
  from pg_class c where c.relnamespace = 'public'::regnamespace and c.relkind in ('r', 'v', 'm')
  union all
  select 'rule ' || conrelid::regclass || ' ' || pg_get_constraintdef(oid) from pg_constraint where connamespace = 'public'::regnamespace and contype <> 'n'
  union all
  select 'index ' || indexdef from pg_indexes where schemaname = 'public'
  union all
  select 'trigger ' || pg_get_triggerdef(t.oid) from pg_trigger t join pg_class c on c.oid = t.tgrelid where c.relnamespace = 'public'::regnamespace and not t.tgisinternal
  union all
  select 'policy ' || schemaname || '.' || tablename || ' ' || policyname || ' ' || cmd || ' ' || array_to_string(roles, ',') || ' ' || permissive || ' ' || coalesce(qual, '-') || ' / ' || coalesce(with_check, '-') from pg_policies where schemaname in ('public', 'storage')
  union all
  select 'bucket ' || id || case when public then ' PUBLIC ' else ' private ' end || coalesce(file_size_limit::text, '-') from storage.buckets
  union all
  select 'made later in public, by the owner of all this, ' || case d.defaclobjtype when 'r' then 'tables' when 'f' then 'functions' else 'sequences' end || ': ' || coalesce((select string_agg(distinct g, ',' order by g) from (select pg_get_userbyid(a.grantee) g from aclexplode(d.defaclacl) a where a.grantee <> 0) y where g in ('anon', 'authenticated')), 'nobody')
  from pg_default_acl d where d.defaclnamespace = 'public'::regnamespace and d.defaclrole = (select nspowner from pg_namespace where nspname = 'app') and d.defaclobjtype in ('r', 'f', 'S')
  union all
  select 'schema app: ' || coalesce((select string_agg(r, ',' order by r collate "C") from unnest(array['anon', 'authenticated', 'service_role']) r where has_schema_privilege(r, 'app', 'usage')), 'nobody')
) x;
