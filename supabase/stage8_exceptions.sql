-- 8단계: 예외 상태 — 품절·재입고 알림, 결제 실패(출고 보류·다시 결제), 배송 지연
-- 여러 번 실행해도 안전하게 작성. 자동 결제는 없음(모의 결제만, 손님이 직접 다시 결제).

-- ───────── 1. 품절 → 재입고 알림
create table if not exists public.store_restock_alerts (
  user_id     uuid not null references auth.users(id) on delete cascade,
  product_id  text not null references public.store_products(id) on delete cascade,
  created_at  timestamptz not null default now(),
  notified_at timestamptz,
  primary key (user_id, product_id)
);
alter table public.store_restock_alerts enable row level security;
drop policy if exists "store_restock_read" on public.store_restock_alerts;
create policy "store_restock_read" on public.store_restock_alerts for select to authenticated using (user_id = auth.uid() or public.store_is_admin());

-- p_on = true 신청 / false 취소. 돌려주는 값: 신청 상태
create or replace function public.store_restock_request(p_product text, p_on boolean) returns boolean
language plpgsql security definer set search_path = public as $$
begin
  if auth.uid() is null then raise exception '로그인이 필요해요' using errcode = '28000'; end if;
  if not exists (select 1 from store_products where id = p_product) then raise exception '상품을 찾을 수 없어요' using errcode = '22023'; end if;
  if coalesce(p_on, true) then
    insert into store_restock_alerts (user_id, product_id) values (auth.uid(), p_product)
      on conflict (user_id, product_id) do update set created_at = now(), notified_at = null;
    return true;
  end if;
  delete from store_restock_alerts where user_id = auth.uid() and product_id = p_product;
  return false;
end $$;
revoke all on function public.store_restock_request(text,boolean) from public, anon;
grant execute on function public.store_restock_request(text,boolean) to authenticated;

-- 재고가 0 → 1 이상이 되면 신청한 사람에게 알림
create or replace function public.store_restock_notify() returns trigger
language plpgsql security definer set search_path = public as $$
declare r record;
begin
  if coalesce(old.stock, 0) <= 0 and coalesce(new.stock, 0) > 0 and new.active then
    for r in select user_id from store_restock_alerts where product_id = new.id and notified_at is null loop
      perform store_notify(r.user_id, 'restock', new.id || ':' || extract(epoch from now())::bigint, new.name || ' 다시 들어왔어요',
        '재입고 알림을 신청하신 상품이 입고됐어요. 수량이 많지 않을 수 있어요.', '/products/' || new.id);
    end loop;
    update store_restock_alerts set notified_at = now() where product_id = new.id and notified_at is null;
  end if;
  return new;
end $$;
drop trigger if exists store_products_restock on public.store_products;
create trigger store_products_restock after update of stock, active on public.store_products
  for each row execute function public.store_restock_notify();

-- ───────── 2. 결제 실패: 결제일(출고 2일 전)이 되면 모의 결제를 해 보고, 실패면 그 회차 출고 보류
alter table public.store_subscriptions add column if not exists pay_failed_for date;  -- 결제 실패로 보류된 출고일
alter table public.store_subscriptions add column if not exists paid_for date;        -- 결제가 끝난 출고일(모의)

-- 기존 회차 넘기기를 store_roll_base로 두고, 새 store_roll = 넘기기 + 결제 확인
do $$ begin
  if not exists (select 1 from pg_proc where proname = 'store_roll_base' and pronamespace = 'public'::regnamespace) then
    alter function public.store_roll(uuid) rename to store_roll_base;
  end if;
end $$;
revoke all on function public.store_roll_base(uuid) from public, anon, authenticated;

