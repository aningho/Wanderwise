import type { ResearchResult } from "@/lib/search/tavily";

export const singaporeRequest = {
  destination: "Singapore",
  from: "Mumbai",
  days: 3,
  people: 2,
  budget: 120000,
  budgetMode: "total" as const,
  startDate: "2026-12-20",
  endDate: "2026-12-22",
  travelType: "Round Trip" as const,
  travelModes: ["Flight"],
  accommodation: ["Hotel"],
  foodPreference: "Veg",
  pace: "Balanced",
  budgetStyle: "Balanced",
  ageRule: "adults" as const,
  tripTargets: {
    foodPerFullDay: 4,
    foodTarget: 12,
    foodCandidateTarget: 16,
    ageRule: "adults" as const,
    sightsPerDayMin: 3,
    sightsPerDayMax: 4,
  },
};

function result(query: string, title: string, url: string, content: string): ResearchResult {
  return {
    queries: [query],
    results: [{ title, url, content }],
    sources: [{ title, url }],
    searchedAt: "2026-12-13T00:00:00.000Z",
    cached: false,
  };
}

export const singaporeFoodResearch = [
  result(
    "best local restaurants Singapore Singapore average meal price SGD",
    "Where to eat in Singapore",
    "https://example.com/singapore-restaurants",
    "Lau Pa Sat hawker centre has satay from S$6 per dish. Maxwell Food Centre is famous for chicken rice at about S$5 per person. Vegetarian options are available at Komala Vilas on Serangoon Road with meals around S$12 per person.",
  ),
  result(
    "Singapore street food hawker food famous dishes price",
    "Singapore hawker guide",
    "https://example.com/singapore-hawker",
    "Old Airport Road Food Centre stalls serve char kway teow around S$5 and laksa around S$6 per person. Tekka Centre has Indian vegetarian thali for about S$10 per person.",
  ),
  result(
    "Singapore breakfast cafes brunch",
    "Singapore breakfast guide",
    "https://example.com/singapore-breakfast",
    "Tiong Bahru Bakery serves croissants and coffee for about S$15 per person. Ya Kun Kaya Toast is a local breakfast chain with kaya toast sets around S$6 per person.",
  ),
  result(
    "Singapore dinner restaurants local cuisine",
    "Singapore dinner guide",
    "https://example.com/singapore-dinner",
    "The Coconut Club serves nasi lemak around S$22 per person. Samy's Curry on Dempsey Road has South Indian vegetarian meals around S$18 per person.",
  ),
];

export const singaporeGoogleFoodResponse = {
  places: [
    {
      id: "sg-food-1",
      displayName: { text: "Komala Vilas", languageCode: "en" },
      rating: 4.4,
      userRatingCount: 5200,
      formattedAddress: "76 Serangoon Road, Singapore",
      types: ["indian_restaurant", "vegetarian_restaurant", "restaurant", "food"],
      primaryType: "indian_restaurant",
      businessStatus: "OPERATIONAL",
      location: { latitude: 1.3052, longitude: 103.8518 },
      priceLevel: "PRICE_LEVEL_MODERATE",
      priceRange: {
        startPrice: { currencyCode: "SGD", units: "10", nanos: 0 },
        endPrice: { currencyCode: "SGD", units: "18", nanos: 0 },
      },
    },
    {
      id: "sg-food-2",
      displayName: { text: "Tiong Bahru Bakery", languageCode: "en" },
      rating: 4.3,
      userRatingCount: 4100,
      formattedAddress: "56 Eng Hoon Street, Singapore",
      types: ["bakery", "cafe", "breakfast_restaurant", "food"],
      primaryType: "bakery",
      businessStatus: "OPERATIONAL",
      location: { latitude: 1.2854, longitude: 103.8302 },
      priceLevel: "PRICE_LEVEL_MODERATE",
    },
    {
      id: "sg-food-3",
      displayName: { text: "Maxwell Food Centre", languageCode: "en" },
      rating: 4.5,
      userRatingCount: 18000,
      formattedAddress: "1 Kadayanallur Street, Singapore",
      types: ["food_court", "market", "food"],
      primaryType: "food_court",
      businessStatus: "OPERATIONAL",
      location: { latitude: 1.2803, longitude: 103.8446 },
      priceLevel: "PRICE_LEVEL_INEXPENSIVE",
      priceRange: {
        startPrice: { currencyCode: "SGD", units: "4", nanos: 0 },
      },
    },
    {
      id: "sg-food-4",
      displayName: { text: "Samy's Curry", languageCode: "en" },
      rating: 4.2,
      userRatingCount: 2600,
      formattedAddress: "25 Dempsey Road, Singapore",
      types: ["indian_restaurant", "vegetarian_restaurant", "restaurant", "food"],
      primaryType: "indian_restaurant",
      businessStatus: "OPERATIONAL",
      location: { latitude: 1.3041, longitude: 103.8204 },
      priceLevel: "PRICE_LEVEL_MODERATE",
    },
    {
      id: "sg-food-5",
      displayName: { text: "Old Airport Road Food Centre", languageCode: "en" },
      rating: 4.6,
      userRatingCount: 12000,
      formattedAddress: "51 Old Airport Road, Singapore",
      types: ["food_court", "market", "food"],
      primaryType: "food_court",
      businessStatus: "OPERATIONAL",
      location: { latitude: 1.3082, longitude: 103.8855 },
      priceLevel: "PRICE_LEVEL_INEXPENSIVE",
    },
    {
      id: "sg-food-6",
      displayName: { text: "The Coconut Club", languageCode: "en" },
      rating: 4.1,
      userRatingCount: 1800,
      formattedAddress: "6 Ann Siang Hill, Singapore",
      types: ["restaurant", "malaysian_restaurant", "food"],
      primaryType: "restaurant",
      businessStatus: "OPERATIONAL",
      location: { latitude: 1.2814, longitude: 103.8464 },
      priceLevel: "PRICE_LEVEL_EXPENSIVE",
    },
  ],
};

export const singaporeAttractionsResponse = {
  places: [
    {
      id: "sg-attr-1",
      displayName: { text: "Gardens by the Bay", languageCode: "en" },
      rating: 4.7,
      userRatingCount: 90000,
      formattedAddress: "18 Marina Gardens Drive, Singapore",
      types: ["tourist_attraction", "park", "point_of_interest"],
      primaryType: "tourist_attraction",
      businessStatus: "OPERATIONAL",
      location: { latitude: 1.2816, longitude: 103.8636 },
    },
    {
      id: "sg-attr-2",
      displayName: { text: "Merlion Park", languageCode: "en" },
      rating: 4.5,
      userRatingCount: 70000,
      formattedAddress: "1 Fullerton Road, Singapore",
      types: ["tourist_attraction", "park", "point_of_interest"],
      primaryType: "tourist_attraction",
      businessStatus: "OPERATIONAL",
      location: { latitude: 1.2868, longitude: 103.8545 },
    },
  ],
};
