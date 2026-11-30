-- Run on a disposable database after migrations; all fixtures are rolled back.
begin;
insert into auth.users (id, aud, role, email, raw_app_meta_data, raw_user_meta_data, created_at, updated_at)
values ('00000000-0000-4000-8000-0000000000f1', 'authenticated', 'authenticated', 'visibility@example.invalid', '{}'::jsonb, '{}'::jsonb, now(), now());
insert into public.profiles (id, display_name, role, active)
values ('00000000-0000-4000-8000-0000000000f1', 'Test route viewer', 'transportista', true);
insert into public.route_templates (id, name)
values ('10000000-0000-4000-8000-0000000000f1', 'Visibility test');
insert into public.route_template_stops (id, route_template_id, sequence, locality, latitude, longitude, client_visible)
values ('30000000-0000-4000-8000-0000000000f1', '10000000-0000-4000-8000-0000000000f1', 1, 'Template privado', 40, -3, false);
insert into public.route_meeting_points (id, name, locality, latitude, longitude, client_visible)
values ('40000000-0000-4000-8000-0000000000f1', 'Punto privado', 'Localidad privada', 40, -3, false);
insert into public.daily_routes (id, route_template_id, service_date, status)
values ('20000000-0000-4000-8000-0000000000f1', '10000000-0000-4000-8000-0000000000f1', current_date + 10, 'activa');
insert into public.daily_route_stops (id, daily_route_id, sequence, locality, latitude, longitude, client_visible)
values
  ('50000000-0000-4000-8000-0000000000f1', '20000000-0000-4000-8000-0000000000f1', 1, 'Localidad visible', 41, -4, true),
  ('50000000-0000-4000-8000-0000000000f2', '20000000-0000-4000-8000-0000000000f1', 2, 'Localidad privada', 40, -3, false);

set local role authenticated;
select set_config('request.jwt.claim.sub', '00000000-0000-4000-8000-0000000000f1', true);
do $$
begin
  if not exists (
    select 1 from public.list_public_transport_routes() route
    where route.id = '20000000-0000-4000-8000-0000000000f1'
      and route.localities = array['Localidad visible']::text[]
      and jsonb_array_length(route.stops) = 1
      and route.stops -> 0 ->> 'id' = '50000000-0000-4000-8000-0000000000f1'
  ) then raise exception 'Public route projection exposed or omitted an incorrect stop'; end if;

  if not exists (
    select 1 from public.list_upcoming_routes() route
    where route.id = '20000000-0000-4000-8000-0000000000f1'
      and route.localities = array['Localidad visible']::text[]
      and jsonb_array_length(route.stops) = 1
      and route.stops -> 0 ->> 'id' = '50000000-0000-4000-8000-0000000000f1'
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
rollback;
