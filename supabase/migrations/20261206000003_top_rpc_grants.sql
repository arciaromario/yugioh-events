-- La migración de seguridad se escribió antes del top cut, así que su lista
-- explícita de RPC no incluía estas tres funciones nuevas. Se conceden aquí.
grant execute on function public.close_swiss(uuid, jsonb, jsonb) to authenticated;
grant execute on function public.correct_result(uuid, integer, integer) to authenticated;
grant execute on function public.drop_player(uuid, uuid, boolean) to authenticated;
