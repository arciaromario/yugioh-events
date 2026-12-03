import { Settings2, Trophy } from "lucide-react";
import Link from "next/link";
import { ActionButton } from "@/components/ActionButton";
import { StatusPill } from "@/components/StatusPill";
import { AreaHeader, Empty, buttonClass, inputClass } from "@/components/ui";
import { formatDateTime } from "@/lib/datetime";
import { loadManagedTournaments, statusLine } from "@/lib/manage";
import { getSessionProfile } from "@/lib/supabase/server";
import { STATUS_LABEL, type TournamentStatus } from "@/lib/types";
import { cancelAnyTournament } from "./actions";
import { TransferOwner } from "./TransferOwner";

const STATUSES = Object.keys(STATUS_LABEL) as TournamentStatus[];

/**
 * Supervisión de torneos (RF-74): todos los de todos los organizadores, con filtros por
 * estado y organizador. Desde aquí se entra en su gestión, se pasa la propiedad o se cancela.
 */
export default async function AdminTorneosPage({ searchParams }: { searchParams: Promise<{ estado?: string; organizador?: string }> }) {
  const { estado = "", organizador = "" } = await searchParams;
  const { supabase, profile } = await getSessionProfile();
  const [all, { data: orgs }] = await Promise.all([
    loadManagedTournaments(supabase, { userId: profile!.id, onlyMine: false, statuses: STATUSES.includes(estado as TournamentStatus) ? [estado] : undefined }),
    supabase.from("profiles").select("id, alias").in("role", ["organizer", "admin"]).eq("is_active", true).order("alias"),
  ]);
  const organizers = (orgs ?? []) as { id: string; alias: string }[];
  const tournaments = organizador ? all.filter((t) => t.owner?.id === organizador) : all;
  // Para filtrar también por dueños que ya no tienen el rol.
  const ownerOptions = new Map(organizers.map((o) => [o.id, o.alias]));
  for (const t of all) if (t.owner) ownerOptions.set(t.owner.id, t.owner.alias);

  return (
    <>
      <AreaHeader title="Torneos">Todos los torneos de todos los organizadores.</AreaHeader>

      <form className="mb-5 grid grid-cols-2 gap-2 sm:grid-cols-[minmax(0,1fr)_minmax(0,1fr)_auto]">
        <label>
          <span className="sr-only">Estado</span>
          <select name="estado" defaultValue={estado} className={inputClass}>
            <option value="">Todos los estados</option>
            {STATUSES.map((s) => <option key={s} value={s}>{STATUS_LABEL[s]}</option>)}
          </select>
        </label>
        <label>
          <span className="sr-only">Organizador</span>
          <select name="organizador" defaultValue={organizador} className={inputClass}>
            <option value="">Todos los organizadores</option>
            {[...ownerOptions].sort((a, b) => a[1].localeCompare(b[1])).map(([id, alias]) => <option key={id} value={id}>{alias}</option>)}
          </select>
        </label>
        <button className={`${buttonClass("secondary")} col-span-2 sm:col-span-1`}>Filtrar</button>
      </form>

      <p className="mb-2 text-sm text-mute" role="status">
        {tournaments.length} {tournaments.length === 1 ? "torneo" : "torneos"}
        {(estado || organizador) && <> · <Link href="/admin/torneos" className="font-semibold text-brand underline">Quitar filtros</Link></>}
      </p>

      {tournaments.length === 0 ? (
        <Empty icon={Trophy} title="Ningún torneo coincide">Prueba con otro estado u organizador.</Empty>
      ) : (
        <ul className="divide-y divide-line rounded-xl border border-line">
          {tournaments.map((t) => {
            const preStart = ["draft", "published", "registration_closed"].includes(t.status);
            return (
              <li key={t.id} className="flex flex-col gap-3 px-4 py-3">
                <div className="min-w-0">
                  <p className="flex flex-wrap items-center gap-2">
                    <span className="truncate font-semibold">{t.name}</span>
                    <StatusPill status={t.status} />
                  </p>
                  <p className="text-xs text-mute">
                    {formatDateTime(t.starts_at)} · {statusLine(t, formatDateTime(t.registration_deadline))} · Dueño: {t.owner?.alias ?? "sin dueño"}
                  </p>
                </div>
                <div className="flex flex-wrap items-start gap-2">
                  <Link href={`/organizar/torneos/${t.id}`} className={`${buttonClass("secondary")} min-h-11 px-3 text-sm`}>
                    <Settings2 aria-hidden className="size-4" /> Gestionar
                  </Link>
                  {t.status !== "cancelled" && (
                    <TransferOwner id={t.id} name={t.name} ownerId={t.owner?.id ?? null} candidates={organizers} />
                  )}
                  {preStart && (
                    <ActionButton small icon="cancel" variant="danger-outline" label="Cancelar"
                      action={cancelAnyTournament.bind(null, t.id)}
                      confirm={{ text: `¿Cancelar «${t.name}»? Se avisa a los inscritos y no se puede deshacer.`, cta: "Sí, cancelar" }} />
                  )}
                </div>
              </li>
            );
          })}
        </ul>
      )}
    </>
  );
}
