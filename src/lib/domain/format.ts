/** Tamaño del suizo y del top según inscritos (RF-15). El admin puede ajustarlo. */
export interface TournamentFormat {
  swissRounds: number;
  topCut: 0 | 2 | 4 | 8 | 16;
}

export const MIN_PLAYERS = 4;
export const MAX_PLAYERS = 64;

const TABLE: { max: number; format: TournamentFormat }[] = [
  { max: 7, format: { swissRounds: 3, topCut: 2 } },
  { max: 12, format: { swissRounds: 4, topCut: 4 } },
  { max: 24, format: { swissRounds: 5, topCut: 8 } },
  { max: 40, format: { swissRounds: 6, topCut: 8 } },
  { max: MAX_PLAYERS, format: { swissRounds: 6, topCut: 16 } },
];

export function recommendFormat(players: number): TournamentFormat {
  if (!Number.isInteger(players) || players < MIN_PLAYERS) {
    throw new Error(`Se necesitan al menos ${MIN_PLAYERS} jugadores`);
  }
  const row = TABLE.find((r) => players <= r.max);
  if (!row) throw new Error(`Máximo ${MAX_PLAYERS} jugadores`);
  return { ...row.format };
}
