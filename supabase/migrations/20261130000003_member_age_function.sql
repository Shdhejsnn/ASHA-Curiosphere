-- Recomputes age_years from date_of_birth for one household's members.
-- Called after the household form (F1) saves members entered with a date of birth.
create or replace function public.refresh_member_ages(p_household_id uuid)
returns void
language sql
security invoker
set search_path = public
as $$
  update public.members
     set age_years = extract(year from age(current_date, date_of_birth))::int
   where household_id = p_household_id
     and date_of_birth is not null;
$$;

grant execute on function public.refresh_member_ages(uuid) to anon, authenticated;
