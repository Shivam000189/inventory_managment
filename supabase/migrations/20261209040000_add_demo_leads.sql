-- Demo / Landing Page Leads table for Super Admin lead management
create table if not exists public.demo_leads (
  id uuid primary key default gen_random_uuid(),
  email text not null,
  source text not null default 'cta_banner',
  status text not null default 'new' check (status in ('new', 'contacted', 'qualified', 'converted', 'archived')),
  notes text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists idx_demo_leads_created_at on public.demo_leads (created_at desc);
create index if not exists idx_demo_leads_email on public.demo_leads (lower(email));
create index if not exists idx_demo_leads_status on public.demo_leads (status);

alter table public.demo_leads enable row level security;

drop policy if exists "Super admins can manage demo leads" on public.demo_leads;
create policy "Super admins can manage demo leads"
  on public.demo_leads
  for all
  using (
    exists (
      select 1 from public.users u
      where u.id = auth.uid() and u.platform_role = 'super_admin'
    )
  )
  with check (
    exists (
      select 1 from public.users u
      where u.id = auth.uid() and u.platform_role = 'super_admin'
    )
  );

grant all on table public.demo_leads to service_role;
grant select, insert, update, delete on table public.demo_leads to authenticated;
notify pgrst, 'reload schema';
