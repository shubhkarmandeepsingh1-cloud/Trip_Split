import type { StopRecommendation } from "@/types/tripsplit";

interface CityProfile {
  coords: [number, number];
  recommendation: StopRecommendation;
}

const CITY_KNOWLEDGE: Record<string, CityProfile> = {
  "new delhi": {
    coords: [28.6139, 77.209],
    recommendation: {
      stopName: "New Delhi",
      tagline: "Imperial avenues, bustling bazaars, and culinary heritage",
      attractions: [
        { name: "Humayun's Tomb", description: "16th-century Mughal garden tomb with symmetric marble domes.", duration: "1.5 hrs" },
        { name: "Lodhi Art District", description: "Open-air street murals surrounded by serene heritage gardens.", duration: "1 hr" },
        { name: "Qutub Minar Complex", description: "UNESCO brick minaret and carved sandstone courtyards.", duration: "2 hrs" },
      ],
      localFood: [
        { name: "Chandni Chowk Chaat & Parathas", description: "Crispy aloo tikki, dahi bhalla, and stuffed parathas.", estimatedCost: "₹250 / person" },
        { name: "Connaught Place Filter Coffee & Chole Bhature", description: "Classic North Indian morning fuel before hitting the highway.", estimatedCost: "₹350 / person" },
      ],
      activities: [
        { name: "Morning Cycle Tour in Lutyens' Delhi", bestTime: "6:30 AM", tip: "Start early to beat traffic around India Gate." },
        { name: "Sufi Qawwali Evening at Nizamuddin", bestTime: "Thursday Sunset", tip: "Keep shoes at designated stalls and dress modestly." },
      ],
    },
  },
  delhi: {
    coords: [28.6139, 77.209],
    recommendation: {
      stopName: "Delhi",
      tagline: "Capital crossroads of heritage monuments and street food",
      attractions: [
        { name: "India Gate & Kartavya Path", description: "Iconic evening promenade lit against warm sandstone.", duration: "1 hr" },
        { name: "Red Fort", description: "Grand Mughal fortress anchoring Old Delhi.", duration: "2 hrs" },
      ],
      localFood: [
        { name: "Karim's Mughlai Kebabs", description: "Slow-cooked mutton seekh and rumali roti near Jama Masjid.", estimatedCost: "₹600 / person" },
        { name: "Majnu Ka Tilla Tibetan Laphing", description: "Chilled spicy noodle wraps and Himalayan momos.", estimatedCost: "₹300 / person" },
      ],
      activities: [
        { name: "Old Delhi Rickshaw Loop", bestTime: "4:00 PM", tip: "Pair with spice market rooftop views at Khari Baoli." },
      ],
    },
  },
  agra: {
    coords: [27.1767, 78.0081],
    recommendation: {
      stopName: "Agra",
      tagline: "Marble luminescence on the banks of the Yamuna",
      attractions: [
        { name: "Taj Mahal (East Gate)", description: "Sunrise reflection over the charbagh pools.", duration: "2.5 hrs" },
        { name: "Mehtab Bagh", description: "Quiet riverside sunset viewpoint directly opposite the Taj.", duration: "1 hr" },
        { name: "Agra Fort", description: "Red sandstone palaces with panoramic Taj glimpses.", duration: "2 hrs" },
      ],
      localFood: [
        { name: "Bedai & Jalebi Breakfast", description: "Puffed spiced pooris served hot with sweet saffron jalebi.", estimatedCost: "₹180 / person" },
        { name: "Agra Petha Tasting", description: "Kesar, paan, and dry fruit ash gourd confections from Panchhi.", estimatedCost: "₹200 / box" },
      ],
      activities: [
        { name: "Dawn Photography Walk at Taj East Gate", bestTime: "5:45 AM", tip: "Book digital tickets the evening before; no tripods inside." },
        { name: "Marble Inlay Artisan Studio Visit", bestTime: "2:00 PM", tip: "Watch traditional pietra dura craftsmanship up close." },
      ],
    },
  },
  jaipur: {
    coords: [26.9124, 75.7873],
    recommendation: {
      stopName: "Jaipur",
      tagline: "Terracotta palaces, hilltop forts, and artisanal bazaars",
      attractions: [
        { name: "Amber Fort & Sheesh Mahal", description: "Mirror-mosaic palace overlooking Maota Lake.", duration: "2.5 hrs" },
        { name: "Hawa Mahal Rooftop Cafes", description: "Honeycomb pink facade best photographed from Wind View Cafe.", duration: "1 hr" },
        { name: "Nahargarh Fort Sunset Point", description: "Sweeping night panorama over the entire Pink City grid.", duration: "1.5 hrs" },
      ],
      localFood: [
        { name: "Pyaz Kachori & Lassiwala", description: "Flaky onion kachori at Rawat paired with earthen-cup lassi on MI Road.", estimatedCost: "₹220 / person" },
        { name: "Dal Baati Churma Thali", description: "Ghee-roasted wheat baatis, spicy panchmel dal, and sweet churma.", estimatedCost: "₹650 / person" },
      ],
      activities: [
        { name: "Block Printing Workshop in Bagru", bestTime: "11:00 AM", tip: "Great group souvenir activity where everyone prints a scarf." },
        { name: "Johari & Bapu Bazaar Evening Stroll", bestTime: "6:00 PM", tip: "Ideal for lac bangles, mojari shoes, and blue pottery." },
      ],
    },
  },
  udaipur: {
    coords: [24.5854, 73.7125],
    recommendation: {
      stopName: "Udaipur",
      tagline: "Lakeside marble courtyards and Aravalli golden hours",
      attractions: [
        { name: "City Palace Museum", description: "Rajasthani balconies, crystal galleries, and lake views.", duration: "2.5 hrs" },
        { name: "Lake Pichola Sunset Boat Ride", description: "Cruise past Jag Mandir and Lake Palace at golden hour.", duration: "1.5 hrs" },
        { name: "Ambrai Ghat", description: "Waterfront stone steps glowing with palace reflections.", duration: "1 hr" },
      ],
      localFood: [
        { name: "Lakeside Mewari Laal Maas & Gatte", description: "Candlelit rooftop dining overlooking illuminated City Palace.", estimatedCost: "₹900 / person" },
        { name: "Fateh Sagar Kulhad Coffee", description: "Midnight-style frothy coffee along the lakeside promenade.", estimatedCost: "₹150 / person" },
      ],
      activities: [
        { name: "Monsoon Palace Hilltop Drive", bestTime: "5:00 PM", tip: "Bring a light jacket; winds pick up sharply after sunset." },
        { name: "Dharohar Folk Dance Show at Bagore Ki Haveli", bestTime: "7:00 PM", tip: "Queue 30 minutes early for courtyard front-row seats." },
      ],
    },
  },
  goa: {
    coords: [15.2993, 74.124],
    recommendation: {
      stopName: "Goa",
      tagline: "Palm-lined coves, Portuguese lanes, and seafood shacks",
      attractions: [
        { name: "Fontainhas Latin Quarter", description: "Pastel heritage villas and quiet bakeries in Panjim.", duration: "1.5 hrs" },
        { name: "Chapora & Reis Magos Forts", description: "Laterite cliffside panoramas over the Arabian Sea.", duration: "1.5 hrs" },
      ],
      localFood: [
        { name: "Goan Fish Curry & Poi", description: "Tangy coconut-kokum curry with warm local bread.", estimatedCost: "₹550 / person" },
        { name: "Bebinca & Serradura", description: "Layered coconut pudding and biscuit cream dessert.", estimatedCost: "₹250 / person" },
      ],
      activities: [
        { name: "South Goa Kayak & Sunset Paddle", bestTime: "4:30 PM", tip: "Palolem backwaters stay calm and beginner-friendly." },
      ],
    },
  },
  manali: {
    coords: [32.2432, 77.1892],
    recommendation: {
      stopName: "Manali",
      tagline: "Deodar forests, glacial rivers, and high mountain passes",
      attractions: [
        { name: "Old Manali & Manu Temple Trail", description: "Stone alleys lined with timber cafes and apple orchards.", duration: "2 hrs" },
        { name: "Solang Valley & Atal Tunnel", description: "Alpine meadows and dramatic gateway into Lahaul.", duration: "4 hrs" },
      ],
      localFood: [
        { name: "Himachali Siddu & River Trout", description: "Steamed walnut-stuffed bread with local chutney and grilled trout.", estimatedCost: "₹600 / person" },
      ],
      activities: [
        { name: "Beas Riverside Bonfire & Acoustic Night", bestTime: "7:30 PM", tip: "Temperatures dip below 6°C after dusk even in spring." },
      ],
    },
  },
  mumbai: {
    coords: [19.076, 72.8777],
    recommendation: {
      stopName: "Mumbai",
      tagline: "Art Deco seafronts, ferry piers, and non-stop street kitchens",
      attractions: [
        { name: "Marine Drive & Kala Ghoda", description: "Crescent bay promenade and Victorian gallery precincts.", duration: "2 hrs" },
        { name: "Elephanta Caves Ferry", description: "Rock-cut basalt sculptures across Mumbai Harbour.", duration: "3.5 hrs" },
      ],
      localFood: [
        { name: "Vada Pav, Pav Bhaji & Irani Chai", description: "Iconic buttered pav bhaji at Sardar or Britannia berry pulao.", estimatedCost: "₹400 / person" },
      ],
      activities: [
        { name: "Colaba Heritage Morning Walk", bestTime: "7:30 AM", tip: "Beat humid midday heat and explore historic bookshops." },
      ],
    },
  },
  tokyo: {
    coords: [35.6762, 139.6503],
    recommendation: {
      stopName: "Tokyo",
      tagline: "Neon crossings, cedar shrines, and precision culinary alleys",
      attractions: [
        { name: "Senso-ji & Nakamise Street", description: "Historic Asakusa temple approach and lantern gates.", duration: "2 hrs" },
        { name: "Shibuya Sky & Meiji Shrine", description: "Forested shrine tranquility followed by 360° city skyline.", duration: "3 hrs" },
      ],
      localFood: [
        { name: "Tsukiji Outer Market Tamago & Matcha", description: "Fresh grilled skewers, nigiri, and ceremonial matcha.", estimatedCost: "¥2,200 / person" },
      ],
      activities: [
        { name: "Omoide Yokocho Izakaya Crawl", bestTime: "7:30 PM", tip: "Carry cash/Suica for small counter-seat yakitori spots." },
      ],
    },
  },
  paris: {
    coords: [48.8566, 2.3522],
    recommendation: {
      stopName: "Paris",
      tagline: "Haussmann boulevards, riverside bookstalls, and patisseries",
      attractions: [
        { name: "Montmartre & Sacre-Coeur Steps", description: "Cobblestone artist squares overlooking the city skyline.", duration: "2 hrs" },
        { name: "Musee d'Orsay & Seine Walk", description: "Impressionist masterpieces inside a grand Beaux-Arts station.", duration: "2.5 hrs" },
      ],
      localFood: [
        { name: "Le Marais Falafel & Butter Croissants", description: "Warm laminated viennoiserie and Rue des Rosiers street bites.", estimatedCost: "€18 / person" },
      ],
      activities: [
        { name: "Golden Hour Picnic along Canal Saint-Martin", bestTime: "6:30 PM", tip: "Grab fresh baguette, brie, and berries from a local boulangerie." },
      ],
    },
  },
};

