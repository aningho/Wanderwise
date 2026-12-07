import type { RoutingConfig } from "@/lib/routing/config";
import { MAX_EXACT_STOPS, MAX_PERMUTATION_STOPS } from "@/lib/routing/config";
import { bestOpenOrder, routeCost } from "@/lib/routing/order";
import type { PlacePin, RoutingPlace, TravelMatrix } from "@/lib/routing/types";

export type OptimiseDayInput = {
  dayIndex: number;
  quota: number;
  availableMinutes: number;
  startMinutes: number;
  availability: "full" | "arrival" | "departure";
};

export type OptimisedStop = {
  id: string;
  orderIndex: number;
  hoursConflict: boolean;
  estimatedMinutes: number;
  arrivalMinutes: number;
  departureMinutes: number;
};

export type OptimisedDay = {
  dayIndex: number;
  stops: OptimisedStop[];
  travelMinutes: number;
  visitMinutes: number;
  dayTimeUsed: number;
  availableMinutes: number;
  startMinutes: number;
};

export type OptimiseResult = {
  days: OptimisedDay[];
  dropped: RoutingPlace[];
  optMs: number;
};

type WorkingDay = {
  dayIndex: number;
  quota: number;
  availableMinutes: number;
  startMinutes: number;
  availability: "full" | "arrival" | "departure";
  stopIndexes: number[];
  order: number[];
  routeMinutes: number;
  visitMinutes: number;
};

const PRIORITY_PENALTY = 1000;

function indexMap(places: RoutingPlace[]): Map<string, number> {
  return new Map(places.map((place, index) => [place.id, index]));
}

function pairDistance(matrix: TravelMatrix, a: number, b: number): number {
  return matrix.s[a * matrix.size + b];
}

function averageDistanceTo(matrix: TravelMatrix, place: number, group: number[]): number {
  if (!group.length) return Number.POSITIVE_INFINITY;
  let total = 0;
  for (const member of group) total += pairDistance(matrix, place, member);
  return total / group.length;
}

function seededGroups(input: {
  places: RoutingPlace[];
  matrix: TravelMatrix;
  days: OptimiseDayInput[];
}): number[][] {
  const { places, matrix, days } = input;
  const count = places.length;
  const groups: number[][] = days.map(() => []);
  if (count === 0 || days.length === 0) return groups;

  const openDays = days
    .map((day, index) => ({ index, quota: day.quota }))
    .filter((day) => day.quota > 0)
    .sort((a, b) => b.quota - a.quota)
    .map((day) => day.index);
  if (!openDays.length) return groups;

  const byScore = Array.from({ length: count }, (_, index) => index)
    .filter((index) => !places[index].lockedDay && !places[index].pin)
    .sort((a, b) => places[b].score - places[a].score);

  if (!byScore.length) {
    const lockedOnly = Array.from({ length: count }, (_, index) => index).filter(
      (index) => places[index].lockedDay !== undefined && places[index].lockedDay !== null,
    );
    for (const index of lockedOnly) {
      const target = places[index].lockedDay as number;
      if (target >= 0 && target < groups.length) groups[target].push(index);
    }
    return groups;
  }

  const seedPoolSize = Math.min(count, Math.max(openDays.length, openDays.length * 2));
  const seedPool = byScore.slice(0, seedPoolSize);
  const seeds: number[] = [seedPool[0]];

  const seedCount = Math.min(openDays.length, count);
  while (seeds.length < seedCount) {
    let best = -1;
    let bestDistance = -1;
    for (const candidate of seedPool) {
      if (seeds.includes(candidate)) continue;
      let nearest = Number.POSITIVE_INFINITY;
      for (const seed of seeds) {
        nearest = Math.min(nearest, pairDistance(matrix, candidate, seed));
      }
      if (nearest > bestDistance) {
        bestDistance = nearest;
        best = candidate;
      }
    }
    if (best < 0) break;
    seeds.push(best);
  }

  seeds.forEach((seed, position) => {
    groups[openDays[position % openDays.length]].push(seed);
  });

  const assigned = new Set<number>(seeds);
  const pinnedIndexes = Array.from({ length: count }, (_, index) => index).filter(
    (index) => places[index].pin && !assigned.has(index),
  );

  for (const index of pinnedIndexes) {
    const target = cheapestDayFor(index, groups, matrix, days, places);
    if (target >= 0) {
      groups[target].push(index);
      assigned.add(index);
    }
  }

  const lockedIndexes = Array.from({ length: count }, (_, index) => index).filter(
    (index) =>
      places[index].lockedDay !== undefined &&
      places[index].lockedDay !== null &&
      !assigned.has(index),
  );

  for (const index of lockedIndexes) {
    const target = places[index].lockedDay as number;
    if (target < 0 || target >= groups.length) continue;
    groups[target].push(index);
    assigned.add(index);
  }

  let remaining = Array.from({ length: count }, (_, index) => index).filter(
    (index) => !assigned.has(index),
  );

  while (remaining.length > 0) {
    let bestPlace = -1;
    let bestDay = -1;
    let bestCost = Number.POSITIVE_INFINITY;
    let bestScore = -1;

    for (const place of remaining) {
      for (let dayIndex = 0; dayIndex < groups.length; dayIndex += 1) {
        if (quotaUsed(groups[dayIndex], places) >= days[dayIndex].quota) continue;
        const cost = averageDistanceTo(matrix, place, groups[dayIndex]);
        const comparable = Number.isFinite(cost) ? cost : 0;
        if (
          comparable < bestCost ||
          (comparable === bestCost && places[place].score > bestScore)
        ) {
          bestCost = comparable;
          bestPlace = place;
          bestDay = dayIndex;
          bestScore = places[place].score;
        }
      }
    }

    if (bestPlace < 0 || bestDay < 0) break;
    groups[bestDay].push(bestPlace);
    assigned.add(bestPlace);
    remaining = remaining.filter((index) => index !== bestPlace);
  }

  for (const leftover of remaining) {
    const target = cheapestDayFor(leftover, groups, matrix, days, places);
    if (target >= 0) groups[target].push(leftover);
  }

  return groups;
}

