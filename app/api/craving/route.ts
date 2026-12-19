import { NextRequest, NextResponse } from 'next/server';
import { getGeminiModel, isGeminiConfigured } from '@/lib/gemini';
import { screenOutput } from '@/lib/safety';
import { parseJsonBody, apiErrorResponse } from '@/lib/apiUtils';
import { INDIAN_SWAP_TABLE, CravingCategory } from '@/lib/cravings';
import { Schema, SchemaType } from '@google/generative-ai';
import { z } from 'zod';

const CravingVariationSchema = z.object({
  variationName: z.string().min(1),
  prepTime: z.string().min(1),
  quickRecipe: z.string().min(1),
  ingredients: z.array(z.string()),
  whyItWorks: z.string().min(1),
});

export type CravingVariationResult = z.infer<typeof CravingVariationSchema>;

const cravingGeminiSchema: Schema = {
  type: SchemaType.OBJECT,
  properties: {
    variationName: {
      type: SchemaType.STRING,
      description: 'Creative Indian healthy variation name (e.g. Tawa Jeera Spiced Makhana)',
    },
    prepTime: {
      type: SchemaType.STRING,
      description: 'Preparation time (e.g. 2 mins, 4 mins)',
    },
    quickRecipe: {
      type: SchemaType.STRING,
      description: 'Concise step-by-step preparation instructions for Indian kitchen',
    },
    ingredients: {
      type: SchemaType.ARRAY,
      description: 'Simple pantry ingredients available in Indian homes',
      items: { type: SchemaType.STRING },
    },
    whyItWorks: {
      type: SchemaType.STRING,
      description: 'Why this swap satisfies the craving and supports steady blood glucose with hedged language',
    },
  },
  required: ['variationName', 'prepTime', 'quickRecipe', 'ingredients', 'whyItWorks'],
};

const SYSTEM_PROMPT = `
You are the GlucoQuest Indian Craving Specialist, helping Indian adults with type 2 diabetes or insulin resistance overcome sudden food cravings.

Rules:
1. Always generate practical recipes using everyday Indian pantry ingredients (jeera, chaat masala, dahi, makhana, chana, paneer, lemon, rock salt, elaichi, ceylon cinnamon).
2. Never give medication, dosage, or insulin advice (Rule 1).
3. Use hedged, clinically responsible language ("likely supports steady glucose", "may help blunt post-snack spike") (Rule 4). NEVER use "cures" or "proven".
4. Keep the recipe ultra-fast: 2 to 5 minutes maximum.
5. Return strictly JSON matching the required schema.
`.trim();

