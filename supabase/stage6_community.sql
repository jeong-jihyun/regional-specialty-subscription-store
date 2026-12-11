-- 산지한입 6단계: 리뷰 · 문의(상품/1:1) · 쿠폰(첫 구독 자동 + 코드) · 알림함
-- stage3~5 다음에 실행. 여러 번 실행해도 안전.

-- ───────── 리뷰: 로그인한 누구나, 상품당 1개(수정·삭제 가능)
create table if not exists public.store_reviews (
  id          uuid primary key default gen_random_uuid(),
  product_id  text not null references public.store_products(id) on delete cascade,
  user_id     uuid not null references auth.users(id) on delete cascade,
  author_name text not null,
  rating      int  not null check (rating between 1 and 5),
  body        text not null check (char_length(body) between 10 and 1000),
  hidden      boolean not null default false,
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now(),
  unique (product_id, user_id)
);
alter table public.store_reviews enable row level security;
drop policy if exists "store_reviews_read" on public.store_reviews;
create policy "store_reviews_read" on public.store_reviews for select to anon, authenticated using (not hidden or user_id = auth.uid());
drop policy if exists "store_reviews_delete_own" on public.store_reviews;
create policy "store_reviews_delete_own" on public.store_reviews for delete to authenticated using (user_id = auth.uid());

-- 이름 가리기: 정지현 → 정*현, 이메일·이름 없으면 "산지한입 회원"
create or replace function public.store_mask_name(n text) returns text language sql immutable as $$
  select case when n is null or btrim(n) = '' then '산지한입 회원'
    when char_length(btrim(n)) <= 2 then left(btrim(n), 1) || '*'
    else left(btrim(n), 1) || repeat('*', char_length(btrim(n)) - 2) || right(btrim(n), 1) end
$$;
create or replace function public.store_my_display_name() returns text
language sql stable security definer set search_path = public as $$
  select store_mask_name(coalesce(
    (select name from store_profiles where user_id = auth.uid()),
    (select raw_user_meta_data->>'name' from auth.users where id = auth.uid()),
    (select raw_user_meta_data->>'full_name' from auth.users where id = auth.uid()),
    (select split_part(email, '@', 1) from auth.users where id = auth.uid())))
$$;

create or replace function public.store_write_review(p_product text, p_rating int, p_body text)
returns public.store_reviews language plpgsql security definer set search_path = public as $$
declare r store_reviews;
begin
  if auth.uid() is null then raise exception '로그인이 필요해요' using errcode = '28000'; end if;
  if not exists (select 1 from store_products where id = p_product) then raise exception '상품을 찾을 수 없어요' using errcode = '22023'; end if;
  if p_rating not between 1 and 5 then raise exception '별점을 골라 주세요' using errcode = '22023'; end if;
  if char_length(btrim(coalesce(p_body, ''))) < 10 then raise exception '10자 이상 적어 주세요' using errcode = '22023'; end if;
  insert into store_reviews (product_id, user_id, author_name, rating, body)
  values (p_product, auth.uid(), store_my_display_name(), p_rating, left(btrim(p_body), 1000))
  on conflict (product_id, user_id) do update set rating = excluded.rating, body = excluded.body, author_name = excluded.author_name, updated_at = now()
  returning * into r;
  return r;
end $$;
revoke all on function public.store_write_review(text,int,text) from public, anon;
grant execute on function public.store_write_review(text,int,text) to authenticated;

