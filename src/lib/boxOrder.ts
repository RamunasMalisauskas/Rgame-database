import type { GameBox } from "./games.ts";

const ORDER_KEY = "box-order";

export type BoxOrder = Record<string, string[]>;

export function currentBoxOrder(): BoxOrder {
  try {
    const raw = localStorage.getItem(ORDER_KEY);
    if (!raw) return {};
    const parsed: unknown = JSON.parse(raw);
    if (!parsed || typeof parsed !== "object") return {};
    const next: BoxOrder = {};
    for (const [key, value] of Object.entries(parsed)) {
      if (!Array.isArray(value) || value.some((id) => typeof id !== "string")) continue;
      next[key] = value;
    }
    return next;
  } catch {
    return {};
  }
}

export function saveBoxOrder(order: BoxOrder): void {
  try {
    localStorage.setItem(ORDER_KEY, JSON.stringify(order));
  } catch {
    // Storage can be blocked. The order still applies for this visit.
  }
}

export function idsFor(
  boxes: GameBox[],
  stored: string[] | undefined,
): string[] {
  const present = boxes.map((box) => box.main.id).filter(Boolean);
  if (!stored || stored.length === 0) return present;
  const known = new Set(present);
  const kept = stored.filter((id) => known.has(id));
  const keptSet = new Set(kept);
  return [...kept, ...present.filter((id) => !keptSet.has(id))];
}

export function applyBoxOrder(boxes: GameBox[], stored: string[] | undefined): GameBox[] {
  const order = idsFor(boxes, stored);
  if (order.length === 0) return boxes;
  const rank = new Map(order.map((id, index) => [id, index]));
  return [...boxes].sort((left, right) => {
    const a = rank.get(left.main.id) ?? Number.MAX_SAFE_INTEGER;
    const b = rank.get(right.main.id) ?? Number.MAX_SAFE_INTEGER;
    return a - b;
  });
}

export function placeBox(
  order: BoxOrder,
  boxesByLocation: Record<string, GameBox[]>,
  sourceLocation: string,
  targetLocation: string,
  boxId: string,
  beforeId: string | null,
): BoxOrder {
  const next: BoxOrder = { ...order };
  const source = idsFor(boxesByLocation[sourceLocation] ?? [], order[sourceLocation]).filter(
    (id) => id !== boxId,
  );
  const targetBase =
    sourceLocation === targetLocation
      ? source
      : idsFor(boxesByLocation[targetLocation] ?? [], order[targetLocation]).filter(
          (id) => id !== boxId,
        );
  const at = beforeId ? targetBase.indexOf(beforeId) : -1;
  if (at === -1) targetBase.push(boxId);
  else targetBase.splice(at, 0, boxId);
  next[sourceLocation] = source;
  next[targetLocation] = targetBase;
  return next;
}