function getMockVariation(category: CravingCategory): CravingVariationResult {
  const tableEntry = INDIAN_SWAP_TABLE[category] || INDIAN_SWAP_TABLE.crunchy;

  const mockVariations: Record<CravingCategory, CravingVariationResult> = {
    fizzy: {
      variationName: 'Kokum Jeera Cooler',
      prepTime: '2 mins',
      quickRecipe: 'Stir 1 tbsp unsweetened kokum extract into chilled sparkling water with a pinch of roasted jeera and mint leaves.',
      ingredients: ['Unsweetened kokum extract', 'Chilled sparkling soda water', 'Roasted cumin powder', 'Fresh mint leaves'],
      whyItWorks: 'Hydroxycitric acid in kokum and effervescence satisfy the throat tickle while roasted jeera aids gut enzymes without added sucrose.',
    },
    crunchy: {
      variationName: 'Turmeric-Curry Leaf Roasted Peanuts & Chana',
      prepTime: '3 mins',
      quickRecipe: 'Dry roast 1 tbsp raw peanuts and 2 tbsp chana with 4 fresh curry leaves, a pinch of haldi and rock salt in a warm tawa for 2 minutes.',
      ingredients: ['Bengal gram with skin', 'Raw peanuts', 'Fresh curry leaves', 'Haldi (turmeric)', 'Kala namak'],
      whyItWorks: 'Curry leaves contain carbazole alkaloids that may help slow alpha-glucosidase activity, while jaw chewing satisfies masticatory cravings.',
    },
    sweet: {
      variationName: 'Warm Elaichi Spiced Almond Milk',
      prepTime: '3 mins',
      quickRecipe: 'Warm 1/2 cup unsweetened almond or toned milk with 2 crushed green cardamom pods, a pinch of nutmeg and 4 soaked crushed almonds.',
      ingredients: ['Unsweetened milk / almond milk', 'Green elaichi pods', 'Grated nutmeg', 'Soaked almonds'],
      whyItWorks: 'Natural aromatic terpenes in cardamom satisfy sweet olfactory receptors while fats and protein delay gastric emptying.',
    },
    salty: {
      variationName: 'Crispy Air-Tossed Moong Sprouts with Hing & Amchur',
      prepTime: '4 mins',
      quickRecipe: 'Toss dry-patted sprouted moong in a hot pan with a drop of cold-pressed oil, hing, roasted amchur, and crushed green chillies until crisp.',
      ingredients: ['Fresh sprouted moong', 'Dry mango powder (amchur)', 'Asafoetida (hing)', 'Green chillies', 'Lemon juice'],
      whyItWorks: 'High potassium-to-sodium ratio supports healthy fluid balance while high soluble fiber delays carbohydrate absorption.',
    },
    creamy: {
      variationName: 'Velvety Cardamom Chia-Dahi Pudding',
      prepTime: '2 mins',
      quickRecipe: 'Whisk 1 tbsp soaked chia seeds into 4 tbsp thick fresh curd with powdered cardamom and 3 crushed walnuts.',
      ingredients: ['Thick whole curd / Greek dahi', 'Pre-soaked chia seeds', 'Cardamom powder', 'Walnut pieces'],
      whyItWorks: 'Soluble mucilage fiber in chia seeds forms a viscous gel in the stomach that may help moderate glucose uptake.',
    },
    warm_comfort: {
      variationName: 'Quick Besan-Methi Cheela Strip Fries',
      prepTime: '4 mins',
      quickRecipe: 'Whisk 2 tbsp besan (gram flour) with water, chopped methi leaves and ajwain. Cook a thin cheela on an iron tawa, slice into French-fry style strips.',
      ingredients: ['Gram flour (besan)', 'Fresh fenugreek (methi)', 'Ajwain (carom seeds)', 'Turmeric', 'Green chilli'],
      whyItWorks: 'Besan and methi deliver high resistant starch and amino acids that support steady cellular insulin signaling compared to refined flour snacks.',
    },
  };

  return mockVariations[category] || {
    variationName: `Healthy ${tableEntry.smartSwapName} Twist`,
    prepTime: tableEntry.prepTime,
    quickRecipe: tableEntry.swapDescription,
    ingredients: tableEntry.ingredients,
    whyItWorks: tableEntry.glycemicImpact,
  };
}

export async function POST(req: NextRequest) {
  try {
    const parsedBody = await parseJsonBody<{ category?: string; item?: string }>(req);
    if (!parsedBody.ok) {
      return parsedBody.response;
    }
    const { category = 'crunchy', item = '' } = parsedBody.data;

    const validCategory = (category in INDIAN_SWAP_TABLE ? category : 'crunchy') as CravingCategory;

    let variation: CravingVariationResult | null = null;

    if (!isGeminiConfigured()) {
      variation = getMockVariation(validCategory);
    } else {
      try {
        const model = getGeminiModel('gemini-1.5-flash', {
          systemInstruction: SYSTEM_PROMPT,
          generationConfig: {
            responseMimeType: 'application/json',
            responseSchema: cravingGeminiSchema,
          },
        });

        const promptText = `
User is experiencing a craving in the category "${validCategory}" (specifically craving "${item || validCategory}").
Generate 1 quick (under 5 minute) Indian kitchen variation/recipe that provides immediate craving relief without causing a blood sugar spike.
Return strict JSON matching the schema.
        `.trim();

        const result = await model.generateContent(promptText);
        const rawJson = result.response.text();
        const parsed = JSON.parse(rawJson);
        const validated = CravingVariationSchema.safeParse(parsed);

        if (validated.success) {
          variation = validated.data;
        } else {
          console.warn('Craving variation schema validation failed:', validated.error);
          variation = getMockVariation(validCategory);
        }
      } catch (geminiErr) {
        console.warn('Gemini craving call failed, using clinical fallback:', geminiErr);
        variation = getMockVariation(validCategory);
      }
    }

    // Safety screening on generated text (Rule 1 & Rule 4)
    const whyItWorksScreen = screenOutput(variation.whyItWorks);
    if (!whyItWorksScreen.safe && whyItWorksScreen.replacement) {
      variation.whyItWorks = whyItWorksScreen.replacement;
    }

    const recipeScreen = screenOutput(variation.quickRecipe);
    if (!recipeScreen.safe && recipeScreen.replacement) {
      variation.quickRecipe = recipeScreen.replacement;
    }

    return NextResponse.json({
      category: validCategory,
      tableSwap: INDIAN_SWAP_TABLE[validCategory],
      aiVariation: variation,
    });
  } catch (error: unknown) {
    return apiErrorResponse('/api/craving', error, 'Failed to process craving swap');
  }
}
