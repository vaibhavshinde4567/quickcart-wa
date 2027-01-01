create or replace function public.get_public_shop_rating_summary(p_shop_id uuid)
returns table(average_rating numeric, review_count bigint)
language sql
stable
security definer
set search_path = ''
as $$
  select
    coalesce(round(avg(f.rating)::numeric, 1), 0::numeric) as average_rating,
    count(f.id)::bigint as review_count
  from public.shops s
  left join public.order_feedback f on f.shop_id = s.id
  where s.id = p_shop_id
    and s.is_published = true;
$$;

revoke all on function public.get_public_shop_rating_summary(uuid) from public, anon, authenticated;
grant execute on function public.get_public_shop_rating_summary(uuid) to service_role;
