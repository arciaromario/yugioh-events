"use client";

import { useRouter } from "next/navigation";
import { useTransition } from "react";
import { inputClass } from "@/components/ui";

/** Periodo del ranking (RF-38): histórico o una temporada. */
export function SeasonSelect({ seasons, current }: { seasons: { id: string; name: string }[]; current: string | null }) {
  const router = useRouter();
  const [pending, start] = useTransition();
  return (
    <label className="flex items-center gap-2 text-sm font-semibold">
      <span className="sr-only">Periodo del ranking</span>
      <select
        value={current ?? ""}
        disabled={pending}
        onChange={(e) => start(() => router.push(e.target.value ? `/ranking?temporada=${e.target.value}` : "/ranking", { scroll: false }))}
        className={`${inputClass} w-auto min-w-36`}
      >
        <option value="">Histórico</option>
        {seasons.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}
      </select>
    </label>
  );
}
