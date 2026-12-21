export interface CategoryVisual {
  emoji: string;
  imageUrl?: string;
  bgTint: string;
  borderTint: string;
  cardBg: string;
  cardBgDark: string;
  cardBorder: string;
  cardBorderDark: string;
  accentColor: string;
}

const IMAGE_RULES: Array<{ words: string[]; url: string }> = [
  {
    words: [
      'ott',
      'ott subscription',
      'ott bill',
      'streaming',
      'netflix',
      'hotstar',
      'disney',
      'prime video',
      'jiocinema',
      'jio cinema',
      'sonyliv',
      'sony liv',
      'zee5',
      'mx player',
      'mxplayer',
      'aha',
    ],
    url: '/images/ott-subscription.png',
  },
  {
    words: ['swimming', 'swimming pool', 'swim', 'pool', 'swimmer'],
    url: '/images/swimming-pool.png',
  },
];

export const CATEGORY_IMAGE_OPTIONS: Array<{ key: string; url: string; label: string }> = [
  { key: 'img:ott', url: '/images/ott-subscription.png', label: 'OTT Subscription' },
  { key: 'img:pool', url: '/images/swimming-pool.png', label: 'Swimming Pool' },
];

export function resolveCategoryImageUrl(name: string, customIcon?: string): string | undefined {
  if (customIcon && customIcon.trim()) {
    const trimmed = customIcon.trim();
    const explicit = CATEGORY_IMAGE_OPTIONS.find((opt) => opt.key === trimmed);
    return explicit ? explicit.url : undefined;
  }
  const normalized = (name || '').trim().toLowerCase();
  if (!normalized) return undefined;
  for (const rule of IMAGE_RULES) {
    for (const word of rule.words) {
      if (normalized === word) return rule.url;
      const escaped = word.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
      const re = new RegExp(`(^|[^a-z0-9])${escaped}([^a-z0-9]|$)`, 'i');
      if (re.test(normalized)) return rule.url;
    }
  }
  return undefined;
}

