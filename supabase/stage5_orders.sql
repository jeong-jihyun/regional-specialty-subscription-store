-- 산지한입 5단계: 장바구니 · 1회 구매(모의 즉시 결제) · 주문 내역 · 구독 배송지 변경
-- stage3·stage4 다음에 실행. 결제 정보(카드번호)는 저장하지 않는다(결제수단 이름만).

-- 장바구니 (로그인 사용자. 로그인 전에는 기기에 보관했다가 로그인하면 합침)
create table if not exists public.store_cart_items (
  user_id    uuid not null references auth.users(id) on delete cascade,
  product_id text not null references public.store_products(id) on delete cascade,
  qty        int  not null check (qty between 1 and 10),
  updated_at timestamptz not null default now(),
  primary key (user_id, product_id)
);
alter table public.store_cart_items enable row level security;
drop policy if exists "store_cart_own" on public.store_cart_items;
create policy "store_cart_own" on public.store_cart_items for all to authenticated
  using (user_id = auth.uid()) with check (user_id = auth.uid());

-- 1회 구매 주문
create table if not exists public.store_orders (
  id           uuid primary key default gen_random_uuid(),
  code         text not null unique,
  user_id      uuid not null references auth.users(id) on delete cascade,
  items        jsonb not null,                 -- [{product_id, name, weight, price, qty}]
  items_total  int  not null,
  shipping_fee int  not null,
  amount       int  not null,
  ship_date    date not null,                  -- 출고 예정일
  address      jsonb not null,
  pay_method   text not null check (pay_method in ('card','kakaopay','tosspay')),
  status       text not null default 'paid' check (status in ('paid','canceled')),
  paid_at      timestamptz not null default now(),
  canceled_at  timestamptz,
  created_at   timestamptz not null default now()
);
create index if not exists store_orders_user_idx on public.store_orders(user_id, created_at desc);
alter table public.store_orders enable row level security;
drop policy if exists "store_orders_select_own" on public.store_orders;
create policy "store_orders_select_own" on public.store_orders for select to authenticated using (user_id = auth.uid());

-- 1회 출고일: 오늘(한국)+2일 이후 첫 화~토
create or replace function public.store_one_time_ship(p_today date) returns date
language sql immutable as $$
  select min(d)::date from generate_series(p_today + 2, p_today + 9, interval '1 day') d
  where extract(isodow from d) not in (1, 7)
$$;

-- 주문하기: 가격·배송비·출고일은 서버가 계산. p_items = [{"product_id":"..","qty":1}, ...]
create or replace function public.store_place_order(p_items jsonb, p_address uuid, p_pay_method text, p_agree boolean)
returns table (code text, amount int, ship_date date)
language plpgsql security definer set search_path = public as $$
declare
  v_uid uuid := auth.uid(); v_today date := (now() at time zone 'Asia/Seoul')::date;
  it jsonb; p record; a record; v_items jsonb := '[]'; v_total int := 0; v_ship int := 0; v_qty int; v_code text; v_date date;
