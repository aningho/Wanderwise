import type { Source } from "@/lib/schemas/plan";

export type MockHotel = {
  name: string;
  area: string;
  style: string;
  rate: number;
  why: string;
};

export type MockAttraction = {
  name: string;
  lat: number | null;
  lng: number | null;
  tip: string;
  cost: number;
};

export type MockDestination = {
  name: string;
  region: string;
  country: string;
  lat: number | null;
  lng: number | null;
  tags: string[];
  pitch: string;
  summary: string;
  bestMonths: number[];
  dailyPerPerson: number;
  nearHubs: string[];
  nearTravel: { time: string; bestMode: string; cost: number; notes: string };
  farTravel: { time: string; bestMode: string; cost: number; notes: string };
  defaultMode: string;
  localMode: string;
  weatherGood: string;
  weatherShoulder: string;
  weatherOff: string;
  attractions: MockAttraction[];
  foods: string[];
  hotels: MockHotel[];
  safety: string[];
  sources: Source[];
};

const imdSource: Source = {
  title: "India Meteorological Department",
  url: "https://mausam.imd.gov.in/",
};

export const MOCK_DESTINATIONS: MockDestination[] = [
  {
    name: "Coorg",
    region: "Karnataka",
    country: "India",
    lat: 12.3375,
    lng: 75.8069,
    tags: ["Nature", "Adventure", "Food", "Photography", "Offbeat"],
    pitch: "Misty coffee estates, waterfalls and slow hill-town cafés.",
    summary:
      "Coorg is a green hill district in Karnataka known for coffee plantations, waterfalls and gentle walks. It is a good fit when you want nature without a frantic sightseeing schedule.",
    bestMonths: [10, 11, 12, 1, 2, 3],
    dailyPerPerson: 2200,
    nearHubs: ["bengaluru", "bangalore", "mysore", "mysuru", "chennai", "coimbatore"],
    nearTravel: {
      time: "5–7 hr by road",
      bestMode: "Car",
      cost: 1800,
      notes: "Overnight train or bus to Mysuru, then a scenic drive. Avoid late-night hill driving.",
    },
    farTravel: {
      time: "1.5 hr flight to Mangaluru + 3 hr drive",
      bestMode: "Flight",
      cost: 5200,
      notes: "Fly to Mangaluru, then book a pre-paid cab. Roads are winding but well marked.",
    },
    defaultMode: "Train",
    localMode: "Auto/Taxi",
    weatherGood:
      "Pleasant days around 18–27°C with cool mornings — ideal for estate walks and viewpoints.",
    weatherShoulder:
      "Warm afternoons with a chance of short showers; carry a light raincoat and grippy shoes.",
    weatherOff:
      "Monsoon can bring heavy rain, leeches and road closures. Check conditions before leaving.",
    attractions: [
      {
        name: "Abbey Falls",
        lat: 12.3167,
        lng: 75.7833,
        tip: "Go early to avoid tour buses; the path is slippery after rain.",
        cost: 100,
      },
      {
        name: "Raja's Seat viewpoint",
        lat: 12.4244,
        lng: 75.7381,
        tip: "Sunset views are lovely; arrive 30 minutes early for a bench.",
        cost: 50,
      },
      {
        name: "Dubare Elephant Camp",
        lat: 12.3667,
        lng: 75.9167,
        tip: "Activities vary by season — confirm timings locally before travelling.",
        cost: 600,
      },
      {
        name: "Coffee estate walk",
        lat: 12.35,
        lng: 75.85,
        tip: "Ask your homestay to arrange a licensed local guide.",
        cost: 400,
      },
    ],
    foods: [
      "Kadambuttu with chutney",
      "Pandi curry with akki roti",
      "Bamboo shoot palya with rice",
      "Filter coffee and biscuits",
    ],
    hotels: [
      {
        name: "Coorg Backpacker Hostel",
        area: "Madikeri",
        style: "Hostel",
        rate: 900,
        why: "Simple dorms and a common kitchen close to the bus stand.",
      },
      {
        name: "Misty Hills Homestay",
        area: "Virajpet",
        style: "Homestay",
        rate: 2800,
        why: "Family-run stay with home-cooked meals and estate views.",
      },
      {
        name: "The Tamara Coorg",
        area: "Kabbinakad",
        style: "Resort",
        rate: 8500,
        why: "A splurge with plantation walks and a quiet pool.",
      },
    ],
    safety: [
      "Hill roads are winding — avoid driving after dark.",
      "Leech socks help during the monsoon.",
      "Some viewpoints have unfenced edges; keep children close.",
    ],
    sources: [
      { title: "Karnataka Tourism", url: "https://karnatakatourism.org/" },
      { title: "Kodagu district", url: "https://kodagu.nic.in/" },
      imdSource,
    ],
  },
  {
    name: "Pondicherry",
    region: "Puducherry",
    country: "India",
    lat: 11.9416,
    lng: 79.8083,
    tags: ["Food", "Art", "History", "Beaches", "Architecture", "Photography"],
    pitch: "French-quarter lanes, sea breeze and a very good breakfast scene.",
    summary:
      "Pondicherry mixes Tamil and French heritage in a compact, walkable town. It suits a short break with good food, colourful streets and easy beach time.",
    bestMonths: [10, 11, 12, 1, 2, 3],
    dailyPerPerson: 1900,
    nearHubs: ["chennai", "chengalpattu", "bangalore", "bengaluru", "coimbatore", "trichy", "tiruchirappalli"],
    nearTravel: {
      time: "3–4 hr by road",
      bestMode: "Bus",
      cost: 800,
      notes: "Frequent buses from Chennai; a shared cab is quicker on weekend mornings.",
    },
    farTravel: {
      time: "1.5 hr flight to Chennai + 3.5 hr drive",
      bestMode: "Flight",
      cost: 4800,
      notes: "Fly into Chennai, then take the ECR or a train to Puducherry.",
    },
    defaultMode: "Bus",
    localMode: "Rented bike/scooter",
    weatherGood:
      "Warm and breezy, usually 24–31°C. Early mornings and evenings are best for walking.",
    weatherShoulder:
      "Humid with passing showers; keep a compact umbrella and plan indoor café breaks.",
    weatherOff:
      "The northeast monsoon can bring heavy rain and rough seas; check the forecast.",
    attractions: [
      {
        name: "Promenade Beach",
        lat: 11.9325,
        lng: 79.836,
        tip: "The road closes to traffic in the evening — perfect for a stroll.",
        cost: 0,
      },
      {
        name: "French Quarter walk",
        lat: 11.9338,
        lng: 79.8305,
        tip: "Start at Dumas Street and wander the mustard-and-pink lanes.",
        cost: 0,
      },
      {
        name: "Auroville and Matrimandir",
        lat: 12.0056,
        lng: 79.8083,
        tip: "Book the Matrimandir viewing pass a day ahead; carry photo ID.",
        cost: 100,
      },
      {
        name: "Sri Aurobindo Ashram",
        lat: 11.9354,
        lng: 79.834,
        tip: "Quiet voices and modest clothing; check opening hours before visiting.",
        cost: 0,
      },
    ],
    foods: [
      "Podi dosa with chutney",
      "Chettinad seafood with rice",
      "Vegetable kurma with parotta",
      "Filter coffee and fresh croissants",
    ],
    hotels: [
      {
        name: "Pondy Backpackers",
        area: "White Town",
        style: "Hostel",
        rate: 800,
        why: "Budget dorms within walking distance of the seafront.",
      },
      {
        name: "Ashram Guest House",
        area: "Near the Ashram",
        style: "Budget Hotel",
        rate: 1500,
        why: "Basic, clean rooms in a central location; book directly.",
      },
      {
        name: "Palais de Mahe",
        area: "White Town",
        style: "Hotel",
        rate: 6500,
        why: "Colonial-style rooms, pool and a walkable location.",
      },
    ],
    safety: [
      "Swim only where lifeguards are present; currents can be strong.",
      "The seafront road is closed to vehicles in the evening.",
      "Carry cash for small cafés; not every place accepts cards.",
    ],
    sources: [
      { title: "Puducherry Tourism", url: "https://tourism.py.gov.in/" },
      { title: "Auroville", url: "https://www.auroville.org/" },
      imdSource,
    ],
  },
  {
    name: "Yercaud",
    region: "Tamil Nadu",
    country: "India",
    lat: 11.7753,
    lng: 78.2096,
    tags: ["Nature", "Adventure", "Offbeat", "Photography", "Food"],
    pitch: "A quiet Shevaroy Hills escape with a lake, viewpoints and coffee shops.",
    summary:
      "Yercaud is a small hill station near Salem. It is affordable, easy to explore in two or three days and much quieter than the bigger hill towns.",
    bestMonths: [9, 10, 11, 12, 1, 2, 3, 4, 5],
    dailyPerPerson: 1500,
    nearHubs: ["chennai", "salem", "coimbatore", "bangalore", "bengaluru"],
    nearTravel: {
      time: "5–6 hr by road from Chennai / 1 hr from Salem",
      bestMode: "Car",
      cost: 900,
      notes: "A train to Salem followed by a 1-hour ghat-road drive is the easiest route.",
    },
    farTravel: {
      time: "1 hr flight to Coimbatore + 3.5 hr drive",
      bestMode: "Flight",
      cost: 4500,
      notes: "Fly to Coimbatore or Salem, then take a cab up the 20 hairpin bends.",
    },
    defaultMode: "Train",
    localMode: "Walking",
    weatherGood:
      "Cool and comfortable, roughly 15–25°C. Evenings can be chilly — bring a light jacket.",
    weatherShoulder:
      "Mild days with occasional drizzle; the lake and gardens remain pleasant.",
    weatherOff:
      "Heavy monsoon rain can make the ghat road slippery; confirm road access.",
    attractions: [
      {
        name: "Yercaud Lake",
        lat: 11.7753,
        lng: 78.2096,
        tip: "Boating is usually open in the morning; check locally.",
        cost: 100,
      },
      {
        name: "Botanical Garden",
        lat: 11.778,
        lng: 78.206,
        tip: "A gentle 45-minute walk; good for a slow start to the day.",
        cost: 30,
      },
      {
        name: "Pagoda Point",
        lat: 11.7906,
        lng: 78.1964,
        tip: "Sunrise is the reward; the road is narrow near the top.",
        cost: 0,
      },
      {
        name: "Kiliyur Falls",
        lat: 11.7606,
        lng: 78.2211,
        tip: "The descent has many steps. Skip it if it has rained heavily.",
        cost: 0,
      },
    ],
    foods: [
      "Hot bajji and filter coffee",
      "Tamil-style thali",
      "Hill-country chicken curry with rice",
      "Homemade chocolate and fresh guava",
    ],
    hotels: [
      {
        name: "Shevaroy Hostel",
        area: "Near the lake",
        style: "Hostel",
        rate: 700,
        why: "The cheapest base, with a small garden and shared kitchen.",
      },
      {
        name: "Hilltop Homestay",
        area: "Yercaud town",
        style: "Homestay",
        rate: 1900,
        why: "Simple rooms, home food and helpful local tips.",
      },
      {
        name: "Sterling Yercaud",
        area: "Karadiyur",
        style: "Resort",
        rate: 5200,
        why: "A peaceful resort with valley views and a restaurant.",
      },
    ],
    safety: [
      "The ghat road has sharp hairpin bends; hire a local driver at night.",
      "Falls and viewpoints can be slippery after rain.",
      "Medical facilities are limited — carry essentials and any medicines.",
    ],
    sources: [
      { title: "Tamil Nadu Tourism", url: "https://www.tamilnadutourism.tn.gov.in/" },
      { title: "Salem district", url: "https://salem.nic.in/" },
      imdSource,
    ],
  },
  {
    name: "Jaipur",
    region: "Rajasthan",
    country: "India",
    lat: 26.9124,
    lng: 75.7873,
    tags: ["History", "Architecture", "Shopping", "Food", "Photography", "Festivals"],
    pitch: "Pink-city forts, bazaars and rooftop dinners with a royal past.",
    summary:
      "Jaipur is a compact introduction to Rajasthan: forts, palaces, craft markets and a strong food scene. It rewards early starts and a little planning for traffic.",
    bestMonths: [10, 11, 12, 1, 2, 3],
    dailyPerPerson: 2600,
    nearHubs: ["delhi", "gurugram", "gurgaon", "noida", "ajmer"],
    nearTravel: {
      time: "4.5–5.5 hr by road / 5 hr by train",
      bestMode: "Train",
      cost: 1200,
      notes: "The Shatabdi or a comfortable bus from Delhi are both easy options.",
    },
    farTravel: {
      time: "1.5 hr flight to Jaipur",
      bestMode: "Flight",
      cost: 6000,
      notes: "The airport is close to the city; pre-book a cab for arrival.",
    },
    defaultMode: "Train",
    localMode: "Auto/Taxi",
    weatherGood:
      "Dry and pleasant, around 12–28°C. Layer up for cool mornings and warm afternoons.",
    weatherShoulder:
      "Days are getting hot; start sightseeing early and keep the afternoon free.",
    weatherOff:
      "Summer can exceed 40°C. If you must go, plan indoor visits and hydrate constantly.",
    attractions: [
      {
        name: "Amber Fort",
        lat: 26.9855,
        lng: 75.8513,
        tip: "Enter at opening time; the light on the walls is best then.",
        cost: 550,
      },
      {
        name: "City Palace",
        lat: 26.9258,
        lng: 75.8237,
        tip: "Allow at least two hours; the museum ticket is separate.",
        cost: 700,
      },
      {
        name: "Hawa Mahal",
        lat: 26.9239,
        lng: 75.8267,
        tip: "The best photo is from the café across the road.",
        cost: 200,
      },
      {
        name: "Jantar Mantar",
        lat: 26.9248,
        lng: 75.8246,
        tip: "A guide makes the astronomy instruments far easier to understand.",
        cost: 200,
      },
    ],
    foods: [
      "Pyaaz kachori and chai",
      "Dal baati churma",
      "Rajasthani thali",
      "Ghewar and lassi",
    ],
    hotels: [
      {
        name: "Zostel Jaipur",
        area: "Old City",
        style: "Hostel",
        rate: 750,
        why: "Central, sociable and within walking distance of the bazaars.",
      },
      {
        name: "Haveli Pink City",
        area: "Bani Park",
        style: "Budget Hotel",
        rate: 2200,
        why: "A restored haveli with a courtyard and simple breakfast.",
      },
      {
        name: "Samode Haveli",
        area: "Gangapole",
        style: "Luxury",
        rate: 9000,
        why: "A heritage stay with a pool and painted rooms.",
      },
    ],
    safety: [
      "Traffic and heat are the main risks; use a licensed cab at night.",
      "Dress modestly at temples and remove shoes where asked.",
      "Agree on auto-rickshaw fares before starting.",
    ],
    sources: [
      { title: "Rajasthan Tourism", url: "https://www.tourism.rajasthan.gov.in/" },
      { title: "Jaipur district", url: "https://jaipur.rajasthan.gov.in/" },
      imdSource,
    ],
  },
  {
    name: "Goa",
    region: "Goa",
    country: "India",
    lat: 15.2993,
    lng: 74.124,
    tags: ["Beaches", "Food", "Nightlife", "Adventure", "Photography", "Festivals"],
    pitch: "Beach mornings, Portuguese lanes and a seafood dinner by the sea.",
    summary:
      "Goa is not one place: the north is busier, the south is slower. Pick one base, keep travel time down and leave room for spontaneous beach stops.",
    bestMonths: [11, 12, 1, 2],
    dailyPerPerson: 3000,
    nearHubs: ["mumbai", "pune", "bangalore", "bengaluru", "goa"],
    nearTravel: {
      time: "10–12 hr by train or bus",
      bestMode: "Train",
      cost: 1800,
      notes: "An overnight train saves a hotel night; book early in peak season.",
    },
    farTravel: {
      time: "1.5 hr flight to Goa",
      bestMode: "Flight",
      cost: 7000,
      notes: "Fly into Dabolim or Mopa, then use a pre-paid taxi to your beach.",
    },
    defaultMode: "Flight",
    localMode: "Rented bike/scooter",
    weatherGood:
      "Dry, warm and breezy, around 22–32°C. Perfect beach weather with cooler evenings.",
    weatherShoulder:
      "Humid with a chance of showers; beaches are quieter and prices are lower.",
    weatherOff:
      "The monsoon brings rough seas and many beach shacks close. Check swimming advisories.",
    attractions: [
      {
        name: "Palolem Beach",
        lat: 15.01,
        lng: 74.0233,
        tip: "The south end is calmest for a morning swim.",
        cost: 0,
      },
      {
        name: "Fontainhas Latin Quarter",
        lat: 15.4989,
        lng: 73.8278,
        tip: "Go before 10 am for empty lanes and good light.",
        cost: 0,
      },
      {
        name: "Old Goa churches",
        lat: 15.5009,
        lng: 73.9116,
        tip: "Cover shoulders and knees; some churches are closed at midday.",
        cost: 0,
      },
      {
        name: "Anjuna flea market",
        lat: 15.5735,
        lng: 73.7407,
        tip: "Market day varies by season — check before going.",
        cost: 0,
      },
    ],
    foods: [
      "Poi bread with an omelette",
      "Goan fish curry with rice",
      "Prawn balchão with rice",
      "Bebinca",
    ],
    hotels: [
      {
        name: "Jungle Hostel Palolem",
        area: "Palolem",
        style: "Hostel",
        rate: 900,
        why: "Budget beds a short walk from the beach.",
      },
      {
        name: "Casa Anjuna",
        area: "Anjuna",
        style: "Hotel",
        rate: 4500,
        why: "A quiet Portuguese-style house with a pool.",
      },
      {
        name: "Taj Cidade de Goa",
        area: "Vainguinim",
        style: "Resort",
        rate: 9500,
        why: "Private beach access and reliable facilities.",
      },
    ],
    safety: [
      "Follow lifeguard flags; currents can be strong, especially in the monsoon.",
      "Rent scooters only with a valid licence and a helmet.",
      "Nightlife areas have drink-spiking and scam risks; keep an eye on your drink.",
    ],
    sources: [
      { title: "Goa Tourism", url: "https://www.goatourism.gov.in/" },
      { title: "Goa police", url: "https://www.goapolice.gov.in/" },
      imdSource,
    ],
  },
  {
    name: "Udaipur",
    region: "Rajasthan",
    country: "India",
    lat: 24.5854,
    lng: 73.7125,
    tags: ["History", "Art", "Architecture", "Food", "Photography"],
    pitch: "Lake palaces, rooftop sunsets and craft workshops at an easy pace.",
    summary:
      "Udaipur is romantic and walkable in the old city, with lakes, palaces and craft shops. It suits travellers who prefer atmosphere and short hops over long drives.",
    bestMonths: [10, 11, 12, 1, 2, 3],
    dailyPerPerson: 2800,
    nearHubs: ["ahmedabad", "jaipur", "delhi", "mumbai"],
    nearTravel: {
      time: "4–5 hr by road from Ahmedabad",
      bestMode: "Car",
      cost: 1800,
      notes: "A comfortable road trip; stop at Chittorgarh if you have time.",
    },
    farTravel: {
      time: "1.5 hr flight to Udaipur",
      bestMode: "Flight",
      cost: 6500,
      notes: "The airport is a short cab ride from the old city.",
    },
    defaultMode: "Train",
    localMode: "Walking",
    weatherGood:
      "Sunny and dry, around 12–28°C. Lake breezes make evenings pleasant.",
    weatherShoulder:
      "Warmer afternoons; plan palace visits in the morning and lake time later.",
    weatherOff:
      "Peak summer is very hot; the monsoon can make lake views dramatic but roads slick.",
    attractions: [
      {
        name: "City Palace",
        lat: 24.5764,
        lng: 73.6835,
        tip: "The lake-facing terraces are worth the extra time.",
        cost: 400,
      },
      {
        name: "Lake Pichola boat ride",
        lat: 24.5716,
        lng: 73.6802,
        tip: "Book a sunset slot, but arrive early for the best seats.",
        cost: 700,
      },
      {
        name: "Sajjangarh Palace",
        lat: 24.5925,
        lng: 73.6403,
        tip: "The monsoon palace is best at golden hour; carry water.",
        cost: 250,
      },
      {
        name: "Bagore Ki Haveli",
        lat: 24.5793,
        lng: 73.6836,
        tip: "The evening folk show is popular — reserve a ticket.",
        cost: 150,
      },
    ],
    foods: [
      "Kachori and masala chai",
      "Mewari thali",
      "Dal baati churma",
      "Kulfi",
    ],
    hotels: [
      {
        name: "Bunkyard Hostel",
        area: "Hanuman Ghat",
        style: "Hostel",
        rate: 700,
        why: "Lake-view rooftop and easy access to the old city.",
      },
      {
        name: "Jagat Niwas Palace",
        area: "Lal Ghat",
        style: "Hotel",
        rate: 5500,
        why: "Heritage rooms right on the lake, with a terrace restaurant.",
      },
      {
        name: "Oberoi Udaivilas",
        area: "Haridasji Ki Magri",
        style: "Luxury",
        rate: 25000,
        why: "A destination resort for a special-occasion splurge.",
      },
    ],
    safety: [
      "Old-city lanes are narrow; walk with care after dark.",
      "Confirm boat-ride safety equipment, especially with children.",
      "Respect local customs at temples and havelis.",
    ],
    sources: [
      { title: "Rajasthan Tourism", url: "https://www.tourism.rajasthan.gov.in/" },
      { title: "Udaipur district", url: "https://udaipur.rajasthan.gov.in/" },
      imdSource,
    ],
  },
  {
    name: "Munnar",
    region: "Kerala",
    country: "India",
    lat: 10.0889,
    lng: 77.0595,
    tags: ["Nature", "Adventure", "Food", "Offbeat", "Photography"],
    pitch: "Tea hills, misty viewpoints and long, slow breakfasts.",
    summary:
      "Munnar is a tea-country hill town in Kerala. The best bits are outside the centre: estate walks, dams and viewpoints connected by winding roads.",
    bestMonths: [9, 10, 11, 12, 1, 2, 3],
    dailyPerPerson: 2100,
    nearHubs: ["kochi", "cochin", "coimbatore", "madurai", "trivandrum", "thiruvananthapuram"],
    nearTravel: {
      time: "4–5 hr by road from Kochi",
      bestMode: "Car",
      cost: 2000,
      notes: "A scenic drive via Aluva and Adimali. Start early to avoid traffic.",
    },
    farTravel: {
      time: "1.5 hr flight to Kochi + 4 hr drive",
      bestMode: "Flight",
      cost: 5800,
      notes: "Fly to Kochi, then take a private cab; public buses are slow.",
    },
    defaultMode: "Train",
    localMode: "Auto/Taxi",
    weatherGood:
      "Cool and green, around 15–25°C. Misty mornings are common; carry a light layer.",
    weatherShoulder:
      "Showers are possible but the tea hills look their best. Keep plans flexible.",
    weatherOff:
      "The monsoon is heavy here; landslides can close roads. Check local alerts.",
    attractions: [
      {
        name: "Eravikulam National Park",
        lat: 10.1967,
        lng: 77.0372,
        tip: "Book the park slot online; the last entry is usually mid-afternoon.",
        cost: 200,
      },
      {
        name: "Tea Museum",
        lat: 10.0906,
        lng: 77.0602,
        tip: "A short tour explains the processing; the café has good tea.",
        cost: 150,
      },
      {
        name: "Mattupetty Dam",
        lat: 10.1025,
        lng: 77.1253,
        tip: "The boat ride is popular — go early or skip it for the viewpoints.",
        cost: 100,
      },
      {
        name: "Top Station",
        lat: 10.1153,
        lng: 77.2372,
        tip: "Clouds can roll in fast; the view is best before 10 am.",
        cost: 0,
      },
    ],
    foods: [
      "Appam with vegetable stew",
      "Kerala sadya",
      "Puttu and kadala curry",
      "Ela ada",
    ],
    hotels: [
      {
        name: "Munnar Backpackers",
        area: "Old Munnar",
        style: "Hostel",
        rate: 800,
        why: "Budget beds and a common room with valley views.",
      },
      {
        name: "Tea Valley Homestay",
        area: "Chithirapuram",
        style: "Homestay",
        rate: 2400,
        why: "Home-cooked Kerala food and a quiet tea-estate setting.",
      },
      {
        name: "Fragrant Nature Munnar",
        area: "Pothamedu",
        style: "Resort",
        rate: 7000,
        why: "A comfortable splurge with a spa and mountain views.",
      },
    ],
    safety: [
      "Hill roads are narrow; avoid speeding and night driving.",
      "Leeches are common on wet forest trails; wear closed shoes.",
      "Check landslide alerts during the monsoon.",
    ],
    sources: [
      { title: "Kerala Tourism", url: "https://www.keralatourism.org/" },
      { title: "Idukki district", url: "https://idukki.nic.in/" },
      imdSource,
    ],
  },
  {
    name: "Hampi",
    region: "Karnataka",
    country: "India",
    lat: 15.335,
    lng: 76.46,
    tags: ["History", "Offbeat", "Photography", "Adventure", "Architecture"],
    pitch: "Boulder-strewn ruins, ancient temples and unforgettable sunsets.",
    summary:
      "Hampi is a UNESCO-listed landscape of temple ruins and granite hills. It is inexpensive, atmospheric and best explored slowly with a local guide.",
    bestMonths: [10, 11, 12, 1, 2],
    dailyPerPerson: 1600,
    nearHubs: ["bangalore", "bengaluru", "hospet", "hubli", "goa"],
    nearTravel: {
      time: "6–7 hr by road / overnight train to Hospet",
      bestMode: "Train",
      cost: 1000,
      notes: "Take an overnight train to Hospet, then a short bus or auto to Hampi.",
    },
    farTravel: {
      time: "1 hr flight to Hubli + 3 hr drive",
      bestMode: "Flight",
      cost: 5000,
      notes: "Fly to Hubli and pre-book a cab; the last stretch is slow.",
    },
    defaultMode: "Train",
    localMode: "Rented bike/scooter",
    weatherGood:
      "Dry and warm, around 18–30°C. Early mornings and late afternoons are best.",
    weatherShoulder:
      "Hotter afternoons; carry water and plan a long lunch break.",
    weatherOff:
      "Summer heat is intense. Start before sunrise and avoid exposed ruins midday.",
    attractions: [
      {
        name: "Virupaksha Temple",
        lat: 15.3352,
        lng: 76.4601,
        tip: "Remove shoes and dress modestly; the temple is still active.",
        cost: 0,
      },
      {
        name: "Vittala Temple",
        lat: 15.3424,
        lng: 76.4752,
        tip: "The stone chariot is the highlight; go early for shade.",
        cost: 600,
      },
      {
        name: "Matanga Hill",
        lat: 15.3373,
        lng: 76.4735,
        tip: "A steep 30-minute climb for sunset — carry a torch for the walk down.",
        cost: 0,
      },
      {
        name: "Anegundi village",
        lat: 15.3515,
        lng: 76.4902,
        tip: "Cross the river by coracle and explore the quieter side.",
        cost: 200,
      },
    ],
    foods: [
      "Idli and coconut chutney",
      "Jolada roti with enne badanekai",
      "South Indian thali",
      "Badam puri and coconut water",
    ],
    hotels: [
      {
        name: "Hampi Boulders Hostel",
        area: "Virupapur Gaddi",
        style: "Hostel",
        rate: 700,
        why: "Cheap and social, with hammocks and bike rentals.",
      },
      {
        name: "Clarks Inn Hampi",
        area: "Hospet Road",
        style: "Budget Hotel",
        rate: 1800,
        why: "Reliable rooms and parking if you are driving.",
      },
      {
        name: "Evolve Back Hampi",
        area: "Kamalapura",
        style: "Resort",
        rate: 12000,
        why: "A luxurious base with a pool and heritage-style architecture.",
      },
    ],
    safety: [
      "Carry water and sun protection; shade is limited among the ruins.",
      "Some climbs involve uneven granite steps — wear good shoes.",
      "Temple etiquette matters: cover shoulders and knees.",
    ],
    sources: [
      { title: "Karnataka Tourism", url: "https://karnatakatourism.org/" },
      { title: "ASI Hampi", url: "https://asi.nic.in/" },
      imdSource,
    ],
  },
];

