create table if not exists chavehub.counter_code(
 id int primary key check(id=1),
 digits text not null,
 expires timestamptz not null
);
create table if not exists chavehub.portal_access(
 token text primary key,
 expires timestamptz not null
);
create index if not exists portal_expiry on chavehub.portal_access(expires);
