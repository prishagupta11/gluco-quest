import { db } from './firebase';
import { collection, addDoc, serverTimestamp } from 'firebase/firestore';

export type CravingCategory =
  | 'fizzy'
  | 'crunchy'
  | 'sweet'
  | 'salty'
  | 'creamy'
  | 'warm_comfort';

export interface SwapTableEntry {
  category: CravingCategory;
  categoryLabel: string;
  categoryEmoji: string;
  cravedItems: string[];
  smartSwapName: string;
  hindiName: string;
  swapDescription: string;
  prepTime: string;
  approxNutrients: string;
  glycemicImpact: string;
  ingredients: string[];
}

export const INDIAN_SWAP_TABLE: Record<CravingCategory, SwapTableEntry> = {
  fizzy: {
    category: 'fizzy',
    categoryLabel: 'Fizzy & Soda',
    categoryEmoji: '🥤',
    cravedItems: ['Cola', 'Sprite / Mirinda', 'Sweet Bottled Iced Tea', 'Packaged Fruit Juice'],
    smartSwapName: 'Masala Nimbu Club Soda',
    hindiName: 'मसाला नींबू सोडा',
    swapDescription:
      'Chilled sparkling soda water infused with fresh key lime juice, hand-roasted jeera powder, black salt (kala namak), and fresh mint.',
    prepTime: '2 mins',
    approxNutrients: '~10 kcal (0g sugar) vs ~150 kcal (38g sugar) in commercial cola',
    glycemicImpact: 'Zero glycemic load. Carbonation satisfies craving with zero glucose spike.',
    ingredients: ['Chilled club soda', '1 fresh lime', '1/4 tsp roasted jeera', 'pinch of kala namak', '4 mint leaves'],
  },
  crunchy: {
    category: 'crunchy',
    categoryLabel: 'Crunchy Snacks',
    categoryEmoji: '🍟',
    cravedItems: ['Potato Chips', 'Kurkure', 'Aloo Bhujia', 'Fried Murukku'],
    smartSwapName: 'Chatpata Roasted Makhana & Chana',
    hindiName: 'भुना मखाना और चना',
    swapDescription:
      'Slow-roasted fox nuts (makhana) and Bengal gram tossed in 1/2 tsp cold-pressed mustard oil, turmeric, chaat masala, and hing.',
    prepTime: '3 mins',
    approxNutrients: '~120 kcal (5g fiber, 6g protein) vs ~320 kcal (palm oil) in chips',
    glycemicImpact: 'Low GI with resistant starch that feeds beneficial gut microbiota.',
    ingredients: ['1 cup lotus seeds (makhana)', '2 tbsp roasted chana with skin', '1/2 tsp oil', 'chaat masala', 'rock salt'],
  },
  sweet: {
    category: 'sweet',
    categoryLabel: 'Sweet & Mithai',
    categoryEmoji: '🍬',
    cravedItems: ['Gulab Jamun / Jalebi', 'Milk Chocolate', 'Pastry / Cake', 'Kaju Katli'],
    smartSwapName: 'Cinnamon Apple Slices with Nut Butter',
    hindiName: 'सेब, दालचीनी और पीनट बटर',
    swapDescription:
      'Crisp Himachal apple slices dusted with Ceylon cinnamon and paired with 1 tbsp stone-ground roasted unsweetened peanut butter.',
    prepTime: '2 mins',
    approxNutrients: '~140 kcal (4g fiber, 4g protein, healthy fats) vs ~350 kcal pure sugar',
    glycemicImpact: 'Cinnamon contains cinnamaldehyde which aids insulin signaling; fats delay carb absorption.',
    ingredients: ['1/2 crisp apple', '1 tbsp unsweetened peanut butter', '1/4 tsp organic cinnamon powder'],
  },
  salty: {
    category: 'salty',
    categoryLabel: 'Salty & Namkeen',
    categoryEmoji: '🧂',
    cravedItems: ['Farsan / Mixture', 'Salted Cashews', 'Deep-Fried Papdi', 'Salted Popcorn'],
    smartSwapName: 'Sprouted Moong & Cucumber Chaat',
    hindiName: 'अंकुरित मूंग कचुम्बर चाट',
    swapDescription:
      'Steamed green moong sprouts tossed with diced seedless cucumbers, Roma tomatoes, fresh coriander, ginger juliennes, and lemon juice.',
    prepTime: '3 mins',
    approxNutrients: '~95 kcal (6g plant protein, 4g fiber) vs ~300 kcal fried namkeen',
    glycemicImpact: 'High in potassium and live enzymes; keeps post-snack glucose flat.',
    ingredients: ['1/2 cup sprouted moong dal', '1/2 cucumber diced', '1/2 tomato', 'lemon juice', 'green chillies', 'coriander'],
  },
  creamy: {
    category: 'creamy',
    categoryLabel: 'Creamy & Dairy',
    categoryEmoji: '🍦',
    cravedItems: ['Vanilla Ice Cream', 'Malai Kulfi', 'Thick Milkshakes', 'Rabri'],
    smartSwapName: 'Chilled Cardamom Hung Curd with Pistas',
    hindiName: 'इलायची श्रीखंड स्टाइल कर्ड',
    swapDescription:
      'Creamy homemade hung dahi (or plain Greek yogurt) whipped with green cardamom (elaichi) powder, a drop of pure vanilla, and slivered pistachios.',
    prepTime: '2 mins',
    approxNutrients: '~115 kcal (10g slow-digesting casein protein) vs ~280 kcal commercial ice cream',
    glycemicImpact: 'Casein protein triggers satiety hormones GLP-1 & PYY without blood sugar surges.',
    ingredients: ['1/2 cup thick fresh dahi / hung curd', '2 pods crushed elaichi', '6 slivered pistachios', 'pinch of stevia if needed'],
  },
  warm_comfort: {
    category: 'warm_comfort',
    categoryLabel: 'Fried Comfort Food',
    categoryEmoji: '🥟',
    cravedItems: ['Aloo Samosa', 'Bread Pakoda', 'Medu Vada', 'Chai with Maida Biscuits'],
    smartSwapName: 'Air-Pan Tawa Paneer Tikka',
    hindiName: 'तवा पनीर टिक्का',
    swapDescription:
      'Cubes of fresh malai paneer and bell peppers marinated in hung dahi, ajwain, kasuri methi, and roasted besan, seared on an iron tawa.',
    prepTime: '5 mins',
    approxNutrients: '~170 kcal (14g protein, high calcium) vs ~400 kcal deep-fried maida samosa',
    glycemicImpact: 'Zero refined starch. Protein and calcium improve post-snack glucose clearance.',
    ingredients: ['60g fresh paneer', '1/2 bell pepper', '1 tbsp dahi', '1/4 tsp ajwain', 'kasuri methi', 'chaat masala'],
  },
};

