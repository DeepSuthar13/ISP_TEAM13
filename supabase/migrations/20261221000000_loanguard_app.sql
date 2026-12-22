-- LoanGuard app tables, on top of the seven data tables that already exist
-- (borrowers, gstr1_invoices, gstr1_summary, gstr3b, bank_statement, cibil_accounts, cibil_monthly).
-- Run once with:  supabase db push
--
-- What this does
--   1. Adds organisations (one per NBFC, approved after KYB), their people and roles, decisions, saved analyses.
--   2. Makes every borrower belong to ONE organisation (borrowers.org_id). The existing 5 borrowers go to a "Demo NBFC".
--   3. Lets an NBFC add a borrower without PAN / GSTIN, and lets two NBFCs have a borrower with the same name.
--   4. Turns on row level security for every table with NO policies: the public (anon) key can read nothing.
--      Only the backend function, which connects with the database password, can touch data.

-- ============ organisations (one per NBFC) ============
create table if not exists organisations (
  id           text primary key,
  name         text not null,
  status       text not null default 'pending' check (status in ('pending', 'approved', 'rejected')),
  demo         boolean not null default false,
  cin          text, gstin text, pan text, rbi_reg text, category text,
  contact_name text, contact_email text, contact_phone text,
  checks       jsonb not null default '{}'::jsonb,   -- the KYB checks the platform admin ticked
  review_note  text, reviewed_by text, reviewed_at timestamptz,
  created_at   timestamptz not null default now()
);
-- the same company can not have two live requests (a rejected one may ask again)
create unique index if not exists organisations_live_cin   on organisations (cin)     where status <> 'rejected';
create unique index if not exists organisations_live_gstin on organisations (gstin)   where status <> 'rejected';
create unique index if not exists organisations_live_rbi   on organisations (rbi_reg) where status <> 'rejected';

insert into organisations (id, name, status, demo) values ('demo', 'Demo NBFC', 'approved', true) on conflict (id) do nothing;

-- ============ people (an email belongs to one NBFC, with one role) ============
create table if not exists org_members (
  email    text primary key check (email = lower(email)),
  org_id   text not null references organisations (id) on delete cascade,
  role     text not null check (role in ('admin', 'analyst', 'auditor')),
  name     text,
  added_by text,
  added_at timestamptz not null default now()
);
create index if not exists org_members_org on org_members (org_id);

-- ============ borrowers belong to one NBFC ============
alter table borrowers add column if not exists org_id      text references organisations (id);
alter table borrowers add column if not exists data_source text;          -- 'awaiting feed' | 'uploaded files' | ...
alter table borrowers add column if not exists added_by    text;
alter table borrowers add column if not exists added_at    timestamptz default now();
update borrowers set org_id = 'demo', data_source = coalesce(data_source, 'seed data') where org_id is null;
alter table borrowers alter column org_id set not null;
create index if not exists borrowers_org on borrowers (org_id);

-- PAN and GSTIN are optional when an officer adds a borrower; a data file can fill them in later.
alter table borrowers alter column gstin drop not null;
alter table borrowers alter column pan   drop not null;
-- Uploaded files may leave many columns empty (PAN or GSTIN of a borrower who has none on file, a filing date for a missed return...).
-- So every column of the six data tables may be empty, except the ids that tie a row to its borrower and the one date a GSTR-3B must have.
do $$
declare r record;
begin
  for r in
    select c.table_name, c.column_name from information_schema.columns c
    where c.table_schema = 'public' and c.is_nullable = 'NO'
      and c.table_name in ('gstr1_summary', 'gstr1_invoices', 'gstr3b', 'bank_statement', 'cibil_accounts', 'cibil_monthly')
      and c.column_name not in ('source_id', 'borrower_id') and not (c.table_name = 'gstr3b' and c.column_name = 'due_date')
  loop
    execute format('alter table %I alter column %I drop not null', r.table_name, r.column_name);
  end loop;
end $$;

-- The name used to be unique across the whole table. Now it is unique inside one NBFC only.
do $$
declare c text;
begin
  for c in
    select con.conname from pg_constraint con
    where con.conrelid = 'public.borrowers'::regclass and con.contype = 'u'
      and array(select att.attname from unnest(con.conkey) k join pg_attribute att on att.attrelid = con.conrelid and att.attnum = k) = array['name']::name[]
  loop
    execute format('alter table borrowers drop constraint %I', c);
  end loop;
end $$;
drop index if exists borrowers_name_key;
create unique index if not exists borrowers_org_name  on borrowers (org_id, lower(name));
create unique index if not exists borrowers_org_gstin on borrowers (org_id, gstin) where gstin is not null;

-- B001, B002, ... one numbering for everyone, so a data row id (BANK-B006-00001) is never ambiguous.
create sequence if not exists borrower_seq;
select setval('borrower_seq', greatest(1, coalesce((select max(nullif(regexp_replace(borrower_id, '\D', '', 'g'), '')::int) from borrowers), 0)), (select count(*) > 0 from borrowers));

-- ============ what the officers decided (append-only) ============
create table if not exists decisions (
  id          text primary key,
  org_id      text not null references organisations (id),
  borrower_id text not null references borrowers (borrower_id),
  choice      text not null check (choice in ('dismiss', 'watch_list', 'call_borrower', 'escalate', 'limit_change')),
  note        text not null check (length(trim(note)) > 0),
  by_name     text, by_email text not null, role text not null,
  created_at  timestamptz not null default now()
);
create index if not exists decisions_org on decisions (org_id, created_at);
create or replace function decisions_are_final() returns trigger language plpgsql as $$
begin raise exception 'Decisions are a record: they cannot be changed or deleted.'; end $$;
drop trigger if exists decisions_no_edit on decisions;
create trigger decisions_no_edit before update or delete on decisions for each row execute function decisions_are_final();

-- ============ saved assessments (so a borrower is not paid for twice) ============
create table if not exists analysis_results (
  org_id      text not null references organisations (id),
  borrower_id text not null references borrowers (borrower_id) on delete cascade,
  config_key  text not null,                 -- which AI settings produced it
  result      jsonb not null,
  created_at  timestamptz not null default now(),
  primary key (borrower_id, config_key)
);

-- ============ which files were uploaded, by whom (an audit trail) ============
create table if not exists data_uploads (
  id          bigint generated always as identity primary key,
  org_id      text not null references organisations (id),
  borrower_id text not null references borrowers (borrower_id) on delete cascade,
  file_name   text not null,
  table_name  text not null,
  row_count   int  not null,
  uploaded_by text not null,
  uploaded_at timestamptz not null default now()
);
create index if not exists data_uploads_borrower on data_uploads (borrower_id);

-- ============ access-request flood guard (one row per request) ============
create table if not exists access_request_hits (
  id  bigint generated always as identity primary key,
  ip  text not null,
  at  timestamptz not null default now()
);
create index if not exists access_request_hits_ip on access_request_hits (ip, at);

-- ============ nobody but the backend can read or write ============
-- RLS on + no policy = the public API (anon / authenticated keys) sees nothing. The backend connects as the database owner, which bypasses it.
do $$
declare t text;
begin
  foreach t in array array['organisations', 'org_members', 'borrowers', 'gstr1_summary', 'gstr1_invoices', 'gstr3b', 'bank_statement',
                           'cibil_accounts', 'cibil_monthly', 'decisions', 'analysis_results', 'data_uploads', 'access_request_hits']
  loop
    execute format('alter table %I enable row level security', t);
    execute format('revoke all on %I from anon, authenticated', t);
  end loop;
end $$;