function quotaUsed(group: number[], places: RoutingPlace[]): number {
  return group.filter((index) => places[index].lockedDay === undefined).length;
}

function cheapestDayFor(
  place: number,
  groups: number[][],
  matrix: TravelMatrix,
  days: OptimiseDayInput[],
  places: RoutingPlace[],
): number {
  let bestDay = -1;
  let bestCost = Number.POSITIVE_INFINITY;
  let bestScore = -1;
  for (let dayIndex = 0; dayIndex < groups.length; dayIndex += 1) {
    if (quotaUsed(groups[dayIndex], places) >= days[dayIndex].quota) continue;
    const cost = averageDistanceTo(matrix, place, groups[dayIndex]);
    const comparable = Number.isFinite(cost) ? cost : 0;
    if (comparable < bestCost || (comparable === bestCost && places[place].score > bestScore)) {
      bestCost = comparable;
      bestDay = dayIndex;
      bestScore = places[place].score;
    }
  }
  return bestDay;
}

type DayEvaluator = (stopIndexes: number[]) => { routeMinutes: number; order: number[] };

function makeEvaluator(input: {
  places: RoutingPlace[];
  matrix: TravelMatrix;
}): DayEvaluator {
  const cache = new Map<string, { routeMinutes: number; order: number[] }>();
  const { places, matrix } = input;

  return (stopIndexes: number[]) => {
    const key = [...stopIndexes].sort((a, b) => a - b).join(",");
    const hit = cache.get(key);
    if (hit) return hit;
    if (stopIndexes.length === 0) {
      const empty = { routeMinutes: 0, order: [] };
      cache.set(key, empty);
      return empty;
    }
    const pins: (PlacePin | null)[] = stopIndexes.map((index) => places[index].pin ?? null);
    const result = bestOpenOrder({ matrix, stops: stopIndexes, pins });
    const value = { routeMinutes: result.cost, order: result.order };
    cache.set(key, value);
    return value;
  };
}

function movesFreely(place: RoutingPlace): boolean {
  return !place.pin && place.lockedDay === undefined;
}

function visitMinutesOf(places: RoutingPlace[], stopIndexes: number[]): number {
  return stopIndexes.reduce((sum, index) => sum + places[index].visitMinutes, 0);
}

function dayOverflow(day: Pick<WorkingDay, "routeMinutes" | "visitMinutes" | "availableMinutes">): number {
  return Math.max(0, day.visitMinutes + day.routeMinutes - day.availableMinutes);
}

