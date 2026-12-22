-- TEST ONLY. A reconstruction of the tables the team already created in Supabase (before the LoanGuard app migration),
-- so the tests can start from the same place. Do not run this against the real project: those tables already exist.
do $$ begin
  if not exists (select 1 from pg_roles where rolname = 'anon') then create role anon; end if;
  if not exists (select 1 from pg_roles where rolname = 'authenticated') then create role authenticated; end if;
end $$;

create table borrowers (
  borrower_id text primary key,
  name text not null,
  gstin text not null, pan text not null, city text, state_code text, sector text,
  loan_sanctioned numeric(14,2), interest_rate_pct numeric(5,2), tenure_months int, emi numeric(14,2), outstanding numeric(14,2),
  data_as_on date not null,
  constraint borrowers_name_key unique (name)
);
create table gstr1_invoices (
  source_id text primary key, borrower_id text not null references borrowers, gstin text not null,
  return_period text not null check (return_period ~ '^[0-9]{6}$'), invoice_no text, invoice_date date,
  supply_type text check (supply_type in ('B2B','B2C','EXPORT')), buyer_name text, buyer_gstin text, place_of_supply text,
  taxable_value numeric(14,2), igst numeric(14,2), cgst numeric(14,2), sgst numeric(14,2), invoice_value numeric(14,2)
);
create table gstr1_summary (
  source_id text primary key, borrower_id text references borrowers, gstin text, return_period text check (return_period ~ '^[0-9]{6}$'),
  filing_status text check (filing_status in ('FILED','FILED_LATE','NOT_FILED')), filing_date date, invoice_count int,
  b2b_taxable numeric(14,2), b2c_taxable numeric(14,2), export_taxable numeric(14,2), total_taxable_value numeric(14,2),
  igst numeric(14,2), cgst numeric(14,2), sgst numeric(14,2), total_tax numeric(14,2),
  unique (borrower_id, return_period)
);
create table gstr3b (
  source_id text primary key, borrower_id text not null references borrowers, gstin text not null, return_period text not null check (return_period ~ '^[0-9]{6}$'),
  filing_status text not null check (filing_status in ('FILED','FILED_LATE','NOT_FILED')), filing_date date, due_date date not null,
  outward_taxable_value numeric(14,2), igst numeric(14,2), cgst numeric(14,2), sgst numeric(14,2),
  itc_claimed numeric(14,2), tax_paid_cash numeric(14,2), late_fee numeric(14,2),
  unique (borrower_id, return_period)
);
create table bank_statement (
  source_id text primary key, borrower_id text not null references borrowers, account_no text not null, txn_date date not null, narration text not null,
  mode text, reference text, debit numeric(16,2), credit numeric(16,2), balance numeric(16,2)
);
create table cibil_accounts (
  source_id text primary key, borrower_id text not null references borrowers, pan text not null, report_date date not null, cibil_score int not null,
  lender text, loan_type text, sanctioned numeric(14,2), outstanding numeric(14,2), emi numeric(14,2),
  days_past_due int, status text, repayment_history_12m_dpd text
);
create table cibil_monthly (
  source_id text primary key, borrower_id text references borrowers, month text check (month ~ '^[0-9]{4}-[0-9]{2}$'),
  cibil_score int, days_past_due_month_end int, sma_status text, new_enquiries_in_month int, enquiries_last_6m int,
  this_bank_emi_paid text check (this_bank_emi_paid in ('Y','N')),
  unique (borrower_id, month)
);
