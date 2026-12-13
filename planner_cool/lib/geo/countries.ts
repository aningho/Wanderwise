import { homeCountry } from "@/lib/config/home";

export type RegionCode =
  | "WE"
  | "EE"
  | "EA"
  | "SEA"
  | "ME"
  | "NA"
  | "OC"
  | "LA"
  | "SA"
  | "AF";

export type CountryRecord = {
  iso2: string;
  name: string;
  currency: string;
  symbol: string;
  region: RegionCode;
  aliases?: string[];
  cities?: string[];
};

export type CountryConfidence = "explicit" | "city" | "address" | "unknown";

export type CountryResolution = {
  iso2: string | null;
  countryName: string | null;
  currency: string | null;
  symbol: string | null;
  confidence: CountryConfidence;
  isForeign: boolean;
};

const COUNTRY_BASE: Omit<CountryRecord, "region">[] = [
  { iso2: "IN", name: "India", currency: "INR", symbol: "₹", cities: ["Mumbai", "Delhi", "New Delhi", "Jaipur", "Goa", "Udaipur", "Agra", "Varanasi", "Kerala", "Kochi", "Bengaluru", "Bangalore", "Chennai", "Kolkata", "Hyderabad", "Pune", "Leh", "Manali", "Shimla", "Rishikesh", "Darjeeling", "Amritsar", "Jodhpur", "Pushkar", "Mysore", "Hampi", "Andaman"] },
  { iso2: "SG", name: "Singapore", currency: "SGD", symbol: "S$", aliases: ["Republic of Singapore"], cities: ["Singapore", "Sentosa"] },
  { iso2: "TH", name: "Thailand", currency: "THB", symbol: "฿", aliases: ["Siam"], cities: ["Bangkok", "Chiang Mai", "Phuket", "Krabi", "Koh Samui", "Pattaya", "Ayutthaya"] },
  { iso2: "AE", name: "United Arab Emirates", currency: "AED", symbol: "د.إ", aliases: ["UAE", "Emirates"], cities: ["Dubai", "Abu Dhabi", "Sharjah", "Ras Al Khaimah", "Ajman", "Fujairah"] },
  { iso2: "MY", name: "Malaysia", currency: "MYR", symbol: "RM", cities: ["Kuala Lumpur", "Penang", "George Town", "Langkawi", "Malacca", "Johor Bahru", "Kota Kinabalu"] },
  { iso2: "ID", name: "Indonesia", currency: "IDR", symbol: "Rp", cities: ["Bali", "Jakarta", "Yogyakarta", "Lombok", "Ubud", "Seminyak", "Nusa Dua", "Bandung", "Surabaya"] },
  { iso2: "LK", name: "Sri Lanka", currency: "LKR", symbol: "Rs", aliases: ["Ceylon"], cities: ["Colombo", "Kandy", "Galle", "Ella", "Negombo", "Mirissa", "Anuradhapura"] },
  { iso2: "NP", name: "Nepal", currency: "NPR", symbol: "Rs", cities: ["Kathmandu", "Pokhara", "Lalitpur", "Bhaktapur", "Chitwan", "Everest"] },
  { iso2: "MV", name: "Maldives", currency: "MVR", symbol: "Rf", cities: ["Male", "Malé", "Maafushi", "Hulhumale"] },
  { iso2: "JP", name: "Japan", currency: "JPY", symbol: "¥", aliases: ["Nippon"], cities: ["Tokyo", "Kyoto", "Osaka", "Hiroshima", "Sapporo", "Nara", "Fukuoka", "Okinawa"] },
  { iso2: "FR", name: "France", currency: "EUR", symbol: "€", cities: ["Paris", "Nice", "Lyon", "Marseille", "Bordeaux", "Strasbourg", "Provence"] },
  { iso2: "GB", name: "United Kingdom", currency: "GBP", symbol: "£", aliases: ["UK", "Great Britain", "Britain", "England", "Scotland", "Wales"], cities: ["London", "Edinburgh", "Manchester", "Glasgow", "Liverpool", "Oxford", "Cambridge", "Bath"] },
  { iso2: "US", name: "United States", currency: "USD", symbol: "$", aliases: ["USA", "United States of America", "America"], cities: ["New York", "San Francisco", "Los Angeles", "Chicago", "Boston", "Seattle", "Washington", "Miami", "Las Vegas", "Hawaii"] },
  { iso2: "VN", name: "Vietnam", currency: "VND", symbol: "₫", cities: ["Hanoi", "Ho Chi Minh City", "Saigon", "Da Nang", "Hoi An", "Hue", "Nha Trang", "Phu Quoc"] },
  { iso2: "KR", name: "South Korea", currency: "KRW", symbol: "₩", aliases: ["Korea", "Republic of Korea"], cities: ["Seoul", "Busan", "Jeju", "Incheon", "Daegu", "Gyeongju"] },
  { iso2: "AU", name: "Australia", currency: "AUD", symbol: "A$", cities: ["Sydney", "Melbourne", "Brisbane", "Perth", "Adelaide", "Cairns", "Gold Coast", "Hobart"] },
  { iso2: "DE", name: "Germany", currency: "EUR", symbol: "€", cities: ["Berlin", "Munich", "Frankfurt", "Hamburg", "Cologne", "Dresden"] },
  { iso2: "ES", name: "Spain", currency: "EUR", symbol: "€", cities: ["Barcelona", "Madrid", "Seville", "Valencia", "Granada", "Ibiza"] },
  { iso2: "IT", name: "Italy", currency: "EUR", symbol: "€", cities: ["Rome", "Milan", "Venice", "Florence", "Naples", "Amalfi", "Sicily"] },
  { iso2: "NL", name: "Netherlands", currency: "EUR", symbol: "€", aliases: ["Holland"], cities: ["Amsterdam", "Rotterdam", "The Hague", "Utrecht"] },
  { iso2: "CH", name: "Switzerland", currency: "CHF", symbol: "CHF", cities: ["Zurich", "Geneva", "Lucerne", "Interlaken", "Bern", "Zermatt"] },
  { iso2: "TR", name: "Turkey", currency: "TRY", symbol: "₺", aliases: ["Türkiye"], cities: ["Istanbul", "Cappadocia", "Antalya", "Ankara", "Izmir", "Bodrum"] },
  { iso2: "QA", name: "Qatar", currency: "QAR", symbol: "ر.ق", cities: ["Doha"] },
  { iso2: "SA", name: "Saudi Arabia", currency: "SAR", symbol: "ر.س", cities: ["Riyadh", "Jeddah", "Mecca", "Medina", "AlUla"] },
  { iso2: "OM", name: "Oman", currency: "OMR", symbol: "ر.ع.", cities: ["Muscat", "Salalah", "Nizwa"] },
  { iso2: "BH", name: "Bahrain", currency: "BHD", symbol: "د.ب", cities: ["Manama"] },
  { iso2: "KW", name: "Kuwait", currency: "KWD", symbol: "د.ك", cities: ["Kuwait City"] },
  { iso2: "BT", name: "Bhutan", currency: "BTN", symbol: "Nu.", cities: ["Thimphu", "Paro", "Punakha"] },
  { iso2: "BD", name: "Bangladesh", currency: "BDT", symbol: "৳", cities: ["Dhaka", "Chittagong", "Cox's Bazar"] },
  { iso2: "MM", name: "Myanmar", currency: "MMK", symbol: "K", aliases: ["Burma"], cities: ["Yangon", "Mandalay", "Bagan", "Inle Lake"] },
  { iso2: "KH", name: "Cambodia", currency: "KHR", symbol: "៛", cities: ["Phnom Penh", "Siem Reap", "Sihanoukville"] },
  { iso2: "PH", name: "Philippines", currency: "PHP", symbol: "₱", cities: ["Manila", "Cebu", "Boracay", "Palawan", "Davao"] },
  { iso2: "TW", name: "Taiwan", currency: "TWD", symbol: "NT$", cities: ["Taipei", "Kaohsiung", "Taichung", "Hualien"] },
  { iso2: "HK", name: "Hong Kong", currency: "HKD", symbol: "HK$", cities: ["Hong Kong", "Kowloon"] },
  { iso2: "NZ", name: "New Zealand", currency: "NZD", symbol: "NZ$", cities: ["Auckland", "Queenstown", "Wellington", "Christchurch", "Rotorua"] },
  { iso2: "CA", name: "Canada", currency: "CAD", symbol: "C$", cities: ["Toronto", "Vancouver", "Montreal", "Ottawa", "Calgary", "Banff"] },
  { iso2: "IE", name: "Ireland", currency: "EUR", symbol: "€", cities: ["Dublin", "Cork", "Galway"] },
  { iso2: "PT", name: "Portugal", currency: "EUR", symbol: "€", cities: ["Lisbon", "Porto", "Madeira", "Algarve"] },
  { iso2: "GR", name: "Greece", currency: "EUR", symbol: "€", cities: ["Athens", "Santorini", "Mykonos", "Crete", "Thessaloniki"] },
  { iso2: "EG", name: "Egypt", currency: "EGP", symbol: "E£", cities: ["Cairo", "Luxor", "Aswan", "Alexandria", "Hurghada"] },
  { iso2: "ZA", name: "South Africa", currency: "ZAR", symbol: "R", cities: ["Cape Town", "Johannesburg", "Durban", "Kruger"] },
  { iso2: "KE", name: "Kenya", currency: "KES", symbol: "KSh", cities: ["Nairobi", "Mombasa", "Diani"] },
  { iso2: "MU", name: "Mauritius", currency: "MUR", symbol: "₨", cities: ["Port Louis", "Grand Baie"] },
  { iso2: "SC", name: "Seychelles", currency: "SCR", symbol: "₨", cities: ["Victoria", "Mahe", "Praslin"] },
  { iso2: "BR", name: "Brazil", currency: "BRL", symbol: "R$", cities: ["Rio de Janeiro", "Sao Paulo", "Salvador", "Iguazu"] },
  { iso2: "MX", name: "Mexico", currency: "MXN", symbol: "$", cities: ["Mexico City", "Cancun", "Tulum", "Oaxaca", "Guadalajara"] },
  { iso2: "AR", name: "Argentina", currency: "ARS", symbol: "$", cities: ["Buenos Aires", "Mendoza", "Bariloche", "Ushuaia"] },
  { iso2: "PE", name: "Peru", currency: "PEN", symbol: "S/", cities: ["Lima", "Cusco", "Machu Picchu", "Arequipa"] },
  { iso2: "CL", name: "Chile", currency: "CLP", symbol: "$", cities: ["Santiago", "Valparaiso", "Atacama", "Patagonia"] },
  { iso2: "CO", name: "Colombia", currency: "COP", symbol: "$", cities: ["Bogota", "Medellin", "Cartagena", "Cali"] },
  { iso2: "NO", name: "Norway", currency: "NOK", symbol: "kr", cities: ["Oslo", "Bergen", "Tromso", "Lofoten"] },
  { iso2: "SE", name: "Sweden", currency: "SEK", symbol: "kr", cities: ["Stockholm", "Gothenburg", "Malmo"] },
  { iso2: "DK", name: "Denmark", currency: "DKK", symbol: "kr", cities: ["Copenhagen", "Aarhus", "Odense"] },
  { iso2: "FI", name: "Finland", currency: "EUR", symbol: "€", cities: ["Helsinki", "Rovaniemi", "Turku"] },
  { iso2: "PL", name: "Poland", currency: "PLN", symbol: "zł", cities: ["Warsaw", "Krakow", "Gdansk", "Wroclaw"] },
  { iso2: "CZ", name: "Czechia", currency: "CZK", symbol: "Kč", aliases: ["Czech Republic"], cities: ["Prague", "Brno", "Cesky Krumlov"] },
  { iso2: "HU", name: "Hungary", currency: "HUF", symbol: "Ft", cities: ["Budapest", "Debrecen"] },
  { iso2: "AT", name: "Austria", currency: "EUR", symbol: "€", cities: ["Vienna", "Salzburg", "Innsbruck", "Hallstatt"] },
  { iso2: "BE", name: "Belgium", currency: "EUR", symbol: "€", cities: ["Brussels", "Bruges", "Ghent", "Antwerp"] },
  { iso2: "IL", name: "Israel", currency: "ILS", symbol: "₪", cities: ["Tel Aviv", "Jerusalem", "Haifa", "Eilat"] },
  { iso2: "JO", name: "Jordan", currency: "JOD", symbol: "د.ا", cities: ["Amman", "Petra", "Wadi Rum", "Aqaba"] },
  { iso2: "MA", name: "Morocco", currency: "MAD", symbol: "د.م.", cities: ["Marrakech", "Casablanca", "Fes", "Rabat", "Chefchaouen"] },
  { iso2: "TN", name: "Tunisia", currency: "TND", symbol: "د.ت", cities: ["Tunis", "Sousse", "Djerba"] },
  { iso2: "FJ", name: "Fiji", currency: "FJD", symbol: "FJ$", cities: ["Nadi", "Suva", "Denarau"] },
  { iso2: "BN", name: "Brunei", currency: "BND", symbol: "B$", cities: ["Bandar Seri Begawan"] },
  { iso2: "KZ", name: "Kazakhstan", currency: "KZT", symbol: "₸", cities: ["Almaty", "Astana", "Nur-Sultan"] },
  { iso2: "UZ", name: "Uzbekistan", currency: "UZS", symbol: "so'm", cities: ["Tashkent", "Samarkand", "Bukhara", "Khiva"] },
  { iso2: "GE", name: "Georgia", currency: "GEL", symbol: "₾", cities: ["Tbilisi", "Batumi", "Kazbegi"] },
  { iso2: "AM", name: "Armenia", currency: "AMD", symbol: "֏", cities: ["Yerevan"] },
  { iso2: "AZ", name: "Azerbaijan", currency: "AZN", symbol: "₼", cities: ["Baku"] },
  { iso2: "RU", name: "Russia", currency: "RUB", symbol: "₽", cities: ["Moscow", "Saint Petersburg", "Sochi"] },
  { iso2: "UA", name: "Ukraine", currency: "UAH", symbol: "₴", cities: ["Kyiv", "Lviv", "Odesa"] },
  { iso2: "RO", name: "Romania", currency: "RON", symbol: "lei", cities: ["Bucharest", "Brasov", "Cluj-Napoca"] },
  { iso2: "BG", name: "Bulgaria", currency: "BGN", symbol: "лв", cities: ["Sofia", "Plovdiv", "Varna"] },
  { iso2: "HR", name: "Croatia", currency: "EUR", symbol: "€", cities: ["Zagreb", "Dubrovnik", "Split", "Hvar"] },
  { iso2: "SI", name: "Slovenia", currency: "EUR", symbol: "€", cities: ["Ljubljana", "Lake Bled", "Piran"] },
  { iso2: "SK", name: "Slovakia", currency: "EUR", symbol: "€", cities: ["Bratislava", "Kosice"] },
  { iso2: "EE", name: "Estonia", currency: "EUR", symbol: "€", cities: ["Tallinn", "Tartu"] },
  { iso2: "LV", name: "Latvia", currency: "EUR", symbol: "€", cities: ["Riga", "Jurmala"] },
  { iso2: "LT", name: "Lithuania", currency: "EUR", symbol: "€", cities: ["Vilnius", "Kaunas"] },
  { iso2: "IS", name: "Iceland", currency: "ISK", symbol: "kr", cities: ["Reykjavik", "Akureyri"] },
  { iso2: "LU", name: "Luxembourg", currency: "EUR", symbol: "€", cities: ["Luxembourg City"] },
  { iso2: "MT", name: "Malta", currency: "EUR", symbol: "€", cities: ["Valletta", "Sliema", "Gozo"] },
  { iso2: "CY", name: "Cyprus", currency: "EUR", symbol: "€", cities: ["Nicosia", "Limassol", "Paphos"] },
  { iso2: "AL", name: "Albania", currency: "ALL", symbol: "L", cities: ["Tirana", "Saranda", "Berat"] },
  { iso2: "RS", name: "Serbia", currency: "RSD", symbol: "дин", cities: ["Belgrade", "Novi Sad"] },
  { iso2: "BA", name: "Bosnia and Herzegovina", currency: "BAM", symbol: "KM", aliases: ["Bosnia"], cities: ["Sarajevo", "Mostar"] },
  { iso2: "MK", name: "North Macedonia", currency: "MKD", symbol: "ден", cities: ["Skopje", "Ohrid"] },
  { iso2: "ME", name: "Montenegro", currency: "EUR", symbol: "€", cities: ["Podgorica", "Kotor", "Budva"] },
  { iso2: "MD", name: "Moldova", currency: "MDL", symbol: "L", cities: ["Chisinau"] },
];