-- ───────── 문의: 상품 문의(비밀글 선택) + 1:1 문의. 답변은 7단계 운영자 화면에서
create table if not exists public.store_inquiries (
  id          uuid primary key default gen_random_uuid(),
  user_id     uuid not null references auth.users(id) on delete cascade,
  kind        text not null check (kind in ('product','personal')),
  product_id  text references public.store_products(id) on delete cascade,
  category    text not null default '기타',
  author_name text not null,
  title       text not null check (char_length(title) between 2 and 80),
  body        text not null check (char_length(body) between 5 and 2000),
  is_secret   boolean not null default false,
  answer      text,
  answered_at timestamptz,
  created_at  timestamptz not null default now(),
  check ((kind = 'product') = (product_id is not null))
);
create index if not exists store_inquiries_product_idx on public.store_inquiries(product_id, created_at desc);
alter table public.store_inquiries enable row level security;
drop policy if exists "store_inquiries_own" on public.store_inquiries;
create policy "store_inquiries_own" on public.store_inquiries for select to authenticated using (user_id = auth.uid());

create or replace function public.store_ask(p_kind text, p_product text, p_category text, p_title text, p_body text, p_secret boolean)
returns public.store_inquiries language plpgsql security definer set search_path = public as $$
declare q store_inquiries;
begin
  if auth.uid() is null then raise exception '로그인이 필요해요' using errcode = '28000'; end if;
  if p_kind not in ('product','personal') then raise exception '문의 종류를 골라 주세요' using errcode = '22023'; end if;
  if p_kind = 'product' and not exists (select 1 from store_products where id = p_product) then raise exception '상품을 찾을 수 없어요' using errcode = '22023'; end if;
  if char_length(btrim(coalesce(p_title, ''))) < 2 then raise exception '제목을 적어 주세요' using errcode = '22023'; end if;
  if char_length(btrim(coalesce(p_body, ''))) < 5 then raise exception '내용을 5자 이상 적어 주세요' using errcode = '22023'; end if;
  if (select count(*) from store_inquiries where user_id = auth.uid() and created_at > now() - interval '1 hour') >= 10 then
    raise exception '잠시 후 다시 문의해 주세요' using errcode = '22023'; end if;
  insert into store_inquiries (user_id, kind, product_id, category, author_name, title, body, is_secret)
  values (auth.uid(), p_kind, case when p_kind = 'product' then p_product end,
    case when p_category in ('배송','결제','구독','상품','기타') then p_category else '기타' end,
    store_my_display_name(), left(btrim(p_title), 80), left(btrim(p_body), 2000), p_kind = 'personal' or coalesce(p_secret, false))
  returning * into q;
  return q;
end $$;
revoke all on function public.store_ask(text,text,text,text,text,boolean) from public, anon;
grant execute on function public.store_ask(text,text,text,text,text,boolean) to authenticated;

-- 상품 문의 목록(누구나): 비밀글은 본인 것만 내용 보임
create or replace function public.store_product_inquiries(p_product text)
returns table (id uuid, author_name text, title text, body text, is_secret boolean, mine boolean, answer text, answered_at timestamptz, created_at timestamptz)
language sql stable security definer set search_path = public as $$
  select q.id, q.author_name,
    case when q.is_secret and q.user_id is distinct from auth.uid() then '비밀글이에요' else q.title end,
    case when q.is_secret and q.user_id is distinct from auth.uid() then null else q.body end,
    q.is_secret, q.user_id = auth.uid(),
    case when q.is_secret and q.user_id is distinct from auth.uid() then null else q.answer end,
    q.answered_at, q.created_at
  from store_inquiries q where q.kind = 'product' and q.product_id = p_product order by q.created_at desc limit 50
$$;
grant execute on function public.store_product_inquiries(text) to anon, authenticated;

-- ───────── 쿠폰
create table if not exists public.store_coupons (
  code           text primary key,
  title          text not null,
  kind           text not null check (kind in ('percent','amount')),
  value          int  not null check (value > 0),
  max_discount   int,
  min_amount     int  not null default 0,
  target         text not null check (target in ('first_sub','order')),   -- 첫 구독 첫 회차 / 1회 주문
  auto_issue     boolean not null default false,                          -- 가입하면 자동 지급
  valid_days     int  not null default 30,
  active         boolean not null default true
);
alter table public.store_coupons enable row level security;
drop policy if exists "store_coupons_read" on public.store_coupons;
create policy "store_coupons_read" on public.store_coupons for select to anon, authenticated using (active);
insert into public.store_coupons (code, title, kind, value, max_discount, min_amount, target, auto_issue, valid_days) values
  ('WELCOME10', '첫 구독 첫 회차 10% 할인', 'percent', 10, 10000, 0, 'first_sub', true, 60),
  ('SANJI3000', '1회 구매 3,000원 할인 (2만 원 이상)', 'amount', 3000, null, 20000, 'order', false, 30)