const KEYWORD_EMOJIS: Array<{ words: string[]; emoji: string }> = [
  // Drinks & Nightlife
  { words: ['pub', 'beer', 'brewery', 'draught', 'pint', 'ale'], emoji: '🍺' },
  { words: ['bar', 'cocktail', 'lounge', 'drink', 'drinks', 'liquor', 'whisky', 'whiskey', 'vodka', 'rum', 'alcohol', 'booze', 'nightlife'], emoji: '🍸' },
  { words: ['wine', 'winery', 'champagne'], emoji: '🍷' },
  { words: ['club', 'clubbing', 'disco', 'dj'], emoji: '🪩' },
  { words: ['juice', 'smoothie', 'shake', 'milkshake', 'lassi', 'lemonade', 'fresh juice'], emoji: '🥤' },
  { words: ['tea', 'coffee', 'chai', 'cafe', 'latte', 'espresso', 'cappuccino', 'starbucks', 'beverage'], emoji: '☕' },

  // Food & Dining
  { words: ['pizza'], emoji: '🍕' },
  { words: ['burger', 'fast food', 'mcd', 'kfc'], emoji: '🍔' },
  { words: ['ice cream', 'dessert', 'cake', 'sweet', 'bakery', 'pastry', 'chocolate'], emoji: '🍰' },
  { words: ['fruit', 'fruits', 'apple', 'mango'], emoji: '🍎' },
  { words: ['grocery', 'groceries', 'supermarket', 'vegetables', 'veggie', 'mart', 'kirana', 'blinkit', 'zepto', 'instamart'], emoji: '🛒' },
  { words: ['snack', 'snacks', 'chips', 'tiffin'], emoji: '🍿' },
  { words: ['food', 'meal', 'lunch', 'dinner', 'breakfast', 'brunch', 'restaurant', 'dining', 'biryani', 'swiggy', 'zomato', 'eat'], emoji: '🍽️' },

  // Entertainment & Events
  { words: ['movie', 'cinema', 'film', 'theatre', 'theater', 'pvr', 'inox', 'netflix', 'prime', 'hotstar', 'ott', 'entertainment', 'show', 'series'], emoji: '🎬' },
  { words: ['concert', 'music', 'spotify', 'gig', 'festival'], emoji: '🎵' },
  { words: ['game', 'gaming', 'playstation', 'xbox', 'steam', 'esport', 'bowling', 'arcade'], emoji: '🎮' },
  { words: ['birthday', 'bday', 'anniversary', 'party', 'celebration', 'event'], emoji: '🎂' },
  { words: ['wedding', 'marriage', 'function'], emoji: '💍' },
  { words: ['gift', 'gifts', 'present', 'flower', 'flowers', 'bouquet'], emoji: '🎁' },

  // Travel & Transport
  { words: ['flight', 'airplane', 'airline', 'airport', 'indigo', 'air'], emoji: '✈️' },
  { words: ['train', 'metro', 'rail', 'irctc'], emoji: '🚆' },
  { words: ['bus', 'volvo'], emoji: '🚌' },
  { words: ['fuel', 'petrol', 'diesel', 'gas', 'cng', 'charging', 'ev'], emoji: '⛽' },
  { words: ['bike', 'scooter', 'motorcycle', 'activa', 'royal enfield'], emoji: '🏍️' },
  { words: ['car', 'taxi', 'cab', 'uber', 'ola', 'rapido', 'auto', 'transport', 'transportation', 'commute', 'parking', 'toll', 'drive'], emoji: '🚗' },
  { words: ['hotel', 'resort', 'stay', 'lodge', 'hostel', 'airbnb', 'oyo', 'room'], emoji: '🏨' },
  { words: ['trip', 'travel', 'vacation', 'holiday', 'tour', 'beach', 'goa', 'kerala', 'outing', 'picnic'], emoji: '🧳' },

  // Fitness & Health
  { words: ['gym', 'workout', 'fitness', 'crossfit', 'weight', 'bodybuilding', 'protein', 'supplement'], emoji: '🏋️' },
  { words: ['yoga', 'meditation', 'spa', 'massage', 'wellness'], emoji: '🧘' },
  { words: ['sport', 'sports', 'cricket', 'football', 'badminton', 'tennis', 'swim', 'turf', 'marathon'], emoji: '⚽' },
  { words: ['medical', 'hospital', 'doctor', 'clinic', 'health', 'medicine', 'pharmacy', 'tablet', 'dental', 'dentist', 'checkup', 'lab'], emoji: '🩺' },

  // Finance & Bills
  { words: ['credit card', 'credit', 'card', 'visa', 'mastercard', 'amex'], emoji: '💳' },
  { words: ['emi', 'loan', 'debt', 'repayment', 'interest', 'bank'], emoji: '🏦' },
  { words: ['tax', 'gst', 'itr', 'fine', 'penalty'], emoji: '🧾' },
  { words: ['insurance', 'lic', 'policy'], emoji: '🛡️' },
  { words: ['electricity', 'electric', 'power', 'eb bill', 'current'], emoji: '⚡' },
  { words: ['water', 'water bill', 'can'], emoji: '💧' },
  { words: ['wifi', 'internet', 'broadband', 'fiber', 'jiofiber', 'airtel'], emoji: '📶' },
  { words: ['phone', 'mobile', 'recharge', 'sim', 'cell', 'telecom'], emoji: '📱' },
  { words: ['rent', 'lease', 'maintenance', 'flat', 'apartment', 'house', 'home', 'society'], emoji: '🏠' },
  { words: ['invest', 'investment', 'sip', 'mutual', 'stock', 'stocks', 'saving', 'savings', 'fd', 'rd', 'crypto'], emoji: '📈' },
  { words: ['gold', 'silver', 'diamond', 'jewellery', 'jewelry', 'ornament'], emoji: '✨' },

  // Shopping & Lifestyle
  { words: ['shoe', 'shoes', 'sneaker', 'footwear'], emoji: '👟' },
  { words: ['clothes', 'clothing', 'dress', 'shirt', 'fashion', 'apparel', 'jeans', 'saree', 'myntra', 'ajio', 'zara'], emoji: '👕' },
  { words: ['shopping', 'shop', 'mall', 'amazon', 'flipkart', 'store', 'purchase', 'buy'], emoji: '🛍️' },
  { words: ['salon', 'haircut', 'barber', 'hair', 'beauty', 'cosmetic', 'makeup', 'skincare', 'grooming', 'parlour'], emoji: '💇' },
  { words: ['laundry', 'dry clean', 'wash', 'iron'], emoji: '🧺' },
  { words: ['electronics', 'laptop', 'gadget', 'tv', 'headphone', 'charger', 'computer', 'tech'], emoji: '💻' },
  { words: ['furniture', 'appliance', 'decor', 'kitchen', 'fridge', 'ac'], emoji: '🛋️' },

  // People, Pets, Learning, Misc
  { words: ['pet', 'dog', 'cat', 'vet', 'puppy', 'kitten'], emoji: '🐾' },
  { words: ['baby', 'kids', 'kid', 'child', 'toy', 'toys', 'diaper', 'parent'], emoji: '🧸' },
  { words: ['education', 'school', 'college', 'tuition', 'course', 'udemy', 'class', 'fee', 'fees', 'exam', 'study'], emoji: '🎓' },
  { words: ['book', 'books', 'stationery', 'notebook', 'pen', 'library'], emoji: '📚' },
  { words: ['office', 'work', 'business', 'client', 'meeting', 'cowork'], emoji: '💼' },
  { words: ['repair', 'service', 'mechanic', 'plumber', 'electrician', 'fix'], emoji: '🔧' },
  { words: ['charity', 'donation', 'temple', 'church', 'mosque', 'help', 'ngo'], emoji: '🙏' },
  { words: ['photo', 'photography', 'camera'], emoji: '📷' },
  { words: ['other', 'others', 'misc', 'miscellaneous', 'general'], emoji: '📦' },
];

