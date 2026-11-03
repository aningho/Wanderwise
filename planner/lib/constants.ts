export const INTERESTS = [
  "Adventure",
  "Nature",
  "Food",
  "History",
  "Art",
] as const;

export const MORE_INTERESTS = [
  "Architecture",
  "Wildlife",
  "Gaming",
  "Nightlife",
  "Shopping",
  "Spiritual",
  "Beaches",
  "Photography",
  "Fitness",
  "Music",
  "Festivals",
  "Offbeat",
] as const;

export const ALL_INTERESTS = [...INTERESTS, ...MORE_INTERESTS] as const;

export const TRAVEL_TYPES = ["One Way", "Round Trip", "Multi-City"] as const;
export const TRAVEL_MODES = ["Flight", "Train", "Bus", "Car", "Others", "No preference"] as const;
export const LOCAL_TRANSPORT = [
  "Walking",
  "Public bus",
  "Auto/Taxi",
  "Cab apps",
  "Rented bike/scooter",
  "Own vehicle",
  "No preference",
] as const;
export const ACCOMMODATION = [
  "Any",
  "Hostel",
  "Budget Hotel",
  "Hotel",
  "Homestay",
  "Resort",
  "Luxury",
] as const;
export const FOOD_PREFERENCES = [
  "No preference",
  "Veg",
  "Non-veg",
  "Vegan",
  "Jain",
  "Halal",
  "Seafood lover",
  "Eggetarian",
] as const;
export const DIETARY_RESTRICTIONS = [
  "Any",
  "Vegetarian",
  "Vegan",
  "Jain",
  "Halal",
  "Gluten-free",
  "Dairy-free",
  "Nut-free",
] as const;
export const MEDICAL_CONDITIONS = [
  "None",
  "Mobility limitation",
  "Heart/BP",
  "Asthma",
  "Other",
] as const;
export const AGE_GROUPS = ["Under 12", "13–19", "20–30", "31–45", "46–60", "60+"] as const;
export const PACES = ["Relaxed", "Balanced", "Packed"] as const;
export const ADVENTURE_LEVELS = ["Relaxed", "Balanced", "Extreme"] as const;
export const VISA_OPTIONS = ["Not Sure", "Yes", "No"] as const;
export const BUDGET_STYLES = ["Budget-friendly", "Balanced", "Premium", "Luxury"] as const;
export const NATIONALITIES = [
  "India",
  "United States",
  "United Kingdom",
  "Canada",
  "Australia",
  "Germany",
  "France",
  "Japan",
  "Singapore",
  "United Arab Emirates",
  "Other",
] as const;
export const YES_NO = ["Yes", "No"] as const;

export const PLANNER_TABS = [
  { id: "plan", label: "Plan a Trip", icon: "pin" },
  { id: "discover", label: "Discover Destinations", icon: "compass" },
  { id: "surprise", label: "Surprise Me", icon: "gift" },
] as const;

export type PlannerTab = (typeof PLANNER_TABS)[number]["id"];

export const GENERATION_STEPS = [
  "Understanding your preferences",
  "Finding destinations",
  "Checking prices & weather",
  "Building your itinerary",
  "Final safety check",
];

export const MAX_INTERESTS = 5;
export const MAX_TEXT = 500;
export const MAX_TRIP_DAYS = 21;
export const RATE_LIMIT = 10;
export const RATE_WINDOW_MS = 60_000;
export const CACHE_TTL_MS = 10 * 60_000;
