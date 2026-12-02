import { Ban, CircleSlash2 } from "lucide-react";
import { BAN_LABEL, type BanStatus } from "@/lib/cards";

/** Estado de una carta en la banlist TCG: prohibida en rojo, limitada y semilimitada en oro. */
export function BanBadge({ status, className = "" }: { status: BanStatus | null; className?: string }) {
  if (!status) return null;
  const forbidden = status === "Forbidden";
  const Icon = forbidden ? Ban : CircleSlash2;
  return (
    <span
      className={`inline-flex items-center gap-1 rounded-full border bg-bg px-2 py-0.5 text-xs font-semibold ${
        forbidden ? "border-danger/50 text-danger" : "border-gold/50 text-gold"
      } ${className}`}
    >
      <Icon aria-hidden className="size-3.5" />
      {BAN_LABEL[status]}
      {status === "Limited" && <span className="sr-only">: 1 copia</span>}
      {status === "Semi-Limited" && <span className="sr-only">: 2 copias</span>}
    </span>
  );
}
