import { MAX_EXACT_STOPS } from "@/lib/routing/config";
import type { PlacePin, TravelMatrix } from "@/lib/routing/types";

export type OrderInput = {
  matrix: TravelMatrix;
  stops: number[];
  pins?: (PlacePin | null | undefined)[];
  anchorIndex?: number | null;
};

export type OrderResult = {
  order: number[];
  cost: number;
};

function t(matrix: TravelMatrix, from: number, to: number): number {
  return matrix.t[from * matrix.size + to];
}

export function routeCost(matrix: TravelMatrix, order: number[]): number {
  let total = 0;
  for (let index = 0; index + 1 < order.length; index += 1) {
    total += t(matrix, order[index], order[index + 1]);
  }
  return total;
}

function exactPath(
  matrix: TravelMatrix,
  first: number | null,
  last: number | null,
  middle: number[],
): OrderResult {
  const m = middle.length;
  if (m === 0) {
    const cost = first !== null && last !== null ? t(matrix, first, last) : 0;
    return { order: [], cost };
  }
  if (m > 16) {
    return heuristicPath(matrix, first, last, middle);
  }

  const full = (1 << m) - 1;
  const size = (full + 1) * m;
  const dp = new Float64Array(size).fill(Number.POSITIVE_INFINITY);
  const parent = new Int16Array(size).fill(-1);

  for (let j = 0; j < m; j += 1) {
    dp[(1 << j) * m + j] = first === null ? 0 : t(matrix, first, middle[j]);
  }

  for (let mask = 1; mask <= full; mask += 1) {
    for (let j = 0; j < m; j += 1) {
      const current = dp[mask * m + j];
      if (!Number.isFinite(current)) continue;
      for (let k = 0; k < m; k += 1) {
        if (mask & (1 << k)) continue;
        const nextMask = mask | (1 << k);
        const candidate = current + t(matrix, middle[j], middle[k]);
        if (candidate < dp[nextMask * m + k]) {
          dp[nextMask * m + k] = candidate;
          parent[nextMask * m + k] = j;
        }
      }
    }
  }

  let best = Number.POSITIVE_INFINITY;
  let bestLast = -1;
  for (let j = 0; j < m; j += 1) {
    let candidate = dp[full * m + j];
    if (!Number.isFinite(candidate)) continue;
    if (last !== null) candidate += t(matrix, middle[j], last);
    if (candidate < best) {
      best = candidate;
      bestLast = j;
    }
  }
  if (bestLast < 0) return heuristicPath(matrix, first, last, middle);

  const reversed: number[] = [];
  let mask = full;
  let current = bestLast;
  while (current >= 0) {
    reversed.push(middle[current]);
    const previous = parent[mask * m + current];
    mask ^= 1 << current;
    current = previous;
  }

  return { order: reversed.reverse(), cost: best };
}

function nearestNeighbourPath(
  matrix: TravelMatrix,
  first: number | null,
  last: number | null,
  middle: number[],
): number[] {
  const remaining = [...middle];
  const path: number[] = [];
  let current = first;

  if (current === null) {
    let bestStart = 0;
    let bestScore = Number.POSITIVE_INFINITY;
    for (let index = 0; index < remaining.length; index += 1) {
      const score = last === null ? 0 : t(matrix, remaining[index], last);
      const fromAnywhere = Math.min(
        ...remaining.map((other) =>
          other === remaining[index] ? Number.POSITIVE_INFINITY : t(matrix, remaining[index], other),
        ),
      );
      const value = score + (Number.isFinite(fromAnywhere) ? fromAnywhere : 0);
      if (value < bestScore) {
        bestScore = value;
        bestStart = index;
      }
    }
    current = remaining.splice(bestStart, 1)[0];
    path.push(current);
  }

  while (remaining.length > 0) {
    let bestIndex = 0;
    let bestCost = Number.POSITIVE_INFINITY;
    for (let index = 0; index < remaining.length; index += 1) {
      const cost = t(matrix, current, remaining[index]);
      if (cost < bestCost) {
        bestCost = cost;
        bestIndex = index;
      }
    }
    current = remaining.splice(bestIndex, 1)[0];
    path.push(current);
  }
  return path;
}

