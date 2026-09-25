-- Client visit reviews: ask tracking, safer RLS, Data API grants (Supabase Oct 30+).
-- Run after 029_deposit_moat_trust.sql and 030_free_pro_pricing.sql.

alter table bookings
  add column if not exists review_asked_at timestamptz;

create index if not exists bookings_review_asked_idx
  on bookings (status, completed_at)
  where status = 'completed' and review_asked_at is null;

-- Tighten visit_reviews: vendors can read/moderate their rows; inserts go through service role only.
do $$
begin
  if to_regclass('public.visit_reviews') is null then
    raise notice 'visit_reviews missing; skip grants/policies (run 029 first)';
    return;
  end if;

  drop policy if exists visit_reviews_vendor_all on visit_reviews;

  drop policy if exists visit_reviews_public_read on visit_reviews;
  create policy visit_reviews_public_read on visit_reviews
    for select using (publish = true);

  drop policy if exists visit_reviews_vendor_select on visit_reviews;
  create policy visit_reviews_vendor_select on visit_reviews
    for select using (auth.uid() = vendor_id);

  drop policy if exists visit_reviews_vendor_update on visit_reviews;
  create policy visit_reviews_vendor_update on visit_reviews
    for update using (auth.uid() = vendor_id) with check (auth.uid() = vendor_id);

  drop policy if exists visit_reviews_vendor_delete on visit_reviews;
  create policy visit_reviews_vendor_delete on visit_reviews
    for delete using (auth.uid() = vendor_id);

  -- Authenticated: read/update/delete own rows only. Inserts: service_role (app admin path).
  grant select on public.visit_reviews to anon;
  grant select, update, delete on public.visit_reviews to authenticated;
  grant select, insert, update, delete on public.visit_reviews to service_role;
end $$;

-- Portfolio + clients from 029 need explicit grants under the Oct 30 Data API rule.
do $$
begin
  if to_regclass('public.page_portfolio') is not null then
    grant select on public.page_portfolio to anon;
    grant select, insert, update, delete on public.page_portfolio to authenticated;
    grant select, insert, update, delete on public.page_portfolio to service_role;
  end if;
  if to_regclass('public.clients') is not null then
    grant select, insert, update, delete on public.clients to authenticated;
    grant select, insert, update, delete on public.clients to service_role;
  end if;
end $$;
