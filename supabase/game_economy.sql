-- 《第十三位玩家》Phase 2 economy — run in Supabase SQL editor (project xinghai).
-- Client calls rpc game_apply_transaction; balances are never trusted from frontend.
create table if not exists public.game_resources(
 user_id uuid primary key references auth.users(id) on delete cascade,
 crystals int not null default 320 check(crystals>=0),
 coins int not null default 5200 check(coins>=0),
 stamina int not null default 240 check(stamina between 0 and 240),
 stamina_max int not null default 240,
 stamina_updated_at timestamptz not null default now(),
 stamina_remainder_ms int not null default 0,
 daily_refill_count int not null default 0,
 daily_refill_date date not null default current_date,
 updated_at timestamptz not null default now());
create table if not exists public.game_transactions(
 transaction_id uuid primary key default gen_random_uuid(),
 user_id uuid not null references auth.users(id) on delete cascade,
 resource_type text not null check(resource_type in('crystals','coins','stamina')),
 amount int not null, balance_before int not null, balance_after int not null,
 source text not null, idempotency_key text not null,
 created_at timestamptz not null default now(),
 unique(user_id,idempotency_key));
alter table public.game_resources enable row level security;
alter table public.game_transactions enable row level security;
drop policy if exists "own resources read" on public.game_resources;
create policy "own resources read" on public.game_resources for select using(auth.uid()=user_id);
drop policy if exists "own tx read" on public.game_transactions;
create policy "own tx read" on public.game_transactions for select using(auth.uid()=user_id);
-- No insert/update policies: writes only via security-definer RPC below.
create or replace function public.game_apply_transaction(
 p_resource text,p_amount int,p_source text,p_idempotency_key text)
returns jsonb language plpgsql security definer set search_path=public as $$
declare r public.game_resources; before int; after int; gain int; elapsed_ms bigint;
begin
 if auth.uid() is null then raise exception 'not authenticated'; end if;
 if p_resource not in('crystals','coins','stamina') then raise exception 'bad resource'; end if;
 insert into public.game_resources(user_id) values(auth.uid()) on conflict(user_id) do nothing;
 select * into r from public.game_resources where user_id=auth.uid() for update;
 if exists(select 1 from public.game_transactions where user_id=auth.uid() and idempotency_key=p_idempotency_key)
   then return jsonb_build_object('ok',true,'duplicate',true); end if;
 -- server-time stamina regen: 1 per 5 min, cap 240
 if r.daily_refill_date<>current_date then r.daily_refill_count:=0;r.daily_refill_date:=current_date;end if;
 elapsed_ms:=greatest(0,(extract(epoch from(now()-r.stamina_updated_at))*1000)::bigint)+r.stamina_remainder_ms;
 gain:=least(r.stamina_max-r.stamina,(elapsed_ms/300000)::int);
 if gain>0 then r.stamina:=r.stamina+gain;
   r.stamina_remainder_ms:=case when r.stamina>=r.stamina_max then 0 else (elapsed_ms%300000)::int end;
   r.stamina_updated_at:=now(); end if;
 before:=case p_resource when 'crystals' then r.crystals when 'coins' then r.coins else r.stamina end;
 after:=before+p_amount;
 if after<0 then raise exception 'insufficient'; end if;
 if p_resource='stamina' then after:=least(r.stamina_max,after); end if;
 update public.game_resources set
   crystals=case when p_resource='crystals' then after else r.crystals end,
   coins=case when p_resource='coins' then after else r.coins end,
   stamina=case when p_resource='stamina' then after else r.stamina end,
   stamina_updated_at=r.stamina_updated_at,stamina_remainder_ms=r.stamina_remainder_ms,
   daily_refill_count=r.daily_refill_count,daily_refill_date=r.daily_refill_date,updated_at=now()
  where user_id=auth.uid();
 insert into public.game_transactions(user_id,resource_type,amount,balance_before,balance_after,source,idempotency_key)
  values(auth.uid(),p_resource,after-before,before,after,p_source,p_idempotency_key);
 return jsonb_build_object('ok',true,'balance',after);
end $$;
revoke all on function public.game_apply_transaction(text,int,text,text) from public;
grant execute on function public.game_apply_transaction(text,int,text,text) to authenticated;
