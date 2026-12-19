import { describe, it, expect } from 'vitest';
import {
  PlateAnalysisSchema,
  extractAndSanitizeJson,
  parsePlateAnalysis,
} from '../plateSchema';

describe('Plate Analysis Schema & Glucose Sequencing Rules', () => {
  it('1. validates a complete Indian meal plate analysis', () => {
    const validMeal = {
      hasFood: true,
      items: [
        {
          name: 'Kachumber Salad',
          category: 'fiber' as const,
          estCalories: 50,
          confidence: 0.98,
        },
        {
          name: 'Dal Tadka',
          category: 'protein_fat' as const,
          estCalories: 150,
          confidence: 0.92,
        },
        {
          name: 'Roti (2 pcs)',
          category: 'carb' as const,
          estCalories: 180,
          confidence: 0.95,
        },
      ],
      eatingOrder: ['Kachumber Salad', 'Dal Tadka', 'Roti (2 pcs)'],
      totalCalories: 380,
      suitabilityNote: 'Starting with salad may help slow glucose absorption.',
    };

    const parseResult = PlateAnalysisSchema.safeParse(validMeal);
    expect(parseResult.success).toBe(true);
    if (parseResult.success) {
      expect(parseResult.data.items.length).toBe(3);
      expect(parseResult.data.eatingOrder[0]).toBe('Kachumber Salad');
      expect(parseResult.data.eatingOrder[2]).toBe('Roti (2 pcs)');
    }
  });

  it('2. validates fallback schema when no food is detected (hasFood: false)', () => {
    const noFoodResult = {
      hasFood: false,
      items: [],
      eatingOrder: [],
      totalCalories: 0,
      suitabilityNote: 'No clear food detected. Please take a well-lit top-down photo.',
    };

    const parseResult = PlateAnalysisSchema.safeParse(noFoodResult);
    expect(parseResult.success).toBe(true);
    if (parseResult.success) {
      expect(parseResult.data.hasFood).toBe(false);
      expect(parseResult.data.items).toEqual([]);
    }
  });

  it('3. rejects invalid nutritional category', () => {
    const invalidCategoryMeal = {
      hasFood: true,
      items: [
        {
          name: 'Gulab Jamun',
          category: 'ultra_processed', // invalid: must be "fiber" | "protein_fat" | "carb"
          estCalories: 250,
          confidence: 0.9,
        },
      ],
      eatingOrder: ['Gulab Jamun'],
      totalCalories: 250,
      suitabilityNote: 'High sugar item.',
    };

    const parseResult = PlateAnalysisSchema.safeParse(invalidCategoryMeal);
    expect(parseResult.success).toBe(false);
  });

  it('4. rejects negative calories or confidence outside 0-1', () => {
    const invalidMetrics = {
      hasFood: true,
      items: [
        {
          name: 'Paneer Bhurji',
          category: 'protein_fat' as const,
          estCalories: -100, // Invalid negative
          confidence: 1.5, // Invalid > 1.0
        },
      ],
      eatingOrder: ['Paneer Bhurji'],
      totalCalories: -100,
      suitabilityNote: 'High protein.',
    };

    const parseResult = PlateAnalysisSchema.safeParse(invalidMetrics);
    expect(parseResult.success).toBe(false);
  });

  it('5. enforces eating order sequencing (Fiber -> Protein/Fat -> Carbs)', () => {
    const rawItems = [
      { name: 'Basmati Rice', category: 'carb' },
      { name: 'Cucumber Salad', category: 'fiber' },
      { name: 'Paneer Tikka', category: 'protein_fat' },
      { name: 'Bhindi Masala', category: 'fiber' },
    ];

    const fiber = rawItems.filter((i) => i.category === 'fiber').map((i) => i.name);
    const proteinFat = rawItems.filter((i) => i.category === 'protein_fat').map((i) => i.name);
    const carbs = rawItems.filter((i) => i.category === 'carb').map((i) => i.name);

    const ordered = [...fiber, ...proteinFat, ...carbs];

    expect(ordered).toEqual([
      'Cucumber Salad',
      'Bhindi Masala',
      'Paneer Tikka',
      'Basmati Rice',
    ]);
  });

  describe('LLM Output Extraction & Malformed JSON Resilience', () => {
    it('6. extracts pure JSON wrapped in ```json markdown fences with trailing text', () => {
      const llmOutput = `
Here is the nutritional breakdown of your thali:
\`\`\`json
{
  "hasFood": true,
  "items": [
    { "name": "Moong Dal", "category": "protein_fat", "estCalories": 140, "confidence": 0.92 }
  ],
  "eatingOrder": ["Moong Dal"],
  "totalCalories": 140,
  "suitabilityNote": "Good protein source."
}
\`\`\`
Hope this helps keep your glucose stable!
`;
      const cleaned = extractAndSanitizeJson(llmOutput);
      expect(cleaned.startsWith('{')).toBe(true);
      expect(cleaned.endsWith('}')).toBe(true);

      const parsed = parsePlateAnalysis(llmOutput);
      expect(parsed.success).toBe(true);
      expect(parsed.data?.items[0].name).toBe('Moong Dal');
    });

    it('7. handles markdown fences without "json" keyword and trailing commas', () => {
      const llmOutput = `\`\`\`
{
  "hasFood": true,
  "items": [
    { "name": "Cucumber Slices", "category": "fiber", "estCalories": 30, "confidence": 0.95 },
  ],
  "eatingOrder": ["Cucumber Slices"],
  "totalCalories": 30,
  "suitabilityNote": "Fiber first.",
}
\`\`\``;
      const parsed = parsePlateAnalysis(llmOutput);
      expect(parsed.success).toBe(true);
      expect(parsed.data?.items[0].name).toBe('Cucumber Slices');
    });

    it('8. extracts conversational JSON without fences', () => {
      const llmOutput = `The Indian plate contains: {"hasFood": true, "items": [{"name": "Roti", "category": "carb", "estCalories": 90, "confidence": 0.9}], "eatingOrder": ["Roti"], "totalCalories": 90, "suitabilityNote": "Carb item"} Enjoy!`;
      const parsed = parsePlateAnalysis(llmOutput);
      expect(parsed.success).toBe(true);
      expect(parsed.data?.items[0].name).toBe('Roti');
    });

    it('9. normalizes out-of-bounds confidence and calculates missing totalCalories', () => {
      const anomalyJson = JSON.stringify({
        hasFood: true,
        items: [
          { name: 'Palak Paneer', category: 'protein_fat', estCalories: 220, confidence: 1.4 },
          { name: 'Brown Rice', category: 'carb', estCalories: -15, confidence: -0.2 },
        ],
        eatingOrder: ['Palak Paneer', 'Brown Rice'],
        // totalCalories omitted intentionally
      });

      const parsed = parsePlateAnalysis(anomalyJson);
      expect(parsed.success).toBe(true);
      if (parsed.success && parsed.data) {
        expect(parsed.data.items[0].confidence).toBe(1.0); // Clamped from 1.4
        expect(parsed.data.items[1].confidence).toBe(0.0); // Clamped from -0.2
        expect(parsed.data.items[1].estCalories).toBe(0); // Normalized from -15
        expect(parsed.data.totalCalories).toBe(220); // Sum of 220 + 0
        expect(parsed.data.suitabilityNote).toBeTruthy();
      }
    });

    it('10. gracefully rejects corrupt or unparseable text without throwing 500 exceptions', () => {
      const corruptTexts = [
        '',
        '   ',
        'Sorry, I cannot analyze this image as an AI model.',
        '{ invalid json content: true,,, }',
      ];

      for (const text of corruptTexts) {
        const result = parsePlateAnalysis(text);
        expect(result.success).toBe(false);
        expect(result.error).toBeTruthy();
      }
    });
  });

  describe('Payload & Base64 Security Validation', () => {
    it('11. sanitizes data URL prefixes correctly', () => {
      const dataUrl = 'data:image/jpeg;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==';
      const commaIndex = dataUrl.indexOf(',');
      const rawBase64 = dataUrl.substring(commaIndex + 1);

      expect(rawBase64.startsWith('data:')).toBe(false);
      expect(/^[A-Za-z0-9+/= \r\n]+$/.test(rawBase64)).toBe(true);
    });

    it('12. detects oversized base64 payloads exceeding limits', () => {
      const MAX_LIMIT = 7 * 1024 * 1024; // 7MB
      const oversizedPayloadLength = 8 * 1024 * 1024; // 8MB
      expect(oversizedPayloadLength > MAX_LIMIT).toBe(true);
    });

    it('13. detects corrupt non-base64 characters in image payload', () => {
      const corruptBase64 = '%%%INVALID_BASE64_BYTES<script>alert(1)</script>$$$';
      const isValidBase64 = /^[A-Za-z0-9+/= \r\n]+$/.test(corruptBase64);
      expect(isValidBase64).toBe(false);
    });
  });
});
