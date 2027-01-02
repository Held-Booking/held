-- Read-only checks for supabase/migrations/033_security_locks.sql.
-- Run in the Supabase SQL editor. This script does not change data.
-- A missing row means that control is not applied.

-- 1) Plan-column trigger
select tgname, tgenabled
from pg_trigger
where tgname = 'protect_profile_plan_columns'
  and not tgisinternal;

-- 2) Trigger function locks plan fields for non-service roles
select proname, prosecdef, proconfig
from pg_proc
where proname = 'protect_profile_plan_columns';

-- 3) Authenticated role cannot update plan columns
select grantee, privilege_type, column_name
from information_schema.column_privileges
where table_schema = 'public'
  and table_name = 'profiles'
  and column_name in ('plan_tier', 'plan_status', 'plan_interval', 'plan_expires_at')
  and grantee = 'authenticated'
  and privilege_type = 'UPDATE';
-- Expect zero rows.
-- Also check table-level UPDATE. In PostgreSQL a table-level UPDATE grant
-- still allows every column, even after a column REVOKE. The trigger is the
-- control that must be present either way.
select grantee, privilege_type
from information_schema.role_table_grants
where table_schema = 'public'
  and table_name = 'profiles'
  and grantee = 'authenticated'
  and privilege_type = 'UPDATE';

-- 4) profile_secrets is closed to anon and authenticated
select grantee, privilege_type
from information_schema.role_table_grants
where table_schema = 'public'
  and table_name = 'profile_secrets'
  and grantee in ('anon', 'authenticated');
-- Expect zero rows.

-- 5) Old owner policy is gone
select polname
from pg_policy
where polrelid = 'public.profile_secrets'::regclass
  and polname = 'profile_secrets_own';
-- Expect zero rows.

-- 6) New users are created as free and active
select pg_get_functiondef('public.handle_new_user()'::regprocedure);

-- 7) service_role can still read and write profile_secrets
select grantee, privilege_type
from information_schema.role_table_grants
where table_schema = 'public'
  and table_name = 'profile_secrets'
  and grantee = 'service_role';

-- 8) Plan defaults
select column_name, column_default
from information_schema.columns
where table_schema = 'public'
  and table_name = 'profiles'
  and column_name in ('plan_status', 'plan_expires_at');
