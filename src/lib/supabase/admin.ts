import { createClient } from "@supabase/supabase-js";
import { SUPABASE_URL } from "./env";

/**
 * Cliente con la clave de servicio, solo para el servidor (RF-113: invitar usuarios).
 * Salta RLS: úsalo únicamente para lo que Auth no deja hacer de otra forma y después de
 * comprobar que quien llama es admin. La clave nunca lleva el prefijo NEXT_PUBLIC_.
 */
export function createServiceClient() {
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY ?? process.env.SUPABASE_SECRET_KEY;
  if (typeof window !== "undefined") throw new Error("El cliente de servicio solo se usa en el servidor");
  if (!SUPABASE_URL || !key) return null;
  return createClient(SUPABASE_URL, key, { auth: { persistSession: false, autoRefreshToken: false } });
}
