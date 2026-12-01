import { ArrowLeft } from "lucide-react";
import Link from "next/link";
import { redirect } from "next/navigation";
import { Avatar } from "@/components/Avatar";
import { PageHeader, linkClass } from "@/components/ui";
import { getSessionProfile } from "@/lib/supabase/server";
import type { Profile } from "@/lib/types";
import { UserActions } from "./UserActions";

/** User management (RF-04, RF-43): deactivate, reactivate and change role. */
export default async function UsuariosPage() {
  const { supabase, user, profile } = await getSessionProfile();
  if (profile?.role !== "admin") redirect("/perfil");

  const { data } = await supabase
    .from("profiles")
    .select("id, alias, display_name, avatar_url, role, is_active, elo, matches_played")
    .order("alias");
  const users = (data ?? []) as Profile[];
  const active = users.filter((u) => u.is_active);
  const inactive = users.filter((u) => !u.is_active);

  const list = (items: Profile[]) => (
    <ul className="divide-y divide-line border-y border-line">
      {items.map((u) => (
        <li key={u.id} className="flex flex-col gap-2 py-3">
          <div className="flex items-center gap-3">
            <Avatar alias={u.alias} url={u.avatar_url} />
            <div className="min-w-0 flex-1">
              <p className="flex items-center gap-2 font-semibold">
                <Link href={`/jugadores/${encodeURIComponent(u.alias)}`} className="truncate hover:underline">{u.alias}</Link>
                {u.role === "admin" && (
                  <span className="rounded-full bg-brand/12 px-2 py-0.5 text-xs font-semibold text-brand">Admin</span>
                )}
                {u.id === user!.id && <span className="text-xs font-normal text-mute">(tú)</span>}
              </p>
              <p className="truncate text-xs text-mute">
                {[u.display_name, `Elo ${u.elo}`, `${u.matches_played} partidas`].filter(Boolean).join(" · ")}
              </p>
            </div>
          </div>
          {u.id !== user!.id && <UserActions userId={u.id} alias={u.alias} active={u.is_active} role={u.role} />}
        </li>
      ))}
    </ul>
  );

  return (
    <div className="flex flex-col gap-6">
      <div>
        <Link href="/perfil/editar" className={linkClass}><ArrowLeft aria-hidden className="size-4" /> Editar perfil</Link>
        <PageHeader title="Usuarios" />
        <p className="-mt-2 text-sm text-mute">
          Una cuenta desactivada no puede entrar a la app, reservar puestos ni reportar resultados. Su historial y su Elo se conservan.
        </p>
      </div>
      <section aria-labelledby="sec-activos" className="flex flex-col gap-2">
        <h2 id="sec-activos" className="font-display text-xl font-bold tracking-tight">Activos <span className="text-mute tabular-nums">{active.length}</span></h2>
        {list(active)}
      </section>
      {inactive.length > 0 && (
        <section aria-labelledby="sec-inactivos" className="flex flex-col gap-2">
          <h2 id="sec-inactivos" className="font-display text-xl font-bold tracking-tight">Desactivados <span className="text-mute tabular-nums">{inactive.length}</span></h2>
          {list(inactive)}
        </section>
      )}
    </div>
  );
}