const REGION_BY_ISO2: Record<string, RegionCode> = {
  IN: "SA",
  SG: "SEA",
  TH: "SEA",
  AE: "ME",
  MY: "SEA",
  ID: "SEA",
  LK: "SA",
  NP: "SA",
  MV: "SA",
  JP: "EA",
  FR: "WE",
  GB: "WE",
  US: "NA",
  VN: "SEA",
  KR: "EA",
  AU: "OC",
  DE: "WE",
  ES: "WE",
  IT: "WE",
  NL: "WE",
  CH: "WE",
  TR: "ME",
  QA: "ME",
  SA: "ME",
  OM: "ME",
  BH: "ME",
  KW: "ME",
  BT: "SA",
  BD: "SA",
  MM: "SEA",
  KH: "SEA",
  PH: "SEA",
  TW: "EA",
  HK: "EA",
  NZ: "OC",
  CA: "NA",
  IE: "WE",
  PT: "WE",
  GR: "WE",
  EG: "AF",
  ZA: "AF",
  KE: "AF",
  MU: "AF",
  SC: "AF",
  BR: "LA",
  MX: "LA",
  AR: "LA",
  PE: "LA",
  CL: "LA",
  CO: "LA",
  NO: "WE",
  SE: "WE",
  DK: "WE",
  FI: "WE",
  PL: "EE",
  CZ: "EE",
  HU: "EE",
  AT: "WE",
  BE: "WE",
  IL: "ME",
  JO: "ME",
  MA: "AF",
  TN: "AF",
  FJ: "OC",
  BN: "SEA",
  KZ: "EE",
  UZ: "EE",
  GE: "ME",
  AM: "ME",
  AZ: "ME",
  RU: "EE",
  UA: "EE",
  RO: "EE",
  BG: "EE",
  HR: "EE",
  SI: "EE",
  SK: "EE",
  EE: "EE",
  LV: "EE",
  LT: "EE",
  IS: "WE",
  LU: "WE",
  MT: "WE",
  CY: "WE",
  AL: "EE",
  RS: "EE",
  BA: "EE",
  MK: "EE",
  ME: "EE",
  MD: "EE",
};