function objective(
  days: WorkingDay[],
  places: RoutingPlace[],
  priorityWeight: number,
): number {
  let total = 0;
  for (const day of days) {
    total += day.routeMinutes;
    total += PRIORITY_PENALTY * dayOverflow(day);
    for (const index of day.stopIndexes) {
      total += priorityWeight * places[index].score * day.dayIndex;
    }
  }
  return total;
}

function localSearch(input: {
  groups: number[][];
  places: RoutingPlace[];
  matrix: TravelMatrix;
  config: RoutingConfig;
  days: OptimiseDayInput[];
  deadline: number;
}): WorkingDay[] {
  const { places, config, days } = input;
  const evaluate = makeEvaluator({ places, matrix: input.matrix });

  const working: WorkingDay[] = input.groups.map((group, index) => {
    const evaluated = evaluate(group);
    return {
      dayIndex: index,
      quota: days[index].quota,
      availableMinutes: days[index].availableMinutes,
      startMinutes: days[index].startMinutes,
      availability: days[index].availability,
      stopIndexes: [...group],
      order: evaluated.order,
      routeMinutes: evaluated.routeMinutes,
      visitMinutes: visitMinutesOf(places, group),
    };
  });

  const refresh = (day: WorkingDay) => {
    const evaluated = evaluate(day.stopIndexes);
    day.order = evaluated.order;
    day.routeMinutes = evaluated.routeMinutes;
    day.visitMinutes = visitMinutesOf(places, day.stopIndexes);
  };

  let total = objective(working, places, config.priorityWeight);
  let passes = 0;

  while (passes < config.maxPasses && Date.now() < input.deadline) {
    passes += 1;
    let improved = false;

    outer: for (let a = 0; a < working.length; a += 1) {
      const dayA = working[a];
      for (let b = a + 1; b < working.length; b += 1) {
        const dayB = working[b];
        for (const indexA of dayA.stopIndexes) {
          if (!movesFreely(places[indexA])) continue;
          for (const indexB of dayB.stopIndexes) {
            if (!movesFreely(places[indexB])) continue;
            if (Date.now() >= input.deadline) break outer;

            const previousA = [...dayA.stopIndexes];
            const previousB = [...dayB.stopIndexes];
            dayA.stopIndexes = previousA.map((index) => (index === indexA ? indexB : index));
            dayB.stopIndexes = previousB.map((index) => (index === indexB ? indexA : index));
            refresh(dayA);
            refresh(dayB);

            const candidate = objective(working, places, config.priorityWeight);
            if (candidate + 1e-6 < total) {
              total = candidate;
              improved = true;
              break outer;
            }

            dayA.stopIndexes = previousA;
            dayB.stopIndexes = previousB;
            refresh(dayA);
            refresh(dayB);
          }
        }
      }
    }

    if (!improved) break;
  }

  return working;
}

function simulateDay(input: {
  order: number[];
  places: RoutingPlace[];
  matrix: TravelMatrix;
  startMinutes: number;
}): {
  visits: { id: string; arrivalMinutes: number; departureMinutes: number; conflict: boolean }[];
  travelMinutes: number;
  endMinutes: number;
  hoursInfeasible: boolean;
} {
  const { order, places, matrix } = input;
  const visits: { id: string; arrivalMinutes: number; departureMinutes: number; conflict: boolean }[] = [];
  let clock = input.startMinutes;
  let travelMinutes = 0;
  let hoursInfeasible = false;

  for (let position = 0; position < order.length; position += 1) {
    const index = order[position];
    const place = places[index];
    if (position > 0) {
      const previous = order[position - 1];
      const hop = matrix.t[previous * matrix.size + index];
      travelMinutes += hop;
      clock += hop;
    }

    let arrival = clock;
    if (place.opensAt !== null && place.opensAt !== undefined && arrival < place.opensAt) {
      arrival = place.opensAt;
    }

    const departure = arrival + place.visitMinutes;
    let conflict = false;
    if (place.closesAt !== null && place.closesAt !== undefined) {
      if (departure > place.closesAt) {
        conflict = true;
        hoursInfeasible = true;
      }
    }

    visits.push({ id: place.id, arrivalMinutes: arrival, departureMinutes: departure, conflict });
    clock = departure;
  }

  return { visits, travelMinutes, endMinutes: clock, hoursInfeasible };
}