export function findMockDestination(name?: string | null): MockDestination | undefined {
  if (!name) return undefined;
  const normalized = name.toLowerCase().trim();
  return MOCK_DESTINATIONS.find(
    (destination) =>
      destination.name.toLowerCase() === normalized ||
      normalized.includes(destination.name.toLowerCase()),
  );
}

/** Fallback profile for a destination that is not in the sample catalogue. */
export function genericDestination(name: string): MockDestination {
  return {
    name: name || "Your destination",
    region: "Flexible",
    country: "India",
    lat: null,
    lng: null,
    tags: ["Food", "Nature", "History"],
    pitch: "A flexible sample plan you can adapt once you know the destination better.",
    summary:
      "This is a sample plan for a destination outside the offline catalogue. Add an API key to replace it with researched recommendations.",
    bestMonths: [10, 11, 12, 1, 2, 3],
    dailyPerPerson: 2200,
    nearHubs: [],
    nearTravel: {
      time: "Add your starting city for a live estimate",
      bestMode: "Train",
      cost: 1500,
      notes: "Travel times are sample estimates in mock mode.",
    },
    farTravel: {
      time: "Add your starting city for a live estimate",
      bestMode: "Flight",
      cost: 5500,
      notes: "Travel times are sample estimates in mock mode.",
    },
    defaultMode: "Train",
    localMode: "Walking",
    weatherGood: "Mild weather is likely; check a local forecast before packing.",
    weatherShoulder: "Weather can change quickly; keep one indoor backup.",
    weatherOff: "Check seasonal weather and local advisories before booking.",
    attractions: [
      {
        name: "Old town walking tour",
        lat: null,
        lng: null,
        tip: "Start at the tourist information centre and ask for a licensed guide.",
        cost: 300,
      },
      {
        name: "Local history museum",
        lat: null,
        lng: null,
        tip: "A good rainy-day option; confirm opening hours.",
        cost: 200,
      },
      {
        name: "Central market",
        lat: null,
        lng: null,
        tip: "Go hungry and carry small notes.",
        cost: 0,
      },
      {
        name: "Scenic viewpoint",
        lat: null,
        lng: null,
        tip: "Check the sunset time and arrange transport back before dark.",
        cost: 0,
      },
    ],
    foods: [
      "A local breakfast special",
      "A regional thali",
      "A local dinner specialty",
      "A fresh fruit dessert",
    ],
    hotels: [
      {
        name: "Central Hostel",
        area: "City centre",
        style: "Hostel",
        rate: 800,
        why: "A budget base with easy transport links.",
      },
      {
        name: "Comfort Guest House",
        area: "Old town",
        style: "Budget Hotel",
        rate: 2000,
        why: "Simple rooms in a walkable area.",
      },
      {
        name: "The Grand Local",
        area: "City centre",
        style: "Hotel",
        rate: 5000,
        why: "A reliable mid-range option with breakfast.",
      },
    ],
    safety: [
      "Keep a copy of your ID and emergency contacts offline.",
      "Use licensed taxis at night.",
      "Check local weather and travel advisories before you go.",
    ],
    sources: [{ title: "Incredible India", url: "https://www.incredibleindia.org/" }, imdSource],
  };
}
