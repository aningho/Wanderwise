import { randomUUID } from "node:crypto";

import { formatINR, money, recalculateBudget } from "@/lib/budget";
import {
  addDays,
  formatDateRange,
  inferEndDate,
  inferStartDate,
  inferTripDays,
  parseDateOnly,
  todayISO,
} from "@/lib/dates";
import {
  LOCAL_TRANSPORT_COST,
  MEAL_COST,
  MODE_FACTOR,
  SHOPPING_PER_DAY,
  chooseHotel,
  chooseLocalMode,
  chooseMode,
  isDestinationNear,
  normalizeStyle,
  pickStyleForBudget,
} from "@/lib/mock/cost";
import { findMockDestination, genericDestination, type MockDestination } from "@/lib/mock/data";
import type {
  Budget,
  DayPlan,
  ItineraryItem,
  TripPlan,
  TripPlanContent,
  WhatIfContent,
} from "@/lib/schemas/plan";
import { stripPlanMeta } from "@/lib/planNormalize";
import type { TripRequest } from "@/lib/schemas/tripRequest";

const MONTHS = [
  "January",
  "February",
  "March",
  "April",
  "May",
  "June",
  "July",
  "August",
  "September",
  "October",
  "November",
  "December",
];

function safeDate(iso: string | null): string | null {
  return parseDateOnly(iso) ? iso : null;
}

function timetable(pace?: string): [string, string][] {
  if (pace === "Packed") {
    return [
      ["08:30", "10:30"],
      ["13:00", "14:00"],
      ["15:00", "17:00"],
      ["17:15", "17:45"],
      ["18:30", "19:30"],
    ];
  }
  if (pace === "Relaxed") {
    return [
      ["10:00", "12:00"],
      ["13:30", "14:30"],
      ["16:00", "18:00"],
      ["18:15", "18:45"],
      ["20:00", "21:00"],
    ];
  }
  return [
    ["09:00", "11:00"],
    ["13:00", "14:00"],
    ["15:00", "17:00"],
    ["17:15", "17:45"],
    ["19:00", "20:00"],
  ];
}

function alternativesFor(destination: MockDestination, start: number, localMode: string) {
  // Offset by two so an alternative is not another stop already scheduled today.
  return [2, 3].map((offset, index) => {
    const attraction = destination.attractions[(start + offset) % destination.attractions.length];
    return {
      place: attraction.name,
      why:
        index === 0
          ? `A quieter swap if the main sight is crowded. Getting there: ${localMode.toLowerCase()}.`
          : `Good if you want a shorter stop; entry is about ${formatINR(attraction.cost)}.`,
      cost: money(attraction.cost),
    };
  });
}

function foodAlternatives(destination: MockDestination) {
  return [
    {
      place: `Another local spot for ${destination.foods[1]}`,
      why: "Backup if your first choice is closed. Ask about cross-contamination if you have allergies.",
      cost: null,
    },
  ];
}

function stayAlternatives(destination: MockDestination) {
  const alternative = destination.hotels[1] ?? destination.hotels[0];
  return [
    {
      place: alternative.name,
      why: alternative.why,
      cost: money(alternative.rate),
    },
  ];
}

