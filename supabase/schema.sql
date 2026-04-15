-- Enable Row Level Security
alter default privileges in schema public grant all on tables to postgres, anon, authenticated, service_role;

-- PROFILES for consultants and clients
create table profiles (
  id uuid references auth.users not null primary key,
  full_name text,
  role text check (role in ('consultant', 'client'))
);

alter table profiles enable row level security;

create policy "Users can view own profile" on profiles
  for select using (auth.uid() = id);

create policy "Users can update own profile" on profiles
  for update using (auth.uid() = id);

-- COMPANIES
create table companies (
  id uuid default uuid_generate_v4() primary key,
  name text not null,
  sector text,
  consultant_id uuid references profiles(id),
  production_unit text
);

alter table companies enable row level security;

create policy "Consultants can view all companies assigned to them" on companies
  for select using (auth.uid() = consultant_id);

create policy "Consultants can insert companies" on companies
  for insert with check (auth.uid() = consultant_id);

create policy "Consultants can update companies" on companies
  for update using (auth.uid() = consultant_id);

-- EMISSION FACTORS
create table emission_factors (
  id serial primary key,
  source_name text not null,
  unit text not null,
  factor_value double precision not null,
  year int,
  region text,
  scope_type text check (scope_type in ('scope1', 'scope2', 'scope3'))
);

alter table emission_factors enable row level security;

create policy "Everyone can view emission factors" on emission_factors
  for select using (true);

-- EMISSION ENTRIES
create table emission_entries (
  id uuid default uuid_generate_v4() primary key,
  company_id uuid references companies(id) not null,
  factor_id int references emission_factors(id) not null,
  quantity double precision not null,
  calculated_co2e double precision not null,
  entry_date date default CURRENT_DATE,
  evidence_url text,
  scope_type text check (scope_type in ('scope1', 'scope2', 'scope3')) -- Denormalized for easy querying
);

alter table emission_entries enable row level security;

create policy "Consultants can view entries for their companies" on emission_entries
  for select using (
    exists (
      select 1 from companies
      where companies.id = emission_entries.company_id
      and companies.consultant_id = auth.uid()
    )
  );

create policy "Consultants can insert entries for their companies" on emission_entries
  for insert with check (
    exists (
      select 1 from companies
      where companies.id = emission_entries.company_id
      and companies.consultant_id = auth.uid()
    )
  );

-- Sample Data Seeding (Optional)
-- insert into emission_factors (source_name, unit, factor_value, year, region, scope_type) values
-- ('Natural Gas', 'm3', 2.0, 2024, 'TR', 'scope1'),
-- ('Electricity', 'kWh', 0.45, 2024, 'TR', 'scope2'),
-- ('Waste', 'kg', 1.5, 2024, 'TR', 'scope3');