function heuristicPath(
  matrix: TravelMatrix,
  first: number | null,
  last: number | null,
  middle: number[],
): OrderResult {
  const path = nearestNeighbourPath(matrix, first, last, middle);
  const improve = (candidate: number[]): number[] => optimiseMiddle(matrix, first, last, candidate);
  const improved = improve(path);
  const sequence = [
    ...(first !== null ? [first] : []),
    ...improved,
    ...(last !== null ? [last] : []),
  ];
  return { order: improved, cost: routeCost(matrix, sequence) };
}

function optimiseMiddle(
  matrix: TravelMatrix,
  first: number | null,
  last: number | null,
  middle: number[],
): number[] {
  let best = [...middle];
  let bestCost = routeCost(matrix, [...(first !== null ? [first] : []), ...best, ...(last !== null ? [last] : [])]);
  let improved = true;
  let rounds = 0;

  const costOf = (candidate: number[]) =>
    routeCost(matrix, [
      ...(first !== null ? [first] : []),
      ...candidate,
      ...(last !== null ? [last] : []),
    ]);

  while (improved && rounds < 40) {
    improved = false;
    rounds += 1;

    for (let i = 0; i < best.length - 1; i += 1) {
      for (let j = i + 1; j < best.length; j += 1) {
        const candidate = [...best.slice(0, i), ...best.slice(i, j + 1).reverse(), ...best.slice(j + 1)];
        const cost = costOf(candidate);
        if (cost + 1e-6 < bestCost) {
          best = candidate;
          bestCost = cost;
          improved = true;
        }
      }
    }

    for (let length = 1; length <= 3; length += 1) {
      for (let start = 0; start + length <= best.length; start += 1) {
        const segment = best.slice(start, start + length);
        const rest = [...best.slice(0, start), ...best.slice(start + length)];
        for (let target = 0; target <= rest.length; target += 1) {
          if (target === start) continue;
          const candidate = [...rest.slice(0, target), ...segment, ...rest.slice(target)];
          const cost = costOf(candidate);
          if (cost + 1e-6 < bestCost) {
            best = candidate;
            bestCost = cost;
            improved = true;
          }
        }
      }
    }
  }

  return best;
}

export function bestOpenOrder(input: OrderInput): OrderResult {
  const pinned = input.pins ?? input.stops.map(() => null);
  if (input.stops.length === 0) return { order: [], cost: 0 };
  if (input.stops.length === 1) return { order: [...input.stops], cost: 0 };

  const firstPosition = pinned.findIndex((pin) => pin === "first");
  const lastPosition = pinned.findIndex((pin, index) => pin === "last" && index !== firstPosition);
  const first = firstPosition >= 0 ? input.stops[firstPosition] : null;
  const last = lastPosition >= 0 ? input.stops[lastPosition] : null;

  const middle = input.stops.filter((_, index) => index !== firstPosition && index !== lastPosition);

  if (input.stops.length <= MAX_EXACT_STOPS) {
    const exact = exactPath(input.matrix, first, last, middle);
    return {
      order: [...(first !== null ? [first] : []), ...exact.order, ...(last !== null ? [last] : [])],
      cost: exact.cost,
    };
  }

  const heuristic = heuristicPath(input.matrix, first, last, middle);
  return {
    order: [...(first !== null ? [first] : []), ...heuristic.order, ...(last !== null ? [last] : [])],
    cost: heuristic.cost,
  };
}

export function bruteForceBestOrder(input: OrderInput): OrderResult {
  const stops = input.stops;
  const best: OrderResult = { order: [], cost: Number.POSITIVE_INFINITY };
  const used = new Array(stops.length).fill(false);
  const current: number[] = [];

  const pins = input.pins ?? stops.map(() => null);
  const firstIndex = pins.findIndex((pin) => pin === "first");
  const lastIndex = pins.findIndex((pin, index) => pin === "last" && index !== firstIndex);

  function walk() {
    if (current.length === stops.length) {
      const validFirst = firstIndex < 0 || current[0] === stops[firstIndex];
      const validLast = lastIndex < 0 || current[current.length - 1] === stops[lastIndex];
      if (!validFirst || !validLast) return;
      const cost = routeCost(input.matrix, current);
      if (cost < best.cost) {
        best.order = [...current];
        best.cost = cost;
      }
      return;
    }
    for (let index = 0; index < stops.length; index += 1) {
      if (used[index]) continue;
      used[index] = true;
      current.push(stops[index]);
      walk();
      current.pop();
      used[index] = false;
    }
  }

  walk();
  return best;
}
