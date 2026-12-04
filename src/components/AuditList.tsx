import Link from "next/link";
import { auditChanges, describeAudit, type AuditEntry } from "@/lib/audit";
import { formatDateTime } from "@/lib/datetime";

/**
 * Lista de entradas del historial de un torneo o de la bitácora de administración
 * (RF-69, RF-78): quién, qué y cuándo, con el valor anterior y el nuevo si cambió algo.
 * La bitácora es solo del admin, así que cada torneo enlaza a su página en el panel.
 */
export function AuditList({ entries, names, showTournament = false }: {
  entries: AuditEntry[];
  names: Map<string, string>;
  showTournament?: boolean;
}) {
  return (
    <ol className="divide-y divide-line rounded-xl border border-line">
      {entries.map((e) => {
        const changes = auditChanges(e);
        return (
          <li key={e.id} className="flex flex-col gap-1 px-4 py-3 text-sm">
            <p>
              <b>{(e.actor_id && names.get(e.actor_id)) ?? "Una cuenta borrada"}</b>{" "}
              <span>{describeAudit(e, names).replace(/^./, (c) => c.toLowerCase())}</span>
            </p>
            <p className="text-xs text-mute">
              <time dateTime={e.created_at}>{formatDateTime(e.created_at)}</time>
              {showTournament && e.tournament_id && e.tournament && (
                <> · <Link href={`/admin/torneos/${e.tournament_id}`} className="font-semibold text-brand hover:underline">{e.tournament.name}</Link></>
              )}
            </p>
            {changes.length > 0 && (
              <dl className="mt-1 grid grid-cols-[auto_minmax(0,1fr)] gap-x-3 gap-y-0.5 rounded-lg bg-card px-3 py-2 text-xs">
                {changes.map((c) => (
                  <div key={c.field} className="contents">
                    <dt className="text-mute">{c.field}</dt>
                    <dd className="break-words"><span className="text-mute line-through decoration-1">{c.from}</span> → {c.to}</dd>
                  </div>
                ))}
              </dl>
            )}
          </li>
        );
      })}
    </ol>
  );
}
