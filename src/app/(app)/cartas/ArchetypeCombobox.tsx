"use client";

import { Check, X } from "lucide-react";
import { useId, useMemo, useState, type KeyboardEvent } from "react";
import { inputClass } from "@/components/ui";
import { normalizeSearch } from "@/lib/domain/cards";

const MAX_SHOWN = 50;

/**
 * Selector de arquetipo con autocompletado (patrón combobox de ARIA): se escribe para
 * filtrar la lista y el filtro del buscador solo cambia al elegir una opción.
 * La lista va en línea, debajo del campo, para que el panel de filtros no la recorte.
 */
export function ArchetypeCombobox({ id, value, options, onChange }: {
  id: string;
  value: string | undefined;
  options: string[];
  onChange: (value: string | undefined) => void;
}) {
  const listId = useId();
  const [text, setText] = useState(value ?? "");
  const [open, setOpen] = useState(false);
  const [active, setActive] = useState(0);

  const index = useMemo(() => options.map((o) => [o, normalizeSearch(o)] as const), [options]);
  const matches = useMemo(() => {
    const q = normalizeSearch(text);
    if (!q || text === value) return options.slice(0, MAX_SHOWN);
    const starts: string[] = [];
    const contains: string[] = [];
    for (const [o, n] of index) {
      if (n.startsWith(q)) starts.push(o);
      else if (n.includes(q)) contains.push(o);
    }
    return [...starts, ...contains];
  }, [index, options, text, value]);
  const shown = matches.slice(0, MAX_SHOWN);

  const choose = (option: string) => {
    setText(option);
    setOpen(false);
    onChange(option);
  };
  const clear = () => {
    setText("");
    setOpen(false);
    onChange(undefined);
  };

  const onKeyDown = (e: KeyboardEvent<HTMLInputElement>) => {
    if (e.key === "ArrowDown") {
      e.preventDefault();
      if (!open) setOpen(true);
      else setActive((i) => Math.min(i + 1, shown.length - 1));
    } else if (e.key === "ArrowUp") {
      e.preventDefault();
      setActive((i) => Math.max(i - 1, 0));
    } else if (e.key === "Enter" && open && shown[active]) {
      e.preventDefault();
      choose(shown[active]);
    } else if (e.key === "Escape" && open) {
      // Cierra solo la lista, no el panel de filtros.
      e.preventDefault();
      e.stopPropagation();
      setOpen(false);
      setText(value ?? "");
    }
  };

  // Al salir sin elegir, el texto vuelve al arquetipo aplicado (o se quita si se borró todo).
  const onBlur = () => {
    setOpen(false);
    if (!text.trim()) { if (value) onChange(undefined); return; }
    const exact = options.find((o) => o.toLowerCase() === text.trim().toLowerCase());
    if (exact && exact !== value) choose(exact);
    else setText(value ?? "");
  };

  return (
    <div className="flex flex-col gap-1">
      <div className="relative">
        <input
          id={id}
          role="combobox"
          aria-expanded={open}
          aria-controls={listId}
          aria-autocomplete="list"
          aria-activedescendant={open && shown[active] ? `${listId}-${active}` : undefined}
          value={text}
          onChange={(e) => { setText(e.target.value); setActive(0); setOpen(true); }}
          onFocus={() => setOpen(true)}
          onClick={() => setOpen(true)}
          onBlur={onBlur}
          onKeyDown={onKeyDown}
          placeholder="Escribe para buscar, por ejemplo Blue-Eyes"
          autoComplete="off"
          className={`${inputClass} ${text ? "pr-11" : ""}`}
        />
        {text && (
          <button
            type="button"
            onMouseDown={(e) => e.preventDefault()}
            onClick={clear}
            className="absolute right-0 top-0 flex size-11 items-center justify-center text-mute hover:text-ink"
            aria-label="Quitar arquetipo"
          >
            <X aria-hidden className="size-5" />
          </button>
        )}
      </div>

      {open && (
        <div className="overflow-hidden rounded-lg border border-line bg-bg">
          <ul id={listId} role="listbox" aria-label="Arquetipos" className="max-h-56 overflow-y-auto py-1">
            {shown.map((option, i) => (
              <li
                key={option}
                id={`${listId}-${i}`}
                role="option"
                aria-selected={option === value}
                onMouseDown={(e) => e.preventDefault()}
                onClick={() => choose(option)}
                onMouseMove={() => setActive(i)}
                className={`flex min-h-11 cursor-pointer items-center justify-between gap-2 px-3 text-sm ${
                  i === active ? "bg-card text-brand" : "text-ink"
                }`}
              >
                <span className="truncate">{option}</span>
                {option === value && <Check aria-hidden className="size-4 shrink-0 text-brand" />}
              </li>
            ))}
          </ul>
          <p role="status" className="border-t border-line px-3 py-1.5 text-xs text-mute">
            {matches.length === 0
              ? "Ningún arquetipo coincide."
              : matches.length > MAX_SHOWN
                ? `${MAX_SHOWN} de ${matches.length}; sigue escribiendo para afinar.`
                : `${matches.length} ${matches.length === 1 ? "arquetipo" : "arquetipos"}`}
          </p>
        </div>
      )}
    </div>
  );
}
