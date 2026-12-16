-- Somente os relatos vinculados a movimentações geram alertas no painel.
alter table chavehub.incidents
  add column if not exists movement int references chavehub.transactions(id),
  add column if not exists resolved_at timestamptz,
  add column if not exists resolved_by text references chavehub.admin_users(email);
