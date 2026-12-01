import { Ban, Check, Lock, LockOpen, Pencil, Play, Plus, SkipForward, Trash2, type LucideIcon } from "lucide-react";

/** Icons by name: server components can't pass a component to a client one. */
export const ACTION_ICONS = {
  lock: Lock, unlock: LockOpen, play: Play, next: SkipForward, cancel: Ban,
  check: Check, plus: Plus, trash: Trash2, pencil: Pencil,
} satisfies Record<string, LucideIcon>;

export type ActionIcon = keyof typeof ACTION_ICONS;
