-- PRODUCTS TABLE (For SKDM / CBAM)
create table if not exists products (
  id uuid default uuid_generate_v4() primary key,
  company_id uuid references companies(id) not null,
  name text not null,
  cn_code text, -- Combined Nomenclature Code / GTIP
  description text,
  created_at timestamp with time zone default timezone('utc'::text, now()) not null
);

alter table products enable row level security;

create policy "Consultants can manage their products" on products
  for all using (
    exists (
      select 1 from companies
      where companies.id = products.company_id
      and companies.consultant_id = auth.uid()
    )
  );

-- PRODUCTION DATA TABLE (For SKDM / CBAM)
create table if not exists production_data (
  id uuid default uuid_generate_v4() primary key,
  company_id uuid references companies(id) not null,
  product_id uuid references products(id) not null,
  quantity double precision not null, -- Production amount in tons
  period_start date not null,
  period_end date not null,
  created_at timestamp with time zone default timezone('utc'::text, now()) not null
);

alter table production_data enable row level security;

create policy "Consultants can manage production data" on production_data
  for all using (
    exists (
      select 1 from companies
      where companies.id = production_data.company_id
      and companies.consultant_id = auth.uid()
    )
  );
