-- 산지한입 7단계: 운영자 화면 (상품·재고 / 구독·주문 조회 / 날짜별 출고·출고 완료 / 문의 답변 / 리뷰 숨김)
-- stage3~6 다음에 실행. 운영자는 store_admins에 있는 "이메일 확인된" 계정만.

create table if not exists public.store_admins (email text primary key, added_at timestamptz not null default now());
alter table public.store_admins enable row level security;   -- 정책 없음: 아무도 직접 못 읽음
insert into public.store_admins (email) values ('mujuk73@gmail.com') on conflict do nothing;

-- 운영자가 올린 사진 주소 (없으면 사이트에 들어 있는 기본 사진)
alter table public.store_products  add column if not exists image_url text;
alter table public.store_producers add column if not exists image_url text;

create or replace function public.store_is_admin() returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from auth.users u join store_admins a on lower(a.email) = lower(u.email)
                 where u.id = auth.uid() and u.email_confirmed_at is not null)
$$;
revoke all on function public.store_is_admin() from public, anon;
grant execute on function public.store_is_admin() to authenticated;

-- 운영자는 모두 읽기 (쓰기는 아래 함수로만)
do $$ declare t text; begin
  foreach t in array array['store_products','store_subscriptions','store_orders','store_inquiries','store_reviews','store_subscription_events'] loop
    execute format('drop policy if exists "%s_admin_read" on public.%I', t, t);
    execute format('create policy "%s_admin_read" on public.%I for select to authenticated using (public.store_is_admin())', t, t);
  end loop;
end $$;

create or replace function public.store_admin_guard() returns void
language plpgsql stable security definer set search_path = public as $$
begin
  if not store_is_admin() then raise exception '운영자만 할 수 있어요' using errcode = '42501'; end if;
end $$;
revoke all on function public.store_admin_guard() from public, anon, authenticated;

-- ───────── 상품 수정 / 새 상품
create or replace function public.store_admin_save_product(p jsonb) returns public.store_products
language plpgsql security definer set search_path = public as $$
declare r store_products; v_cycles text[];
begin
  perform store_admin_guard();
  -- 새 상품은 ID를 자동으로 만든다: 지역ID-6자리 (예: jeju-a1b2c3)
  if coalesce(btrim(p->>'id'), '') = '' then
    if not exists (select 1 from store_regions where id = p->>'region_id') then raise exception '지역을 골라 주세요' using errcode = '22023'; end if;
    loop
      p := jsonb_set(p, '{id}', to_jsonb((p->>'region_id') || '-' || substr(md5(gen_random_uuid()::text), 1, 6)));
      exit when not exists (select 1 from store_products where id = p->>'id');
    end loop;
  end if;
  if coalesce(btrim(p->>'id'), '') !~ '^[a-z0-9-]{2,40}$' then raise exception '상품 ID가 올바르지 않아요' using errcode = '22023'; end if;
  if coalesce(btrim(p->>'name'), '') = '' then raise exception '상품 이름을 적어 주세요' using errcode = '22023'; end if;
  if (p->>'price')::int is null or (p->>'price')::int < 100 or (p->>'price')::int > 10000000 then raise exception '가격을 확인해 주세요' using errcode = '22023'; end if;
  if (p->>'shipping_fee')::int < 0 or (p->>'stock')::int < 0 then raise exception '배송비·재고는 0 이상' using errcode = '22023'; end if;
  select array_agg(x) into v_cycles from jsonb_array_elements_text(coalesce(p->'cycles', '[]')) x where x in ('weekly','biweekly','monthly');
  if v_cycles is null then raise exception '배송 주기를 하나 이상 골라 주세요' using errcode = '22023'; end if;

  if exists (select 1 from store_products where id = p->>'id') then
    update store_products set
      name = btrim(p->>'name'), price = (p->>'price')::int, shipping_fee = (p->>'shipping_fee')::int, stock = (p->>'stock')::int,
      weight = coalesce(p->>'weight', weight), summary = coalesce(p->>'summary', summary), storage = coalesce(p->>'storage', storage),
      free_shipping_note = coalesce(p->>'free_shipping_note', free_shipping_note), active = coalesce((p->>'active')::boolean, active),
      popular = coalesce((p->>'popular')::boolean, popular), cycles = v_cycles,
      image_url = case when p ? 'image_url' then nullif(p->>'image_url', '') else image_url end, updated_at = now()
    where id = p->>'id' returning * into r;
  else
    if not exists (select 1 from store_regions where id = p->>'region_id') or not exists (select 1 from store_categories where id = p->>'category_id')
       or not exists (select 1 from store_producers where id = p->>'producer_id') then
      raise exception '지역·분류·생산자를 골라 주세요' using errcode = '22023'; end if;
    insert into store_products (id, name, region_id, category_id, producer_id, emoji, tone, weight, price, shipping_fee, free_shipping_note,
      cycles, season_months, summary, storage, allergy, popular, stock, active, sort, image_url)
    values (p->>'id', btrim(p->>'name'), p->>'region_id', p->>'category_id', p->>'producer_id', coalesce(p->>'emoji', ''),
      coalesce(nullif(p->>'tone',''), 'green'), coalesce(p->>'weight', ''), (p->>'price')::int, (p->>'shipping_fee')::int,
      coalesce(p->>'free_shipping_note', ''), v_cycles, coalesce((select array_agg(x::int) from jsonb_array_elements_text(p->'season_months') x), array[1,2,3,4,5,6,7,8,9,10,11,12]),
      coalesce(p->>'summary', ''), coalesce(p->>'storage', ''), coalesce(p->>'allergy', '해당 없음'), coalesce((p->>'popular')::boolean, false),
      (p->>'stock')::int, coalesce((p->>'active')::boolean, false), coalesce((select max(sort) + 1 from store_products), 1), nullif(p->>'image_url', ''))
    returning * into r;
  end if;
  return r;
