/**
 * GlucoQuest Agent Layer - Tools & Execution Functions
 * Provides the 5 tools for the Orchestrator Agent with Gemini Function Declarations.
 */

import { FunctionDeclaration, SchemaType } from '@google/generative-ai';
import { db, isMockFirebase } from '../firebase';
import { collection, addDoc, getDocs, query, orderBy, limit, serverTimestamp } from 'firebase/firestore';

export interface AgentMemoryItem {
  id?: string;
  uid: string;
  note: string;
  category?: 'craving_pattern' | 'meal_pattern' | 'movement_pattern' | 'lifestyle';
  createdAt: string;
}

export interface AgentMealItem {
  id?: string;
  items?: Array<{ name: string; category?: string }>;
  eatingOrder?: string[];
  totalCalories?: number;
  adheredToOrder?: boolean;
  recordedAt?: string;
  [key: string]: unknown;
}

export interface AgentCravingItem {
  id?: string;
  cravingCategory?: string;
  cravingName?: string;
  chosenSwap?: string;
  recordedAt?: string;
  [key: string]: unknown;
}

export interface AgentNudgeItem {
  id: string;
  uid: string;
  type: 'move_snack' | 'night_checkin' | 'hydration' | 'craving_swap' | 'custom';
  text: string;
  actionUrl: string;
  actionLabel: string;
  scheduledFor: string;
  delivered: boolean;
  dismissed: boolean;
  createdAt: string;
}

// In-memory server fallback store for local development/testing without real Firestore
const memoryStore: Record<string, AgentMemoryItem[]> = {};
const nudgeStore: Record<string, AgentNudgeItem[]> = {};

const NUDGE_DEFAULTS: Record<string, { actionUrl: string; actionLabel: string; defaultText: string }> = {
  move_snack: {
    actionUrl: '/move',
    actionLabel: 'Start 60s Move Snack 🏄‍♂️',
    defaultText:
      'Move Snack Reminder: Post-meal GLUT-4 window is open! A quick 60s Webcam Surfers session helps muscles absorb glucose smoothly.',
  },
  night_checkin: {
    actionUrl: '/checkin',
    actionLabel: 'Start Night Check-in 🌙',
    defaultText:
      'Night Check-in time: How was your day dost? Reflect on stress and cravings together without guilt.',
  },
  craving_swap: {
    actionUrl: '/cravings',
    actionLabel: 'Explore Swaps 🍏',
    defaultText: 'Craving something? Try an Indian pantry smart swap in 2 minutes!',
  },
};

// 1. Tool Function Declarations for Gemini Function Calling
export const AGENT_TOOL_DECLARATIONS: FunctionDeclaration[] = [
  {
    name: 'getRecentMeals',
    description: "Fetch recent meals logged by the user today (items, calories, eating order).",
    parameters: {
      type: SchemaType.OBJECT,
      properties: {
        uid: { type: SchemaType.STRING, description: 'The unique user ID' },
      },
      required: ['uid'],
    },
  },
  {
    name: 'getCravings',
    description: "Fetch recent cravings logged by the user today (category, name, chosen swap).",
    parameters: {
      type: SchemaType.OBJECT,
      properties: {
        uid: { type: SchemaType.STRING, description: 'The unique user ID' },
      },
      required: ['uid'],
    },
  },
  {
    name: 'scheduleNudge',
    description: "Schedule a future in-app nudge banner for the user (e.g. Move Snack 30-45 mins after meal).",
    parameters: {
      type: SchemaType.OBJECT,
      properties: {
        uid: { type: SchemaType.STRING, description: 'The unique user ID' },
        type: {
          type: SchemaType.STRING,
          description: "Type of nudge: 'move_snack' | 'night_checkin' | 'hydration' | 'craving_swap'",
        },
        minutesFromNow: {
          type: SchemaType.NUMBER,
          description: 'Delay in minutes before the nudge becomes active (e.g. 35)',
        },
        text: {
          type: SchemaType.STRING,
          description: 'Motivational user-facing message in warm English/Hinglish',
        },
      },
      required: ['uid', 'type', 'minutesFromNow'],
    },
  },
  {
    name: 'writeMemory',
    description: "Store a short clinical habit or craving pattern note in users/{uid}/memory.",
    parameters: {
      type: SchemaType.OBJECT,
      properties: {
        uid: { type: SchemaType.STRING, description: 'The unique user ID' },
        note: {
          type: SchemaType.STRING,
          description: 'Short pattern note (e.g. "cravings sweet at night 4 of 5 days")',
        },
      },
      required: ['uid', 'note'],
    },
  },
  {
    name: 'sendInAppMessage',
    description: "Dispatch an immediate in-app message or alert to the user's dashboard.",
    parameters: {
      type: SchemaType.OBJECT,
      properties: {
        uid: { type: SchemaType.STRING, description: 'The unique user ID' },
        text: {
          type: SchemaType.STRING,
          description: 'The supportive in-app message text',
        },
      },
      required: ['uid', 'text'],
    },
  },
];

// 2. Concrete Tool Implementations