export const COUNTRIES: CountryRecord[] = COUNTRY_BASE.map((country) => ({
  ...country,
  region: REGION_BY_ISO2[country.iso2] ?? "WE",
}));

export function regionForCountry(iso2: string | null | undefined): RegionCode {
  if (!iso2) return "WE";
  return REGION_BY_ISO2[iso2.trim().toUpperCase()] ?? "WE";
}

const BY_ISO2 = new Map(COUNTRIES.map((country) => [country.iso2, country]));

export function normalizeGeoText(value: string): string {
  return value
    .normalize("NFKD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9\s]/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

function containsPhrase(text: string, phrase: string): boolean {
  if (!phrase) return false;
  const escaped = phrase.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  return new RegExp(`(^|\\s)${escaped}(\\s|$)`).test(text);
}

export function findCountry(value: string | null | undefined): CountryRecord | null {
  if (!value) return null;
  const normalized = normalizeGeoText(value);
  if (!normalized) return null;
  const direct = COUNTRIES.find(
    (country) =>
      normalizeGeoText(country.iso2) === normalized ||
      normalizeGeoText(country.name) === normalized ||
      (country.aliases ?? []).some((alias) => normalizeGeoText(alias) === normalized),
  );
  if (direct) return direct;
  return (
    COUNTRIES.find(
      (country) =>
        containsPhrase(normalized, normalizeGeoText(country.name)) ||
        (country.aliases ?? []).some((alias) =>
          containsPhrase(normalized, normalizeGeoText(alias)),
        ),
    ) ?? null
  );
}

export function countryByIso2(iso2: string | null | undefined): CountryRecord | null {
  if (!iso2) return null;
  return BY_ISO2.get(iso2.trim().toUpperCase()) ?? null;
}

function cityMatches(destination: string, country: CountryRecord): boolean {
  const normalized = normalizeGeoText(destination);
  return (country.cities ?? []).some((city) => {
    const phrase = normalizeGeoText(city);
    return phrase.length >= 4 && containsPhrase(normalized, phrase);
  });
}

function countryFromAddress(address: string): CountryRecord | null {
  const parts = address
    .split(",")
    .map((part) => part.trim())
    .filter(Boolean);
  if (!parts.length) return null;
  const last = parts[parts.length - 1]
    .replace(/\b\d{4,6}\b/g, "")
    .replace(/\s+/g, " ")
    .trim();
  return findCountry(last);
}

export function resolveDestinationCountry(input: {
  destination?: string | null;
  country?: string | null;
  addresses?: string[] | null;
}): CountryResolution {
  const home = homeCountry();
  const explicit = findCountry(input.country);
  if (explicit) {
    return {
      iso2: explicit.iso2,
      countryName: explicit.name,
      currency: explicit.currency,
      symbol: explicit.symbol,
      confidence: "explicit",
      isForeign: explicit.iso2 !== home,
    };
  }

  if (input.destination) {
    const cityCountry =
      COUNTRIES.find((country) => cityMatches(input.destination as string, country)) ?? null;
    const nameCountry = cityCountry ?? null;
    if (nameCountry) {
      return {
        iso2: nameCountry.iso2,
        countryName: nameCountry.name,
        currency: nameCountry.currency,
        symbol: nameCountry.symbol,
        confidence: "city",
        isForeign: nameCountry.iso2 !== home,
      };
    }
  }

  const addresses = (input.addresses ?? []).filter(Boolean);
  if (addresses.length) {
    const counts = new Map<string, { country: CountryRecord; count: number }>();
    for (const address of addresses) {
      const country = countryFromAddress(address);
      if (!country) continue;
      const existing = counts.get(country.iso2);
      counts.set(country.iso2, {
        country,
        count: (existing?.count ?? 0) + 1,
      });
    }
    const best = Array.from(counts.values()).sort((a, b) => b.count - a.count)[0];
    if (best) {
      return {
        iso2: best.country.iso2,
        countryName: best.country.name,
        currency: best.country.currency,
        symbol: best.country.symbol,
        confidence: "address",
        isForeign: best.country.iso2 !== home,
      };
    }
  }

  return {
    iso2: null,
    countryName: null,
    currency: null,
    symbol: null,
    confidence: "unknown",
    isForeign: false,
  };
}

export function resolveCountriesForStops(
  stops: { name: string; country?: string | null; addresses?: string[] | null }[],
): CountryResolution[] {
  return stops.map((stop) =>
    resolveDestinationCountry({
      destination: stop.name,
      country: stop.country ?? null,
      addresses: stop.addresses ?? null,
    }),
  );
}