create or replace function public.store_roll(p_id uuid) returns void
language plpgsql security definer set search_path = public as $$
declare s record; v_today date := (now() at time zone 'Asia/Seoul')::date;
begin
  perform store_roll_base(p_id);
  select * into s from store_subscriptions where id = p_id for update;
  if not found or s.status <> 'active' then return; end if;
  -- 지난 회차의 보류/결제 표시는 정리
  if s.pay_failed_for is not null and s.pay_failed_for < s.next_ship then
    update store_subscriptions set pay_failed_for = null where id = s.id; s.pay_failed_for := null;
  end if;
  if v_today < s.next_ship - 2 then return; end if;                                   -- 아직 결제일 전
  if s.paid_for = s.next_ship or s.pay_failed_for = s.next_ship then return; end if;    -- 이미 처리함
  if s.cancel_at is not null and s.next_ship > s.cancel_at then return; end if;
  if s.pay_test_fail then
    update store_subscriptions set pay_failed_for = s.next_ship, updated_at = now() where id = s.id;
    insert into store_subscription_events (subscription_id, user_id, kind, detail)
      values (s.id, s.user_id, 'pay_failed', jsonb_build_object('ship', s.next_ship));
    perform store_notify(s.user_id, 'pay_failed', s.id || ':' || s.next_ship, s.product_name || ' 결제가 안 됐어요',
      to_char(s.next_ship, 'MM"월" DD"일"') || ' 회차 출고를 멈췄어요. 결제수단을 바꿔 다시 결제하면 그대로 보내 드려요.', '/subscriptions/' || s.id);
  else
    update store_subscriptions set paid_for = s.next_ship, updated_at = now() where id = s.id;
  end if;
end $$;
revoke all on function public.store_roll(uuid) from public, anon, authenticated;

-- 손님이 결제수단을 고르고 다시 결제(모의) → 보류 풀림
create or replace function public.store_retry_payment(p_id uuid, p_method text) returns public.store_subscriptions
language plpgsql security definer set search_path = public as $$
declare s record; out_row store_subscriptions; v_today date := (now() at time zone 'Asia/Seoul')::date;
begin
  if p_method not in ('card','kakaopay','tosspay') then raise exception '결제수단을 선택해 주세요' using errcode = '22023'; end if;
  perform store_roll(p_id);
  select * into s from store_subscriptions where id = p_id and user_id = auth.uid() for update;
  if not found then raise exception '구독을 찾을 수 없어요' using errcode = '22023'; end if;
  if s.pay_failed_for is null then raise exception '다시 결제할 회차가 없어요' using errcode = '22023'; end if;
  if s.pay_failed_for < v_today then raise exception '이번 회차는 출고일이 지나 다음 회차부터 결제돼요' using errcode = '22023'; end if;
  update store_subscriptions set pay_method = p_method, pay_test_fail = false, paid_for = s.pay_failed_for, pay_failed_for = null, updated_at = now()
    where id = s.id;
  insert into store_subscription_events (subscription_id, user_id, kind, detail)
    values (s.id, s.user_id, 'pay_retry', jsonb_build_object('ship', s.pay_failed_for, 'method', p_method));
  perform store_notify(s.user_id, 'pay_ok', s.id || ':' || s.pay_failed_for, s.product_name || ' 결제 완료 (모의)',
    to_char(s.pay_failed_for, 'MM"월" DD"일"') || ' 회차를 그대로 보내 드려요.', '/subscriptions/' || s.id);
  select * into out_row from store_subscriptions where id = s.id;
  return out_row;
end $$;
revoke all on function public.store_retry_payment(uuid,text) from public, anon;
grant execute on function public.store_retry_payment(uuid,text) to authenticated;

-- ───────── 3. 배송 지연: 운영자가 사유를 적어 표시 → 손님 알림
create table if not exists public.store_ship_delays (
  kind       text not null check (kind in ('sub','order')),
  ref_id     uuid not null,
  ship_date  date not null,
  user_id    uuid not null references auth.users(id) on delete cascade,
  reason     text not null,
  created_at timestamptz not null default now(),
  primary key (kind, ref_id, ship_date)
);
alter table public.store_ship_delays enable row level security;
drop policy if exists "store_ship_delays_read" on public.store_ship_delays;
create policy "store_ship_delays_read" on public.store_ship_delays for select to authenticated using (user_id = auth.uid() or public.store_is_admin());

