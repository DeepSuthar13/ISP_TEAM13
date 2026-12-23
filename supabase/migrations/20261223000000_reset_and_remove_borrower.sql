-- LoanGuard: reset or remove one borrower, and only two team roles (admin, analyst).
-- Run once in Supabase -> SQL Editor, after 20261222000000_remove_company.sql. Running it twice is harmless.
--
-- 1. Nobody can edit or delete a decision by hand. The backend may delete them only:
--      - when the super admin removes a whole company (loanguard.remove_company = its id), or
--      - when a borrower is reset or removed (loanguard.remove_borrower = '<company id>:<borrower id>').
create or replace function decisions_are_final() returns trigger language plpgsql as $$
begin
  if tg_op = 'DELETE' and (current_setting('loanguard.remove_company', true) = old.org_id
      or current_setting('loanguard.remove_borrower', true) = old.org_id || ':' || old.borrower_id) then return old; end if;
  raise exception 'Decisions are a record: they cannot be changed or deleted.';
end $$;

-- 2. The auditor role is gone. Anyone who was an auditor becomes an analyst.
update org_members set role = 'analyst' where role = 'auditor';
alter table org_members drop constraint if exists org_members_role_check;
alter table org_members add constraint org_members_role_check check (role in ('admin', 'analyst'));
