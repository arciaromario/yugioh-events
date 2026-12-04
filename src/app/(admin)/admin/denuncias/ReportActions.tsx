"use client";

import { Check, EyeOff, Eye } from "lucide-react";
import { useState, useTransition } from "react";
import type { ActionState } from "@/app/actions";
import { Notice, buttonClass } from "@/components/ui";
import { moderate, unhidePost } from "./actions";

export function ReportActions({ reportId, isComment }: { reportId: number; isComment: boolean }) {
  const [state, setState] = useState<ActionState>();
  const [pending, start] = useTransition();
  const run = (a: "hide" | "dismiss") => start(async () => setState(await moderate(reportId, a)));
  return (
    <div className="flex flex-col gap-2">
      <div className="grid grid-cols-2 gap-2">
        <button type="button" disabled={pending} onClick={() => run("dismiss")} className={buttonClass("secondary")}>
          <Check aria-hidden className="size-4" /> Está bien
        </button>
        <button type="button" disabled={pending} onClick={() => run("hide")} className={buttonClass("danger")}>
          <EyeOff aria-hidden className="size-4" /> {isComment ? "Borrar comentario" : "Ocultar"}
        </button>
      </div>
      <Notice state={state} />
    </div>
  );
}

export function UnhideButton({ postId }: { postId: string }) {
  const [state, setState] = useState<ActionState>();
  const [pending, start] = useTransition();
  return (
    <div className="flex flex-col gap-1">
      <button type="button" disabled={pending} onClick={() => start(async () => setState(await unhidePost(postId)))}
        className={buttonClass("secondary")}>
        <Eye aria-hidden className="size-4" /> Volver a mostrar
      </button>
      <Notice state={state} />
    </div>
  );
}
