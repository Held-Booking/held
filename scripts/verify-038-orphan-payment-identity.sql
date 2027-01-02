-- Read-only checks for supabase/migrations/038_orphan_payment_identity.sql.
-- This script does not change data.

select
  count(*) as orphan_rows,
  count(*) filter (where reconciliation_status = 'open') as open_orphans
from public.orphan_payments;

select
  has_table_privilege('anon', 'public.orphan_payments', 'select') as anon_select,
  has_table_privilege('authenticated', 'public.orphan_payments', 'select') as authenticated_select,
  has_function_privilege('anon', 'public.record_orphan_payment(text, text, integer, uuid, jsonb)', 'execute') as anon_record,
  has_function_privilege('authenticated', 'public.record_orphan_payment(text, text, integer, uuid, jsonb)', 'execute') as authenticated_record,
  has_function_privilege('service_role', 'public.record_orphan_payment(text, text, integer, uuid, jsonb)', 'execute') as service_record;
