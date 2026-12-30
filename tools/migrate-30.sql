-- 하루 10문제에서 30문제로 늘리기 (Supabase SQL Editor 에서 한 번 실행)
alter table public.days drop constraint if exists days_r_check;
alter table public.days add constraint days_r_check check (r ~ '^[01]{0,30}$');

create or replace function public.lq_save(p_code text, p_day date, p_r text, p_w int, p_g int) returns jsonb
language plpgsql security definer set search_path = public, extensions as $$
declare today date := (now() at time zone 'Asia/Seoul')::date; cur days;
begin
  if p_r is null or p_r !~ '^[01]{0,30}$' or abs(p_day - today) > 1 then return null; end if;
  select * into cur from days where day = p_day;
  if not found then
    insert into days (day, r, w) values (p_day, p_r, p_w) on conflict (day) do nothing;
  elsif coalesce(p_g, 0) = cur.gen and length(p_r) >= length(cur.r) and left(p_r, length(cur.r)) = cur.r then
    update days set r = p_r, w = p_w, updated_at = now() where day = p_day;
  end if;
  select * into cur from days where day = p_day;
  return jsonb_build_object('r', cur.r, 'w', cur.w, 'g', cur.gen);
end $$;