on conflict (code) do nothing;

create table if not exists public.store_user_coupons (
  id         uuid primary key default gen_random_uuid(),
  user_id    uuid not null references auth.users(id) on delete cascade,
  code       text not null references public.store_coupons(code),
  issued_at  timestamptz not null default now(),
  expires_at timestamptz not null,
  used_at    timestamptz,
  used_for   text,
  unique (user_id, code)
);
alter table public.store_user_coupons enable row level security;
drop policy if exists "store_user_coupons_own" on public.store_user_coupons;
create policy "store_user_coupons_own" on public.store_user_coupons for select to authenticated using (user_id = auth.uid());

-- 내 쿠폰 (없으면 자동 지급 쿠폰을 먼저 넣어 줌)
create or replace function public.store_my_coupons()
returns table (id uuid, code text, title text, kind text, value int, max_discount int, min_amount int, target text, expires_at timestamptz, used_at timestamptz)
language plpgsql security definer set search_path = public as $$
begin
  if auth.uid() is null then raise exception '로그인이 필요해요' using errcode = '28000'; end if;
  insert into store_user_coupons (user_id, code, expires_at)
    select auth.uid(), c.code, now() + make_interval(days => c.valid_days) from store_coupons c
    where c.active and c.auto_issue
      and not (c.target = 'first_sub' and exists (select 1 from store_subscriptions s where s.user_id = auth.uid()))
  on conflict on constraint store_user_coupons_user_id_code_key do nothing;
  return query select u.id, c.code, c.title, c.kind, c.value, c.max_discount, c.min_amount, c.target, u.expires_at, u.used_at
    from store_user_coupons u join store_coupons c on c.code = u.code where u.user_id = auth.uid() order by u.used_at nulls first, u.expires_at;
end $$;
revoke all on function public.store_my_coupons() from public, anon;
grant execute on function public.store_my_coupons() to authenticated;

create or replace function public.store_claim_coupon(p_code text) returns text
language plpgsql security definer set search_path = public as $$
declare c store_coupons;
begin
  if auth.uid() is null then raise exception '로그인이 필요해요' using errcode = '28000'; end if;
  select * into c from store_coupons where code = upper(btrim(p_code)) and active and not auto_issue;
  if not found then raise exception '쿠폰 코드를 다시 확인해 주세요' using errcode = '22023'; end if;
  insert into store_user_coupons (user_id, code, expires_at) values (auth.uid(), c.code, now() + make_interval(days => c.valid_days))
  on conflict (user_id, code) do nothing;
  if not found then raise exception '이미 받은 쿠폰이에요' using errcode = '22023'; end if;
  return c.title;
end $$;
revoke all on function public.store_claim_coupon(text) from public, anon;
grant execute on function public.store_claim_coupon(text) to authenticated;

-- 할인 금액 계산 + 사용 처리 (함수 안에서만 호출)
create or replace function public.store_use_coupon(p_user uuid, p_code text, p_target text, p_amount int, p_for text) returns int
language plpgsql security definer set search_path = public as $$
declare u record; c store_coupons; d int;
begin
  if p_code is null or btrim(p_code) = '' then return 0; end if;
  select * into u from store_user_coupons where user_id = p_user and code = upper(btrim(p_code)) for update;
  if not found then raise exception '쿠폰을 찾을 수 없어요' using errcode = '22023'; end if;
  if u.used_at is not null then raise exception '이미 사용한 쿠폰이에요' using errcode = '22023'; end if;
  if u.expires_at < now() then raise exception '기간이 지난 쿠폰이에요' using errcode = '22023'; end if;
  select * into c from store_coupons where code = u.code and active;
  if not found or c.target <> p_target then raise exception '여기에는 쓸 수 없는 쿠폰이에요' using errcode = '22023'; end if;
  if p_amount < c.min_amount then raise exception '% 원 이상 주문에 쓸 수 있어요', c.min_amount using errcode = '22023'; end if;
  d := case when c.kind = 'percent' then (p_amount * c.value / 100) else c.value end;
  if c.max_discount is not null then d := least(d, c.max_discount); end if;
  d := least(d, p_amount);
  update store_user_coupons set used_at = now(), used_for = p_for where id = u.id;
  return d;