-- p_reason 빈 값이면 지연 표시를 지운다
create or replace function public.store_admin_mark_delayed(p_kind text, p_ref uuid, p_date date, p_reason text) returns void
language plpgsql security definer set search_path = public as $$
declare v_user uuid; v_name text; v_reason text := left(btrim(coalesce(p_reason, '')), 200);
begin
  perform store_admin_guard();
  if p_kind = 'sub' then select user_id, product_name into v_user, v_name from store_subscriptions where id = p_ref;
  elsif p_kind = 'order' then select user_id, '주문 ' || code into v_user, v_name from store_orders where id = p_ref and status = 'paid';
  end if;
  if v_user is null then raise exception '출고 대상을 찾을 수 없어요' using errcode = '22023'; end if;
  if v_reason = '' then delete from store_ship_delays where kind = p_kind and ref_id = p_ref and ship_date = p_date; return; end if;
  insert into store_ship_delays (kind, ref_id, ship_date, user_id, reason) values (p_kind, p_ref, p_date, v_user, v_reason)
    on conflict (kind, ref_id, ship_date) do update set reason = excluded.reason, created_at = now();
  perform store_notify(v_user, 'delay', p_kind || ':' || p_ref || ':' || p_date || ':' || md5(v_reason), v_name || ' 출고가 늦어져요',
    v_reason, case when p_kind = 'sub' then '/deliveries' else '/orders' end);
end $$;
revoke all on function public.store_admin_mark_delayed(text,uuid,date,text) from public, anon;
grant execute on function public.store_admin_mark_delayed(text,uuid,date,text) to authenticated;

-- ───────── 출고 목록: 결제 보류·지연 사유 열 추가 (반환형이 바뀌어서 다시 만듦)
drop function if exists public.store_admin_ship_list(date);
create function public.store_admin_ship_list(p_date date)
returns table (kind text, ref_id uuid, code text, product text, qty int, recipient text, phone text, address text, memo text,
               shipped_at timestamptz, hold text, delay_reason text)
language plpgsql security definer set search_path = public as $$
declare s record; d date; n int; a jsonb;
begin
  perform store_admin_guard();
  for s in select id from store_subscriptions where status <> 'canceled' loop perform store_roll(s.id); end loop;
  for s in select * from store_subscriptions where status = 'active' loop
    d := s.next_ship; n := 0;
    while d < p_date and n < 120 loop d := store_next_ship(d, s.cycle, coalesce(s.anchor_day, extract(day from s.first_ship)::int)); n := n + 1; end loop;
    continue when d <> p_date or (s.cancel_at is not null and p_date > s.cancel_at);
    a := case when s.next_address is not null and s.next_address_for = p_date then s.next_address else s.address end;
    kind := 'sub'; ref_id := s.id; code := s.code; product := s.product_name;
    qty := case when s.pending_from is not null and p_date >= s.pending_from then coalesce(s.pending_qty, s.qty) else s.qty end;
    recipient := a->>'recipient'; phone := a->>'phone';
    address := '(' || coalesce(a->>'zip','') || ') ' || coalesce(a->>'addr1','') || ' ' || coalesce(a->>'addr2',''); memo := a->>'memo';
    shipped_at := (select x.shipped_at from store_shipments x where x.kind = 'sub' and x.ref_id = s.id and x.ship_date = p_date);
    hold := case when s.pay_failed_for = p_date then '결제 실패' end;
    delay_reason := (select y.reason from store_ship_delays y where y.kind = 'sub' and y.ref_id = s.id and y.ship_date = p_date);
    return next;
  end loop;
  for s in select * from store_orders where status = 'paid' and ship_date = p_date loop
    kind := 'order'; ref_id := s.id; code := s.code;
    product := (select string_agg((i->>'name') || ' ×' || (i->>'qty'), ', ') from jsonb_array_elements(s.items) i); qty := null;
    recipient := s.address->>'recipient'; phone := s.address->>'phone';
    address := '(' || coalesce(s.address->>'zip','') || ') ' || coalesce(s.address->>'addr1','') || ' ' || coalesce(s.address->>'addr2',''); memo := s.address->>'memo';
    shipped_at := (select x.shipped_at from store_shipments x where x.kind = 'order' and x.ref_id = s.id and x.ship_date = p_date);
    hold := null;
    delay_reason := (select y.reason from store_ship_delays y where y.kind = 'order' and y.ref_id = s.id and y.ship_date = p_date);
    return next;
  end loop;
