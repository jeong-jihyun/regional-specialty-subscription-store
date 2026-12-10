-- 산지한입 4단계: 구독 관리 (stage3_subscriptions.sql 다음에 한 번 실행)
-- 변경·건너뛰기·일시정지·재개·해지는 모두 서버 함수에서 마감 규칙(출고 3일 전)을 다시 확인한다.
-- 결제는 여전히 모의이며 결제 정보는 저장하지 않는다.

alter table public.store_subscriptions
  add column if not exists anchor_day   int,          -- 월 구독 기준일(첫 배송일의 날짜)
  add column if not exists pending_cycle text check (pending_cycle in ('weekly','biweekly','monthly')),
  add column if not exists pending_qty   int  check (pending_qty between 1 and 5),
  add column if not exists pending_from  date,        -- 마감 후 변경: 이 출고일부터 적용
  add column if not exists paused_until  date,        -- 이 날짜가 되면 자동 재개
  add column if not exists cancel_at     date,        -- 마감된 회차 출고 후 해지 예정
  add column if not exists cancel_reason text,
  add column if not exists canceled_at   timestamptz,
  add column if not exists updated_at    timestamptz not null default now();
update public.store_subscriptions set anchor_day = extract(day from first_ship) where anchor_day is null;

create table if not exists public.store_subscription_events (
  id bigint generated always as identity primary key,
  subscription_id uuid not null references public.store_subscriptions(id) on delete cascade,
  user_id uuid not null references auth.users(id) on delete cascade,
  kind text not null,             -- created / change / change_scheduled / skip / pause / resume / cancel / cancel_scheduled
  detail jsonb not null default '{}',
  created_at timestamptz not null default now()
);
create index if not exists store_sub_events_idx on public.store_subscription_events(subscription_id, created_at desc);
alter table public.store_subscription_events enable row level security;
drop policy if exists "store_sub_events_select_own" on public.store_subscription_events;
create policy "store_sub_events_select_own" on public.store_subscription_events
  for select to authenticated using (user_id = auth.uid());

-- 다음 출고일 (월 구독은 기준일, 없는 날이면 그 달 말일)
create or replace function public.store_next_ship(d date, p_cycle text, p_anchor int)
returns date language sql immutable as $$
  select case p_cycle
    when 'weekly' then d + 7
    when 'biweekly' then d + 14
    else (date_trunc('month', d) + interval '1 month')::date
         + (least(p_anchor, extract(day from (date_trunc('month', d) + interval '2 month' - interval '1 day'))::int) - 1)
  end
$$;

-- 지난 회차를 넘기고(변경 예약 적용·자동 재개·해지 예정 처리) 결제일을 맞춘다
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
  if s.cancel_at is not null and s.cancel_at < v_today then
    s.status := 'canceled'; s.canceled_at := coalesce(s.canceled_at, now());
  end if;
  update store_subscriptions set status = s.status, paused_until = s.paused_until, next_ship = s.next_ship,
    next_charge = s.next_ship - 2, cycle = s.cycle, qty = s.qty, amount = s.amount,
    pending_cycle = s.pending_cycle, pending_qty = s.pending_qty, pending_from = s.pending_from,
    canceled_at = s.canceled_at, updated_at = now()
  where id = s.id;
end $$;
revoke all on function public.store_roll(uuid) from public, anon, authenticated;

-- 내 구독 목록 (읽기 전에 회차를 맞춤)
create or replace function public.store_my_subscriptions()
returns setof public.store_subscriptions
language plpgsql security definer set search_path = public as $$
declare r record;
begin
  if auth.uid() is null then raise exception '로그인이 필요해요' using errcode = '28000'; end if;
  for r in select id from store_subscriptions where user_id = auth.uid() loop perform store_roll(r.id); end loop;
  return query select * from store_subscriptions where user_id = auth.uid() order by created_at desc;
end $$;
revoke all on function public.store_my_subscriptions() from public, anon;
grant execute on function public.store_my_subscriptions() to authenticated;