begin
  if v_uid is null then raise exception '로그인이 필요해요' using errcode = '28000'; end if;
  if not coalesce(p_agree, false) then raise exception '주문 내용 확인과 결제에 동의해 주세요' using errcode = '22023'; end if;
  if p_pay_method not in ('card','kakaopay','tosspay') then raise exception '결제수단을 선택해 주세요' using errcode = '22023'; end if;
  if jsonb_typeof(p_items) <> 'array' or jsonb_array_length(p_items) = 0 or jsonb_array_length(p_items) > 20 then
    raise exception '주문할 상품이 없어요' using errcode = '22023'; end if;
  select * into a from store_addresses where id = p_address and user_id = v_uid;
  if not found then raise exception '배송지를 다시 선택해 주세요' using errcode = '22023'; end if;

  for it in select * from jsonb_array_elements(p_items) loop
    v_qty := (it->>'qty')::int;
    if v_qty is null or v_qty < 1 or v_qty > 10 then raise exception '수량은 1~10개만 가능해요' using errcode = '22023'; end if;
    select * into p from store_products where id = it->>'product_id' and active;
    if not found then raise exception '판매가 끝난 상품이 있어요' using errcode = '22023'; end if;
    if coalesce(p.stock, 999) < v_qty then raise exception '%의 재고가 부족해요', p.name using errcode = '22023'; end if;
    if v_items @> jsonb_build_array(jsonb_build_object('product_id', p.id)) then raise exception '같은 상품이 두 번 들어 있어요' using errcode = '22023'; end if;
    v_items := v_items || jsonb_build_array(jsonb_build_object('product_id', p.id, 'name', p.name, 'weight', p.weight, 'price', p.price, 'qty', v_qty));
    v_total := v_total + p.price * v_qty;
    v_ship := greatest(v_ship, case when p.shipping_fee > 0 then p.shipping_fee else 3000 end);  -- 한 상자로 묶어 보내므로 가장 큰 배송비 1번
  end loop;

  v_date := store_one_time_ship(v_today);
  loop
    v_code := 'OD' || to_char(v_today, 'YYMMDD') || '-' || upper(substr(md5(gen_random_uuid()::text), 1, 4));
    exit when not exists (select 1 from store_orders o where o.code = v_code);
  end loop;
  insert into store_orders (code, user_id, items, items_total, shipping_fee, amount, ship_date, address, pay_method)
  values (v_code, v_uid, v_items, v_total, v_ship, v_total + v_ship, v_date,
    jsonb_build_object('label', a.label, 'recipient', a.recipient, 'phone', a.phone, 'zip', a.zip, 'addr1', a.addr1, 'addr2', a.addr2, 'memo', a.memo),
    p_pay_method);
  delete from store_cart_items c where c.user_id = v_uid
    and c.product_id in (select x->>'product_id' from jsonb_array_elements(p_items) x);
  return query select v_code, v_total + v_ship, v_date;
end $$;
revoke all on function public.store_place_order(jsonb,uuid,text,boolean) from public, anon;
grant execute on function public.store_place_order(jsonb,uuid,text,boolean) to authenticated;

-- 주문 취소: 출고 전날까지 (모의 환불)
create or replace function public.store_cancel_order(p_id uuid) returns public.store_orders
language plpgsql security definer set search_path = public as $$
declare o store_orders; v_today date := (now() at time zone 'Asia/Seoul')::date;
begin
  select * into o from store_orders where id = p_id and user_id = auth.uid() for update;
  if not found then raise exception '주문을 찾을 수 없어요' using errcode = '22023'; end if;
  if o.status = 'canceled' then raise exception '이미 취소된 주문이에요' using errcode = '22023'; end if;
  if o.ship_date <= v_today then raise exception '이미 출고 준비가 끝나 취소할 수 없어요' using errcode = '22023'; end if;
  update store_orders set status = 'canceled', canceled_at = now() where id = p_id returning * into o;
  return o;
end $$;
revoke all on function public.store_cancel_order(uuid) from public, anon;
grant execute on function public.store_cancel_order(uuid) to authenticated;

-- 구독 배송지 변경: 이번 회차만 / 앞으로 계속 (출고 3일 전까지)
alter table public.store_subscriptions
  add column if not exists next_address     jsonb,
  add column if not exists next_address_for date;

