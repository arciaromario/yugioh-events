import { STATUS_LABEL, type TournamentStatus } from "@/lib/types";

const TONE: Record<TournamentStatus, string> = {
  draft: "bg-card text-mute border border-line",
  published: "bg-ok/12 text-ok",
  registration_closed: "bg-gold/15 text-gold",
  swiss: "bg-brand/12 text-brand",
  top_cut: "bg-brand/12 text-brand",
  finished: "bg-card text-ink border border-line",
  cancelled: "bg-danger/10 text-danger",
};

export function StatusPill({ status }: { status: TournamentStatus }) {
  return (
    <span className={`inline-flex items-center rounded-full px-2.5 py-0.5 text-xs font-semibold whitespace-nowrap ${TONE[status]}`}>
      {STATUS_LABEL[status]}
    </span>
  );
}
