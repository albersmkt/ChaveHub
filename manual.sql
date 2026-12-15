-- Permite um responsável externo sem criar matrícula fictícia.
begin;
set local search_path=chavehub;
select pg_advisory_xact_lock(290003);
do $$
declare
  previous_check name;
begin
  if exists (select from pg_constraint where conrelid='transactions'::regclass
    and conname='manual_custody') then return; end if;

  select conname into strict previous_check from pg_constraint
    where conrelid='transactions'::regclass and contype='c'
      and pg_get_constraintdef(oid) like '%finished IS NULL%returned_by IS NULL%';
  execute format('alter table transactions drop constraint %I', previous_check);
  alter table transactions
    alter column employee drop not null,
    add column purpose text,
    add column issued_by text references admin_users(email),
    add column returned_name text,
    add constraint manual_custody check (
      ((purpose is null and issued_by is null and employee is not null)
        or (issued_by is not null and coalesce(length(trim(purpose)),0)>0
          and coalesce(length(trim(holder)),0)>0))
      and ((finished is null and returned_by is null and returned_name is null)
        or (finished is not null and num_nonnulls(returned_by,returned_name)=1
          and (returned_name is null or (employee is null and length(trim(returned_name))>0))))
    );
end $$;
commit;
