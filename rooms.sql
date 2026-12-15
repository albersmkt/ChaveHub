begin;
set local search_path=chavehub;
select pg_advisory_xact_lock(290001);

do $$
declare
  n integer;
  room_row rooms%rowtype;
  key_row keys%rowtype;
  key_code text;
begin
  if exists(select from audit_logs where action='seed_rooms_1_29' and entity='completed') then
    return;
  end if;

  for n in 1..29 loop
    -- Recognize existing numbered rooms even with leading zeroes or custom codes.
    select * into room_row from rooms
      where trim(code) ~* ('^(sala *)?0*' || n || '$')
         or trim(name) ~* ('^sala *0*' || n || '$')
      order by (code=n::text) desc, code limit 1 for update;
    if not found then
      insert into rooms(code,name,description,kind,location,active,notes)
        values(n::text,'Sala ' || n,'','Sala de aula','',true,'')
        returning * into room_row;
      insert into audit_logs(actor,action,entity,after_data)
        values('Sistema','seed_rooms_1_29','rooms/' || room_row.code,to_jsonb(room_row));
    end if;

    if not room_row.active or exists(select from keys where room=room_row.code) then
      continue;
    end if;
    key_code := room_row.code;
    if exists(select from keys where code=key_code) then
      key_code := 'SALA-' || n;
    end if;
    insert into keys(code,name,room,slot,kind,state,notes)
      values(key_code,'Principal',room_row.code,'','Principal','Disponível','')
      returning * into key_row;
    insert into audit_logs(actor,action,entity,after_data)
      values('Sistema','seed_rooms_1_29','keys/' || key_row.code,to_jsonb(key_row));
  end loop;
  insert into audit_logs(actor,action,entity) values('Sistema','seed_rooms_1_29','completed');
end $$;
commit;