create or replace function public.store_change_sub_address(p_id uuid, p_address uuid, p_scope text)
returns public.store_subscriptions
language plpgsql security definer set search_path = public as $$
declare s record; a record; v_today date := (now() at time zone 'Asia/Seoul')::date; snap jsonb; out_row store_subscriptions;
begin
  if auth.uid() is null then raise exception '로그인이 필요해요' using errcode = '28000'; end if;
  perform store_roll(p_id);
  select * into s from store_subscriptions where id = p_id and user_id = auth.uid() for update;
  if not found then raise exception '구독을 찾을 수 없어요' using errcode = '22023'; end if;
  if s.status = 'canceled' then raise exception '해지된 구독이에요' using errcode = '22023'; end if;
  select * into a from store_addresses where id = p_address and user_id = auth.uid();
  if not found then raise exception '배송지를 다시 선택해 주세요' using errcode = '22023'; end if;
  snap := jsonb_build_object('label', a.label, 'recipient', a.recipient, 'phone', a.phone, 'zip', a.zip, 'addr1', a.addr1, 'addr2', a.addr2, 'memo', a.memo);
  if p_scope = 'once' then
    if (s.next_ship - v_today) < 3 then raise exception '이번 회차는 변경 마감(출고 3일 전)이 지났어요' using errcode = '22023'; end if;
    update store_subscriptions set next_address = snap, next_address_for = s.next_ship, updated_at = now() where id = s.id;
  elsif p_scope = 'always' then
    -- 마감이 지났으면 이번 회차는 기존 주소로 나가고 다음 회차부터 바뀐다
    update store_subscriptions set
      next_address = case when (s.next_ship - v_today) < 3 then coalesce(s.next_address, s.address) else null end,
      next_address_for = case when (s.next_ship - v_today) < 3 then s.next_ship else null end,
      address = snap, address_id = a.id, updated_at = now()
    where id = s.id;
  else
    raise exception '적용 범위를 골라 주세요' using errcode = '22023';
  end if;
  insert into store_subscription_events (subscription_id, user_id, kind, detail)
    values (s.id, s.user_id, 'address', jsonb_build_object('scope', p_scope, 'label', a.label, 'ship', s.next_ship));
  select * into out_row from store_subscriptions where id = s.id;
  return out_row;
end $$;
revoke all on function public.store_change_sub_address(uuid,uuid,text) from public, anon;
grant execute on function public.store_change_sub_address(uuid,uuid,text) to authenticated;

-- 회차 넘기기: 4단계 내용 + 지난 회차의 "이번만" 배송지 지우기
create or replace function public.store_roll(p_id uuid) returns void
language plpgsql security definer set search_path = public as $$
declare s record; v_today date := (now() at time zone 'Asia/Seoul')::date; n int := 0;
begin
  select * into s from store_subscriptions where id = p_id for update;
  if not found or s.status = 'canceled' then return; end if;
  if s.status = 'paused' and s.paused_until is not null and s.paused_until <= v_today then
    s.status := 'active'; s.paused_until := null;
    insert into store_subscription_events (subscription_id, user_id, kind, detail) values (s.id, s.user_id, 'resume', '{"auto":true}');
  end if;
  while s.next_ship < v_today and n < 200 loop
    if s.cancel_at is not null and s.next_ship >= s.cancel_at then exit; end if;
    s.next_ship := store_next_ship(s.next_ship, s.cycle, coalesce(s.anchor_day, extract(day from s.first_ship)::int));
    if s.pending_from is not null and s.next_ship >= s.pending_from then
      s.cycle := coalesce(s.pending_cycle, s.cycle); s.qty := coalesce(s.pending_qty, s.qty);
      s.amount := s.unit_price * s.qty + s.shipping_fee;
      s.pending_cycle := null; s.pending_qty := null; s.pending_from := null;
    end if;
    n := n + 1;
  end loop;
  if s.next_address_for is not null and s.next_address_for < s.next_ship then
    s.next_address := null; s.next_address_for := null;
  end if;
  if s.cancel_at is not null and s.cancel_at < v_today then
    s.status := 'canceled'; s.canceled_at := coalesce(s.canceled_at, now());
  end if;
  update store_subscriptions set status = s.status, paused_until = s.paused_until, next_ship = s.next_ship,
    next_charge = s.next_ship - 2, cycle = s.cycle, qty = s.qty, amount = s.amount,
    pending_cycle = s.pending_cycle, pending_qty = s.pending_qty, pending_from = s.pending_from,
    next_address = s.next_address, next_address_for = s.next_address_for,
    canceled_at = s.canceled_at, updated_at = now()
  where id = s.id;
end $$;
revoke all on function public.store_roll(uuid) from public, anon, authenticated;
