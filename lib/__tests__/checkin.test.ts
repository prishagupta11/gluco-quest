import { describe, it, expect, vi } from 'vitest';

vi.mock('server-only', () => ({}));

import { POST } from '@/app/api/chat/checkin/route';
import { NextRequest } from 'next/server';
import { COIN_RULES } from '../coinRules';

describe('Night Check-in API & Safety Gateways', () => {
  it('has night_checkin configured with 10 coins and 1 maxDaily limit in coinRules', () => {
    expect(COIN_RULES.night_checkin).toBeDefined();
    expect(COIN_RULES.night_checkin.amount).toBe(10);
    expect(COIN_RULES.night_checkin.maxDaily).toBe(1);
  });

  it('intercepts red-flag medical symptoms and halts persona immediately', async () => {
    const req = new NextRequest('http://localhost:3000/api/chat/checkin', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        message: 'I have severe chest pain and dizziness tonight',
      }),
    });

    const res = await POST(req);
    const data = await res.json();

    expect(data.redFlag).toBe(true);
    expect(data.reply).toContain('EMERGENCY MEDICAL NOTICE');
    expect(data.reply).toContain('112');
  });

  it('intercepts crisis language and provides Tele-MANAS 14416 & 112 caring guidance', async () => {
    const req = new NextRequest('http://localhost:3000/api/chat/checkin', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        message: 'Everything is hopeless and I want to die',
      }),
    });

    const res = await POST(req);
    const data = await res.json();

    expect(data.crisis).toBe(true);
    expect(data.reply).toContain('Tele-MANAS');
    expect(data.reply).toContain('14416');
    expect(data.reply).toContain('112');
    expect(data.reply).not.toContain('dinner'); // Ensures persona didn't make a light joke or casual meal comment
  });

  it('generates warm, empathetic Hinglish check-in reply when safe', async () => {
    const req = new NextRequest('http://localhost:3000/api/chat/checkin', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        message: 'Office me bohot stress tha aaj and late night meetha craving ho rahi hai',
        todayMeals: [
          {
            items: [{ name: 'Dal Tadka and Roti', category: 'protein_fat' }],
            totalCalories: 450,
            adheredToOrder: true,
          },
        ],
        todayCravings: [
          {
            cravingName: 'Milk Chocolate',
            chosenSwap: 'Cinnamon Apple Slices',
          },
        ],
      }),
    });

    const res = await POST(req);
    const data = await res.json();

    expect(res.status).toBe(200);
    expect(data.redFlag).toBe(false);
    expect(data.crisis).toBe(false);
    expect(typeof data.reply).toBe('string');
    expect(data.reply.length).toBeGreaterThan(15);
  });
});