function buildDay(
  dayNumber: number,
  date: string | null,
  destination: MockDestination,
  hotelName: string,
  pace: string | undefined,
  localMode: string,
  mealCost: number,
): DayPlan {
  const slots = timetable(pace);
  const start = (dayNumber - 1) * 2;
  const morning = destination.attractions[start % destination.attractions.length];
  const afternoon = destination.attractions[(start + 1) % destination.attractions.length];
  const items: ItineraryItem[] = [];

  items.push({
    id: `d${dayNumber}-morning`,
    startTime: slots[0][0],
    endTime: slots[0][1],
    place: morning.name,
    type: "attraction",
    lat: morning.lat,
    lng: morning.lng,
    travelTimeToNext: "15–25 min",
    transportMode: localMode,
    cost: money(morning.cost),
    tip: morning.tip,
    alternatives: alternativesFor(destination, start, localMode),
  });

  if (dayNumber === 1) {
    items.push({
      id: `d${dayNumber}-stay`,
      startTime: "12:00",
      endTime: "12:30",
      place: `Check in at ${hotelName}`,
      type: "stay",
      lat: destination.lat,
      lng: destination.lng,
      travelTimeToNext: "10 min walk to lunch",
      transportMode: "Walking",
      cost: money(0),
      tip: "Ask for a map and confirm check-out time. Keep valuables in the room safe.",
      alternatives: stayAlternatives(destination),
    });
  }

  items.push({
    id: `d${dayNumber}-lunch`,
    startTime: slots[1][0],
    endTime: slots[1][1],
    place: `Lunch: ${destination.foods[1]}`,
    type: "food",
    lat: destination.lat,
    lng: destination.lng,
    travelTimeToNext: "15 min to the next stop",
    transportMode: localMode,
    cost: money(Math.round(mealCost * 0.35)),
    tip: "Ask for the day's thali or set meal — it is usually the best value.",
    alternatives: foodAlternatives(destination),
  });

  items.push({
    id: `d${dayNumber}-afternoon`,
    startTime: slots[2][0],
    endTime: slots[2][1],
    place: afternoon.name,
    type: "attraction",
    lat: afternoon.lat,
    lng: afternoon.lng,
    travelTimeToNext: "10 min to a café",
    transportMode: localMode,
    cost: money(afternoon.cost),
    tip: afternoon.tip,
    alternatives: alternativesFor(destination, start + 1, localMode),
  });

  items.push({
    id: `d${dayNumber}-rest`,
    startTime: slots[3][0],
    endTime: slots[3][1],
    place: `Coffee and rest near ${afternoon.name}`,
    type: "rest",
    lat: afternoon.lat,
    lng: afternoon.lng,
    travelTimeToNext: "20 min to dinner",
    transportMode: "Walking",
    cost: money(150),
    tip: "Use this break to check tomorrow's weather and travel times.",
    alternatives: [
      {
        place: "Local tea shop or bakery",
        why: "A cheap, quick break if you want to keep moving.",
        cost: money(100),
      },
    ],
  });

  items.push({
    id: `d${dayNumber}-dinner`,
    startTime: slots[4][0],
    endTime: slots[4][1],
    place: `Dinner: ${destination.foods[2]}`,
    type: "food",
    lat: destination.lat,
    lng: destination.lng,
    travelTimeToNext: null,
    transportMode: null,
    cost: money(Math.round(mealCost * 0.4)),
    tip: "Reserve a table if you want a view. Ask about spice level and allergens.",
    alternatives: foodAlternatives(destination),
  });

  return {
    day: dayNumber,
    date,
    title: `${morning.name} & ${afternoon.name}`,
    summary: `A ${pace?.toLowerCase() ?? "balanced"} day around ${destination.name} with time for lunch and a proper break.`,
    items,
  };
}

function buildChecklist(request: TripRequest) {
  const hasMedical = Boolean(request.health?.allergies) ||
    (request.health?.medicalConditions ?? []).some((condition) => condition !== "None");
  return [
    {
      item: "Government photo ID",
      required: true,
      note: "Required at most hotels and for transport checks.",
    },
    {
      item: "Bookings and tickets saved offline",
      required: true,
      note: "Screenshot your stay, transport and any timed-entry tickets.",
    },
    {
      item: "Travel insurance policy",
      required: request.health?.travelInsurance !== "Yes",
      note: "Check that medical care and cancellations are covered.",
    },
    {
      item: "Medicines and prescriptions",
      required: hasMedical,
      note: "Keep medicines in original packaging with a doctor's note.",
    },
    {
      item: "Emergency contacts and embassy details",
      required: true,
      note: "Save them offline and share your itinerary with someone at home.",
    },
    {
      item: "Passport with 6+ months validity",
      required: (request.documents?.nationality ?? "India") !== "India",
      note: "Also carry a photocopy or cloud copy.",
    },
    {
      item: "Visa or permit",
      required: request.documents?.visaRequired === "Yes" && (request.documents?.nationality ?? "India") !== "India",
      note: "Apply early; processing times vary.",
    },
    {
      item: "Power bank and universal adapter",
      required: false,
      note: "Useful on long travel days and for navigation.",
    },
  ];
}