end $$;
revoke all on function public.store_admin_save_product(jsonb) from public, anon;
grant execute on function public.store_admin_save_product(jsonb) to authenticated;

-- ───────── 출고
create table if not exists public.store_shipments (
  id         uuid primary key default gen_random_uuid(),
  kind       text not null check (kind in ('sub','order')),
  ref_id     uuid not null,
  ship_date  date not null,
  user_id    uuid not null references auth.users(id) on delete cascade,
  shipped_at timestamptz not null default now(),
  unique (kind, ref_id, ship_date)
);
alter table public.store_shipments enable row level security;
drop policy if exists "store_shipments_read" on public.store_shipments;
create policy "store_shipments_read" on public.store_shipments for select to authenticated using (user_id = auth.uid() or public.store_is_admin());

-- 그 날 나갈 구독 회차 + 1회 주문
create or replace function public.store_admin_ship_list(p_date date)
returns table (kind text, ref_id uuid, code text, product text, qty int, recipient text, phone text, address text, memo text, shipped_at timestamptz)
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
    return next;
  end loop;
  for s in select * from store_orders where status = 'paid' and ship_date = p_date loop
    kind := 'order'; ref_id := s.id; code := s.code;
    product := (select string_agg((i->>'name') || ' ×' || (i->>'qty'), ', ') from jsonb_array_elements(s.items) i); qty := null;
    recipient := s.address->>'recipient'; phone := s.address->>'phone';
    address := '(' || coalesce(s.address->>'zip','') || ') ' || coalesce(s.address->>'addr1','') || ' ' || coalesce(s.address->>'addr2',''); memo := s.address->>'memo';
    shipped_at := (select x.shipped_at from store_shipments x where x.kind = 'order' and x.ref_id = s.id and x.ship_date = p_date);
    return next;
  end loop;
end $$;
revoke all on function public.store_admin_ship_list(date) from public, anon;
grant execute on function public.store_admin_ship_list(date) to authenticated;

create or replace function public.store_admin_mark_shipped(p_kind text, p_ref uuid, p_date date) returns void
language plpgsql security definer set search_path = public as $$
declare v_user uuid; v_name text; v_today date := (now() at time zone 'Asia/Seoul')::date;
begin
  perform store_admin_guard();
  if p_date > v_today then raise exception '출고일 당일부터 완료 표시할 수 있어요' using errcode = '22023'; end if;
  if p_kind = 'sub' then select user_id, product_name into v_user, v_name from store_subscriptions where id = p_ref;
  elsif p_kind = 'order' then select user_id, '주문 ' || code into v_user, v_name from store_orders where id = p_ref and status = 'paid';
  end if;
  if v_user is null then raise exception '출고 대상을 찾을 수 없어요' using errcode = '22023'; end if;
  insert into store_shipments (kind, ref_id, ship_date, user_id) values (p_kind, p_ref, p_date, v_user) on conflict do nothing;
  perform store_notify(v_user, 'shipped', p_kind || ':' || p_ref || ':' || p_date, v_name || ' 출고 완료',
    '산지에서 출발했어요. 보통 1~2일 안에 도착해요.', case when p_kind = 'sub' then '/deliveries' else '/orders' end);
end $$;
revoke all on function public.store_admin_mark_shipped(text,uuid,date) from public, anon;
grant execute on function public.store_admin_mark_shipped(text,uuid,date) to authenticated;

