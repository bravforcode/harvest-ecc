-- Harvest Trend — per-user push subscription management (2026-08-17)
--
-- Previously push_subs was server-managed only: RLS enabled with NO policies,
-- so clients (anon/authenticated) could not read or manage rows. This makes
-- subscriptions owner-scoped so the /watch page can list the CURRENT user's
-- subscriptions directly via RLS (no service-role on the client):
--
--   • user_id  — the owning auth user (Supabase anonymous sign-in works too:
--     anon users are real auth.users rows with auth.uid() = their id, so
--     per-user policies match them like any other user).
--   • INSERT stays server-only (api/push.js writes via service-role) — no
--     client insert policy is created, so subscriptions can't be forged
--     through the anon API.
--   • SELECT / UPDATE / DELETE are scoped to auth.uid() = user_id.

alter table public.push_subs
  add column if not exists user_id uuid references auth.users(id) on delete set null;

-- the per-user lookups on /watch are filtered by user_id
create index if not exists push_subs_user_id_idx on public.push_subs (user_id);

create policy "push_subs_select_own" on public.push_subs
  for select to anon, authenticated
  using (auth.uid() = user_id);

create policy "push_subs_update_own" on public.push_subs
  for update to anon, authenticated
  using (auth.uid() = user_id)
  with check (auth.uid() = user_id);

create policy "push_subs_delete_own" on public.push_subs
  for delete to anon, authenticated
  using (auth.uid() = user_id);