end $$;
revoke all on function public.store_use_coupon(uuid,text,text,int,text) from public, anon, authenticated;

-- ───────── 알림함
create table if not exists public.store_notifications (
  id         uuid primary key default gen_random_uuid(),
  user_id    uuid not null references auth.users(id) on delete cascade,
  kind       text not null,
  ref        text not null default '',          -- 같은 알림을 두 번 만들지 않기 위한 열쇠
  title      text not null,
  body       text not null default '',
  link       text,
  emailed_at timestamptz,                       -- 이메일 발송 시각(발송 기능 연결 후)
  read_at    timestamptz,
  created_at timestamptz not null default now(),
  unique (user_id, kind, ref)
);
create index if not exists store_notifications_user_idx on public.store_notifications(user_id, created_at desc);
alter table public.store_notifications enable row level security;
drop policy if exists "store_notifications_own" on public.store_notifications;
create policy "store_notifications_own" on public.store_notifications for select to authenticated using (user_id = auth.uid());

create or replace function public.store_notify(p_user uuid, p_kind text, p_ref text, p_title text, p_body text, p_link text) returns void
language sql security definer set search_path = public as $$
  insert into store_notifications (user_id, kind, ref, title, body, link) values (p_user, p_kind, coalesce(p_ref, ''), p_title, coalesce(p_body, ''), p_link)
  on conflict (user_id, kind, ref) do nothing
$$;
revoke all on function public.store_notify(uuid,text,text,text,text,text) from public, anon, authenticated;

-- 내 알림 (읽기 전에 마감 임박·결제 예정·출고 알림을 만들어 둠)
create or replace function public.store_my_notifications()
returns setof public.store_notifications language plpgsql security definer set search_path = public as $$
declare s record; o record; v_today date := (now() at time zone 'Asia/Seoul')::date;
begin
  if auth.uid() is null then raise exception '로그인이 필요해요' using errcode = '28000'; end if;
  for s in select id from store_subscriptions where user_id = auth.uid() loop perform store_roll(s.id); end loop;
  for s in select * from store_subscriptions where user_id = auth.uid() and status = 'active' and cancel_at is null loop
    if s.next_ship - 3 in (v_today, v_today + 1) then
      perform store_notify(s.user_id, 'deadline', s.id || ':' || s.next_ship, s.product_name || ' 변경 마감이 다가와요',
        to_char(s.next_ship - 3, 'MM"월" DD"일"') || '까지 건너뛰기·변경·배송지 변경을 할 수 있어요.', '/subscriptions/' || s.id);
    end if;
    if s.next_charge in (v_today, v_today + 1) then
      perform store_notify(s.user_id, 'charge', s.id || ':' || s.next_charge, s.product_name || ' 결제 예정 (모의)',
        to_char(s.next_charge, 'MM"월" DD"일"') || '에 ' || to_char(s.amount, 'FM999,999,999') || '원이 결제돼요.', '/subscriptions/' || s.id);
    end if;
    if s.next_ship = v_today then
      perform store_notify(s.user_id, 'ship', s.id || ':' || s.next_ship, s.product_name || ' 오늘 출고돼요', '산지에서 오늘 출발해요.', '/deliveries');
    end if;
  end loop;
  for o in select * from store_orders where user_id = auth.uid() and status = 'paid' and ship_date = v_today loop
    perform store_notify(o.user_id, 'ship', o.id || ':' || o.ship_date, '주문 ' || o.code || ' 오늘 출고돼요', '산지에서 오늘 출발해요.', '/orders');
  end loop;
  return query select * from store_notifications where user_id = auth.uid() order by created_at desc limit 50;
