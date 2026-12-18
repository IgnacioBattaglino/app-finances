-- 0065: el "hoy" de las categorías más usadas es el de Argentina, no el de UTC.
--
-- La 0058 dejó `p_today date default current_date`. En Supabase la zona de la
-- sesión es UTC, así que entre las 21:00 y las 24:00 argentinas `current_date`
-- ya es el día siguiente: un movimiento cargado "hoy" a la noche no contaba
-- hasta el otro día y la ventana de 90 días se corría uno. La app es argentina
-- (pesos, MEP), así que el default pasa a la fecha de Buenos Aires.
--
-- Es la misma función de la 0058; solo cambia el valor por omisión. La firma no
-- cambia, así que `create or replace` conserva los permisos y quien la llama con
-- `p_today` explícito (la app nativa) no se entera.

create or replace function public.get_top_categories(
  p_kind text,
  p_limit int default 6,
  p_today date default (now() at time zone 'America/Argentina/Buenos_Aires')::date
)
returns table (id uuid, name text, kind text, "position" int, uses bigint)
language sql
stable
security invoker
set search_path = public
as $$
  with usage as (
    select t.category_id, count(*) as uses
    from transactions t
    where t.kind = p_kind
      and t.date >= p_today - 90
      and t.date <= p_today
    group by t.category_id
  ),
  chosen as (
    select c.id, c.name, c.kind, c.position, coalesce(u.uses, 0) as uses
    from categories c
    left join usage u on u.category_id = c.id
    where c.kind = p_kind and not c.is_system and not c.is_archived
    order by coalesce(u.uses, 0) desc, c.position, c.name, c.id
    limit p_limit
  )
  select id, name, kind, position, uses
  from chosen
  order by position, name, id;
$$;

revoke all on function public.get_top_categories(text, int, date) from public, anon;
grant execute on function public.get_top_categories(text, int, date) to authenticated;

-- ── Verificación (solo lectura, correr después de aplicar) ─────────────────
-- Tiene que devolver true: el valor por omisión ya no es current_date.
--
--   select pg_get_function_arguments(oid) like '%Buenos_Aires%'
--   from pg_proc where oid = 'public.get_top_categories(text, int, date)'::regprocedure;