-- 관리: p_action = change | skip | pause | resume | cancel
create or replace function public.store_manage_subscription(
  p_id uuid, p_action text, p_cycle text default null, p_qty int default null,
  p_weeks int default null, p_reason text default null
) returns public.store_subscriptions
language plpgsql security definer set search_path = public as $$
declare
  s record; p record; v_today date := (now() at time zone 'Asia/Seoul')::date;
  v_open boolean; v_after date; v_target date; v_anchor int; out_row store_subscriptions;
begin
  if auth.uid() is null then raise exception '로그인이 필요해요' using errcode = '28000'; end if;
  perform store_roll(p_id);
  select * into s from store_subscriptions where id = p_id and user_id = auth.uid() for update;
  if not found then raise exception '구독을 찾을 수 없어요' using errcode = '22023'; end if;
  if s.status = 'canceled' then raise exception '해지된 구독이에요' using errcode = '22023'; end if;
  v_anchor := coalesce(s.anchor_day, extract(day from s.first_ship)::int);
  v_open := (s.next_ship - v_today) >= 3;   -- 출고 3일 전까지 변경 가능
  v_after := store_next_ship(s.next_ship, s.cycle, v_anchor);

  if p_action = 'change' then
    if s.cancel_at is not null then raise exception '해지 예정인 구독은 바꿀 수 없어요' using errcode = '22023'; end if;
    select * into p from store_products where id = s.product_id;
    if p_cycle is null or not (p_cycle in (select jsonb_array_elements_text(to_jsonb(p.cycles)))) then
      raise exception '이 상품에서 고를 수 없는 주기예요' using errcode = '22023'; end if;
    if p_qty is null or p_qty < 1 or p_qty > 5 then raise exception '수량은 1~5개만 가능해요' using errcode = '22023'; end if;
    if p_cycle = s.cycle and p_qty = s.qty and s.pending_from is null then raise exception '바뀐 내용이 없어요' using errcode = '22023'; end if;
    if v_open or s.status = 'paused' then
      update store_subscriptions set cycle = p_cycle, qty = p_qty, amount = unit_price * p_qty + shipping_fee,
        pending_cycle = null, pending_qty = null, pending_from = null, updated_at = now() where id = s.id;
      insert into store_subscription_events (subscription_id, user_id, kind, detail)
        values (s.id, s.user_id, 'change', jsonb_build_object('cycle', p_cycle, 'qty', p_qty, 'from', s.next_ship));
    else
      update store_subscriptions set pending_cycle = p_cycle, pending_qty = p_qty, pending_from = v_after, updated_at = now() where id = s.id;
      insert into store_subscription_events (subscription_id, user_id, kind, detail)
        values (s.id, s.user_id, 'change_scheduled', jsonb_build_object('cycle', p_cycle, 'qty', p_qty, 'from', v_after));
    end if;

  elsif p_action = 'skip' then
    if s.status <> 'active' or s.cancel_at is not null then raise exception '구독 중일 때만 건너뛸 수 있어요' using errcode = '22023'; end if;
    if not v_open then raise exception '이번 회차는 변경 마감(출고 3일 전)이 지났어요' using errcode = '22023'; end if;
    update store_subscriptions set next_ship = v_after, next_charge = v_after - 2, updated_at = now(),
      cycle = case when pending_from is not null and v_after >= pending_from then coalesce(pending_cycle, cycle) else cycle end,
      qty   = case when pending_from is not null and v_after >= pending_from then coalesce(pending_qty, qty) else qty end
    where id = s.id;
    update store_subscriptions set amount = unit_price * qty + shipping_fee,
      pending_cycle = case when pending_from is not null and next_ship >= pending_from then null else pending_cycle end,
      pending_qty   = case when pending_from is not null and next_ship >= pending_from then null else pending_qty end,
      pending_from  = case when pending_from is not null and next_ship >= pending_from then null else pending_from end
    where id = s.id;
    insert into store_subscription_events (subscription_id, user_id, kind, detail)
      values (s.id, s.user_id, 'skip', jsonb_build_object('skipped', s.next_ship, 'next', v_after));

  elsif p_action = 'pause' then
    if s.status <> 'active' or s.cancel_at is not null then raise exception '구독 중일 때만 일시정지할 수 있어요' using errcode = '22023'; end if;
    if p_weeks not in (2, 4, 8) then raise exception '쉬는 기간은 2·4·8주 중에 골라 주세요' using errcode = '22023'; end if;
    if not v_open then raise exception '이번 회차는 이미 준비 중이에요. 출고 후 다시 시도해 주세요' using errcode = '22023'; end if;
    v_target := s.next_ship;
    while v_target < s.next_ship + p_weeks * 7 loop v_target := store_next_ship(v_target, s.cycle, v_anchor); end loop;
    update store_subscriptions set status = 'paused', next_ship = v_target, next_charge = v_target - 2,
      paused_until = v_target - 3, updated_at = now() where id = s.id;
    insert into store_subscription_events (subscription_id, user_id, kind, detail)
      values (s.id, s.user_id, 'pause', jsonb_build_object('weeks', p_weeks, 'resume_ship', v_target));

  elsif p_action = 'resume' then
    if s.status <> 'paused' then raise exception '일시정지 중이 아니에요' using errcode = '22023'; end if;
    v_target := s.first_ship;   -- 원래 일정에서 오늘+4일 이후 첫 출고일
    while v_target < v_today + 4 loop v_target := store_next_ship(v_target, s.cycle, v_anchor); end loop;
    if v_target > s.next_ship then v_target := s.next_ship; end if;
    update store_subscriptions set status = 'active', paused_until = null, next_ship = v_target, next_charge = v_target - 2,
      updated_at = now() where id = s.id;
    insert into store_subscription_events (subscription_id, user_id, kind, detail)
      values (s.id, s.user_id, 'resume', jsonb_build_object('next', v_target));

  elsif p_action = 'cancel' then
    if s.cancel_at is not null then raise exception '이미 해지 예정이에요' using errcode = '22023'; end if;
    if coalesce(length(trim(p_reason)), 0) = 0 then raise exception '해지 사유를 골라 주세요' using errcode = '22023'; end if;
    if v_open or s.status = 'paused' then
      update store_subscriptions set status = 'canceled', canceled_at = now(), cancel_reason = left(p_reason, 200),
        paused_until = null, updated_at = now() where id = s.id;
      insert into store_subscription_events (subscription_id, user_id, kind, detail)
        values (s.id, s.user_id, 'cancel', jsonb_build_object('reason', left(p_reason, 200)));
    else
      update store_subscriptions set cancel_at = s.next_ship, cancel_reason = left(p_reason, 200),
        pending_cycle = null, pending_qty = null, pending_from = null, updated_at = now() where id = s.id;
      insert into store_subscription_events (subscription_id, user_id, kind, detail)
        values (s.id, s.user_id, 'cancel_scheduled', jsonb_build_object('reason', left(p_reason, 200), 'last_ship', s.next_ship));
    end if;
  else
    raise exception '알 수 없는 요청이에요' using errcode = '22023';
  end if;

  select * into out_row from store_subscriptions where id = s.id;
  return out_row;
end $$;
revoke all on function public.store_manage_subscription(uuid,text,text,int,int,text) from public, anon;
grant execute on function public.store_manage_subscription(uuid,text,text,int,int,text) to authenticated;

-- 신청 함수가 기준일·첫 이력을 남기도록 트리거
create or replace function public.store_sub_after_insert() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  update store_subscriptions set anchor_day = extract(day from new.first_ship) where id = new.id and anchor_day is null;
  insert into store_subscription_events (subscription_id, user_id, kind, detail)
    values (new.id, new.user_id, 'created', jsonb_build_object('first_ship', new.first_ship));
  return null;
end $$;
drop trigger if exists store_sub_after_insert on public.store_subscriptions;
create trigger store_sub_after_insert after insert on public.store_subscriptions
  for each row execute function public.store_sub_after_insert();
