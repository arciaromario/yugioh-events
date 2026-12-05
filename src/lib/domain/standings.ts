import { BYE_GAMES, MatchResult, outcomeFor } from "./results";

/** Clasificación del suizo con desempates (RF-32, RF-33). */
export interface Standing {
  playerId: string;
  points: number;
  wins: number;
  draws: number;
  losses: number;
  /** % de victorias de partidas, con mínimo 1/3 como en el reglamento oficial. */
  mwp: number;
  /** % de victorias de los rivales (OMW%). */
  omw: number;
  /** % de juegos ganados (GW%). */
  gwp: number;
  opponents: string[];
  hadBye: boolean;
}

const FLOOR = 1 / 3;
/** Victoria 3 puntos; empate y derrota, 0. */
export const POINTS = { win: 3, draw: 0, loss: 0 } as const;

export function computeStandings(playerIds: string[], matches: MatchResult[]): Standing[] {
  const base = new Map<string, Standing & { gamesWon: number; gamesPlayed: number }>();
  for (const id of playerIds) {
    base.set(id, {
      playerId: id, points: 0, wins: 0, draws: 0, losses: 0,
      mwp: 0, omw: 0, gwp: 0, opponents: [], hadBye: false, gamesWon: 0, gamesPlayed: 0,
    });
  }

  for (const m of matches) {
    for (const id of [m.player1Id, m.player2Id]) {
      if (id === null) continue;
      const s = base.get(id);
      if (!s) continue;
      const o = outcomeFor(m, id);
      s.points += POINTS[o];
      if (o === "win") s.wins++; else if (o === "draw") s.draws++; else s.losses++;
      if (m.player2Id === null) {
        s.hadBye = true;
        s.gamesWon += BYE_GAMES.won;
        s.gamesPlayed += BYE_GAMES.won + BYE_GAMES.lost;
      } else {
        const opp = id === m.player1Id ? m.player2Id : m.player1Id;
        s.opponents.push(opp);
        const mine = id === m.player1Id ? m.player1Games : m.player2Games;
        s.gamesWon += mine;
        s.gamesPlayed += m.player1Games + m.player2Games;
      }
    }
  }

  for (const s of base.values()) {
    const played = s.wins + s.draws + s.losses;
    s.mwp = played ? Math.max(FLOOR, s.points / (POINTS.win * played)) : FLOOR;
    s.gwp = s.gamesPlayed ? Math.max(FLOOR, s.gamesWon / s.gamesPlayed) : FLOOR;
  }
  for (const s of base.values()) {
    const opp = s.opponents.map((id) => base.get(id)?.mwp ?? FLOOR);
    s.omw = opp.length ? opp.reduce((a, b) => a + b, 0) / opp.length : FLOOR;
  }

  const list: Standing[] = [...base.values()].map((s) => {
    const { gamesWon, gamesPlayed, ...rest } = s;
    void gamesWon;
    void gamesPlayed;
    return rest;
  });
  const headToHead = (a: string, b: string): number => {
    let score = 0;
    for (const m of matches) {
      const pair = [m.player1Id, m.player2Id];
      if (!pair.includes(a) || !pair.includes(b)) continue;
      const o = outcomeFor(m, a);
      score += o === "win" ? 1 : o === "loss" ? -1 : 0;
    }
    return score;
  };
  const EPS = 1e-9;
  return list.sort((a, b) => {
    if (a.points !== b.points) return b.points - a.points;
    if (Math.abs(a.omw - b.omw) > EPS) return b.omw - a.omw;
    if (Math.abs(a.gwp - b.gwp) > EPS) return b.gwp - a.gwp;
    return -headToHead(a.playerId, b.playerId);
  });
}
