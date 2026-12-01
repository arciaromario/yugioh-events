/** Cruces del top por posición del suizo (RF-17): en top 8, 1-8, 4-5, 2-7, 3-6. */
export function bracketSeeds(size: number): [number, number][] {
  if (size < 2 || (size & (size - 1)) !== 0) throw new Error("El top debe ser potencia de 2");
  let seeds = [1, 2];
  while (seeds.length < size) {
    const n = seeds.length * 2 + 1;
    seeds = seeds.flatMap((s) => [s, n - s]);
  }
  const pairs: [number, number][] = [];
  for (let i = 0; i < seeds.length; i += 2) pairs.push([seeds[i], seeds[i + 1]]);
  return pairs;
}

/** Primera ronda del top a partir de los IDs ordenados por la clasificación del suizo. */
export function topCutPairings(rankedPlayerIds: string[], size: number) {
  if (rankedPlayerIds.length < size) throw new Error("No hay suficientes jugadores para el top");
  return bracketSeeds(size).map(([a, b], i) => ({
    table: i + 1,
    player1Id: rankedPlayerIds[a - 1],
    player2Id: rankedPlayerIds[b - 1],
  }));
}
