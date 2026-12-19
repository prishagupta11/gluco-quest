import { NextRequest, NextResponse } from 'next/server';
import { getGeminiModel, isGeminiConfigured } from '@/lib/gemini';
import { screenOutput } from '@/lib/safety';
import { parseJsonBody, apiErrorResponse } from '@/lib/apiUtils';
import { PlateAnalysisResult, parsePlateAnalysis } from '@/lib/plateSchema';
import { Schema, SchemaType } from '@google/generative-ai';

export type { PlateAnalysisResult };

// Maximum base64 payload size (7 MB base64 ~= 5 MB image)
const MAX_BASE64_LENGTH = 7 * 1024 * 1024;
// Gemini API call timeout (15 seconds)
const GEMINI_TIMEOUT_MS = 15000;

// Official Gemini SDK Structured Output Schema Definition
const plateGeminiSchema: Schema = {
  type: SchemaType.OBJECT,
  properties: {
    hasFood: {
      type: SchemaType.BOOLEAN,
      description: 'Whether the photo contains edible food items',
    },
    items: {
      type: SchemaType.ARRAY,
      description: 'List of individual food items detected on the plate',
      items: {
        type: SchemaType.OBJECT,
        properties: {
          name: {
            type: SchemaType.STRING,
            description: 'Name of the Indian food item (e.g. Yellow Dal Tadka, Tawa Roti, Bhindi Sabzi)',
          },
          category: {
            type: SchemaType.STRING,
            format: 'enum',
            enum: ['fiber', 'protein_fat', 'carb'],
            description: 'Nutritional category of the item (fiber, protein_fat, or carb)',
          },
          estCalories: {
            type: SchemaType.INTEGER,
            description: 'Estimated portion calories in kcal',
          },
          confidence: {
            type: SchemaType.NUMBER,
            description: 'Detection confidence between 0.0 and 1.0',
          },
        },
        required: ['name', 'category', 'estCalories', 'confidence'],
      },
    },
    eatingOrder: {
      type: SchemaType.ARRAY,
      description: 'Item names in strict sequence: fiber first, then protein_fat, then carb',
      items: { type: SchemaType.STRING },
    },
    totalCalories: {
      type: SchemaType.INTEGER,
      description: 'Total estimated calories for the plate',
    },
    suitabilityNote: {
      type: SchemaType.STRING,
      description: 'Culturally aware, empathetic glucose sequencing note with hedged language',
    },
  },
  required: ['hasFood', 'items', 'eatingOrder', 'totalCalories', 'suitabilityNote'],
};

const SYSTEM_PROMPT = `
You are the GlucoQuest Plate Analyzer, specialized in Indian cuisine (dal, roti, chapati, paratha, sabzi, bhindi, paneer, rice, biryani, chaat, South Indian idli/dosa/sambar, thali, hostel/mess food, and dhabas).

Your job is to analyze photos of Indian meals and return a STRICT JSON object with this exact shape:
{
  "hasFood": boolean,
  "items": [
    {
      "name": "string (e.g. Cucumber Salad, Yellow Dal Tadka, Roti)",
      "category": "fiber" | "protein_fat" | "carb",
      "estCalories": number (approximate kcal for portion),
      "confidence": number (between 0.0 and 1.0)
    }
  ],
  "eatingOrder": ["item names in exact order: fiber first, then protein_fat, then carbs"],
  "totalCalories": number,
  "suitabilityNote": "string (empathetic, culturally aware note for someone with diabetes or insulin resistance)"
}

Rules:
1. If the photo does not clearly show food or a meal plate, set "hasFood": false, "items": [], "eatingOrder": [], "totalCalories": 0, "suitabilityNote": "No clear food detected. Please take a well-lit top-down photo of your meal."
2. Category classification:
   - "fiber": Salads, sliced cucumbers, tomatoes, leafy sabzis (palak, methi), bhindi, cabbage, fibrous vegetable dishes without heavy potatoes.
   - "protein_fat": Dals (moong, toor, masoor, chana), paneer, eggs, chicken, fish, curd, plain dahi, raita, rajma, chole, sprouts, tofu.
   - "carb": Roti, chapati, paratha, puri, naan, rice, pulao, biryani, aloo/potatoes, sweets, chaat papdi, samosas.
3. Eating order MUST be sequenced for optimal post-meal glucose response:
   Step 1: Fiber -> Step 2: Protein & Healthy Fat -> Step 3: Carbohydrates & Starches.
4. Total calories must be the sum of all item calories.
5. In "suitabilityNote": Use simple English. Use hedged language ("likely", "may help smooth glucose response"). NEVER give insulin or medication dosing advice, and NEVER use words like "cures" or "proven".
6. Return ONLY raw JSON matching the schema.
`.trim();