-- ───────── 문의 답변 / 리뷰 숨김
create or replace function public.store_admin_answer(p_id uuid, p_answer text) returns void
language plpgsql security definer set search_path = public as $$
declare q store_inquiries;
begin
  perform store_admin_guard();
  if char_length(btrim(coalesce(p_answer, ''))) < 2 then raise exception '답변을 적어 주세요' using errcode = '22023'; end if;
  update store_inquiries set answer = left(btrim(p_answer), 2000), answered_at = now() where id = p_id returning * into q;
  if not found then raise exception '문의를 찾을 수 없어요' using errcode = '22023'; end if;
  perform store_notify(q.user_id, 'answer', q.id::text || ':' || extract(epoch from q.answered_at)::bigint, '문의에 답변이 달렸어요', q.title,
    case when q.kind = 'product' then '/products/' || q.product_id else '/my/inquiries' end);
end $$;
revoke all on function public.store_admin_answer(uuid,text) from public, anon;
grant execute on function public.store_admin_answer(uuid,text) to authenticated;

create or replace function public.store_admin_hide_review(p_id uuid, p_hidden boolean) returns void
language plpgsql security definer set search_path = public as $$
begin
  perform store_admin_guard();
  update store_reviews set hidden = coalesce(p_hidden, true) where id = p_id;
end $$;
revoke all on function public.store_admin_hide_review(uuid,boolean) from public, anon;
grant execute on function public.store_admin_hide_review(uuid,boolean) to authenticated;

-- 대시보드 숫자
create or replace function public.store_admin_stats() returns jsonb
language plpgsql security definer set search_path = public as $$
declare v_today date := (now() at time zone 'Asia/Seoul')::date;
begin
  perform store_admin_guard();
  return jsonb_build_object(
    'active_subs', (select count(*) from store_subscriptions where status = 'active'),
    'paused_subs', (select count(*) from store_subscriptions where status = 'paused'),
    'today_ship', (select count(*) from store_admin_ship_list(v_today)),
    'tomorrow_ship', (select count(*) from store_admin_ship_list(v_today + 1)),
    'open_inquiries', (select count(*) from store_inquiries where answer is null),
    'orders_7d', (select count(*) from store_orders where status = 'paid' and created_at > now() - interval '7 days'),
    'low_stock', (select count(*) from store_products where active and stock < 10));
end $$;
revoke all on function public.store_admin_stats() from public, anon;
grant execute on function public.store_admin_stats() to authenticated;

-- ───────── 생산자 추가·수정 (ID 자동: 지역ID-p-4자리)
create or replace function public.store_admin_save_producer(p jsonb) returns public.store_producers
language plpgsql security definer set search_path = public as $$
declare r store_producers;
begin
  perform store_admin_guard();
  if coalesce(btrim(p->>'name'), '') = '' then raise exception '생산자 이름을 적어 주세요' using errcode = '22023'; end if;
  if not exists (select 1 from store_regions where id = p->>'region_id') then raise exception '지역을 골라 주세요' using errcode = '22023'; end if;
  if (p->>'since') is not null and (p->>'since') <> '' and ((p->>'since')::int < 1900 or (p->>'since')::int > 2100) then
    raise exception '시작 연도를 확인해 주세요' using errcode = '22023'; end if;
  if coalesce(btrim(p->>'id'), '') <> '' and exists (select 1 from store_producers where id = p->>'id') then
    update store_producers set name = btrim(p->>'name'), region_id = p->>'region_id', place = coalesce(p->>'place', ''),
      story = coalesce(p->>'story', ''), since = nullif(p->>'since', '')::int,
      image_url = case when p ? 'image_url' then nullif(p->>'image_url', '') else image_url end
    where id = p->>'id' returning * into r;
  else
    loop
      p := jsonb_set(p, '{id}', to_jsonb((p->>'region_id') || '-p-' || substr(md5(gen_random_uuid()::text), 1, 4)));
      exit when not exists (select 1 from store_producers where id = p->>'id');
    end loop;
    insert into store_producers (id, name, region_id, place, story, since, image_url)
    values (p->>'id', btrim(p->>'name'), p->>'region_id', coalesce(p->>'place', ''), coalesce(p->>'story', ''), nullif(p->>'since', '')::int, nullif(p->>'image_url', ''))
    returning * into r;
  end if;
  return r;
end $$;
revoke all on function public.store_admin_save_producer(jsonb) from public, anon;
grant execute on function public.store_admin_save_producer(jsonb) to authenticated;