export const CATEGORY_ICON_OPTIONS: string[] = [
  '🎬', '🍺', '🍸', '☕', '🥤', '🍽️', '🍕', '🛒',
  '🎂', '🎉', '🎵', '🎮', '🏋️', '⚽', '🧘', '🩺',
  '🏨', '✈️', '🚗', '🏍️', '⛽', '🧳', '💳', '⚡',
  '🏠', '📱', '📶', '🛍️', '👕', '✨', '💇', '🐾',
  '🎓', '📚', '🎁', '💼', '🔧', '📈', '🙏', '📦',
];

export function resolveCategoryEmoji(name: string, customIcon?: string): string {
  if (customIcon && customIcon.trim()) {
    return customIcon.trim();
  }
  const normalized = (name || '').trim().toLowerCase();
  if (!normalized) return '🏷️';

  // Exact word or substring match against curated keywords (longest keyword matches first)
  let bestEmoji: string | null = null;
  let bestScore = 0;

  for (const rule of KEYWORD_EMOJIS) {
    for (const word of rule.words) {
      if (normalized === word) {
        return rule.emoji;
      }
      // Prefer whole-word boundary matches over partial substring matches
      const escaped = word.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
      const wordRe = new RegExp(`(^|[^a-z0-9])${escaped}([^a-z0-9]|$)`, 'i');
      if (wordRe.test(normalized)) {
        const score = word.length + 100;
        if (score > bestScore) {
          bestScore = score;
          bestEmoji = rule.emoji;
        }
      } else if (word.length >= 4 && normalized.includes(word)) {
        const score = word.length;
        if (score > bestScore) {
          bestScore = score;
          bestEmoji = rule.emoji;
        }
      }
    }
  }

  return bestEmoji || '🏷️';
}

export function resolveCategoryVisual(
  name: string,
  color: string,
  customIcon?: string
): CategoryVisual {
  const safeColor = /^#[0-9A-Fa-f]{6}$/.test(color) ? color : '#059669';
  return {
    emoji: resolveCategoryEmoji(name, customIcon),
    imageUrl: resolveCategoryImageUrl(name, customIcon),
    bgTint: `${safeColor}29`,
    borderTint: `${safeColor}55`,
    cardBg: `linear-gradient(135deg, ${safeColor}22 0%, ${safeColor}0D 100%)`,
    cardBgDark: `linear-gradient(135deg, ${safeColor}33 0%, ${safeColor}14 100%)`,
    cardBorder: `${safeColor}45`,
    cardBorderDark: `${safeColor}55`,
    accentColor: safeColor,
  };
}
