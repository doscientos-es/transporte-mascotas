-- Run on a disposable database after migrations; all fixtures are rolled back.
begin;
insert into auth.users (id, aud, role, email, raw_app_meta_data, raw_user_meta_data, created_at, updated_at)
values ('00000000-0000-4000-8000-0000000000f1', 'authenticated', 'authenticated', 'visibility@example.invalid', '{}'::jsonb, '{}'::jsonb, now(), now());
insert into public.profiles (id, display_name, role, active)
values ('00000000-0000-4000-8000-0000000000f1', 'Test route viewer', 'transportista', true)
on conflict (id) do update set display_name=excluded.display_name, role=excluded.role, active=excluded.active;
insert into public.route_templates (id, name)
values ('10000000-0000-4000-8000-0000000000f1', 'Visibility test');
insert into public.route_template_stops (id, route_template_id, sequence, locality, latitude, longitude, client_visible)
values ('30000000-0000-4000-8000-0000000000f1', '10000000-0000-4000-8000-0000000000f1', 1, 'Template privado', 40, -3, false);
insert into public.route_meeting_points (id, name, locality, latitude, longitude, client_visible)
values ('40000000-0000-4000-8000-0000000000f1', 'Punto privado', 'Localidad privada', 40, -3, false);
insert into public.daily_routes (id, route_template_id, service_date, start_time, status)
values ('20000000-0000-4000-8000-0000000000f1', '10000000-0000-4000-8000-0000000000f1', current_date + 10, '23:30', 'activa');
insert into public.daily_route_stops (id, daily_route_id, sequence, locality, latitude, longitude, client_visible, minutes_to_next, dwell_minutes)
values
  ('50000000-0000-4000-8000-0000000000f1', '20000000-0000-4000-8000-0000000000f1', 1, 'Privada inicial', 40, -3, false, 35, 10),
  ('50000000-0000-4000-8000-0000000000f2', '20000000-0000-4000-8000-0000000000f1', 2, 'Madrid', 41, -4, true, 30, 10),
  ('50000000-0000-4000-8000-0000000000f3', '20000000-0000-4000-8000-0000000000f1', 3, 'Privada intermedia', 40, -3, false, 40, 15),
  ('50000000-0000-4000-8000-0000000000f4', '20000000-0000-4000-8000-0000000000f1', 4, 'Barcelona', 41, -4, true, 10, 10),
  ('50000000-0000-4000-8000-0000000000f5', '20000000-0000-4000-8000-0000000000f1', 5, 'Privada final', 40, -3, false, 0, 15);

-- Inserts that omit the optional flag keep all customer stops visible.
insert into public.route_meeting_points (id, name, locality, latitude, longitude)
values ('40000000-0000-4000-8000-0000000000e1', 'Punto por defecto', 'Localidad por defecto', 40, -3);
insert into public.route_template_stops (id, route_template_id, sequence, locality, latitude, longitude)
values ('30000000-0000-4000-8000-0000000000e1', '10000000-0000-4000-8000-0000000000f1', 2, 'Plantilla por defecto', 40, -3);
insert into public.daily_routes (id, route_template_id, service_date, status)
values ('20000000-0000-4000-8000-0000000000e1', '10000000-0000-4000-8000-0000000000f1', current_date + 12, 'activa');
insert into public.daily_route_stops (id, daily_route_id, sequence, locality, latitude, longitude)
values ('50000000-0000-4000-8000-0000000000e1', '20000000-0000-4000-8000-0000000000e1', 1, 'Visible por defecto', 40, -3);

do $$
begin
  if not (select client_visible from public.route_meeting_points where id = '40000000-0000-4000-8000-0000000000e1')
    or not (select client_visible from public.route_template_stops where id = '30000000-0000-4000-8000-0000000000e1')
    or not (select client_visible from public.daily_route_stops where id = '50000000-0000-4000-8000-0000000000e1')
  then raise exception 'New meeting points and route stops must be visible by default'; end if;
end;
$$;

set local role authenticated;
select set_config('request.jwt.claim.sub', '00000000-0000-4000-8000-0000000000f1', true);
do $$
begin
  if not exists (
    select 1 from public.list_public_transport_routes() route
    where route.id = '20000000-0000-4000-8000-0000000000f1'
      and route.localities = array['Madrid','Barcelona']::text[]
      and jsonb_array_length(route.stops) = 2
      and route.stops -> 0 ->> 'id' = '50000000-0000-4000-8000-0000000000f2'
      and route.stops -> 1 ->> 'id' = '50000000-0000-4000-8000-0000000000f4'
      and route.stops -> 0 -> 'arrivalOffsetMinutes' = '45'::jsonb
      and route.stops -> 1 -> 'arrivalOffsetMinutes' = '140'::jsonb
      and route.end_date = current_date + 11
  ) then raise exception 'Public route projection exposed or omitted an incorrect stop'; end if;

  if not exists (
    select 1 from public.list_upcoming_routes() route
    where route.id = '20000000-0000-4000-8000-0000000000f1'
      and route.localities = array['Madrid','Barcelona']::text[]
      and jsonb_array_length(route.stops) = 2
      and route.stops -> 0 ->> 'id' = '50000000-0000-4000-8000-0000000000f2'
      and route.stops -> 1 ->> 'id' = '50000000-0000-4000-8000-0000000000f4'
      and route.stops -> 0 -> 'arrivalOffsetMinutes' = '45'::jsonb
      and route.stops -> 1 -> 'arrivalOffsetMinutes' = '140'::jsonb
      and route.end_date = current_date + 11
  ) then raise exception 'Authenticated route projection exposed or omitted an incorrect stop'; end if;

  if exists (select 1 from public.route_meeting_points where id = '40000000-0000-4000-8000-0000000000f1') then
    raise exception 'Customer can read the saved meeting-point catalogue';
  end if;
  if exists (select 1 from public.route_template_stops where id = '30000000-0000-4000-8000-0000000000f1') then
    raise exception 'Customer can read a private template stop directly';
  end if;

  if exists (select 1 from public.daily_route_stops where daily_route_id = '20000000-0000-4000-8000-0000000000f1') then
    raise exception 'Unassigned user can read route stops directly';
  end if;
end;
$$;
-- Check the public endpoint under the actual anonymous role as well.
reset role;
set local role anon;
do $$
begin
  if not exists (
    select 1 from public.list_public_transport_routes() route
    where route.id = '20000000-0000-4000-8000-0000000000f1'
      and route.localities = array['Madrid','Barcelona']::text[]
      and jsonb_array_length(route.stops) = 2
      and route.stops -> 0 -> 'arrivalOffsetMinutes' = '45'::jsonb
      and route.stops -> 1 -> 'arrivalOffsetMinutes' = '140'::jsonb
  ) then raise exception 'Anonymous route projection leaked an internal stop or lost timing'; end if;

  if has_function_privilege('public.list_upcoming_routes()', 'EXECUTE') then
    raise exception 'Anonymous role was granted the authenticated endpoint';
  end if;
end;
$$;
rollback;