end $$;
revoke all on function public.store_my_notifications() from public, anon;
grant execute on function public.store_my_notifications() to authenticated;

create or replace function public.store_read_notifications() returns void
language sql security definer set search_path = public as $$
  update store_notifications set read_at = now() where user_id = auth.uid() and read_at is null
$$;
revoke all on function public.store_read_notifications() from public, anon;
grant execute on function public.store_read_notifications() to authenticated;

create or replace function public.store_unread_count() returns int
language sql stable security definer set search_path = public as $$
  select count(*)::int from store_notifications where user_id = auth.uid() and read_at is null
$$;
grant execute on function public.store_unread_count() to authenticated;

-- ───────── 구독 신청·주문에 쿠폰 반영 (기존 함수를 쿠폰 인자 추가 버전으로 교체)
alter table public.store_subscriptions add column if not exists first_discount int not null default 0;
alter table public.store_subscriptions add column if not exists coupon_code text;
alter table public.store_orders add column if not exists discount int not null default 0;
alter table public.store_orders add column if not exists coupon_code text;

drop function if exists public.store_create_subscription(text,text,int,date,uuid,text,boolean,boolean,boolean);
create or replace function public.store_create_subscription(
  p_product text, p_cycle text, p_qty int, p_first_ship date, p_address uuid,
  p_pay_method text, p_test_fail boolean, p_agree_terms boolean, p_agree_billing boolean, p_coupon text default null
) returns table (code text, next_ship date, next_charge date, amount int, first_discount int)
language plpgsql security definer set search_path = public as $$
declare
  v_uid uuid := auth.uid(); v_today date := (now() at time zone 'Asia/Seoul')::date;
  v_p record; v_a record; v_code text; v_amount int; v_disc int := 0; v_id uuid;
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
  if p_coupon is not null and btrim(p_coupon) <> '' then
    if exists (select 1 from store_subscriptions s where s.user_id = v_uid) then
      raise exception '첫 구독에만 쓸 수 있는 쿠폰이에요' using errcode = '22023'; end if;
    v_disc := store_use_coupon(v_uid, p_coupon, 'first_sub', v_amount, v_code);
  end if;

  insert into store_subscriptions (code, user_id, product_id, product_name, cycle, qty, unit_price, shipping_fee, amount,
    first_ship, next_ship, next_charge, address_id, address, pay_method, pay_test_fail, agreed_terms_at, agreed_billing_at, first_discount, coupon_code)
  values (v_code, v_uid, v_p.id, v_p.name, p_cycle, p_qty, v_p.price, v_p.shipping_fee, v_amount,
    p_first_ship, p_first_ship, p_first_ship - 2, v_a.id,
    jsonb_build_object('label', v_a.label, 'recipient', v_a.recipient, 'phone', v_a.phone, 'zip', v_a.zip,
                       'addr1', v_a.addr1, 'addr2', v_a.addr2, 'memo', v_a.memo),
    p_pay_method, coalesce(p_test_fail, false), now(), now(), v_disc, nullif(upper(btrim(coalesce(p_coupon, ''))), ''))
  returning id into v_id;
  perform store_notify(v_uid, 'sub_created', v_code, v_p.name || ' 구독을 시작했어요',
    to_char(p_first_ship, 'MM"월" DD"일"') || ' 첫 출고 · ' || to_char(p_first_ship - 2, 'MM"월" DD"일"') || ' 첫 결제(모의)', '/subscriptions/' || v_id);
  return query select v_code, p_first_ship, p_first_ship - 2, v_amount, v_disc;
