-- 오늘의 글 탐정: 서버 기록 저장소 (Supabase SQL Editor 에서 한 번 실행)
-- 테이블은 직접 읽고 쓸 수 없고(RLS, 정책 없음), 가족 코드를 확인하는 아래 함수로만 드나든다.
create table if not exists public.family (
  id int primary key default 1 check (id = 1),          -- 가족은 하나뿐
  code_hash text not null,
  created_at timestamptz not null default now()
);
create table if not exists public.days (
  day date primary key,
  r text not null default '' check (r ~ '^[01]{0,10}$'), -- 푼 순서대로 1=한 번에 맞힘, 0=아님
  w int,                                                 -- 첫 시도를 틀린 문제 번호
  gen int not null default 0,                            -- 부모가 지울 때마다 1 증가
  updated_at timestamptz not null default now()
);
alter table public.family enable row level security;
alter table public.days enable row level security;

create or replace function public.lq_ok(p_code text) returns boolean
language sql stable security definer set search_path = public, extensions as $$
  select exists (select 1 from family where code_hash = encode(digest('lq:' || coalesce(p_code, ''), 'sha256'), 'hex'));
$$;

-- 처음 부르는 사람이 가족 코드를 정한다. 그 뒤로는 코드가 맞는지만 알려 준다.
create or replace function public.lq_join(p_code text) returns text
language plpgsql security definer set search_path = public, extensions as $$
begin
  if p_code is null or length(p_code) < 6 then return 'short'; end if;
  if not exists (select 1 from family) then
    insert into family (code_hash) values (encode(digest('lq:' || p_code, 'sha256'), 'hex')) on conflict do nothing;
  end if;
  if lq_ok(p_code) then return 'ok'; end if;
  return 'wrong';
end $$;

create or replace function public.lq_get(p_code text, p_day date) returns jsonb
language plpgsql stable security definer set search_path = public, extensions as $$
declare cur days;
begin
  if not lq_ok(p_code) then return null; end if;
  select * into cur from days where day = p_day;
  if not found then return jsonb_build_object('r', '', 'w', null, 'g', 0); end if;
  return jsonb_build_object('r', cur.r, 'w', cur.w, 'g', cur.gen);
end $$;

-- 기록은 뒤에 덧붙이는 것만 받는다. 이미 푼 답은 바꿀 수 없고, 오늘 앞뒤 하루만 쓸 수 있다.
create or replace function public.lq_save(p_code text, p_day date, p_r text, p_w int, p_g int) returns jsonb
language plpgsql security definer set search_path = public, extensions as $$
declare today date := (now() at time zone 'Asia/Seoul')::date; cur days;
begin
  if not lq_ok(p_code) then return null; end if;
  if p_r is null or p_r !~ '^[01]{0,10}$' or abs(p_day - today) > 1 then return null; end if;
  select * into cur from days where day = p_day;
  if not found then
    insert into days (day, r, w) values (p_day, p_r, p_w) on conflict (day) do nothing;
  elsif coalesce(p_g, 0) = cur.gen and length(p_r) >= length(cur.r) and left(p_r, length(cur.r)) = cur.r then
    update days set r = p_r, w = p_w, updated_at = now() where day = p_day;
  end if;
  select * into cur from days where day = p_day;
  return jsonb_build_object('r', cur.r, 'w', cur.w, 'g', cur.gen);
end $$;

create or replace function public.lq_range(p_code text, p_from date, p_to date) returns jsonb
language plpgsql stable security definer set search_path = public, extensions as $$
begin
  if not lq_ok(p_code) then return null; end if;
  return coalesce((select jsonb_agg(jsonb_build_object('day', day, 'r', r, 'g', gen) order by day)
                   from days where day between p_from and p_to), '[]'::jsonb);
end $$;

create or replace function public.lq_reset(p_code text, p_day date) returns int
language plpgsql security definer set search_path = public, extensions as $$
declare g int;
begin
  if not lq_ok(p_code) then return null; end if;
  insert into days (day, r, gen) values (p_day, '', 1)
  on conflict (day) do update set r = '', w = null, gen = days.gen + 1, updated_at = now()
  returning gen into g;
  return g;
end $$;

revoke all on function public.lq_ok(text) from public, anon, authenticated;
revoke all on function public.lq_join(text), public.lq_get(text, date), public.lq_save(text, date, text, int, int),
  public.lq_range(text, date, date), public.lq_reset(text, date) from public;
grant execute on function public.lq_join(text), public.lq_get(text, date), public.lq_save(text, date, text, int, int),
  public.lq_range(text, date, date), public.lq_reset(text, date) to anon, authenticated;
