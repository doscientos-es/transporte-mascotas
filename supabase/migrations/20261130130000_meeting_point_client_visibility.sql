alter table public.route_meeting_points
  add column client_visible boolean not null default false;

alter table public.route_template_stops
  add column client_visible boolean not null default true;

alter table public.daily_route_stops
  add column client_visible boolean not null default true;

-- The saved-point catalogue and templates are administration data. Customers
-- consume route stop projections through the RPCs below, not these tables.
drop policy if exists "meeting points staff read" on public.route_meeting_points;
create policy "meeting points admin read" on public.route_meeting_points
  for select to authenticated using (public.is_admin());

drop policy if exists "template stops read" on public.route_template_stops;
create policy "template stops admin read" on public.route_template_stops
  for select to authenticated using (public.is_admin());

create or replace function public.list_upcoming_routes()
returns table (
  id uuid,
  service_date date,
  start_time time,
  route_direction text,
  template_name text,
  template_color text,
  localities text[],
  stops jsonb,
  end_date date
)
language sql
stable
security definer
set search_path = ''
as $$
  select route.id,
         route.service_date,
         route.start_time,
         route.route_direction,
         coalesce(template.name, ''),
         coalesce(template.color, ''),
         coalesce((
           select array_agg(stop.locality order by stop.sequence)
           from public.daily_route_stops stop
           where stop.daily_route_id = route.id and stop.client_visible
         ), '{}'),
         coalesce((
           select jsonb_agg(jsonb_build_object(
             'id', stop.id,
             'locality', stop.locality,
             'place', coalesce(stop.meeting_point, ''),
             'mapUrl', coalesce(stop.map_url, ''),
             'minutes', coalesce(stop.minutes_to_next, 0),
             'dwellMinutes', coalesce(stop.dwell_minutes, 0),
             'arrivalOffsetMinutes', stop.arrival_offset_minutes,
             'alias', coalesce(stop.stop_alias, ''),
             'street', coalesce(stop.street, ''),
             'streetNumber', coalesce(stop.street_number, ''),
             'floor', coalesce(stop.floor, ''),
             'postalCode', coalesce(stop.postal_code, ''),
             'province', coalesce(stop.province, ''),
             'country', coalesce(stop.country, 'España'),
             'latitude', stop.latitude,
             'longitude', stop.longitude
           ) order by stop.sequence)
           from (
             -- Count every physical leg and dwell before filtering customer-visible rows.
             select physical_stop.*,
                    coalesce(sum(coalesce(physical_stop.minutes_to_next, 0)
                               + coalesce(physical_stop.dwell_minutes, 0)) over (
                      order by physical_stop.sequence rows between unbounded preceding and 1 preceding
                    ), 0) as arrival_offset_minutes
             from public.daily_route_stops physical_stop
             where physical_stop.daily_route_id = route.id
           ) stop
           where stop.client_visible
         ), '[]'::jsonb),
         greatest(route.service_date, public.route_end_date(route.id))
  from public.daily_routes route
  left join public.route_templates template on template.id = route.route_template_id
  where auth.uid() is not null
    and route.status = 'activa'
    and route.service_date >= current_date
  order by route.service_date;
$$;

revoke all on function public.list_upcoming_routes() from public, anon;
grant execute on function public.list_upcoming_routes() to authenticated;

create or replace function public.list_public_transport_routes()
returns table (
  id uuid,
  service_date date,
  start_time time,
  route_direction text,
  template_name text,
  template_color text,
  localities text[],
  stops jsonb,
  end_date date
)
language sql
stable
security definer
set search_path = ''
as $$
  select route.id,
         route.service_date,
         route.start_time,
         route.route_direction,
         coalesce(template.name, ''),
         coalesce(template.color, ''),
         coalesce((
           select array_agg(stop.locality order by stop.sequence)
           from public.daily_route_stops stop
           where stop.daily_route_id = route.id and stop.client_visible
         ), '{}'),
         coalesce((
           select jsonb_agg(jsonb_build_object(
             'id', stop.id,
             'locality', stop.locality,
             'latitude', stop.latitude,
             'longitude', stop.longitude,
             'minutes', coalesce(stop.minutes_to_next, 0),
             'dwellMinutes', coalesce(stop.dwell_minutes, 0),
             'arrivalOffsetMinutes', stop.arrival_offset_minutes
           ) order by stop.sequence)
           from (
             -- Count every physical leg and dwell before filtering customer-visible rows.
             select physical_stop.*,
                    coalesce(sum(coalesce(physical_stop.minutes_to_next, 0)
                               + coalesce(physical_stop.dwell_minutes, 0)) over (
                      order by physical_stop.sequence rows between unbounded preceding and 1 preceding
                    ), 0) as arrival_offset_minutes
             from public.daily_route_stops physical_stop
             where physical_stop.daily_route_id = route.id
           ) stop
           where stop.client_visible
         ), '[]'::jsonb),
         greatest(route.service_date, public.route_end_date(route.id))
  from public.daily_routes route
  left join public.route_templates template on template.id = route.route_template_id
  where route.status = 'activa'
    and route.service_date >= current_date
  order by route.service_date;
$$;

revoke all on function public.list_public_transport_routes() from public, anon, authenticated;
grant execute on function public.list_public_transport_routes() to anon, authenticated;

notify pgrst, 'reload schema';