function permutations(values: number[]): number[][] {
  if (values.length <= 1) return [values];
  const result: number[][] = [];
  for (let index = 0; index < values.length; index += 1) {
    const rest = [...values.slice(0, index), ...values.slice(index + 1)];
    for (const tail of permutations(rest)) {
      result.push([values[index], ...tail]);
    }
  }
  return result;
}

function orderRespectingHours(input: {
  order: number[];
  places: RoutingPlace[];
  matrix: TravelMatrix;
  startMinutes: number;
}): { order: number[]; conflictIds: Set<string> } {
  const { order, places, matrix, startMinutes } = input;
  if (!order.length) return { order, conflictIds: new Set() };

  const hasHours = order.some((index) => {
    const place = places[index];
    return place.opensAt != null || place.closesAt != null;
  });
  if (!hasHours) return { order, conflictIds: new Set() };

  const firstPinned = order.find((index) => places[index].pin === "first");
  const lastPinned = order.find((index) => places[index].pin === "last");

  const middle = order.filter((index) => index !== firstPinned && index !== lastPinned);

  const candidates: number[][] = [];
  if (middle.length <= MAX_PERMUTATION_STOPS) {
    for (const perm of permutations(middle)) {
      candidates.push([
        ...(firstPinned !== undefined ? [firstPinned] : []),
        ...perm,
        ...(lastPinned !== undefined ? [lastPinned] : []),
      ]);
    }
  } else {
    candidates.push(order);
    candidates.push([...order].reverse());
  }

  let bestOrder = order;
  let bestCost = routeCost(matrix, order);
  let bestVisits: ReturnType<typeof simulateDay> | null = null;

  for (const candidate of candidates) {
    const cost = routeCost(matrix, candidate);
    const simulation = simulateDay({ order: candidate, places, matrix, startMinutes });
    if (simulation.hoursInfeasible) {
      if (!bestVisits || simulation.travelMinutes < bestVisits.travelMinutes) {
        if (cost <= bestCost || !bestVisits) {
          bestOrder = candidate;
          bestCost = cost;
          bestVisits = simulation;
        }
      }
      continue;
    }
    if (!bestVisits || bestVisits.hoursInfeasible) {
      bestOrder = candidate;
      bestCost = cost;
      bestVisits = simulation;
      continue;
    }
    if (cost < bestCost) {
      bestOrder = candidate;
      bestCost = cost;
      bestVisits = simulation;
    }
  }

  const conflictIds = new Set(
    (bestVisits?.visits ?? []).filter((visit) => visit.conflict).map((visit) => visit.id),
  );
  return { order: bestOrder, conflictIds };
}

