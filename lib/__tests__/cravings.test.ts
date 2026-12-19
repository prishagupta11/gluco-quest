import { describe, it, expect } from 'vitest';
import { INDIAN_SWAP_TABLE, CravingCategory } from '../cravings';
import { needsLowSugarCheck, checkRedFlags } from '../safety';

describe('Craving Decoder - Indian Swap Table & Safety First Workflow', () => {
  const categories: CravingCategory[] = [
    'fizzy',
    'crunchy',
    'sweet',
    'salty',
    'creamy',
    'warm_comfort',
  ];

  it('1. provides curated swaps for all 6 core craving categories', () => {
    for (const cat of categories) {
      const entry = INDIAN_SWAP_TABLE[cat];
      expect(entry).toBeDefined();
      expect(entry.category).toBe(cat);
      expect(entry.smartSwapName.length).toBeGreaterThan(0);
      expect(entry.hindiName.length).toBeGreaterThan(0);
      expect(entry.prepTime.length).toBeGreaterThan(0);
      expect(entry.ingredients.length).toBeGreaterThan(0);
      expect(entry.glycemicImpact.length).toBeGreaterThan(0);
    }
  });

  it('2. verifies Rule 2: any craving interaction triggers mandatory Low Sugar Gate', () => {
    expect(needsLowSugarCheck('craving')).toBe(true);
    expect(needsLowSugarCheck('craving_swap')).toBe(true);
    expect(needsLowSugarCheck('late_night_craving')).toBe(true);
    expect(needsLowSugarCheck('food_swap')).toBe(true);
  });

  it('3. verifies Rule 3: red-flag emergency symptoms halt craving advice', () => {
    const redFlagText = 'I am craving a soda but I have severe chest pain and dizziness';
    const result = checkRedFlags(redFlagText);
    expect(result.flag).toBe(true);
    expect(result.reason).toContain('chest pain');
  });

  it('4. verifies fizzy drink swap (cola -> lemon club soda with zero sugar)', () => {
    const fizzy = INDIAN_SWAP_TABLE.fizzy;
    expect(fizzy.smartSwapName).toContain('Nimbu');
    expect(fizzy.cravedItems).toContain('Cola');
    expect(fizzy.approxNutrients).toContain('0g sugar');
  });

  it('5. verifies crunchy snack swap (chips -> roasted makhana & chana)', () => {
    const crunchy = INDIAN_SWAP_TABLE.crunchy;
    expect(crunchy.smartSwapName).toContain('Makhana');
    expect(crunchy.cravedItems).toContain('Potato Chips');
    expect(crunchy.approxNutrients).toContain('fiber');
  });

  it('6. verifies sweet craving swap (mithai -> cinnamon apple slices & peanut butter)', () => {
    const sweet = INDIAN_SWAP_TABLE.sweet;
    expect(sweet.smartSwapName).toContain('Cinnamon Apple');
    expect(sweet.cravedItems.some((i) => i.includes('Gulab Jamun'))).toBe(true);
  });

  it('7. verifies warm comfort craving swap (samosa -> tawa paneer tikka)', () => {
    const warm = INDIAN_SWAP_TABLE.warm_comfort;
    expect(warm.smartSwapName).toContain('Paneer Tikka');
    expect(warm.cravedItems.some((i) => i.includes('Samosa'))).toBe(true);
    expect(warm.glycemicImpact).toContain('refined starch');
  });
});
