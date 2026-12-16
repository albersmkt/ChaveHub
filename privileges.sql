-- Opcional. Execute como proprietário após criar o papel de login
-- chavehub_app no provedor, em banco exclusivo do ChaveHub.
begin;
revoke all on schema chavehub from public;
grant usage on schema chavehub to chavehub_app;
grant select on all tables in schema chavehub to chavehub_app;
grant usage on all sequences in schema chavehub to chavehub_app;
grant insert,update on chavehub.employees,chavehub.keys,chavehub.rooms,
 chavehub.transactions,chavehub.admin_users,chavehub.attempts to chavehub_app;
grant update on chavehub.settings,chavehub.shifts to chavehub_app;
grant insert,delete on chavehub.sessions to chavehub_app;
grant insert on chavehub.audit_logs,chavehub.notifications,chavehub.incidents to chavehub_app;
grant delete on chavehub.rooms,chavehub.keys to chavehub_app;
grant insert,update on chavehub.counter_code to chavehub_app;
grant insert,delete on chavehub.portal_access to chavehub_app;
grant update (resolved_at,resolved_by) on chavehub.incidents to chavehub_app;
commit;
