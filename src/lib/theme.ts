/**
 * Tema elegido en Perfil → Opciones. Se guarda en una cookie para que el servidor
 * pinte <html data-theme> desde el primer byte (sin parpadeo). Sin cookie, sigue al
 * sistema (prefers-color-scheme en globals.css).
 */
export const THEME_COOKIE = "yge-tema";
export type ThemeChoice = "system" | "light" | "dark";

export function parseTheme(value: string | undefined): ThemeChoice {
  return value === "light" || value === "dark" ? value : "system";
}
