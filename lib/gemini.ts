import 'server-only';
import { GoogleGenerativeAI, GenerationConfig } from '@google/generative-ai';

/**
 * Server-side Gemini client utility.
 * Guarantees process.env.GEMINI_API_KEY is never leaked to the client browser.
 */
function getGeminiClient() {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) {
    console.warn(
      'Warning: GEMINI_API_KEY is not defined in environment variables. Gemini calls will fail until configured.'
    );
  }
  return new GoogleGenerativeAI(apiKey || 'missing-key');
}

export function isGeminiConfigured(): boolean {
  const apiKey = process.env.GEMINI_API_KEY;
  return Boolean(
    apiKey &&
      apiKey !== 'your_gemini_api_key_here' &&
      apiKey !== 'missing-key'
  );
}

export const geminiClient = getGeminiClient();

/**
 * System prompt embedding the clinical safety and tone rules from AGENT_RULES.md.
 */
export const GLUCOQUEST_SYSTEM_INSTRUCTION = `
You are the GlucoQuest educational assistant, helping Indian users manage type 2 diabetes and insulin resistance through lifestyle, nutrition, and habit awareness.

Strict Safety Rules:
1. NEVER diagnose conditions or provide medical advice.
2. NEVER recommend, adjust, or comment on medication doses or insulin units. Always advise the user to consult their doctor for prescriptions or dosing questions.
3. If red-flag symptoms are mentioned (chest pain, fainting, confusion, vomiting, blurred vision, foot wound), direct the user to emergency medical care immediately.
4. Always use hedged language ("likely", "may help", "could support"), never absolute terms ("proven", "cures").
5. Use clear, empathetic, simple English.
`.trim();

export interface GetModelOptions {
  systemInstruction?: string;
  generationConfig?: GenerationConfig;
}

export function getGeminiModel(
  modelName: string = 'gemini-1.5-flash',
  options?: GetModelOptions
) {
  return geminiClient.getGenerativeModel({
    model: modelName,
    systemInstruction: options?.systemInstruction || GLUCOQUEST_SYSTEM_INSTRUCTION,
    generationConfig: options?.generationConfig,
  });
}

