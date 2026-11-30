-- Apply to the shared Supabase database before deploying the updated Edge Function.
-- Existing reservations are left untouched. Only reservations carrying a gite identifier
-- can be attributed to a gite; older unlabelled rows cannot be counted reliably.
begin;
create or replace function public.soulor_create_wellness_group(p_bookings jsonb)
returns jsonb language plpgsql security invoker set search_path = public, pg_temp as $$
declare
  booking jsonb;
  result jsonb;
  requested_date text;
  requested_gite text;
  already_booked integer;
begin
  if p_bookings is null or jsonb_typeof(p_bookings) <> 'array'
     or jsonb_array_length(p_bookings) not between 1 and 2 then
    return jsonb_build_object('success', false, 'code', 'invalid');
  end if;

  requested_date := p_bookings->0->>'date';
  requested_gite := p_bookings->0->>'gite';
  if requested_gite is null or requested_gite not in ('soum','tech','suyen','estaing')
     or requested_date is null
     or exists (
       select 1 from jsonb_array_elements(p_bookings) b
       where b->>'date' is distinct from requested_date
          or b->>'gite' is distinct from requested_gite
     ) then
    return jsonb_build_object('success', false, 'code', 'invalid');
  end if;

  -- Same transaction lock as slot creation and administrator restoration.
  perform pg_advisory_xact_lock(hashtextextended('soulor:reservation:wellness', 0));
  select count(*) into already_booked
  from public.kv_store_2b20b999 r
  where r.key like 'booking:%'
    and r.value->>'date' = requested_date
    and r.value->>'gite' = requested_gite
    and coalesce(r.value->>'status', 'accepted') not in ('cancelled','rejected');

  if already_booked + jsonb_array_length(p_bookings) > 2 then
    return jsonb_build_object('success', false, 'code', 'daily_limit');
  end if;

  for booking in select * from jsonb_array_elements(p_bookings) loop
    result := public.soulor_write_reservation('wellness', 'booking:'||(booking->>'id'), null, booking);
    if not (result->>'success')::boolean then
      raise exception using message='Slot unavailable', errcode='P0001';
    end if;
  end loop;
  return jsonb_build_object('success', true);
exception when sqlstate 'P0001' then
  -- A rejected slot rolls back every insert made earlier in this invocation.
  return jsonb_build_object('success', false, 'code', 'conflict');
end; $$;
revoke all on function public.soulor_create_wellness_group(jsonb) from public, anon, authenticated;
grant execute on function public.soulor_create_wellness_group(jsonb) to service_role;
commit;
