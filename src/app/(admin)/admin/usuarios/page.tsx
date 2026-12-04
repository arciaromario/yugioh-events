import { ChevronRight, Search, UserPlus, UsersRound } from "lucide-react";
import Link from "next/link";
import { Avatar } from "@/components/Avatar";
import { Fab } from "@/components/Fab";
import { AreaHeader, Empty, buttonClass, inputClass } from "@/components/ui";
import { getSessionProfile } from "@/lib/supabase/server";
import { ROLE_LABEL, type Profile, type UserRole } from "@/lib/types";

type Account = { id: string; email: string | null };

const ROLE_FILTERS: { value: "" | UserRole; label: string }[] = [
  { value: "", label: "Todos los roles" }, { value: "player", label: "Jugadores" },
  { value: "organizer", label: "Organizadores" }, { value: "admin", label: "Admins" },
];
const STATE_FILTERS = [
  { value: "", label: "Activos y desactivados" }, { value: "activos", label: "Activos" }, { value: "desactivados", label: "Desactivados" },
];

/** Usuarios (RF-73): buscador por alias o email y filtros por rol y estado. */
export default async function UsuariosPage({ searchParams }: { searchParams: Promise<{ q?: string; rol?: string; estado?: string }> }) {
  const { q = "", rol = "", estado = "" } = await searchParams;
  const { supabase, user } = await getSessionProfile();

  const [{ data }, { data: accounts }] = await Promise.all([
    supabase.from("profiles").select("id, alias, display_name, avatar_url, role, is_active, elo, matches_played").order("alias"),
    supabase.rpc("admin_user_accounts"),
  ]);
  const emails = new Map(((accounts ?? []) as Account[]).map((a) => [a.id, a.email ?? ""]));
  const term = q.trim().toLowerCase();
  const users = ((data ?? []) as Profile[]).filter((u) =>
    (!term || u.alias.toLowerCase().includes(term) || (u.display_name ?? "").toLowerCase().includes(term)
      || (emails.get(u.id) ?? "").toLowerCase().includes(term))
    && (!rol || u.role === rol)
    && (!estado || (estado === "activos" ? u.is_active : !u.is_active)));
  const filtered = Boolean(term || rol || estado);

  return (
    <>
      <AreaHeader title="Usuarios">
        Invita a gente nueva, y cambia el rol o desactiva una cuenta desde su ficha. Una cuenta desactivada no puede entrar, reservar ni reportar; su historial y su Elo se conservan.
      </AreaHeader>

      <form role="search" className="mb-5 grid grid-cols-2 gap-2 sm:grid-cols-[minmax(0,1fr)_auto_auto_auto]">
        <label className="col-span-2 sm:col-span-1">
          <span className="sr-only">Buscar por alias, nombre o email</span>
          <input name="q" type="search" defaultValue={q} placeholder="Alias, nombre o email" className={inputClass} />
        </label>
        <label>
          <span className="sr-only">Rol</span>
          <select name="rol" defaultValue={rol} className={inputClass}>
            {ROLE_FILTERS.map((f) => <option key={f.value} value={f.value}>{f.label}</option>)}
          </select>
        </label>
        <label>
          <span className="sr-only">Estado</span>
          <select name="estado" defaultValue={estado} className={inputClass}>
            {STATE_FILTERS.map((f) => <option key={f.value} value={f.value}>{f.label}</option>)}
          </select>
        </label>
        <button className={`${buttonClass("secondary")} col-span-2 sm:col-span-1`}><Search aria-hidden className="size-4" /> Buscar</button>
      </form>

      <p className="mb-2 text-sm text-mute" role="status">
        {users.length} {users.length === 1 ? "usuario" : "usuarios"}
        {filtered && <> · <Link href="/admin/usuarios" className="font-semibold text-brand underline">Quitar filtros</Link></>}
      </p>

      {users.length === 0 ? (
        <Empty icon={UsersRound} title="Nadie coincide">Prueba con otra parte del alias o del email, o quita los filtros.</Empty>
      ) : (
        <ul className="divide-y divide-line rounded-xl border border-line">
          {users.map((u) => (
            <li key={u.id}>
              <Link href={`/admin/usuarios/${u.id}`} className="flex min-h-16 items-center gap-3 px-4 py-2 hover:bg-card">
                <Avatar alias={u.alias} url={u.avatar_url} />
                <span className="min-w-0 flex-1">
                  <span className="flex flex-wrap items-center gap-2">
                    <span className={`truncate font-semibold ${u.is_active ? "" : "text-mute line-through decoration-1"}`}>{u.alias}</span>
                    {u.role !== "player" && (
                      <span className="rounded-full bg-brand-solid/10 px-2 py-0.5 text-xs font-semibold text-brand">{ROLE_LABEL[u.role]}</span>
                    )}
                    {!u.is_active && <span className="rounded-full bg-danger/10 px-2 py-0.5 text-xs font-semibold text-danger">Desactivada</span>}
                    {u.id === user!.id && <span className="text-xs text-mute">(tú)</span>}
                  </span>
                  <span className="block truncate text-xs text-mute">
                    {[emails.get(u.id), `Elo ${u.elo}`, `${u.matches_played} partidas`].filter(Boolean).join(" · ")}
                  </span>
                </span>
                <ChevronRight aria-hidden className="size-4 shrink-0 text-mute" />
              </Link>
            </li>
          ))}
        </ul>
      )}
      <Fab href="/admin/usuarios/nuevo" label="Invitar usuario" icon={UserPlus} />
    </>
  );
}