export async function getRecentMealsTool(uid: string): Promise<AgentMealItem[]> {
  const effectiveUid = uid || 'guest_user';
  if (!isMockFirebase()) {
    try {
      const mealsRef = collection(db, 'users', effectiveUid, 'meals');
      const q = query(mealsRef, orderBy('timestamp', 'desc'), limit(5));
      const snapshot = await getDocs(q);
      const meals = snapshot.docs.map((doc) => ({ id: doc.id, ...doc.data() } as AgentMealItem));
      if (meals.length > 0) return meals;
    } catch {
      // fallback
    }
  }

  // Fallback to in-memory / mock
  return [
    {
      items: [{ name: 'Dal Tadka, Sabzi, 2 Phulkas', category: 'carb' }],
      eatingOrder: ['Sabzi', 'Dal', 'Phulkas'],
      totalCalories: 480,
      adheredToOrder: true,
      recordedAt: new Date(Date.now() - 35 * 60 * 1000).toISOString(),
    },
  ];
}

export async function getCravingsTool(uid: string): Promise<AgentCravingItem[]> {
  const effectiveUid = uid || 'guest_user';
  if (!isMockFirebase()) {
    try {
      const cravingsRef = collection(db, 'users', effectiveUid, 'cravings');
      const q = query(cravingsRef, orderBy('timestamp', 'desc'), limit(5));
      const snapshot = await getDocs(q);
      const cravings = snapshot.docs.map((doc) => ({ id: doc.id, ...doc.data() } as AgentCravingItem));
      if (cravings.length > 0) return cravings;
    } catch {
      // fallback
    }
  }

  return [
    {
      cravingCategory: 'sweet',
      cravingName: 'Gulab Jamun & Ice Cream',
      chosenSwap: 'Cinnamon Apple Slices with Nut Butter',
      recordedAt: new Date(Date.now() - 2 * 60 * 60 * 1000).toISOString(),
    },
  ];
}

export async function scheduleNudgeTool(
  uid: string,
  type: string,
  minutesFromNow: number,
  customText?: string
) {
  const effectiveUid = uid || 'guest_user';
  const scheduledTime = new Date(Date.now() + Math.max(0, minutesFromNow) * 60 * 1000).toISOString();

  const defaults = NUDGE_DEFAULTS[type];
  const actionUrl = defaults?.actionUrl ?? '/';
  const actionLabel = defaults?.actionLabel ?? 'Open';
  const text = customText || defaults?.defaultText || 'Gentle health reminder';

  const nudge: AgentNudgeItem = {
    id: `nudge_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
    uid: effectiveUid,
    type: type as AgentNudgeItem['type'],
    text,
    actionUrl,
    actionLabel,
    scheduledFor: scheduledTime,
    delivered: minutesFromNow <= 0,
    dismissed: false,
    createdAt: new Date().toISOString(),
  };

  if (!isMockFirebase()) {
    try {
      const nudgesCol = collection(db, 'users', effectiveUid, 'nudges');
      await addDoc(nudgesCol, {
        ...nudge,
        timestamp: serverTimestamp(),
      });
    } catch {
      // fallback
    }
  }

  if (!nudgeStore[effectiveUid]) {
    nudgeStore[effectiveUid] = [];
  }
  nudgeStore[effectiveUid].unshift(nudge);

  return { success: true, nudge };
}

export async function writeMemoryTool(uid: string, note: string) {
  const effectiveUid = uid || 'guest_user';
  const memoryItem: AgentMemoryItem = {
    uid: effectiveUid,
    note,
    createdAt: new Date().toISOString(),
  };

  if (!isMockFirebase()) {
    try {
      const memoryCol = collection(db, 'users', effectiveUid, 'memory');
      await addDoc(memoryCol, {
        ...memoryItem,
        timestamp: serverTimestamp(),
      });
    } catch {
      // fallback
    }
  }

  if (!memoryStore[effectiveUid]) {
    memoryStore[effectiveUid] = [];
  }
  memoryStore[effectiveUid].unshift(memoryItem);

  return { success: true, memory: memoryItem };
}

export async function getMemoriesTool(uid: string): Promise<AgentMemoryItem[]> {
  const effectiveUid = uid || 'guest_user';
  if (!isMockFirebase()) {
    try {
      const memoryCol = collection(db, 'users', effectiveUid, 'memory');
      const q = query(memoryCol, orderBy('timestamp', 'desc'), limit(10));
      const snapshot = await getDocs(q);
      const list = snapshot.docs.map((doc) => ({ id: doc.id, ...doc.data() } as AgentMemoryItem));
      if (list.length > 0) return list;
    } catch {
      // fallback
    }
  }

  return memoryStore[effectiveUid] || [
    {
      uid: effectiveUid,
      note: 'cravings sweet at night 4 of 5 days',
      createdAt: new Date(Date.now() - 24 * 60 * 60 * 1000).toISOString(),
    },
  ];
}

export async function sendInAppMessageTool(uid: string, text: string) {
  return scheduleNudgeTool(uid, 'custom', 0, text);
}

export function getNudgesForUser(uid: string): AgentNudgeItem[] {
  const effectiveUid = uid || 'guest_user';
  return nudgeStore[effectiveUid] || [];
}

export function dismissNudge(uid: string, nudgeId: string) {
  const effectiveUid = uid || 'guest_user';
  if (nudgeStore[effectiveUid]) {
    nudgeStore[effectiveUid] = nudgeStore[effectiveUid].map((n) =>
      n.id === nudgeId ? { ...n, dismissed: true } : n
    );
  }
}