end $$;
revoke all on function public.store_create_subscription(text,text,int,date,uuid,text,boolean,boolean,boolean,text) from public, anon;
grant execute on function public.store_create_subscription(text,text,int,date,uuid,text,boolean,boolean,boolean,text) to authenticated;

drop function if exists public.store_place_order(jsonb,uuid,text,boolean);
create or replace function public.store_place_order(p_items jsonb, p_address uuid, p_pay_method text, p_agree boolean, p_coupon text default null)
returns table (code text, amount int, ship_date date, discount int)
language plpgsql security definer set search_path = public as $$
declare
  v_uid uuid := auth.uid(); v_today date := (now() at time zone 'Asia/Seoul')::date;
  it jsonb; p record; a record; v_items jsonb := '[]'; v_total int := 0; v_ship int := 0; v_qty int; v_code text; v_date date; v_disc int := 0; v_id uuid;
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
    v_ship := greatest(v_ship, case when p.shipping_fee > 0 then p.shipping_fee else 3000 end);
  end loop;
  v_date := store_one_time_ship(v_today);
  loop
    v_code := 'OD' || to_char(v_today, 'YYMMDD') || '-' || upper(substr(md5(gen_random_uuid()::text), 1, 4));
    exit when not exists (select 1 from store_orders o where o.code = v_code);
  end loop;
  v_disc := store_use_coupon(v_uid, p_coupon, 'order', v_total, v_code);
  insert into store_orders (code, user_id, items, items_total, shipping_fee, amount, ship_date, address, pay_method, discount, coupon_code)
  values (v_code, v_uid, v_items, v_total, v_ship, v_total + v_ship - v_disc, v_date,
    jsonb_build_object('label', a.label, 'recipient', a.recipient, 'phone', a.phone, 'zip', a.zip, 'addr1', a.addr1, 'addr2', a.addr2, 'memo', a.memo),
    p_pay_method, v_disc, nullif(upper(btrim(coalesce(p_coupon, ''))), ''))
  returning id into v_id;
  delete from store_cart_items c where c.user_id = v_uid
    and c.product_id in (select x->>'product_id' from jsonb_array_elements(p_items) x);
  perform store_notify(v_uid, 'order', v_code, '주문 ' || v_code || ' 결제 완료 (모의)',
    to_char(v_date, 'MM"월" DD"일"') || ' 출고 예정 · ' || to_char(v_total + v_ship - v_disc, 'FM999,999,999') || '원', '/orders');
  return query select v_code, v_total + v_ship - v_disc, v_date, v_disc;
end $$;
revoke all on function public.store_place_order(jsonb,uuid,text,boolean,text) from public, anon;
grant execute on function public.store_place_order(jsonb,uuid,text,boolean,text) to authenticated;

-- 주문 취소 시 쿠폰 되돌리기 + 알림
create or replace function public.store_cancel_order(p_id uuid) returns public.store_orders
language plpgsql security definer set search_path = public as $$
declare o store_orders; v_today date := (now() at time zone 'Asia/Seoul')::date;
begin
  select * into o from store_orders where id = p_id and user_id = auth.uid() for update;
  if not found then raise exception '주문을 찾을 수 없어요' using errcode = '22023'; end if;
  if o.status = 'canceled' then raise exception '이미 취소된 주문이에요' using errcode = '22023'; end if;
  if o.ship_date <= v_today then raise exception '이미 출고 준비가 끝나 취소할 수 없어요' using errcode = '22023'; end if;
  update store_orders set status = 'canceled', canceled_at = now() where id = p_id returning * into o;
  if o.coupon_code is not null then
    update store_user_coupons set used_at = null, used_for = null where user_id = o.user_id and code = o.coupon_code and used_for = o.code;
  end if;
  perform store_notify(o.user_id, 'order_cancel', o.code, '주문 ' || o.code || ' 취소 완료', to_char(o.amount, 'FM999,999,999') || '원 환불(모의)', '/orders');
  return o;
end $$;
