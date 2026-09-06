// Business Categories metadata & Hinglish Review Generation Engine

const CATEGORIES = {
  cafe: {
    id: 'cafe',
    label: 'Cafe & Restaurant',
    icon: 'coffee',
    suggestionChips: [
      'Good Quality Food',
      'Awesome Ambience',
      'Hygiene & Cleanliness',
      'Super Fast Service',
      'Great Coffee & Drinks',
      'Polite & Friendly Staff',
      'Aesthetic Vibe',
      'Pocket Friendly'
    ]
  },
  hotel: {
    id: 'hotel',
    label: 'Hotel & Resort / Lodging',
    icon: 'hotel',
    suggestionChips: [
      'Clean & Cozy Rooms',
      'Excellent Room Service',
      'Great Location',
      'Polite & Helpful Staff',
      'Comfortable Stay',
      'Delicious Breakfast',
      'Quick Check-in',
      'Peaceful Atmosphere'
    ]
  },
  salon: {
    id: 'salon',
    label: 'Salon & Spa / Beauty',
    icon: 'scissors',
    suggestionChips: [
      'Professional Haircut',
      'Relaxing Experience',
      'Clean & Hygienic Equipment',
      'Expert Stylist',
      'Great Hospitality',
      'Value for Money',
      'Gentle Treatment',
      'Modern Amenities'
    ]
  },
  gym: {
    id: 'gym',
    label: 'Gym & Fitness Center',
    icon: 'dumbbell',
    suggestionChips: [
      'Modern Equipment',
      'Certified Trainers',
      'Motivating Vibe',
      'Clean Locker Rooms',
      'Great Community',
      'Spacious Workout Area',
      'Personal Attention'
    ]
  },
  retail: {
    id: 'retail',
    label: 'Retail & Clothing Store',
    icon: 'shopping-bag',
    suggestionChips: [
      'Latest Collection',
      'Helpful Staff',
      'Reasonable Prices',
      'High Quality Fabric',
      'Neat Fitting Rooms',
      'Great Discounts',
      'Wide Variety'
    ]
  },
  bakery: {
    id: 'bakery',
    label: 'Bakery & Confectionery',
    icon: 'cake',
    suggestionChips: [
      'Freshly Baked Cakes',
      'Delicious Pastries',
      'Great Coffee',
      'Cozy Seating',
      'Hygienic Preparation',
      'Quick Delivery',
      'Awesome Flavors'
    ]
  },
  clinic: {
    id: 'clinic',
    label: 'Clinic & Healthcare',
    icon: 'stethoscope',
    suggestionChips: [
      'Caring Doctor',
      'Short Waiting Time',
      'Spotless Cleanliness',
      'Polite Receptionist',
      'Clear Explanation',
      'Gentle Treatment',
      'Modern Equipment'
    ]
  },
  auto: {
    id: 'auto',
    label: 'Car Wash & Auto Repair',
    icon: 'car',
    suggestionChips: [
      'Quick Service',
      'Honest & Fair Pricing',
      'Spotless Cleaning',
      'Skilled Mechanics',
      'On-Time Delivery',
      'Original Parts'
    ]
  },
  coaching: {
    id: 'coaching',
    label: 'Coaching & Education Institute',
    icon: 'book-open',
    suggestionChips: [
      'Experienced Faculty',
      'Excellent Study Material',
      'Supportive Staff',
      'Clean Classrooms',
      'Personal Attention',
      'Doubt Clearing Sessions'
    ]
  },
  other: {
    id: 'other',
    label: 'General Business / Services',
    icon: 'store',
    suggestionChips: [
      'Top-notch Service',
      'Great Value for Money',
      'Very Helpful Staff',
      'Clean & Neat Space',
      'Prompt Response',
      'Highly Professional'
    ]
  }
};

/**
 * Generate natural Hinglish review text dynamically based on parameters
 */
function generateHinglishReview(shopName, categoryKey, rating, selectedChips = [], customerName = '') {
  const name = shopName || 'this place';
  const chips = Array.isArray(selectedChips) && selectedChips.length > 0 
    ? selectedChips 
    : ['Good Quality', 'Great Service'];

  const chipsText = chips.join(', ');

  // Random selector helper
  const pick = (arr) => arr[Math.floor(Math.random() * arr.length)];

  if (Number(rating) >= 5) {
    const intros = [
      `Kahna padega, ${name} me mera experience ekdam lajawab tha!`,
      `${name} is hands down one of the finest places I have visited recently!`,
      `Bohot hi shandar experience raha ${name} me!`,
      `Just visited ${name} and I am thoroughly impressed!`
    ];

    const bodyTemplates = [
      `Yahan par especialmente ${chips[0]} aur ${chips[1] || 'overall vibe'} bohot hi shaandar hai. Staff ka behavior ekdam polite and cooperative tha.`,
      `Mjhe sabse accha yahan ka ${chipsText} laga. High standards Maintain kiye hain inhone.`,
      `Khas karke ${chips[0]} and ${chips[1] || 'service'} ne dil jeet liya. Quality and hospitality ekdam top class hai.`
    ];

    const outros = [
      `Definitely 5 stars! Highly recommended to everyone.`,
      `Family aur friends ke saath visit karne ke liye best place hai. 10/10!`,
      `Full value for money! Will definitely visit again very soon.`
    ];

    return `${pick(intros)} ${pick(bodyTemplates)} ${pick(outros)}`;
  } 
  
  if (Number(rating) === 4) {
    const intros = [
      `Quite a good experience at ${name}!`,
      `Overall bohot accha lagne wala visit tha ${name} me.`,
      `Nice place with good service at ${name}.`
    ];

    const bodyTemplates = [
      `Yahan ki service and ${chips[0] || 'quality'} kafi acchi thi. Staff bhi helpful hai.`,
      `Mjhe ${chipsText} kafi pasand aaya.`
    ];

    const outros = [
      `A small scope for improvement, but overall 4 stars well-deserved!`,
      `Definitely worth a visit if you are nearby.`,
      `Good overall experience, will visit again.`
    ];

    return `${pick(intros)} ${pick(bodyTemplates)} ${pick(outros)}`;
  }

  // 1 to 3 stars
  const lowerIntros = [
    `My experience at ${name} was average and could be improved.`,
    `${name} me mera visit okayish tha.`
  ];

  const lowerBodies = [
    `Specifically ${chipsText} require better attention from management.`,
    `Service speed aur ${chips[0] || 'quality'} par thoda dhyaan dene ki zaroorat hai.`
  ];

  const lowerOutros = [
    `Hoping the team takes this feedback positively for improvement.`,
    `Expected a bit better service based on expectations.`
  ];

  return `${pick(lowerIntros)} ${pick(lowerBodies)} ${pick(lowerOutros)}`;
}

module.exports = {
  CATEGORIES,
  generateHinglishReview
};
