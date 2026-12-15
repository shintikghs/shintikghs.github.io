-- 星海紀錄 Supabase 資料表與權限（在 Supabase 後台 SQL Editor 執行一次）
create table if not exists public.profiles(user_id uuid primary key, email text, favorites jsonb default '[]');
create table if not exists public.banners(id uuid primary key default gen_random_uuid(), name text not null, year int, type text, first_open date, rerun_dates jsonb default '[]', created_by uuid);
create table if not exists public.pulls(id uuid primary key default gen_random_uuid(), user_id uuid not null default auth.uid(), pool_name text, card_name text, character text, chain text default 'limited', pull_count int, pull_date date, wanted boolean, created_at timestamptz default now());
create table if not exists public.expenses(id uuid primary key default gen_random_uuid(), user_id uuid not null default auth.uid(), name text, amount int, exp_date date, pool_name text, created_at timestamptz default now());
create table if not exists public.forecast_settings(user_id uuid primary key, diamonds int default 0, tickets int default 0, start_date date, monthly_days int default 0, annual1 boolean default false, annual2 boolean default false, annual3 boolean default false, secret_pact boolean default false, wants jsonb default '{}');
alter table public.profiles enable row level security;
alter table public.banners enable row level security;
alter table public.pulls enable row level security;
alter table public.expenses enable row level security;
alter table public.forecast_settings enable row level security;
-- 私人資料：只能存取自己的（刪帳號時 auth 使用者刪除會連帶需在後台設定 cascade，或手動刪 pulls/expenses）
create policy "own profile" on public.profiles for all using (auth.uid()=user_id) with check (auth.uid()=user_id);
create policy "own pulls" on public.pulls for all using (auth.uid()=user_id) with check (auth.uid()=user_id);
create policy "own expenses" on public.expenses for all using (auth.uid()=user_id) with check (auth.uid()=user_id);
create policy "own forecast" on public.forecast_settings for all using (auth.uid()=user_id) with check (auth.uid()=user_id);
-- 共同圖鑑：登入者可看，只有管理者 Tai 可改（管理者信箱如需更改，改下面這行）
create policy "read banners" on public.banners for select using (auth.role()='authenticated');
create policy "admin write banners" on public.banners for all
  using ((auth.jwt()->>'email')='shintitai@gmail.com')
  with check ((auth.jwt()->>'email')='shintitai@gmail.com');
-- 跨使用者目標卡平均：只回彙總，不露明細
create or replace function public.cross_user_target_average()
returns table(avg_pulls numeric, samples bigint) language sql security definer set search_path=public as $$
  select avg(pull_count), count(*) from public.pulls where wanted=true;
$$;
grant execute on function public.cross_user_target_average() to authenticated;
