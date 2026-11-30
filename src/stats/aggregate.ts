// Rolling stats over solve summaries, and the F2L cases most worth drilling.

import { type SolveSummary } from './summary';

export interface CaseStat {
  case: number;
  count: number;
  /** Your mean time for the pair, look-ahead included. */
  meanMs: number;
  meanTurns: number;
  /** Mean turns of the cheapest solution found each time. */
  meanBestTurns: number;
  /** Mean time over what the cheapest solutions would take at your usual pace (ms per turn over all pairs). */
  lostMs: number;
}

export interface Stats {
  solves: number;
  meanF2lMs: number;
  /** Mean cross turns over the optimal on the colour used. */
  crossExcess: number;
  /** Share of solves whose cross was optimal. */
  crossOptimalShare: number;
  /** Share of solves where an allowed colour had a shorter cross. */
  betterColourShare: number;
  /** Share of pairs where another open pair was much cheaper. */
  cheaperPairShare: number;
  /** Mean look-ahead pause before pair 1-4. */
  lookahead: number[];
  rotationsPerSolve: number;
  /** The cases losing the most time in total, worst first. */
  worstCases: CaseStat[];
  /** Pairs with a piece stuck in another slot: how many, and their mean time against the other pairs'. */
  trapped: { count: number; meanMs: number; otherMs: number };
}

const mean = (xs: number[]) => (xs.length ? xs.reduce((a, b) => a + b, 0) / xs.length : 0);

/** Stats over the most recent `last` summaries (all when omitted), oldest first in the input. */
export function aggregate(summaries: SolveSummary[], last?: number): Stats {
  const s = last ? summaries.slice(-last) : summaries;
  const pairs = s.flatMap((x) => x.pairs);
  const byCase = new Map<number, typeof pairs>();
  for (const p of pairs) if (p.case !== null) byCase.set(p.case, [...(byCase.get(p.case) ?? []), p]);
  const sum = (xs: number[]) => xs.reduce((a, b) => a + b, 0);
  const pace = sum(pairs.map((p) => p.durationMs)) / (sum(pairs.map((p) => p.turns)) || 1);
  const trapped = pairs.filter((p) => p.case === null);
  return {
    solves: s.length,
    meanF2lMs: mean(s.map((x) => x.f2lMs)),
    crossExcess: mean(s.map((x) => x.crossTurns - x.crossOptimal)),
    crossOptimalShare: mean(s.map((x) => (x.crossTurns <= x.crossOptimal ? 1 : 0))),
    betterColourShare: mean(s.map((x) => (x.bestAllowedOptimal < x.crossOptimal ? 1 : 0))),
    cheaperPairShare: mean(pairs.map((p) => (p.cheaperSlot ? 1 : 0))),
    lookahead: [1, 2, 3, 4].map((o) => mean(pairs.filter((p) => p.order === o).map((p) => p.recognitionMs))),
    rotationsPerSolve: mean(s.map((x) => x.rotations)),
    worstCases: [...byCase]
      .map(([c, ps]) => {
        const meanMs = mean(ps.map((p) => p.durationMs)), meanBestTurns = mean(ps.map((p) => p.bestTurns));
        return { case: c, count: ps.length, meanMs, meanTurns: mean(ps.map((p) => p.turns)), meanBestTurns, lostMs: meanMs - meanBestTurns * pace };
      })
      .filter((c) => c.lostMs > 0)
      .sort((a, b) => b.lostMs * b.count - a.lostMs * a.count)
      .slice(0, 8),
    trapped: { count: trapped.length, meanMs: mean(trapped.map((p) => p.durationMs)), otherMs: mean(pairs.filter((p) => p.case !== null).map((p) => p.durationMs)) },
  };
}
