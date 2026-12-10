create table public.pixels (
  x smallint not null check (x between 0 and 31),
  y smallint not null check (y between 0 and 31),
  color text not null check (color ~ '^#[0-9a-f]{6}$'),
  updated_by uuid references auth.users(id) on delete set null,
  updated_at timestamptz not null default now(),
  primary key (x, y)
);

create table public.cooldowns (
  user_id uuid primary key references auth.users(id) on delete cascade,
  last_placed_at timestamptz not null
);

grant select on public.pixels to anon, authenticated;

alter table public.pixels enable row level security;
alter table public.cooldowns enable row level security;

create policy "Anyone can view the wall" on public.pixels
  for select to anon, authenticated using (true);

create or replace function public.place_pixel(px int, py int, pcolor text)
returns timestamptz
language plpgsql
security definer
set search_path = ''
as $$
declare
  uid uuid := auth.uid();
  cooldown constant interval := interval '5 seconds';
begin
  if uid is null then
    raise exception 'not_signed_in';
  end if;

  insert into public.cooldowns (user_id, last_placed_at)
  values (uid, now())
  on conflict (user_id) do update
    set last_placed_at = excluded.last_placed_at
    where public.cooldowns.last_placed_at <= now() - cooldown;

  if not found then
    raise exception 'cooldown';
  end if;

  insert into public.pixels (x, y, color, updated_by, updated_at)
  values (px, py, lower(pcolor), uid, now())
  on conflict (x, y) do update
    set color = excluded.color,
        updated_by = excluded.updated_by,
        updated_at = excluded.updated_at;

  return now() + cooldown;
end;
$$;

revoke execute on function public.place_pixel(int, int, text) from public, anon;
grant execute on function public.place_pixel(int, int, text) to authenticated;

alter publication supabase_realtime add table public.pixels;
