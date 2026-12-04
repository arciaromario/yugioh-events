"use client";

import { Camera, ImagePlus, LoaderCircle } from "lucide-react";
import { useId, useRef, useState, type DragEvent, type ReactNode } from "react";
import { Notice } from "@/components/ui";

const MB = 1024 * 1024;
const FORMAT: Record<string, string> = { "image/jpeg": "JPG", "image/png": "PNG", "image/webp": "WebP", "image/gif": "GIF", "image/heic": "HEIC", "image/heif": "HEIF" };
const EXTENSIONS: Record<string, string> = { jpg: "image/jpeg", jpeg: "image/jpeg", png: "image/png", webp: "image/webp", gif: "image/gif", heic: "image/heic", heif: "image/heif" };

/** Algunos Android entregan la foto sin tipo: se deduce de la extensión. */
function typeOf(file: File) {
  return file.type || EXTENSIONS[file.name.split(".").pop()?.toLowerCase() ?? ""] || "";
}

function formats(types: string[]) {
  const names = [...new Set(types.map((t) => FORMAT[t] ?? t.split("/")[1].toUpperCase()))].filter((n) => n !== "HEIF");
  return names.length > 1 ? `${names.slice(0, -1).join(", ")} o ${names.at(-1)}` : names[0];
}

export interface ImageDropzoneProps {
  /** Recibe la imagen ya validada. Si lanza un Error, se muestra como mensaje. */
  onFile: (file: File) => Promise<void>;
  /** Vista previa actual (avatar, miniatura…). Sin vista previa se muestra un icono. */
  preview?: ReactNode;
  /** Texto principal, p. ej. «Sube tu foto». */
  label: string;
  /** Texto secundario: formatos, tamaño, recorte. */
  hint?: string;
  accept?: string[];
  maxSizeMb?: number;
  disabled?: boolean;
  /**
   * "row": zona compacta con miniatura y texto (por defecto).
   * "cover": la zona es la propia portada; `preview` llena el fondo y
   * `children` va encima (p. ej. el alias). Usa `className` para el tamaño y el sangrado.
   */
  variant?: "row" | "cover";
  /** Permite elegir o soltar varias imágenes; `onFile` se llama con cada una, en orden. */
  multiple?: boolean;
  className?: string;
  children?: ReactNode;
}

/**
 * Zona para subir una imagen: toda el área abre el selector de archivos y, en
 * ordenador, también se puede arrastrar la imagen encima. Accesible con teclado:
 * el input nativo recibe el foco y se abre con Enter o Espacio.
 */
export function ImageDropzone({
  onFile, preview, label, hint,
  accept = ["image/jpeg", "image/png", "image/webp"],
  maxSizeMb = 10,
  disabled = false,
  variant = "row",
  multiple = false,
  className = "",
  children,
}: ImageDropzoneProps) {
  const id = useId();
  const input = useRef<HTMLInputElement>(null);
  const depth = useRef(0); // dragenter/dragleave saltan en cada hijo; los contamos
  const [dragging, setDragging] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const inactive = disabled || busy;

  async function handle(list: FileList | null | undefined) {
    const files = Array.from(list ?? []).slice(0, multiple ? undefined : 1);
    if (!files.length || inactive) return;
    setError(null);
    setBusy(true);
    try {
      for (const file of files) {
        if (!accept.includes(typeOf(file))) throw new Error(`Formato no admitido. Usa ${formats(accept)}.`);
        if (file.size > maxSizeMb * MB) {
          throw new Error(`La imagen pesa ${(file.size / MB).toFixed(1)} MB. El máximo es ${maxSizeMb} MB.`);
        }
        await onFile(file);
      }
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
    void handle(e.dataTransfer.files);
  };

  const state = busy ? "busy" : dragging ? "dragging" : "idle";

  const dragProps = {
    onDragEnter: (e: DragEvent) => onDrag(e, "enter"),
    onDragLeave: (e: DragEvent) => onDrag(e, "leave"),
    onDragOver: (e: DragEvent) => onDrag(e, "over"),
    onDrop,
  };
  const fileInput = (
    <input
      ref={input}
      id={id}
      type="file"
      accept={accept.join(",")}
      multiple={multiple}
      disabled={inactive}
      className="sr-only"
      onChange={(e) => void handle(e.target.files)}
    />
  );
  const instruction = (
    <>
      <span className="[@media(pointer:fine)]:hidden">Toca para elegir de tu galería o cámara.</span>
      <span className="hidden [@media(pointer:fine)]:inline">Haz clic o arrastra {multiple ? "las imágenes" : "una imagen"} aquí.</span>
    </>
  );

  if (variant === "cover") {
    return (
      <div className="flex flex-col gap-2">
        <label
          htmlFor={id}
          data-state={state}
          aria-busy={busy}
          {...dragProps}
          className={`group ${className} ${inactive ? "cursor-default" : "cursor-pointer"} focus-within:outline-2 focus-within:-outline-offset-4 focus-within:outline-white`}
        >
          {preview}
          {children}

          {/* Acción visible: esquina superior derecha de la portada */}
          <span
            className="absolute right-3 z-10 flex min-h-11 items-center gap-1.5 rounded-full bg-black/45 px-3 text-sm font-semibold text-white backdrop-blur-sm transition-colors group-hover:bg-black/60"
            style={{ top: "0.75rem" }}
          >
            <Camera aria-hidden className="size-4" /> {label}
          </span>

          {dragging && (
            <span className="absolute inset-0 z-20 flex flex-col items-center justify-center gap-1 bg-brand-solid/75 text-on-brand">
              <span className="absolute inset-3 rounded-xl border-2 border-dashed border-white/80" aria-hidden />
              <ImagePlus aria-hidden className="size-8" />
              <span className="text-lg font-semibold">Suelta la imagen aquí</span>
            </span>
          )}
          {busy && (
            <span className="absolute inset-0 z-20 flex flex-col items-center justify-center gap-2 bg-black/50 text-white">
              <LoaderCircle aria-hidden className="size-8 motion-safe:animate-spin" />
              <span className="font-semibold">Subiendo…</span>
            </span>
          )}
          {fileInput}
        </label>
        <p className="px-4 text-xs text-mute sm:px-0">
          {instruction} {hint}
        </p>
        <div className="px-4 sm:px-0">
          <Notice state={error ? { error } : undefined} />
        </div>
      </div>
    );
  }

  return (
    <div className="flex flex-col gap-2">
      <label
        htmlFor={id}
        data-state={state}
        aria-busy={busy}
        {...dragProps}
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
            {busy ? "Subiendo…" : dragging ? (multiple ? "Suelta las imágenes aquí" : "Suelta la imagen aquí") : label}
          </span>
          <span className="block text-sm text-mute">
            {dragging ? "Se subirá al soltarla." : instruction}
          </span>
          {hint && !dragging && <span className="mt-1 block text-xs text-mute">{hint}</span>}
        </span>

        {fileInput}
      </label>
      <Notice state={error ? { error } : undefined} />
    </div>
  );
}
