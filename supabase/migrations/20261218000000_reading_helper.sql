-- Daily use counter for the AI reading helper, so one account cannot run up the bill.
create table public.helper_usage (
  user_id uuid not null references auth.users(id) on delete cascade,
  day     date not null default (now() at time zone 'utc')::date,
  count   int  not null default 0,
  primary key (user_id, day)
);
alter table public.helper_usage enable row level security;
create policy "read own helper usage" on public.helper_usage for select using (auth.uid() = user_id);

-- Counts one use for the calling reader and says whether it is allowed.
-- security definer: readers cannot write the table directly, only through this function.
create or replace function public.use_reading_helper(daily_limit int default 60) returns boolean
language plpgsql security definer set search_path = public as $$
declare n int;
begin
  if auth.uid() is null then return false; end if;
  insert into public.helper_usage (user_id, day, count)
  values (auth.uid(), (now() at time zone 'utc')::date, 1)
  on conflict (user_id, day) do update set count = helper_usage.count + 1
  returning count into n;
  return n <= daily_limit;
end $$;
revoke all on function public.use_reading_helper(int) from public;
grant execute on function public.use_reading_helper(int) to authenticated;
