import { ScrollText } from "lucide-react";
import Link from "next/link";
import { AuditList } from "@/components/AuditList";
import { AreaHeader, Empty, buttonClass, inputClass } from "@/components/ui";
import { loadAuditNames, type AuditEntry } from "@/lib/audit";
import { getSessionProfile } from "@/lib/supabase/server";

const PAGE = 50;

const KINDS: { value: string; label: string; prefixes: string[] }[] = [
  { value: "", label: "Todo", prefixes: [] },
  { value: "usuarios", label: "Usuarios y roles", prefixes: ["user."] },
  { value: "configuracion", label: "Configuración", prefixes: ["settings."] },
  { value: "elo", label: "Elo", prefixes: ["elo."] },
  { value: "temporadas", label: "Temporadas", prefixes: ["season."] },
  { value: "moderacion", label: "Moderación de publicaciones", prefixes: ["post.", "comment.", "report."] },
  { value: "suscripciones", label: "Suscripciones y planes", prefixes: ["subscription.", "plan.", "plan_request."] },
  { value: "traspasos", label: "Traspasos de torneos", prefixes: ["tournament.transferred"] },
  { value: "torneos", label: "Cambios en torneos", prefixes: ["tournament.", "registration.", "round.", "match.", "player.", "staff.", "structure.", "swiss."] },
];

/**
 * Bitácora de administración (RF-78): cambios de rol, cuentas, configuración, Elo,
 * temporadas y traspasos, y el historial de todos los torneos. Solo se puede leer.
 */
export default async function BitacoraPage({ searchParams }: { searchParams: Promise<{ tipo?: string; pagina?: string }> }) {
  const { tipo = "", pagina = "1" } = await searchParams;
  const page = Math.max(1, Number.parseInt(pagina, 10) || 1);
  const kind = KINDS.find((k) => k.value === tipo) ?? KINDS[0];
  const { supabase } = await getSessionProfile();

  let q = supabase.from("audit_log").select("*, tournament:tournaments(name)")
    .order("created_at", { ascending: false }).order("id", { ascending: false })
    .range((page - 1) * PAGE, page * PAGE); // uno más para saber si hay otra página
  if (kind.value === "torneos") q = q.eq("scope", "tournament");
  else if (kind.prefixes.length) q = q.or(kind.prefixes.map((p) => (p.endsWith(".") ? `action.like.${p}%` : `action.eq.${p}`)).join(","));
  const { data } = await q;
  const rows = (data ?? []) as AuditEntry[];
  const entries = rows.slice(0, PAGE);
  const more = rows.length > PAGE;
  const names = await loadAuditNames(supabase, entries);
  const href = (p: number) => `/admin/bitacora?${new URLSearchParams({ ...(tipo ? { tipo } : {}), ...(p > 1 ? { pagina: String(p) } : {}) })}`;

  return (
    <>
      <AreaHeader title="Bitácora">Quién cambió qué y cuándo, con el valor anterior y el nuevo. Nadie la puede editar ni borrar.</AreaHeader>

      <form className="mb-5 flex gap-2">
        <label className="min-w-0 flex-1">
          <span className="sr-only">Tipo de cambio</span>
          <select name="tipo" defaultValue={tipo} className={inputClass}>
            {KINDS.map((k) => <option key={k.value} value={k.value}>{k.label}</option>)}
          </select>
        </label>
        <button className={`${buttonClass("secondary")} shrink-0`}>Filtrar</button>
      </form>

      {entries.length === 0 ? (
        <Empty icon={ScrollText} title="Sin entradas">Aquí aparecerá cada cambio de rol, de configuración, de temporadas y de los torneos.</Empty>
      ) : (
        <AuditList entries={entries} names={names} showTournament />
      )}

      {(page > 1 || more) && (
        <nav aria-label="Páginas de la bitácora" className="mt-4 flex justify-between gap-2">
          {page > 1 ? <Link href={href(page - 1)} className={buttonClass("secondary")}>Más recientes</Link> : <span />}
          {more && <Link href={href(page + 1)} className={buttonClass("secondary")}>Más antiguas</Link>}
        </nav>
      )}
    </>
  );
}
