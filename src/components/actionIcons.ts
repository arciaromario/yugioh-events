import { Ban, Check, Copy, Eye, EyeOff, Lock, LockOpen, Pencil, Play, Plus, Shuffle, SkipForward, Trash2, type LucideIcon } from "lucide-react";

/** Iconos por nombre: un componente de servidor no puede pasar un componente a uno de cliente. */
export const ACTION_ICONS = {
  lock: Lock, unlock: LockOpen, play: Play, next: SkipForward, cancel: Ban,
  check: Check, plus: Plus, trash: Trash2, pencil: Pencil, shuffle: Shuffle,
  copy: Copy, eye: Eye, eyeOff: EyeOff,
} satisfies Record<string, LucideIcon>;

export type ActionIcon = keyof typeof ACTION_ICONS;