export function optimiseRoutes(input: {
  places: RoutingPlace[];
  matrix: TravelMatrix;
  days: OptimiseDayInput[];
  config: RoutingConfig;
}): OptimiseResult {
  const startedAt = Date.now();
  const deadline = startedAt + input.config.optimizerBudgetMs;
  const { places, matrix, config } = input;

  if (!places.length || !input.days.length) {
    return {
      days: input.days.map((day) => ({
        dayIndex: day.dayIndex,
        stops: [],
        travelMinutes: 0,
        visitMinutes: 0,
        dayTimeUsed: 0,
        availableMinutes: day.availableMinutes,
        startMinutes: day.startMinutes,
      })),
      dropped: [],
      optMs: Date.now() - startedAt,
    };
  }

  const groups = seededGroups({ places, matrix, days: input.days });
  const working = localSearch({
    groups,
    places,
    matrix,
    config,
    days: input.days,
    deadline,
  });

  const dropped: RoutingPlace[] = [];
  const droppedIndexes = new Set<number>();

  const maxScore = Math.max(...places.map((place) => place.score));

  for (const day of working) {
    let guard = 0;
    while (
      day.visitMinutes + day.routeMinutes > day.availableMinutes &&
      day.stopIndexes.length > 0 &&
      guard < places.length
    ) {
      guard += 1;
      const removable = day.stopIndexes
        .filter((index) => movesFreely(places[index]) && places[index].score < maxScore)
        .sort((a, b) => places[a].score - places[b].score);
      if (!removable.length) break;
      const victim = removable[0];
      day.stopIndexes = day.stopIndexes.filter((index) => index !== victim);
      droppedIndexes.add(victim);
      const evaluated = bestOpenOrder({
        matrix,
        stops: day.stopIndexes,
        pins: day.stopIndexes.map((index) => places[index].pin ?? null),
      });
      day.order = evaluated.order;
      day.routeMinutes = evaluated.cost;
      day.visitMinutes = visitMinutesOf(places, day.stopIndexes);
    }
  }

  const emptyDays = working.filter((day) => day.stopIndexes.length === 0);
  if (emptyDays.length) {
    const available = places
      .map((_, index) => index)
      .filter((index) => droppedIndexes.has(index));

    for (const day of emptyDays) {
      if (!available.length) break;
      let best = -1;
      let bestDistance = 40;
      for (const index of available) {
        const otherDayStops = working
          .filter((candidate) => candidate !== day)
          .flatMap((candidate) => candidate.stopIndexes);
        for (const stop of otherDayStops) {
          const distance = matrix.t[stop * matrix.size + index];
          if (distance < bestDistance) {
            bestDistance = distance;
            best = index;
          }
        }
      }
      if (best < 0) continue;
      day.stopIndexes.push(best);
      available.splice(available.indexOf(best), 1);
      droppedIndexes.delete(best);
      const evaluated = bestOpenOrder({ matrix, stops: day.stopIndexes });
      day.order = evaluated.order;
      day.routeMinutes = evaluated.cost;
      day.visitMinutes = visitMinutesOf(places, day.stopIndexes);
    }
  }

  for (const index of droppedIndexes) dropped.push(places[index]);

  const resultDays: OptimisedDay[] = working.map((day) => {
    const { order, conflictIds } = orderRespectingHours({
      order: day.order,
      places,
      matrix,
      startMinutes: day.startMinutes,
    });

    const simulation = simulateDay({ order, places, matrix, startMinutes: day.startMinutes });
    const travelMinutes = simulation.travelMinutes;
    const visitMinutes = visitMinutesOf(places, day.stopIndexes);

    const stops: OptimisedStop[] = order.map((index, position) => {
      const visit = simulation.visits[position];
      return {
        id: places[index].id,
        orderIndex: position,
        hoursConflict: conflictIds.has(places[index].id),
        estimatedMinutes: places[index].visitMinutes,
        arrivalMinutes: visit?.arrivalMinutes ?? day.startMinutes,
        departureMinutes: visit?.departureMinutes ?? day.startMinutes,
      };
    });

    return {
      dayIndex: day.dayIndex,
      stops,
      travelMinutes,
      visitMinutes,
      dayTimeUsed: visitMinutes + travelMinutes,
      availableMinutes: day.availableMinutes,
      startMinutes: day.startMinutes,
    };
  });

  const reordered = reorderFullDays(resultDays, input.days, places);

  return { days: reordered, dropped, optMs: Date.now() - startedAt };
}

function reorderFullDays(
  days: OptimisedDay[],
  inputDays: OptimiseDayInput[],
  places: RoutingPlace[],
): OptimisedDay[] {
  const byId = new Map(places.map((place) => [place.id, place]));
  const scoreOf = (id: string) => byId.get(id)?.score ?? 0;
  const priorityOf = (day: OptimisedDay) =>
    day.stops.reduce((sum, stop) => sum + scoreOf(stop.id), 0);
  const hasLockedStop = (day: OptimisedDay) =>
    day.stops.some((stop) => byId.get(stop.id)?.lockedDay !== undefined);

  const slots = inputDays.map((day, position) => ({
    day: days[position],
    availability: day.availability,
    quota: day.quota,
    position,
  }));

  const next = [...days];
  const groups = new Map<string, typeof slots>();
  for (const entry of slots) {
    if (entry.availability !== "full") continue;
    if (hasLockedStop(entry.day)) continue;
    const key = String(entry.quota);
    groups.set(key, [...(groups.get(key) ?? []), entry]);
  }

  for (const group of groups.values()) {
    if (group.length < 2) continue;
    const sorted = [...group].sort((a, b) => priorityOf(b.day) - priorityOf(a.day));
    const positions = group.map((entry) => entry.position).sort((a, b) => a - b);
    sorted.forEach((entry, index) => {
      const slot = positions[index];
      next[slot] = { ...entry.day, dayIndex: days[slot].dayIndex };
    });
  }

  return next;
}

export const ROUTING_EXACT_DAY_STOPS = MAX_EXACT_STOPS;
export { indexMap };
