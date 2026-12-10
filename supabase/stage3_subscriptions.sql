-- 산지한입 3단계: 구독 신청 (Supabase SQL Editor에서 한 번 실행)
-- 공유 프로젝트 noshow-zero(vvnbwfkmjaxgwjfrrbvk) — store_ 접두사 테이블만 만든다.
-- 규칙: 카드번호 등 결제 정보는 저장하지 않는다(결제수단 "이름"만). 정기결제 동의 시각이 없으면 신청 불가.

create table if not exists public.store_subscriptions (
  id               uuid primary key default gen_random_uuid(),
  code             text not null unique,                       -- 화면에 보이는 구독 번호 (예: SJ261211-4F2A)
  user_id          uuid not null references auth.users(id) on delete cascade,
  product_id       text not null references public.store_products(id),
  product_name     text not null,
  cycle            text not null check (cycle in ('weekly','biweekly','monthly')),
  qty              int  not null check (qty between 1 and 5),
  unit_price       int  not null,
  shipping_fee     int  not null,
  amount           int  not null,                              -- 회차당 결제 금액
  first_ship       date not null,
  next_ship        date not null,
  next_charge      date not null,                              -- 출고 2일 전 (모의 결제)
  address_id       uuid references public.store_addresses(id) on delete set null,
  address          jsonb not null,                             -- 신청 당시 배송지 사본
  pay_method       text not null check (pay_method in ('card','kakaopay','tosspay')),
  pay_test_fail    boolean not null default false,             -- 모의 결제 실패 시험용
  agreed_terms_at  timestamptz not null,
  agreed_billing_at timestamptz not null,                      -- 정기결제 동의
  status           text not null default 'active' check (status in ('active','paused','canceled')),
  created_at       timestamptz not null default now()
);
create index if not exists store_subscriptions_user_idx on public.store_subscriptions(user_id, created_at desc);

alter table public.store_subscriptions enable row level security;
drop policy if exists "store_subscriptions_select_own" on public.store_subscriptions;
create policy "store_subscriptions_select_own" on public.store_subscriptions
  for select to authenticated using (user_id = auth.uid());
-- 직접 insert/update/delete 정책 없음 → 아래 함수로만 만든다(서버 재검증).

create or replace function public.store_create_subscription(
  p_product text, p_cycle text, p_qty int, p_first_ship date, p_address uuid,
  p_pay_method text, p_test_fail boolean, p_agree_terms boolean, p_agree_billing boolean
) returns table (code text, next_ship date, next_charge date, amount int)
language plpgsql security definer set search_path = public as $$
declare
  v_uid uuid := auth.uid();
  v_today date := (now() at time zone 'Asia/Seoul')::date;
  v_p record; v_a record; v_code text; v_amount int;
begin
  if v_uid is null then raise exception '로그인이 필요해요' using errcode = '28000'; end if;
  if not coalesce(p_agree_terms, false) or not coalesce(p_agree_billing, false) then
    raise exception '약관과 정기결제에 동의해야 신청할 수 있어요' using errcode = '22023'; end if;
  if p_pay_method not in ('card','kakaopay','tosspay') then raise exception '결제수단을 선택해 주세요' using errcode = '22023'; end if;
  if p_qty is null or p_qty < 1 or p_qty > 5 then raise exception '수량은 1~5개만 가능해요' using errcode = '22023'; end if;

  select * into v_p from store_products where id = p_product and active;
  if not found then raise exception '판매 중인 상품이 아니에요' using errcode = '22023'; end if;
  if not (p_cycle in (select jsonb_array_elements_text(to_jsonb(v_p.cycles)))) then
    raise exception '이 상품에서 고를 수 없는 주기예요' using errcode = '22023'; end if;
  if coalesce(v_p.stock, 1) <= 0 then raise exception '품절된 상품이에요' using errcode = '22023'; end if;

  -- 첫 배송일: 오늘(한국 시간)+4일 ~ +60일, 일·월요일 제외
  if p_first_ship is null or p_first_ship < v_today + 4 or p_first_ship > v_today + 60
     or extract(isodow from p_first_ship) in (1, 7) then
    raise exception '첫 배송일을 다시 골라 주세요 (오늘+4일부터, 일·월 제외)' using errcode = '22023'; end if;

  select * into v_a from store_addresses where id = p_address and user_id = v_uid;
  if not found then raise exception '배송지를 다시 선택해 주세요' using errcode = '22023'; end if;

  v_amount := v_p.price * p_qty + v_p.shipping_fee;
  loop
    v_code := 'SJ' || to_char(v_today, 'YYMMDD') || '-' || upper(substr(md5(gen_random_uuid()::text), 1, 4));
    exit when not exists (select 1 from store_subscriptions s where s.code = v_code);
  end loop;

  insert into store_subscriptions (code, user_id, product_id, product_name, cycle, qty, unit_price, shipping_fee, amount,
    first_ship, next_ship, next_charge, address_id, address, pay_method, pay_test_fail, agreed_terms_at, agreed_billing_at)
  values (v_code, v_uid, v_p.id, v_p.name, p_cycle, p_qty, v_p.price, v_p.shipping_fee, v_amount,
    p_first_ship, p_first_ship, p_first_ship - 2, v_a.id,
    jsonb_build_object('label', v_a.label, 'recipient', v_a.recipient, 'phone', v_a.phone, 'zip', v_a.zip,
                       'addr1', v_a.addr1, 'addr2', v_a.addr2, 'memo', v_a.memo),
    p_pay_method, coalesce(p_test_fail, false), now(), now());

  return query select v_code, p_first_ship, p_first_ship - 2, v_amount;
end $$;

revoke all on function public.store_create_subscription(text,text,int,date,uuid,text,boolean,boolean,boolean) from public, anon;
grant execute on function public.store_create_subscription(text,text,int,date,uuid,text,boolean,boolean,boolean) to authenticated;
