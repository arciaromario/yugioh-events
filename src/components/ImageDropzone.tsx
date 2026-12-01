"use client";

import { ImagePlus, LoaderCircle } from "lucide-react";
import { useId, useRef, useState, type DragEvent, type ReactNode } from "react";
import { Notice } from "@/components/ui";

const MB = 1024 * 1024;
const FORMAT: Record<string, string> = { "image/jpeg": "JPG", "image/png": "PNG", "image/webp": "WebP", "image/gif": "GIF" };

function formats(types: string[]) {
  const names = types.map((t) => FORMAT[t] ?? t.split("/")[1].toUpperCase());
  return names.length > 1 ? `${names.slice(0, -1).join(", ")} o ${names.at(-1)}` : names[0];
}

export interface ImageDropzoneProps {
  /** Receives the image already validated. Throwing an Error shows it as a message. */
  onFile: (file: File) => Promise<void>;
  /** Current preview (avatar, thumbnail…). With no preview, an icon is shown. */
  preview?: ReactNode;
  /** Main text, e.g. "Sube tu foto". */
  label: string;
  /** Secondary text: formats, size, crop. */
  hint?: string;
  accept?: string[];
  maxSizeMb?: number;
  disabled?: boolean;
}

/**
 * Image upload zone: the whole area opens the file picker, and on a computer
 * you can also drag the image onto it. Keyboard accessible: the native input
 * takes focus and opens with Enter or Space.
 */
export function ImageDropzone({
  onFile, preview, label, hint,
  accept = ["image/jpeg", "image/png", "image/webp"],
  maxSizeMb = 10,
  disabled = false,
}: ImageDropzoneProps) {
  const id = useId();
  const input = useRef<HTMLInputElement>(null);
  const depth = useRef(0); // dragenter/dragleave fire on every child; we count them
  const [dragging, setDragging] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const inactive = disabled || busy;

  async function handle(file: File | undefined) {
    if (!file || inactive) return;
    setError(null);
    if (!accept.includes(file.type)) {
      setError(`Formato no admitido. Usa ${formats(accept)}.`);
      return;
    }
    if (file.size > maxSizeMb * MB) {
      setError(`La imagen pesa ${(file.size / MB).toFixed(1)} MB. El máximo es ${maxSizeMb} MB.`);
      return;
    }
    setBusy(true);
    try {
      await onFile(file);
    } catch (e) {
      setError(e instanceof Error ? e.message : "No se pudo subir la imagen. Inténtalo de nuevo.");
    } finally {
      setBusy(false);
      if (input.current) input.current.value = "";
    }
  }

  const onDrag = (e: DragEvent, kind: "enter" | "leave" | "over") => {
    if (!e.dataTransfer.types.includes("Files")) return;
    e.preventDefault();
    if (inactive) return;
    if (kind === "enter") depth.current += 1;
    if (kind === "leave") depth.current -= 1;
    setDragging(depth.current > 0);
  };

  const onDrop = (e: DragEvent) => {
    e.preventDefault();
    depth.current = 0;
    setDragging(false);
    void handle(e.dataTransfer.files[0]);
  };

  const state = busy ? "busy" : dragging ? "dragging" : "idle";

  return (
    <div className="flex flex-col gap-2">
      <label
        htmlFor={id}
        data-state={state}
        aria-busy={busy}
        onDragEnter={(e) => onDrag(e, "enter")}
        onDragLeave={(e) => onDrag(e, "leave")}
        onDragOver={(e) => onDrag(e, "over")}
        onDrop={onDrop}
        className={[
          "group relative flex min-h-24 items-center gap-4 rounded-xl border-2 border-dashed p-4 transition-colors",
          "focus-within:outline-2 focus-within:outline-offset-2 focus-within:outline-brand",
          inactive ? "cursor-default" : "cursor-pointer hover:border-brand hover:bg-brand/5",
          dragging ? "border-brand bg-brand/10" : error ? "border-danger/60" : "border-line",
        ].join(" ")}
      >
        <span className="relative shrink-0">
          {preview ?? (
            <span className="flex size-16 items-center justify-center rounded-full bg-card text-mute group-hover:text-brand">
              <ImagePlus aria-hidden className="size-7" />
            </span>
          )}
          {busy && (
            <span className="absolute inset-0 flex items-center justify-center rounded-full bg-bg/70">
              <LoaderCircle aria-hidden className="size-6 text-brand motion-safe:animate-spin" />
            </span>
          )}
        </span>

        <span className="min-w-0">
          <span className="block font-semibold text-brand">
            {busy ? "Subiendo…" : dragging ? "Suelta la imagen aquí" : label}
          </span>
          <span className="block text-sm text-mute">
            {dragging ? "Se subirá al soltarla." : (
              <>
                <span className="[@media(pointer:fine)]:hidden">Toca para elegir de tu galería o cámara.</span>
                <span className="hidden [@media(pointer:fine)]:inline">Haz clic o arrastra una imagen aquí.</span>
              </>
            )}
          </span>
          {hint && !dragging && <span className="mt-1 block text-xs text-mute">{hint}</span>}
        </span>

        <input
          ref={input}
          id={id}
          type="file"
          accept={accept.join(",")}
          disabled={inactive}
          className="sr-only"
          onChange={(e) => void handle(e.target.files?.[0])}
        />
      </label>
      <Notice state={error ? { error } : undefined} />
    </div>
  );
}
