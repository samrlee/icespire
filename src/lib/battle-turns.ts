import type { Token } from './battle-scene.ts';

export type TurnEntry = { id: string; score: number; note?: string };
export type Turns = { order: TurnEntry[]; current: string; round: number };

export function tokenId(token: Token): string {
  return token.party ?? 'enemy-' + token.enemy;
}

export function setOrder(entries: TurnEntry[], previous?: Turns): Turns | undefined {
  if (!entries.length) return;
  // Stable sorting keeps the DM's input order for ties.
  const order = [...entries].sort((a, b) => b.score - a.score);
  const round = previous?.round ?? 1;
  if (previous) {
    const remaining = new Set(order.map(entry => entry.id));
    if (remaining.has(previous.current)) return { ...previous, order };

    // When the active participant leaves, finish the old sequence before
    // considering someone who already took their turn this round.
    const start = previous.order.findIndex(entry => entry.id === previous.current);
    for (let step = 1; step < previous.order.length; step++) {
      const index = (start + step) % previous.order.length;
      const current = previous.order[index].id;
      if (remaining.has(current)) return { order, current, round: index < start ? round + 1 : round };
    }
  }
  return { order, current: order[0].id, round };
}

export function advanceTurn(turns: Turns, delta: 1 | -1): Turns {
  const { order, current, round } = turns;
  const next = order.findIndex(entry => entry.id === current) + delta;
  if (next < 0 && round === 1) return turns;
  const wrapped = next < 0 || next === order.length;
  return { order, current: order[(next + order.length) % order.length].id, round: wrapped ? round + delta : round };
}

export function removeTurn(turns: Turns | undefined, token: Token): Turns | undefined {
  if (!turns) return;
  const id = tokenId(token);
  const entries = turns.order.filter(entry => entry.id !== id);
  return entries.length === turns.order.length ? turns : setOrder(entries, turns);
}
