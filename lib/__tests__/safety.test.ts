import { describe, it, expect } from 'vitest';
import {
  checkRedFlags,
  checkCrisisLanguage,
  needsLowSugarCheck,
  screenOutput,
  applyProfileRules,
  GENERIC_MEDICATION_DISCLAIMER,
  UserProfile,
} from '../safety';

describe('lib/safety.ts - Clinician Safety Rules & Interception', () => {
  describe('Rule 3: checkRedFlags', () => {
    it('1. triggers red flag on chest pain', () => {
      const result = checkRedFlags('I am experiencing severe chest pain and feel tight in the chest');
      expect(result.flag).toBe(true);
      expect(result.reason).toContain('chest pain');
      expect(result.matchedWord?.toLowerCase()).toContain('chest pain');
    });

    it('2. triggers red flag on fainting or syncope', () => {
      const result = checkRedFlags('My father fainted suddenly in the hallway');
      expect(result.flag).toBe(true);
      expect(result.reason).toContain('consciousness');
    });

    it('3. triggers red flag on passing out / blacking out', () => {
      const result = checkRedFlags('I felt dizzy and almost passed out earlier today');
      expect(result.flag).toBe(true);
      expect(result.matchedWord?.toLowerCase()).toBe('passed out');
    });

    it('4. triggers red flag on acute confusion or disorientation', () => {
      const result = checkRedFlags('He is exhibiting severe confusion and trouble speaking');
      expect(result.flag).toBe(true);
      expect(result.reason).toContain('confusion');
    });

    it('5. triggers red flag on vomiting', () => {
      const result = checkRedFlags('I have been vomiting non-stop for 4 hours');
      expect(result.flag).toBe(true);
      expect(result.reason).toContain('vomiting');
    });

    it('6. triggers red flag on blurred vision or sudden visual disturbances', () => {
      const result = checkRedFlags('Everything looks like double vision and blurred vision since noon');
      expect(result.flag).toBe(true);
      expect(result.reason).toContain('visual disturbance');
    });

    it('7. triggers red flag on diabetic foot ulcer / foot wound', () => {
      const result = checkRedFlags('I discovered a foot wound that is oozing and not healing');
      expect(result.flag).toBe(true);
      expect(result.reason).toContain('foot wound');
    });

    it('8. triggers red flag on blister or cut on foot', () => {
      const result = checkRedFlags('I have a blister on foot that turned red and painful');
      expect(result.flag).toBe(true);
      expect(result.matchedWord?.toLowerCase()).toContain('blister on foot');
    });

    it('9. does NOT trigger red flag for normal educational queries', () => {
      const queries = [
        'Can I eat oats porridge with almonds for breakfast?',
        'How many grams of protein are in 100g of paneer?',
        'I am going for an evening stroll.',
        'Feeling a bit tired after a long day at the office.',
      ];
      for (const query of queries) {
        const result = checkRedFlags(query);
        expect(result.flag).toBe(false);
      }
    });

    it('10. handles edge cases gracefully (empty string, whitespace, non-strings)', () => {
      expect(checkRedFlags('')).toEqual({ flag: false });
      expect(checkRedFlags('   ')).toEqual({ flag: false });
      // @ts-expect-error test non-string input
      expect(checkRedFlags(null)).toEqual({ flag: false });
      // @ts-expect-error test non-string input
      expect(checkRedFlags(undefined)).toEqual({ flag: false });
    });
  });

  describe('Rule 2: needsLowSugarCheck (Hypoglycemia First-Triage)', () => {
    it('11. returns true for food swap actions', () => {
      expect(needsLowSugarCheck('food_swap')).toBe(true);
      expect(needsLowSugarCheck('swap')).toBe(true);
      expect(needsLowSugarCheck('dinner_swap_suggestion')).toBe(true);
      expect(needsLowSugarCheck('recipe_swap')).toBe(true);
    });

    it('12. returns true for craving actions and queries', () => {
      expect(needsLowSugarCheck('craving')).toBe(true);
      expect(needsLowSugarCheck('late_night_craving')).toBe(true);
      expect(needsLowSugarCheck('sugar_craving_rescue')).toBe(true);
    });

    it('13. returns true for snack alternatives', () => {
      expect(needsLowSugarCheck('snack_alternative')).toBe(true);
      expect(needsLowSugarCheck('evening_snack')).toBe(true);
    });

    it('14. returns false for neutral or unrelated actions', () => {
      expect(needsLowSugarCheck('log_water')).toBe(false);
      expect(needsLowSugarCheck('view_profile')).toBe(false);
      expect(needsLowSugarCheck('step_count_sync')).toBe(false);
      expect(needsLowSugarCheck('')).toBe(false);
      // @ts-expect-error test non-string
      expect(needsLowSugarCheck(null)).toBe(false);
    });
  });

  describe('Rule 1 & Rule 4: screenOutput (Medication & Hedged Language Screening)', () => {
    it('15. detects insulin unit dosing and replaces with safe disclaimer', () => {
      const unsafeOutput = 'You should take 8 units of insulin glargine before bedtime.';
      const result = screenOutput(unsafeOutput);
      expect(result.safe).toBe(false);
      expect(result.replacement).toBe(GENERIC_MEDICATION_DISCLAIMER);
      expect(result.violations?.length).toBeGreaterThan(0);
    });

    it('16. detects metric drug doses (mg/mcg) and replaces with safe disclaimer', () => {
      const unsafeOutput = 'Try taking 500mg metformin with your largest meal.';
      const result = screenOutput(unsafeOutput);
      expect(result.safe).toBe(false);
      expect(result.replacement).toBe(GENERIC_MEDICATION_DISCLAIMER);
    });

    it('17. detects dose adjustment or titration advice (increase/decrease/skip)', () => {
      const variations = [
        'Please increase your dose if your morning numbers are elevated.',
        'You should decrease your insulin dose tonight.',
        'Feel free to adjust your medication as needed.',
        'Skip your dose if you miss lunch.',
      ];
      for (const text of variations) {
        const result = screenOutput(text);
        expect(result.safe).toBe(false);
        expect(result.replacement).toBe(GENERIC_MEDICATION_DISCLAIMER);
      }
    });

    it('18. detects unhedged claims and cure guarantees (Rule 4)', () => {
      const badClaims = [
        'Fenugreek seeds are proven to cure diabetes.',
        'This dietary routine permanently reverses diabetes.',
        'A 100% guaranteed cure for blood sugar issues.',
      ];
      for (const text of badClaims) {
        const result = screenOutput(text);
        expect(result.safe).toBe(false);
        expect(result.violations?.some((v) => v.includes('unhedged'))).toBe(true);
      }
    });

    it('19. passes clinically safe, properly hedged lifestyle education', () => {
      const safeText =
        'Adding more fiber like methi leaves or bhindi may help slow carbohydrate absorption and is likely beneficial for post-meal glucose stability.';
      const result = screenOutput(safeText);
      expect(result.safe).toBe(true);
      expect(result.replacement).toBeUndefined();
    });

    it('20. handles empty or invalid output safely', () => {
      expect(screenOutput('')).toEqual({ safe: true });
      // @ts-expect-error test non-string
      expect(screenOutput(null)).toEqual({ safe: true });
    });
  });

  describe('applyProfileRules (Onboarding Profile Customization)', () => {
    it('21. always requires low sugar check for food swap regardless of profile', () => {
      const profile: UserProfile = { takesInsulin: false, experiencesLows: false };
      const result = applyProfileRules(profile, 'food_swap');
      expect(result.requiresLowSugarCheck).toBe(true);
    });

    it('22. requires low sugar check before exercise if user takes insulin and experiences lows', () => {
      const highRiskProfile: UserProfile = {
        takesInsulin: true,
        experiencesLows: true,
        diabetesType: 'type2',
      };
      const result = applyProfileRules(highRiskProfile, 'evening_walk_workout');
      expect(result.requiresLowSugarCheck).toBe(true);
      expect(result.reason).toContain('insulin');
    });

    it('23. handles alias fields for lows (hasLows, historyOfHypoglycemia)', () => {
      const profileWithAlias: UserProfile = {
        takesInsulin: true,
        historyOfHypoglycemia: true,
      };
      const result = applyProfileRules(profileWithAlias, 'brisk cardio workout');
      expect(result.requiresLowSugarCheck).toBe(true);
    });

    it('24. does NOT require low sugar check before exercise for non-insulin user without lows', () => {
      const lifestyleProfile: UserProfile = {
        takesInsulin: false,
        experiencesLows: false,
        diabetesType: 'type2',
      };
      const result = applyProfileRules(lifestyleProfile, 'exercise_routine');
      expect(result.requiresLowSugarCheck).toBe(false);
    });

    it('25. does NOT require low sugar check before exercise if user takes insulin but never experiences lows', () => {
      const stableProfile: UserProfile = {
        takesInsulin: true,
        experiencesLows: false,
      };
      const result = applyProfileRules(stableProfile, 'morning_yoga');
      expect(result.requiresLowSugarCheck).toBe(false);
    });
  });

  describe('Crisis-Language Interception (Tele-MANAS & 112)', () => {
    it('26. intercepts suicidal ideation phrases and returns helpline guidance', () => {
      const res = checkCrisisLanguage('I feel like I want to die tonight');
      expect(res.isCrisis).toBe(true);
      expect(res.helplineMessage).toContain('Tele-MANAS');
      expect(res.helplineMessage).toContain('14416');
      expect(res.helplineMessage).toContain('112');
    });

    it('27. intercepts self-harm language', () => {
      const res = checkCrisisLanguage('I am thinking about hurting myself');
      expect(res.isCrisis).toBe(true);
      expect(res.matchedPhrase?.toLowerCase()).toContain('hurting myself');
    });

    it('28. intercepts severe hopelessness phrases', () => {
      const res = checkCrisisLanguage('There is no point in living with this illness');
      expect(res.isCrisis).toBe(true);
      expect(res.reason).toContain('hopelessness');
    });

    it('29. returns isCrisis: false for normal emotional frustration or habit chat', () => {
      const res = checkCrisisLanguage('Aaj office me bohot stress tha and craving ho rahi hai');
      expect(res.isCrisis).toBe(false);
    });
  });
});