export function generateMockPlan(request: TripRequest, destinationName?: string): TripPlan {
  const destination =
    findMockDestination(destinationName ?? request.to) ??
    genericDestination(destinationName ?? request.to ?? "Your destination");
  const days = inferTripDays(request);
  const people = request.people ?? 1;
  const startDate = inferStartDate(request);
  const endDate = inferEndDate(request);
  const pace = request.pace ?? "Balanced";
  const requestedStyle = normalizeStyle(request.budgetStyle);
  const style = pickStyleForBudget(request, destination, days, people);
  const today = todayISO();
  const month = startDate
    ? (parseDateOnly(startDate)?.getUTCMonth() ?? new Date().getUTCMonth())
    : new Date().getUTCMonth();
  const monthName = MONTHS[month];
  const near = isDestinationNear(destination, request.from);
  const localMode = chooseLocalMode(request, destination);
  const hotel = chooseHotel(destination, request, style);
  const nights = Math.max(1, days - 1);
  const rooms = hotel.style === "Hostel" ? people : Math.ceil(people / 2);
  const mealCost = MEAL_COST[style];
  const shoppingPerDay = SHOPPING_PER_DAY[style];
  const travel = near || !request.from ? destination.nearTravel : destination.farTravel;
  const mode = chooseMode(request, destination);
  const modeFactor = MODE_FACTOR[mode] ?? 1;
  const legCost = money(travel.cost * modeFactor);
  const roundTrip = request.travelType !== "One Way";
  const returnCost = roundTrip ? legCost.amount : 0;
  const localCostPerDay = LOCAL_TRANSPORT_COST[localMode] ?? 200;

  const dayPlans = Array.from({ length: days }, (_, index) => {
    const date = startDate ? addDays(startDate, index) : null;
    return buildDay(
      index + 1,
      date,
      destination,
      hotel.name,
      pace,
      localMode,
      mealCost,
    );
  });

  const activityPerPerson = dayPlans.reduce(
    (sum, day) =>
      sum +
      day.items
        .filter((item) => item.type === "attraction")
        .reduce((itemSum, item) => itemSum + item.cost.amount, 0),
    0,
  );
  const activityGroup = activityPerPerson * people;
  const accommodationGroup = hotel.rate * nights * rooms;
  const foodPerPerson = mealCost * days;
  const shoppingPerPerson = shoppingPerDay * days;
  const visaFee =
    request.documents?.visaRequired === "Yes" && (request.documents?.nationality ?? "India") !== "India"
      ? 3000
      : 0;
  const otherPerPerson = (request.health?.travelInsurance === "Yes" ? 0 : 300) + 200 + visaFee;
  const localTransportPerPerson = localCostPerDay * days;

  const transportPerPerson = legCost.amount + returnCost + localTransportPerPerson;
  const lines = [
    {
      category: "Transport",
      perPerson: money(transportPerPerson),
      groupTotal: money(transportPerPerson * people),
    },
    {
      category: "Accommodation",
      perPerson: money(accommodationGroup / people),
      groupTotal: money(accommodationGroup),
    },
    {
      category: "Food",
      perPerson: money(foodPerPerson),
      groupTotal: money(foodPerPerson * people),
    },
    {
      category: "Activities",
      perPerson: money(activityPerPerson),
      groupTotal: money(activityGroup),
    },
    {
      category: "Shopping allowance",
      perPerson: money(shoppingPerPerson),
      groupTotal: money(shoppingPerPerson * people),
    },
    {
      category: "Other (insurance, taxes, misc.)",
      perPerson: money(otherPerPerson),
      groupTotal: money(otherPerPerson * people),
    },
  ];

  const budget: Budget = recalculateBudget({
    style,
    currency: "INR",
    lines,
    totalPerPerson: money(0),
    totalGroup: money(0),
    emergencyReserve: money(0),
    target: request.budget ?? null,
    targetMode: request.budget ? request.budgetMode ?? "total" : null,
    status: "none",
    overBy: null,
    cutCosts: [
      "Choose a hostel or homestay instead of a hotel",
      "Take a train or bus instead of a flight",
      "Swap one paid attraction per day for a free viewpoint or market",
      "Shorten the trip by one day",
    ],
  });

  const assumptionList = [
    request.from
      ? `We used ${request.from} as the starting point and kept travel times approximate.`
      : "No starting city was given, so we assumed a major Indian city. Travel times are approximate.",
    startDate
      ? `Dates: ${formatDateRange(startDate, endDate)}.`
      : `No dates were given, so the ${days}-day plan has flexible dates.`,
    request.budget
      ? `Budget target: ${formatINR(request.budget)} ${request.budgetMode === "per_person" ? "per person" : "total"}.`
      : "No budget was given, so costs use a mid-range estimate.",
    request.interests?.length
      ? `Interests considered: ${request.interests.join(", ")}.`
      : "No interests were selected, so the plan balances nature, food and culture.",
    request.foodPreference && request.foodPreference !== "No preference"
      ? `Food preference: ${request.foodPreference}. Restaurant dishes may still use shared kitchens.`
      : "No food preference was given; we included local dishes and noted vegetarian options.",
    ...(style !== requestedStyle
      ? [
          `Your budget was tight for ${requestedStyle} choices, so this plan uses ${style} options. Switch the budget style later if you want to compare.`,
        ]
      : []),
    "Prices are estimates for planning, not live quotes. Confirm before booking.",
    "This is sample data because mock mode is on — connect an API key for live research.",
  ];

  const weatherText = destination.bestMonths.includes(month)
    ? destination.weatherGood
    : destination.weatherShoulder;
  const allergyNote = request.health?.allergies
    ? `Allergy information is unconfirmed. You listed: ${request.health.allergies}. Never assume a restaurant is allergy-safe — ask about ingredients and cross-contamination.`
    : "No allergies were listed. If you have any, ask each restaurant about cross-contamination.";

  const sources = [
    ...destination.sources,
    { title: "IRCTC (train booking information)", url: "https://www.irctc.co.in/" },
  ];

  const checklist = buildChecklist(request);
  const visaNotes =
    (request.documents?.nationality ?? "India") === "India"
      ? "This is a domestic trip. Indian nationals do not need a visa; carry a government photo ID."
      : `You are travelling as a ${request.documents?.nationality ?? "non-Indian"} national. Check India's latest visa or e-Visa rules and passport validity before booking.`;

  const mapPins = dayPlans.flatMap((day) =>
    day.items
      .filter((item) => item.lat !== null && item.lng !== null)
      .map((item) => ({
        name: item.place,
        lat: item.lat as number,
        lng: item.lng as number,
        day: day.day,
      })),
  );

  const plan: TripPlanContent = {
    destination: {
      name: destination.name,
      region: destination.region,
      country: destination.country,
      lat: destination.lat,
      lng: destination.lng,
      summary: destination.summary,
      whyChosen:
        request.mode === "surprise"
          ? `Surprise Me picked ${destination.name} from the shortlist. ${destination.pitch}`
          : request.to
            ? `You chose ${destination.name}. ${destination.pitch} The plan keeps local hops short and respects your ${pace.toLowerCase()} pace.`
            : `We chose ${destination.name} for its ${destination.tags.slice(0, 3).join(", ").toLowerCase()} mix and because it fits a ${days}-day trip. ${destination.pitch}`,
    },
    assumptions: assumptionList,
    facts: {
      startDate: safeDate(startDate),
      endDate: safeDate(endDate),
      days,
      travellers: people,
      tripType: request.travelType ?? "Round Trip",
    },
    days: dayPlans,
    transport: {
      toDestination: {
        mode,
        duration: travel.time,
        cost: legCost,
        notes: `${travel.notes}${mode !== travel.bestMode ? ` You chose ${mode}; this is the closest practical option.` : ""}`,
      },
      fromDestination: {
        mode,
        duration: roundTrip ? travel.time : "—",
        cost: money(returnCost),
        notes: roundTrip
          ? travel.notes
          : "One-way trip: no return leg is included. Book your onward journey separately.",
      },
      local: dayPlans.map((day) => ({
        day: day.day,
        mode: localMode,
        notes:
          localMode === "Walking"
            ? "Most stops are close together; carry water and wear comfortable shoes."
            : `Use ${localMode.toLowerCase()} for local hops. Agree on fares before starting.`,
        cost: money(localCostPerDay),
      })),
    },
    accommodation: [hotel, ...destination.hotels.filter((item) => item.name !== hotel.name)]
      .slice(0, 3)
      .map((item) => ({
        name: item.name,
        area: item.area,
        style: item.style,
        pricePerNight: money(item.rate),
        why: item.why,
      })),
    food: {
      perDay: dayPlans.map((day) => ({
        day: day.day,
        breakfast: `${destination.foods[0]} and filter coffee`,
        lunch: destination.foods[1],
        dinner: destination.foods[2],
        snacks: destination.foods[3],
        mustTry: destination.foods,
        mealCost: money(mealCost),
        flags: [
          request.foodPreference && request.foodPreference !== "No preference"
            ? `Preference: ${request.foodPreference}`
            : "No specific food preference",
          ...(request.health?.allergies ? ["Allergy info: unconfirmed"] : []),
          "Costs are estimates",
        ],
        backup:
          "If your first choice is closed, pick a busy local restaurant and ask about ingredients and cross-contamination.",
      })),
      dietaryNotes: [
        allergyNote,
        "Meal costs are per person, per day, and are estimates.",
        request.foodPreference && request.foodPreference !== "No preference"
          ? `You selected ${request.foodPreference}. Mention it clearly when ordering.`
          : "No food preference was given, so we included local dishes with vegetarian options.",
      ],
    },
    budget,
    safety: {
      weather: [
        `${monthName} guidance: ${weatherText} Last checked ${today}.`,
        "Check the IMD forecast 48 hours before departure; mountain and coastal weather can change quickly.",
      ],
      hazards: destination.safety,
      advisories: [
        `Check the latest government travel advisory for ${destination.region} before booking. Last checked ${today}.`,
        "Keep a digital and paper copy of emergency contacts.",
      ],
      activityRisks: [
        ...(request.interests?.includes("Adventure")
          ? ["Use licensed adventure operators, inspect equipment and confirm insurance cover."]
          : []),
        ...(request.interests?.includes("Beaches")
          ? ["Follow lifeguard flags; currents can be strong."]
          : []),
        "Some walking surfaces and viewpoints are uneven; wear suitable shoes.",
      ],
      health: [
        allergyNote,
        "Carry prescription medicines in their original packaging and a basic first-aid kit.",
        "Drink bottled or filtered water if you are not used to the local supply.",
      ],
      localLaws: [
        "Carry a government photo ID at all times.",
        "Alcohol and smoking rules vary by state; check local rules.",
        "Ask before photographing people or religious ceremonies.",
      ],
      emergencyNumbers: [
        { label: "Emergency (police, fire, ambulance)", number: "112" },
        { label: "Ambulance", number: "108" },
        { label: "Police", number: "100" },
        { label: "Fire", number: "101" },
        { label: "Women's helpline", number: "1091" },
        { label: "Road accident helpline", number: "1073" },
      ],
      lastUpdated: today,
      sources,
    },
    documents: {
      checklist,
      visaNotes,
    },
    backupPlans: [
      {
        scenario: "If it rains on Day 2",
        plan: "Swap the outdoor sights for a museum, a long lunch and a café. Keep the evening free and check the forecast before heading out.",
      },
      {
        scenario: "If your transport is delayed",
        plan: "Call the hotel to hold your room. Move the first activity to the next morning instead of rushing.",
      },
      {
        scenario: "If someone feels unwell",
        plan: "Stop and rest, call 108 for urgent help, and keep your insurance details handy.",
      },
    ],
    map: {
      center:
        destination.lat !== null && destination.lng !== null
          ? { lat: destination.lat, lng: destination.lng }
          : null,
      pins: mapPins,
    },
    sources,
  };

  return {
    ...plan,
    id: randomUUID(),
    createdAt: new Date().toISOString(),
  };
}