end $$;
revoke all on function public.store_admin_ship_list(date) from public, anon;
grant execute on function public.store_admin_ship_list(date) to authenticated;

-- 결제 보류된 회차는 출고 완료 표시를 막는다
create or replace function public.store_admin_mark_shipped(p_kind text, p_ref uuid, p_date date) returns void
language plpgsql security definer set search_path = public as $$
declare v_user uuid; v_name text; v_hold date; v_today date := (now() at time zone 'Asia/Seoul')::date;
begin
  perform store_admin_guard();
  if p_date > v_today then raise exception '출고일 당일부터 완료 표시할 수 있어요' using errcode = '22023'; end if;
  if p_kind = 'sub' then select user_id, product_name, pay_failed_for into v_user, v_name, v_hold from store_subscriptions where id = p_ref;
  elsif p_kind = 'order' then select user_id, '주문 ' || code into v_user, v_name from store_orders where id = p_ref and status = 'paid';
  end if;
  if v_user is null then raise exception '출고 대상을 찾을 수 없어요' using errcode = '22023'; end if;
  if v_hold = p_date then raise exception '결제가 안 된 회차라 출고할 수 없어요' using errcode = '22023'; end if;
  insert into store_shipments (kind, ref_id, ship_date, user_id) values (p_kind, p_ref, p_date, v_user) on conflict do nothing;
  delete from store_ship_delays where kind = p_kind and ref_id = p_ref and ship_date = p_date;
  perform store_notify(v_user, 'shipped', p_kind || ':' || p_ref || ':' || p_date, v_name || ' 출고 완료',
    '산지에서 출발했어요. 보통 1~2일 안에 도착해요.', case when p_kind = 'sub' then '/deliveries' else '/orders' end);
end $$;
revoke all on function public.store_admin_mark_shipped(text,uuid,date) from public, anon;
grant execute on function public.store_admin_mark_shipped(text,uuid,date) to authenticated;

-- ───────── 4. 홈 '구독자 후기': 운영자가 실제 후기 중 골라 홈에 건다
alter table public.store_reviews add column if not exists featured boolean not null default false;

create or replace function public.store_admin_feature_review(p_id uuid, p_on boolean) returns void
language plpgsql security definer set search_path = public as $$
declare r store_reviews;
begin
  perform store_admin_guard();
  select * into r from store_reviews where id = p_id;
  if not found then raise exception '후기를 찾을 수 없어요' using errcode = '22023'; end if;
  if coalesce(p_on, true) then
    if r.hidden then raise exception '숨긴 후기는 홈에 걸 수 없어요' using errcode = '22023'; end if;
    if (select count(*) from store_reviews where featured and id <> p_id) >= 6 then raise exception '홈에는 6개까지 걸 수 있어요. 하나를 내린 뒤 걸어 주세요' using errcode = '22023'; end if;
  end if;
  update store_reviews set featured = coalesce(p_on, true) where id = p_id;
end $$;
revoke all on function public.store_admin_feature_review(uuid,boolean) from public, anon;
grant execute on function public.store_admin_feature_review(uuid,boolean) to authenticated;

-- 숨기면 홈에서도 내린다
create or replace function public.store_admin_hide_review(p_id uuid, p_hidden boolean) returns void
language plpgsql security definer set search_path = public as $$
begin
  perform store_admin_guard();
  update store_reviews set hidden = coalesce(p_hidden, true), featured = case when coalesce(p_hidden, true) then false else featured end where id = p_id;
end $$;
revoke all on function public.store_admin_hide_review(uuid,boolean) from public, anon;
grant execute on function public.store_admin_hide_review(uuid,boolean) to authenticated;
