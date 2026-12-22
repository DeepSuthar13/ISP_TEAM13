-- LoanGuard: let the super admin remove a company completely.
-- Run once in Supabase -> SQL Editor (after 20261221000000_loanguard_app.sql). Running it twice is harmless.
--
-- Decisions stay append-only: nobody can edit or delete one. The only exception is removing a whole company,
-- which the backend does inside one transaction after setting loanguard.remove_company to that company's id.
create or replace function decisions_are_final() returns trigger language plpgsql as $$
begin
  if tg_op = 'DELETE' and current_setting('loanguard.remove_company', true) = old.org_id then return old; end if;
  raise exception 'Decisions are a record: they cannot be changed or deleted.';
end $$;
