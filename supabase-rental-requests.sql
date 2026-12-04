-- Customer booking requests. Separate from admin rentals until existing schema is confirmed.
create table if not exists public.rental_requests (
  id uuid primary key default gen_random_uuid(),
  car_id uuid,
  customer_name text not null,
  customer_phone text not null,
  pickup_date date not null,
  return_date date not null,
  pickup_location text,
  note text,
  status text not null default 'pending' check (status in ('pending','approved','rejected','completed')),
  created_at timestamptz not null default now(),
  constraint rental_requests_dates_check check (return_date >= pickup_date)
);

alter table public.rental_requests enable row level security;

-- Public customers can submit a request; they cannot read other customers' requests.
create policy "Public can submit rental request"
on public.rental_requests for insert
to anon, authenticated
with check (
  customer_name <> '' and customer_phone <> '' and return_date >= pickup_date
);

-- Admin users can read/manage requests only if your profile/role policy is set up.
-- Add an admin SELECT/UPDATE policy that matches your existing Supabase role setup.
