import { Plus } from "lucide-react";
import Link from "next/link";
import { Card, Empty, PageHeader, buttonClass } from "@/components/ui";
import { getSessionProfile } from "@/lib/supabase/server";
import { STATUS_LABEL, type Tournament } from "@/lib/types";

const TABS = {
  proximos: { label: "Próximos", statuses: ["draft", "published", "registration_closed"] },
  "en-curso": { label: "En curso", statuses: ["swiss", "top_cut"] },
  finalizados: { label: "Finalizados", statuses: ["finished", "cancelled"] },
} as const;
type Tab = keyof typeof TABS;

export default async function TorneosPage({ searchParams }: { searchParams: Promise<{ tab?: string }> }) {
  const { tab: raw } = await searchParams;
  const tab: Tab = raw && raw in TABS ? (raw as Tab) : "proximos";
  const { supabase, profile } = await getSessionProfile();

  const { data } = await supabase
    .from("tournaments")
    .select("*, registrations(count)")
    .in("status", [...TABS[tab].statuses])
    .eq("registrations.status", "confirmed")
    .order("starts_at", { ascending: tab === "proximos" });
  const tournaments = (data ?? []) as (Tournament & { registrations: { count: number }[] })[];

  return (
    <>
      <PageHeader
        title="Torneos"
        action={profile?.role === "admin" && (
          <Link href="/admin" className={`${buttonClass()} px-3 text-sm`}><Plus aria-hidden className="size-4" /> Nuevo</Link>
        )}
      />
      <nav aria-label="Filtrar torneos" className="mb-4 grid grid-cols-3 rounded-lg bg-card p-1 text-sm font-semibold">
        {(Object.keys(TABS) as Tab[]).map((t) => (
          <Link key={t} href={`/torneos?tab=${t}`} aria-current={t === tab ? "page" : undefined}
            className={`flex min-h-11 items-center justify-center rounded-md ${t === tab ? "bg-bg text-ink shadow-sm" : "text-mute"}`}>
            {TABS[t].label}
          </Link>
        ))}
      </nav>
      {tournaments.length === 0 ? (
        <Empty>No hay torneos aquí todavía.</Empty>
      ) : (
        <ul className="flex flex-col gap-3">
          {tournaments.map((t) => (
            <li key={t.id}>
              <Link href={`/torneos/${t.id}`}>
                <Card>
                  <div className="flex items-start justify-between gap-3">
                    <h2 className="font-display text-lg font-bold leading-tight">{t.name}</h2>
                    <span className="shrink-0 text-sm font-semibold tabular-nums text-brand">
                      {t.registrations[0]?.count ?? 0}/{t.capacity}
                    </span>
                  </div>
                  <p className="mt-1 text-sm text-mute">
                    {new Date(t.starts_at).toLocaleString("es", { dateStyle: "medium", timeStyle: "short" })}
                    {t.location ? ` · ${t.location}` : ""}
                  </p>
                  <p className="mt-2 text-sm">{t.game_format} · Bo{t.best_of} · {STATUS_LABEL[t.status]}</p>
                </Card>
              </Link>
            </li>
          ))}
        </ul>
      )}
    </>
  );
}