async function callGeminiVision(base64Image: string, mimeType: string): Promise<string> {
  const model = getGeminiModel('gemini-1.5-flash', {
    systemInstruction: SYSTEM_PROMPT,
    generationConfig: {
      responseMimeType: 'application/json',
      responseSchema: plateGeminiSchema,
    },
  });

  const generatePromise = model.generateContent([
    {
      inlineData: {
        data: base64Image,
        mimeType: mimeType || 'image/jpeg',
      },
    },
    {
      text: 'Analyze this Indian meal plate and return the strict JSON schema. Categorize into fiber, protein_fat, and carb, and sequence the glucose-friendly eating order.',
    },
  ]);

  const timeoutPromise = new Promise<never>((_, reject) =>
    setTimeout(
      () => reject(new Error(`Gemini vision API timed out after ${GEMINI_TIMEOUT_MS / 1000}s`)),
      GEMINI_TIMEOUT_MS
    )
  );

  const result = await Promise.race([generatePromise, timeoutPromise]);
  return result.response.text();
}

/**
 * Intelligent mock for development/testing when GEMINI_API_KEY is not set or in offline mode.
 */
function getMockIndianPlateAnalysis(): PlateAnalysisResult {
  return {
    hasFood: true,
    items: [
      {
        name: 'Cucumber & Tomato Salad',
        category: 'fiber',
        estCalories: 45,
        confidence: 0.95,
      },
      {
        name: 'Palak Bhindi Sabzi',
        category: 'fiber',
        estCalories: 90,
        confidence: 0.91,
      },
      {
        name: 'Yellow Moong Dal Tadka',
        category: 'protein_fat',
        estCalories: 160,
        confidence: 0.88,
      },
      {
        name: 'Tawa Roti (2 pcs)',
        category: 'carb',
        estCalories: 180,
        confidence: 0.94,
      },
    ],
    eatingOrder: [
      'Cucumber & Tomato Salad',
      'Palak Bhindi Sabzi',
      'Yellow Moong Dal Tadka',
      'Tawa Roti (2 pcs)',
    ],
    totalCalories: 475,
    suitabilityNote:
      'Starting with the salad and greens provides soluble fiber that may help slow glucose absorption, before finishing with the rotis.',
  };
}

export async function POST(req: NextRequest) {
  try {
    const parsedBody = await parseJsonBody<{ image?: string; mimeType?: string }>(req);
    if (!parsedBody.ok) {
      return parsedBody.response;
    }
    const { image, mimeType = 'image/jpeg' } = parsedBody.data;

    if (!image || typeof image !== 'string') {
      return NextResponse.json(
        { error: 'A valid base64 image string is required.' },
        { status: 400 }
      );
    }

    // 1. Guard against oversized payloads (> 7 MB base64 string)
    if (image.length > MAX_BASE64_LENGTH) {
      return NextResponse.json(
        { error: 'Image payload exceeds the maximum allowed size (5 MB raw / 7 MB base64).' },
        { status: 413 }
      );
    }

    // 2. Sanitize data URI prefix if passed (e.g. "data:image/jpeg;base64,")
    let rawBase64 = image.trim();
    if (rawBase64.startsWith('data:')) {
      const commaIndex = rawBase64.indexOf(',');
      if (commaIndex !== -1) {
        rawBase64 = rawBase64.substring(commaIndex + 1).trim();
      }
    }

    // 3. Guard against empty or corrupt non-base64 characters
    if (!rawBase64 || !/^[A-Za-z0-9+/= \r\n]+$/.test(rawBase64.slice(0, 500))) {
      return NextResponse.json(
        { error: 'Corrupt or invalid base64 image format.' },
        { status: 400 }
      );
    }

    // Never store the image! The image is held only in memory during this request.

    let parsedData: PlateAnalysisResult | null = null;

    if (!isGeminiConfigured()) {
      // Mock analysis for offline/scaffold testing
      parsedData = getMockIndianPlateAnalysis();
    } else {
      // First attempt with Gemini Multimodal + Structured JSON Schema
      let rawText = '';
      try {
        rawText = await callGeminiVision(rawBase64, mimeType);
        const parsed = parsePlateAnalysis(rawText);
        if (parsed.success && parsed.data) {
          parsedData = parsed.data;
        } else {
          console.warn('Initial parse failed:', parsed.error);
        }
      } catch (err) {
        console.warn('First Gemini attempt failed or timed out:', err);
      }

      // Retry once on invalid output or transient failure
      if (!parsedData) {
        try {
          console.info('Retrying Gemini plate analysis once...');
          rawText = await callGeminiVision(rawBase64, mimeType);
          const parsed = parsePlateAnalysis(rawText);
          if (parsed.success && parsed.data) {
            parsedData = parsed.data;
          } else {
            console.error('Validation failed on retry:', parsed.error);
          }
        } catch (retryErr) {
          console.error('Gemini retry attempt failed:', retryErr);
        }
      }
    }

    // If still failed, return 422 Unprocessable Entity
    if (!parsedData) {
      return NextResponse.json(
        {
          error: 'Failed to analyze plate photo into strict format after retry. Please try another clear angle.',
        },
        { status: 422 }
      );
    }

    // Safety Screen: Run suitabilityNote through screenOutput() from safety.ts
    const screenResult = screenOutput(parsedData.suitabilityNote);
    if (!screenResult.safe && screenResult.replacement) {
      parsedData.suitabilityNote = screenResult.replacement;
    }

    return NextResponse.json(parsedData, { status: 200 });
  } catch (error: unknown) {
    return apiErrorResponse('/api/plate', error, 'Server error processing meal plate.');
  }
}