-- ───────── 기준정보: 지역·분류 추가·수정, 쓰지 않는 코드 삭제
create or replace function public.store_admin_save_region(p jsonb) returns public.store_regions
language plpgsql security definer set search_path = public as $$
declare r store_regions; v_slug text;
begin
  perform store_admin_guard();
  if coalesce(btrim(p->>'name'), '') = '' then raise exception '지역 이름을 적어 주세요' using errcode = '22023'; end if;
  if coalesce(btrim(p->>'id'), '') <> '' and exists (select 1 from store_regions where id = p->>'id') then
    update store_regions set name = btrim(p->>'name'), en = coalesce(nullif(btrim(p->>'en'), ''), en), sort = coalesce((p->>'sort')::int, sort)
    where id = p->>'id' returning * into r;
  else
    -- ID 자동: 영문 이름이 있으면 그것으로(예: Gangwon → gangwon), 없으면 r-4자리
    v_slug := trim(both '-' from regexp_replace(lower(coalesce(p->>'en', '')), '[^a-z0-9]+', '-', 'g'));
    if v_slug = '' or v_slug !~ '^[a-z]' or exists (select 1 from store_regions where id = v_slug) then
      loop v_slug := 'r-' || substr(md5(gen_random_uuid()::text), 1, 4); exit when not exists (select 1 from store_regions where id = v_slug); end loop;
    end if;
    insert into store_regions (id, name, en, sort)
    values (left(v_slug, 30), btrim(p->>'name'), coalesce(nullif(btrim(p->>'en'), ''), upper(left(v_slug, 30))), coalesce((select max(sort) + 1 from store_regions), 1))
    returning * into r;
  end if;
  return r;
end $$;
revoke all on function public.store_admin_save_region(jsonb) from public, anon;
grant execute on function public.store_admin_save_region(jsonb) to authenticated;

create or replace function public.store_admin_save_category(p jsonb) returns public.store_categories
language plpgsql security definer set search_path = public as $$
declare r store_categories; v_id text;
begin
  perform store_admin_guard();
  if coalesce(btrim(p->>'name'), '') = '' then raise exception '분류 이름을 적어 주세요' using errcode = '22023'; end if;
  if coalesce(btrim(p->>'id'), '') <> '' and exists (select 1 from store_categories where id = p->>'id') then
    update store_categories set name = btrim(p->>'name'), sort = coalesce((p->>'sort')::int, sort) where id = p->>'id' returning * into r;
  else
    loop v_id := 'c-' || substr(md5(gen_random_uuid()::text), 1, 4); exit when not exists (select 1 from store_categories where id = v_id); end loop;
    insert into store_categories (id, name, sort) values (v_id, btrim(p->>'name'), coalesce((select max(sort) + 1 from store_categories), 1)) returning * into r;
  end if;
  return r;
end $$;
revoke all on function public.store_admin_save_category(jsonb) from public, anon;
grant execute on function public.store_admin_save_category(jsonb) to authenticated;

create or replace function public.store_admin_delete_code(p_kind text, p_id text) returns void
language plpgsql security definer set search_path = public as $$
begin
  perform store_admin_guard();
  if p_kind = 'region' then
    if exists (select 1 from store_products where region_id = p_id) or exists (select 1 from store_producers where region_id = p_id) then
      raise exception '이 지역을 쓰는 상품·생산자가 있어 지울 수 없어요' using errcode = '22023'; end if;
    delete from store_regions where id = p_id;
  elsif p_kind = 'category' then
    if exists (select 1 from store_products where category_id = p_id) then raise exception '이 분류를 쓰는 상품이 있어 지울 수 없어요' using errcode = '22023'; end if;
    delete from store_categories where id = p_id;
  elsif p_kind = 'producer' then
    if exists (select 1 from store_products where producer_id = p_id) then raise exception '이 생산자의 상품이 있어 지울 수 없어요' using errcode = '22023'; end if;
    delete from store_producers where id = p_id;
  else
    raise exception '알 수 없는 종류예요' using errcode = '22023';
  end if;
end $$;
revoke all on function public.store_admin_delete_code(text,text) from public, anon;
grant execute on function public.store_admin_delete_code(text,text) to authenticated;


-- ───────── 사진 저장소: 누구나 보기, 운영자만 올리기·바꾸기·지우기
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('store-images', 'store-images', true, 5242880, array['image/webp','image/jpeg','image/png'])
on conflict (id) do update set public = true, file_size_limit = 5242880, allowed_mime_types = array['image/webp','image/jpeg','image/png'];
drop policy if exists "store_images_admin_insert" on storage.objects;
create policy "store_images_admin_insert" on storage.objects for insert to authenticated with check (bucket_id = 'store-images' and public.store_is_admin());
drop policy if exists "store_images_admin_update" on storage.objects;
create policy "store_images_admin_update" on storage.objects for update to authenticated using (bucket_id = 'store-images' and public.store_is_admin());
drop policy if exists "store_images_admin_delete" on storage.objects;
create policy "store_images_admin_delete" on storage.objects for delete to authenticated using (bucket_id = 'store-images' and public.store_is_admin());