export interface CravingLogPayload {
  cravingCategory: CravingCategory;
  cravingName: string;
  chosenSwap: string;
  variationName?: string;
  timestamp?: unknown;
  recordedAt?: string;
}

/**
 * Logs a resolved craving swap to Firestore under users/{uid}/cravings.
 * Allows the future agent layer to detect habit patterns (e.g. evening sweet cravings).
 */
export async function logCravingToFirestore(
  uid: string,
  data: CravingLogPayload
): Promise<{ id: string; success: boolean }> {
  const effectiveUid = uid || 'guest_user';

  const payload = {
    cravingCategory: data.cravingCategory,
    cravingName: data.cravingName,
    chosenSwap: data.chosenSwap,
    variationName: data.variationName || '',
    timestamp: serverTimestamp(),
    recordedAt: new Date().toISOString(),
  };

  try {
    const colRef = collection(db, 'users', effectiveUid, 'cravings');
    const docRef = await addDoc(colRef, payload);
    return { id: docRef.id, success: true };
  } catch (err) {
    console.warn('Firestore logCravingToFirestore fallback:', err);
    const mockId = `crav_${Date.now()}`;
    if (typeof window !== 'undefined') {
      const key = `glucoquest_cravings_${effectiveUid}`;
      const existing = JSON.parse(localStorage.getItem(key) || '[]');
      existing.unshift({ id: mockId, ...payload });
      localStorage.setItem(key, JSON.stringify(existing.slice(0, 50)));
    }
    return { id: mockId, success: true };
  }
}
