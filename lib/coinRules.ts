/**
 * GlucoQuest Coin System - Rules, Reward Amounts, and Daily Limits
 * Enforced on the server to prevent farming.
 */

export type CoinRewardReason =
  | 'order_meal'
  | 'move_snack'
  | 'craving_swap'
  | 'night_checkin';

export interface CoinRuleConfig {
  amount: number;
  maxDaily: number;
  label: string;
  description: string;
}

export const COIN_RULES: Record<CoinRewardReason, CoinRuleConfig> = {
  order_meal: {
    amount: 20,
    maxDaily: 3,
    label: 'Right-Order Meal',
    description: 'Ate food in glucose-friendly order (Fiber -> Protein/Fat -> Carbs)',
  },
  move_snack: {
    amount: 50,
    maxDaily: 2,
    label: 'Move Snack (5+ min)',
    description: 'Post-meal 5-15 minute walk or muscle activity to absorb glucose',
  },
  craving_swap: {
    amount: 10,
    maxDaily: 3,
    label: 'Craving Swap Accepted',
    description: 'Swapped high-sugar craving for a low-glycemic alternative',
  },
  night_checkin: {
    amount: 10,
    maxDaily: 1,
    label: 'Night Check-in',
    description: 'Completed evening reflection and glucose habit review',
  },
};

export interface SnackCatalogItem {
  id: string;
  name: string;
  hindiName: string;
  coinPrice: number;
  description: string;
  imageEmoji: string;
  benefits: string;
  category: 'crunchy' | 'nuts_seeds' | 'beverage';
}

export const MOCK_SNACK_CATALOG: SnackCatalogItem[] = [
  {
    id: 'snack_makhana',
    name: 'Roasted Peri-Peri Makhana',
    hindiName: 'भुने हुए मखाने',
    coinPrice: 120,
    description: 'Crispy slow-roasted fox nuts tossed in mild peri-peri herbs and rock salt.',
    imageEmoji: '🍿',
    benefits: 'Low glycemic index, rich in magnesium & calcium. Prevents post-snack spikes.',
    category: 'crunchy',
  },
  {
    id: 'snack_chana',
    name: 'Chatpata Roasted Chana',
    hindiName: 'मसाला भुना चना',
    coinPrice: 100,
    description: 'Whole roasted Bengal gram with skin, seasoned with cumin, amchur, and black pepper.',
    imageEmoji: '🧆',
    benefits: 'High dietary fiber and plant protein. Sustains energy for 3+ hours.',
    category: 'crunchy',
  },
  {
    id: 'snack_seeds',
    name: '5-Seed Roasted Crunch',
    hindiName: 'पंच-बीज मिश्रण',
    coinPrice: 150,
    description: 'Lightly roasted mix of pumpkin, chia, flax, watermelon, and sunflower seeds.',
    imageEmoji: '🌻',
    benefits: 'Packed with Omega-3 fats and lignans that support cellular insulin sensitivity.',
    category: 'nuts_seeds',
  },
  {
    id: 'snack_methi_crisps',
    name: 'Sprouted Moong & Methi Crisps',
    hindiName: 'अंकुरित मूंग मेथी क्रिस्प्स',
    coinPrice: 130,
    description: 'Baked crisps made from sprouted green moong dal and whole methi (fenugreek) leaves.',
    imageEmoji: '🍘',
    benefits: 'Methi galactomannan fiber delays digestion and carb absorption.',
    category: 'crunchy',
  },
  {
    id: 'snack_nuts',
    name: 'Raw California Almonds & Walnuts Pouch',
    hindiName: 'बादाम और अखरोट',
    coinPrice: 200,
    description: 'Hand-picked unsalted whole almonds and premium walnut halves in single-serve pouch.',
    imageEmoji: '🥜',
    benefits: 'Heart-healthy monounsaturated fats that blunt postprandial glucose curves.',
    category: 'nuts_seeds',
  },
  {
    id: 'snack_jamun_shot',
    name: 'Jamun & Herb Sparkler (Zero Added Sugar)',
    hindiName: 'जामुन हर्बल ड्रिंक',
    coinPrice: 160,
    description: 'Cold-pressed wild Indian blackberry (jamun) pulp with a hint of ginger and black salt.',
    imageEmoji: '🫐',
    benefits: 'Natural jamboline in jamun seeds helps convert starch into steady energy.',
    category: 'beverage',
  },
];

export interface CoinLedgerEntry {
  id?: string;
  type: 'earn' | 'redeem';
  amount: number;
  reason: string;
  voucherCode?: string;
  createdAt: string; // ISO string
}

export interface UserCoinsState {
  balance: number;
  history: CoinLedgerEntry[];
}