export function resolveCityCoordinates(stopName: string): [number, number] | null {
  const normalized = stopName.trim().toLowerCase();
  if (CITY_KNOWLEDGE[normalized]) {
    return CITY_KNOWLEDGE[normalized].coords;
  }
  const match = Object.keys(CITY_KNOWLEDGE).find(
    (key) => normalized.includes(key) || key.includes(normalized)
  );
  return match ? CITY_KNOWLEDGE[match].coords : null;
}

export function generateStopRecommendations(stopName: string): StopRecommendation {
  const normalized = stopName.trim().toLowerCase();
  const exact = CITY_KNOWLEDGE[normalized];
  if (exact) return exact.recommendation;

  const partialKey = Object.keys(CITY_KNOWLEDGE).find(
    (key) => normalized.includes(key) || key.includes(normalized)
  );
  if (partialKey) {
    return {
      ...CITY_KNOWLEDGE[partialKey].recommendation,
      stopName,
    };
  }

  return {
    stopName,
    tagline: `Curated group itinerary & local discoveries for ${stopName}`,
    attractions: [
      {
        name: `${stopName} Old Quarter & Central Square`,
        description: `Walkable historic core in ${stopName} ideal for group orientation photos and architecture.`,
        duration: "1.5 hrs",
      },
      {
        name: `${stopName} Scenic Overlook / Waterfront`,
        description: "Golden-hour panoramic spot to gather the full group before dinner.",
        duration: "1 hr",
      },
      {
        name: `${stopName} Cultural Museum & Craft Hub`,
        description: "Compact local heritage stop showcasing regional history and textiles.",
        duration: "1.5 hrs",
      },
    ],
    localFood: [
      {
        name: `${stopName} Signature Market Street Tasting`,
        description: "Split 4–5 regional snacks family-style so everyone tries local specialties.",
        estimatedCost: "Shared group platter",
      },
      {
        name: "Neighborhood Courtyard Cafe",
        description: "Relaxed group brunch or evening chai/coffee stop to sync trip expenses.",
        estimatedCost: "Moderate",
      },
    ],
    activities: [
      {
        name: `Sunset Walking Loop in ${stopName}`,
        bestTime: "5:00 PM",
        tip: "Coordinate meetup pins in TripSplit notes so late joiners can find the group easily.",
      },
      {
        name: "Local Artisan & Souvenir Market",
        bestTime: "11:00 AM",
        tip: "Use Exact Split mode when travelers buy personal gifts on one shared bill.",
      },
    ],
  };
}
