import { signOut } from "@/app/actions";
import { Card, PageHeader } from "@/components/ui";
import { getSessionProfile } from "@/lib/supabase/server";
import type { Profile } from "@/lib/types";
import { ProfileForm } from "./ProfileForm";

export default async function PerfilPage() {
  const { supabase, user, profile } = await getSessionProfile();
  const p = profile as Profile;
  const { data: history } = await supabase
    .from("elo_history")
    .select("delta, elo_after, created_at")
    .eq("player_id", user!.id)
    .order("created_at", { ascending: false })
    .limit(10);

  return (
    <>
      <PageHeader title={p.alias} />
      <div className="mb-4 grid grid-cols-3 gap-2 text-center">
        {[["Elo", p.elo], ["Máximo", p.peak_elo], ["Partidas", p.matches_played]].map(([label, value]) => (
          <Card key={label as string} className="p-3">
            <p className="font-display text-2xl font-bold tabular-nums">{value}</p>
            <p className="text-xs text-mute">{label}</p>
          </Card>
        ))}
      </div>
      {history && history.length > 0 && (
        <p className="mb-4 text-sm text-mute">
          Últimas partidas:{" "}
          {history.map((h, i) => (
            <span key={i} className={`mr-2 font-semibold tabular-nums ${h.delta >= 0 ? "text-green-700" : "text-red-600"}`}>
              {h.delta >= 0 ? "+" : ""}{h.delta}
            </span>
          ))}
        </p>
      )}
      <ProfileForm profile={p} />
      <form action={signOut} className="mt-6">
        <button className="min-h-11 w-full rounded-lg border border-line font-semibold text-mute">Cerrar sesión</button>
      </form>
    </>
  );
}
