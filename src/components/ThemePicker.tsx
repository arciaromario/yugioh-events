"use client";

import { Moon, Smartphone, Sun, type LucideIcon } from "lucide-react";
import { useState } from "react";
import { THEME_COOKIE, type ThemeChoice } from "@/lib/theme";

const OPTIONS: { value: ThemeChoice; label: string; icon: LucideIcon }[] = [
  { value: "system", label: "Automático", icon: Smartphone },
  { value: "light", label: "Claro", icon: Sun },
  { value: "dark", label: "Oscuro", icon: Moon },
];

/**
 * Tema de la app (Perfil → Opciones). Se aplica al momento y se guarda en una cookie
 * de un año, que el layout raíz lee para pintar <html data-theme>.
 */
export function ThemePicker({ initial }: { initial: ThemeChoice }) {
  const [theme, setTheme] = useState(initial);

  function choose(value: ThemeChoice) {
    setTheme(value);
    const root = document.documentElement;
    if (value === "system") {
      delete root.dataset.theme;
      document.cookie = `${THEME_COOKIE}=; path=/; max-age=0; samesite=lax`;
    } else {
      root.dataset.theme = value;
      document.cookie = `${THEME_COOKIE}=${value}; path=/; max-age=31536000; samesite=lax`;
    }
  }

  return (
    <fieldset>
      <legend className="sr-only">Tema</legend>
      <div className="grid grid-cols-3 gap-2">
        {OPTIONS.map(({ value, label, icon: Icon }) => (
          <label
            key={value}
            className="flex min-h-16 cursor-pointer flex-col items-center justify-center gap-1 rounded-xl border border-line bg-bg px-2 py-2 text-sm font-semibold text-mute transition-colors hover:border-mute has-checked:border-brand has-checked:bg-brand-solid/10 has-checked:text-brand has-focus-visible:outline-2 has-focus-visible:outline-offset-2 has-focus-visible:outline-brand"
          >
            <input
              type="radio"
              name="tema"
              value={value}
              checked={theme === value}
              onChange={() => choose(value)}
              className="sr-only"
            />
            <Icon aria-hidden className="size-5" />
            {label}
          </label>
        ))}
      </div>
      <p className="mt-2 text-sm text-mute">
        {theme === "system" ? "Sigue al modo claro u oscuro de tu móvil." : "Se guarda en este dispositivo."}
      </p>
    </fieldset>
  );
}