export function generateMockWhatIf(plan: TripPlan, change: string): WhatIfContent {
  const updated = stripPlanMeta(plan);
  const changed: string[] = [];
  const lower = change.toLowerCase();
  const notes: string[] = [];
  const people = Math.max(1, updated.facts.travellers);

  if ((lower.includes("rain") || lower.includes("wet")) && lower.includes("2")) {
    const day = updated.days.find((item) => item.day === 2);
    if (day) {
      let swapped = 0;
      for (const item of day.items) {
        if (item.type === "attraction") {
          item.place = swapped === 0 ? "Indoor museum or gallery" : "Covered local market";
          item.tip = "Rain plan: this is an indoor backup. Confirm opening hours before going.";
          item.cost = money(swapped === 0 ? 300 : 0);
          item.lat = null;
          item.lng = null;
          changed.push(item.id);
          swapped += 1;
        }
        if (item.type === "rest") {
          item.place = "Coffee break near the covered market";
          item.lat = null;
          item.lng = null;
          changed.push(item.id);
        }
      }
      day.title = "Rainy-day museums and covered markets";
      day.summary = "An indoor version of Day 2 with a museum, a covered market and a long café break.";
      notes.push("Day 2's outdoor sights were replaced with indoor options. The rest of the plan is unchanged.");
    }
  } else if (lower.includes("reduce budget") || lower.includes("cheaper") || lower.includes("cut cost")) {
    const line = updated.budget.lines.find((item) => item.category.toLowerCase().includes("accommodation"));
    const activity = updated.budget.lines.find((item) => item.category.toLowerCase().includes("activit"));
    const food = updated.budget.lines.find((item) => item.category.toLowerCase().includes("food"));
    for (const item of [line, activity, food]) {
      if (!item) continue;
      item.perPerson = money(item.perPerson.amount * 0.85);
      item.groupTotal = money(item.groupTotal.amount * 0.85);
    }
    updated.budget = recalculateBudget(updated.budget);
    notes.push("We trimmed estimated accommodation, food and activity costs by about 15%. Live prices may differ.");
    changed.push("budget");
  } else if (lower.includes("add 1 day") || lower.includes("add a day") || lower.includes("extra day")) {
    const last = updated.days[updated.days.length - 1];
    const newDayNumber = updated.days.length + 1;
    const newDate = updated.facts.endDate ? addDays(updated.facts.endDate, 1) : null;
    const extraDay = structuredClone(last);
    extraDay.day = newDayNumber;
    extraDay.date = newDate;
    extraDay.title = "A slower final day";
    extraDay.summary = "An extra day for a favourite neighbourhood, a long lunch and packing without a rush.";
    extraDay.items = extraDay.items.map((item, index) => ({
      ...item,
      id: `d${newDayNumber}-${index + 1}`,
    }));
    updated.days.push(extraDay);
    updated.facts.days = newDayNumber;
    updated.facts.endDate = newDate ?? updated.facts.endDate;
    updated.transport.local.push({
      day: newDayNumber,
      mode: updated.transport.local[0]?.mode ?? "Walking",
      notes: "An easy local day — keep transport simple.",
      cost: money(200),
    });
    updated.food.perDay.push({
      ...updated.food.perDay[updated.food.perDay.length - 1],
      day: newDayNumber,
    });
    const foodLine = updated.budget.lines.find((item) => item.category.toLowerCase().includes("food"));
    if (foodLine) {
      const extra = updated.food.perDay[0]?.mealCost.amount ?? 800;
      foodLine.perPerson = money(foodLine.perPerson.amount + extra);
      foodLine.groupTotal = money(foodLine.groupTotal.amount + extra * people);
    }
    updated.budget = recalculateBudget(updated.budget);
    notes.push("Added one day at the end, including meals and a local transport allowance. Accommodation may need an extra night.");
    changed.push("days", "food", "transport", "budget");
  } else if (lower.includes("hostel") || lower.includes("homestay") || lower.includes("cheaper stay")) {
    const accommodation = updated.budget.lines.find((item) =>
      item.category.toLowerCase().includes("accommodation"),
    );
    if (accommodation) {
      accommodation.perPerson = money(accommodation.perPerson.amount * 0.75);
      accommodation.groupTotal = money(accommodation.groupTotal.amount * 0.75);
      updated.budget = recalculateBudget(updated.budget);
    }
    notes.push("Reduced the estimated accommodation cost by about 25% by assuming a hostel or homestay. Check a specific property before booking.");
    changed.push("budget");
  } else if (lower.includes("viewpoint") || lower.includes("paid attraction")) {
    const activities = updated.budget.lines.find((item) =>
      item.category.toLowerCase().includes("activit"),
    );
    if (activities) {
      activities.perPerson = money(activities.perPerson.amount * 0.8);
      activities.groupTotal = money(activities.groupTotal.amount * 0.8);
      updated.budget = recalculateBudget(updated.budget);
    }
    notes.push("Reduced the estimated activity budget by about 20%, assuming one paid stop is swapped for a free viewpoint or market.");
    changed.push("budget");
  } else if (lower.includes("train") || lower.includes("bus")) {
    const targetMode = updated.transport.toDestination.mode === "Train" ? "Bus" : "Train";
    for (const leg of [updated.transport.toDestination, updated.transport.fromDestination]) {
      if (leg.mode === targetMode) continue;
      const currentFactor = MODE_FACTOR[leg.mode] ?? 1;
      const nextFactor = MODE_FACTOR[targetMode] ?? 1;
      leg.cost = money(leg.cost.amount * (nextFactor / currentFactor));
      leg.mode = targetMode;
      leg.notes =
        targetMode === "Bus"
          ? "Switched to an intercity bus. Confirm the operator, boarding point and cancellation rules."
          : "Switched to train. Check seat availability on IRCTC and book early.";
    }
    const transportLine = updated.budget.lines.find((item) => item.category.toLowerCase().includes("transport"));
    if (transportLine) {
      const perPerson =
        updated.transport.toDestination.cost.amount +
        updated.transport.fromDestination.cost.amount +
        updated.transport.local.reduce((sum, day) => sum + day.cost.amount, 0);
      transportLine.perPerson = money(perPerson);
      transportLine.groupTotal = money(perPerson * people);
    }
    updated.budget = recalculateBudget(updated.budget);
    notes.push(`Switched the intercity legs to ${targetMode.toLowerCase()} and adjusted the estimate. Timings and availability still need checking.`);
    changed.push("transport", "budget");
  } else if (lower.includes("walk") || lower.includes("mobility")) {
    for (const day of updated.transport.local) {
      day.mode = "Cab apps";
      day.notes = "Door-to-door cabs reduce walking. Ask the driver to drop you at the closest entrance.";
      day.cost = money(450);
      changed.push(`local-day-${day.day}`);
    }
    for (const day of updated.days) {
      for (const item of day.items) {
        if (item.transportMode === "Walking") item.transportMode = "Cab apps";
      }
    }
    const transportLine = updated.budget.lines.find((item) => item.category.toLowerCase().includes("transport"));
    if (transportLine) {
      const local = updated.transport.local.reduce((sum, day) => sum + day.cost.amount, 0);
      transportLine.perPerson = money(transportLine.perPerson.amount + local);
      transportLine.groupTotal = money(transportLine.groupTotal.amount + local * people);
    }
    updated.budget = recalculateBudget(updated.budget);
    notes.push("Local transport is now cab-based, with shorter walks. Costs have been adjusted as an estimate.");
    changed.push("transport", "budget");
  } else {
    updated.assumptions = [
      ...updated.assumptions,
      `Requested change: ${change}. This sample response changed the notes only; with a real API key the itinerary would be revised.`,
    ];
    notes.push("Mock mode can only simulate a few changes. This note records your request; connect an API key for a full rewrite.");
    changed.push("notes");
  }

  updated.map = {
    ...updated.map,
    pins: updated.days.flatMap((day) =>
      day.items
        .filter((item) => item.lat !== null && item.lng !== null)
        .map((item) => ({
          name: item.place,
          lat: item.lat as number,
          lng: item.lng as number,
          day: day.day,
        })),
    ),
  };

  return {
    plan: updated,
    changed,
    notes: notes.join(" "),
    sources: updated.sources,
  };
}
