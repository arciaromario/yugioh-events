/** Tamaño del suizo y del top según inscritos (RF-15). El admin puede ajustarlo (RF-44). */
export interface TournamentFormat {
  swissRounds: number;
  topCut: 0 | 2 | 4 | 8 | 16;
}

/** Fila de la tabla de formato: vale hasta `max` jugadores (se guarda en app_settings). */
export interface FormatRow {
  max: number;
  rounds: number;
  top: 0 | 2 | 4 | 8 | 16;
}

export const MIN_PLAYERS = 4;
export const MAX_PLAYERS = 64;
export const TOP_SIZES = [0, 2, 4, 8, 16] as const;

export const DEFAULT_FORMAT_TABLE: FormatRow[] = [
  { max: 7, rounds: 3, top: 2 },
  { max: 12, rounds: 4, top: 4 },
  { max: 24, rounds: 5, top: 8 },
  { max: 40, rounds: 6, top: 8 },
  { max: MAX_PLAYERS, rounds: 6, top: 16 },
];

export function recommendFormat(players: number, table: FormatRow[] = DEFAULT_FORMAT_TABLE): TournamentFormat {
  if (!Number.isInteger(players) || players < MIN_PLAYERS) {
    throw new Error(`Se necesitan al menos ${MIN_PLAYERS} jugadores`);
  }
  const row = [...table].sort((a, b) => a.max - b.max).find((r) => players <= r.max);
  if (!row) throw new Error(`Máximo ${MAX_PLAYERS} jugadores`);
  // El top nunca puede ser mayor que los inscritos.
  const top = [...TOP_SIZES].reverse().find((t) => t <= Math.min(row.top, players)) ?? 0;
  return { swissRounds: row.rounds, topCut: top };
}

/**
 * Valida una tabla de formato editada por el admin. Devuelve el error en español o null.
 * Reglas: de 1 a 10 filas, límites crecientes entre 4 y 64, la última hasta 64,
 * de 1 a 10 rondas y un top válido.
 */
export function validateFormatTable(table: FormatRow[]): string | null {
  if (table.length === 0 || table.length > 10) return "La tabla debe tener entre 1 y 10 filas.";
  for (let i = 0; i < table.length; i++) {
    const r = table[i];
    if (!Number.isInteger(r.max) || r.max < MIN_PLAYERS || r.max > MAX_PLAYERS) return `Fila ${i + 1}: el límite de jugadores va de ${MIN_PLAYERS} a ${MAX_PLAYERS}.`;
    if (i > 0 && r.max <= table[i - 1].max) return `Fila ${i + 1}: cada límite debe ser mayor que el anterior.`;
    if (!Number.isInteger(r.rounds) || r.rounds < 1 || r.rounds > 10) return `Fila ${i + 1}: las rondas van de 1 a 10.`;
    if (!TOP_SIZES.includes(r.top)) return `Fila ${i + 1}: el top debe ser 0, 2, 4, 8 o 16.`;
  }
  if (table.at(-1)!.max !== MAX_PLAYERS) return `La última fila debe llegar a ${MAX_PLAYERS} jugadores.`;
  return null;
}
