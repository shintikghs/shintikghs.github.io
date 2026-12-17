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

-- Phase 3: permanent products / memories / stamina refill (free game, no real money).
-- NOTE: run once in Supabase SQL editor; until then client uses local txns + user_metadata sync.
alter table public.game_transactions add column if not exists product_id text;
alter table public.game_transactions add column if not exists result text not null default 'success';
create table if not exists public.game_products(
 product_id text primary key, category text not null, currency text not null check(currency in('crystals','coins')),
 amount int not null check(amount>=0), permanent boolean not null default true);
insert into public.game_products(product_id,category,currency,amount,permanent) values
 ('drink','coin','coins',300,false),('shard','coin','coins',1200,true),('ticket','coin','coins',800,true),
 ('outfit-shen-casual','coin','coins',1200,true),('nameplate-star','coin','coins',900,true),('archive-slot','coin','coins',1500,true),
 ('lens','crystal','crystals',80,true),('badge','crystal','crystals',150,true),
 ('outfit-shen-suit','crystal','crystals',120,true),('outfit-shen-conductor','crystal','crystals',180,true),
 ('frame-silver','crystal','crystals',100,true),('title-thirteenth','crystal','crystals',160,true),
 ('decor-armillary','crystal','crystals',200,true),
 ('memory-shen-tea','archive','crystals',60,true),('memory-lu-card','archive','crystals',80,true),
 ('memory-jiang-window','archive','crystals',100,true)
on conflict(product_id) do update set category=excluded.category,currency=excluded.currency,amount=excluded.amount,permanent=excluded.permanent;
create table if not exists public.game_owned_products(
 user_id uuid not null references auth.users(id) on delete cascade,
 product_id text not null references public.game_products(product_id),
 acquired_at timestamptz not null default now(),
 primary key(user_id,product_id));
alter table public.game_owned_products enable row level security;
drop policy if exists "own products read" on public.game_owned_products;
create policy "own products read" on public.game_owned_products for select using(auth.uid()=user_id);
-- Atomic purchase: catalog price is server-side, owned check + deduct + grant + txn in one function.
create or replace function public.game_purchase_product(p_product_id text,p_idempotency_key text)
returns jsonb language plpgsql security definer set search_path=public as $$
declare prod public.game_products; r public.game_resources; before int; after int;
begin
 if auth.uid() is null then raise exception 'not authenticated'; end if;
 select * into prod from public.game_products where product_id=p_product_id;
 if not found then raise exception 'unknown product'; end if;
 insert into public.game_resources(user_id) values(auth.uid()) on conflict(user_id) do nothing;
 select * into r from public.game_resources where user_id=auth.uid() for update;
 if exists(select 1 from public.game_transactions where user_id=auth.uid() and idempotency_key=p_idempotency_key)
   then return jsonb_build_object('ok',true,'duplicate',true); end if;
 if prod.permanent and exists(select 1 from public.game_owned_products where user_id=auth.uid() and product_id=p_product_id)
   then return jsonb_build_object('ok',true,'already_owned',true); end if;
 before:=case prod.currency when 'crystals' then r.crystals else r.coins end;
 after:=before-prod.amount;
 if after<0 then raise exception 'insufficient'; end if;
 update public.game_resources set
   crystals=case when prod.currency='crystals' then after else r.crystals end,
   coins=case when prod.currency='coins' then after else r.coins end,updated_at=now()
  where user_id=auth.uid();
 if prod.permanent then
   insert into public.game_owned_products(user_id,product_id) values(auth.uid(),p_product_id)
   on conflict do nothing;
 end if;
 insert into public.game_transactions(user_id,resource_type,amount,balance_before,balance_after,source,idempotency_key,product_id,result)
  values(auth.uid(),prod.currency,-prod.amount,before,after,'shop:'||p_product_id,p_idempotency_key,p_product_id,'success');
 return jsonb_build_object('ok',true,'balance',after,'product_id',p_product_id);
end $$;
revoke all on function public.game_purchase_product(text,text) from public;
grant execute on function public.game_purchase_product(text,text) to authenticated;
-- Atomic stamina refill: 30 crystals -> +60 stamina, cap 240, max 3/day (server date).
create or replace function public.game_refill_stamina(p_idempotency_key text)
returns jsonb language plpgsql security definer set search_path=public as $$
declare r public.game_resources; gain int;
begin
 if auth.uid() is null then raise exception 'not authenticated'; end if;
 insert into public.game_resources(user_id) values(auth.uid()) on conflict(user_id) do nothing;
 select * into r from public.game_resources where user_id=auth.uid() for update;
 if exists(select 1 from public.game_transactions where user_id=auth.uid() and idempotency_key=p_idempotency_key||':crystals')
   then return jsonb_build_object('ok',true,'duplicate',true); end if;
 if r.daily_refill_date<>current_date then r.daily_refill_count:=0;r.daily_refill_date:=current_date;end if;
 if r.stamina>=r.stamina_max then raise exception 'stamina full'; end if;
 if r.daily_refill_count>=3 then raise exception 'daily refill limit'; end if;
 if r.crystals<30 then raise exception 'insufficient crystals'; end if;
 gain:=least(60,r.stamina_max-r.stamina);
 update public.game_resources set crystals=r.crystals-30,stamina=r.stamina+gain,
   daily_refill_count=r.daily_refill_count+1,daily_refill_date=current_date,updated_at=now()
  where user_id=auth.uid();
 insert into public.game_transactions(user_id,resource_type,amount,balance_before,balance_after,source,idempotency_key,product_id,result) values
  (auth.uid(),'crystals',-30,r.crystals,r.crystals-30,'stamina-refill',p_idempotency_key||':crystals','stamina-refill','success'),
  (auth.uid(),'stamina',gain,r.stamina,r.stamina+gain,'stamina-refill',p_idempotency_key||':stamina','stamina-refill','success');
 return jsonb_build_object('ok',true,'gain',gain,'stamina',r.stamina+gain,'daily_refill_count',r.daily_refill_count+1);
end $$;
revoke all on function public.game_refill_stamina(text) from public;
grant execute on function public.game_refill_stamina(text) to authenticated;
