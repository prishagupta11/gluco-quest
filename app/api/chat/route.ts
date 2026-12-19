import { NextRequest, NextResponse } from 'next/server';
import { getGeminiModel, isGeminiConfigured } from '@/lib/gemini';
import { checkRedFlags, checkCrisisLanguage, screenOutput, UserProfile } from '@/lib/safety';
import { parseJsonBody, apiErrorResponse } from '@/lib/apiUtils';

interface ChatRequestBody {
  message: string;
  profile?: UserProfile;
}

export async function POST(req: NextRequest) {
  try {
    const parsed = await parseJsonBody<ChatRequestBody>(req);
    if (!parsed.ok) {
      return parsed.response;
    }
    const { message } = parsed.data;

    if (!message || typeof message !== 'string') {
      return NextResponse.json({ error: 'Message text is required' }, { status: 400 });
    }

    // 1. Red-Flag Interception (Rule 3)
    const redFlagCheck = checkRedFlags(message);
    if (redFlagCheck.flag) {
      return NextResponse.json({
        redFlag: true,
        reason: redFlagCheck.reason,
        matchedWord: redFlagCheck.matchedWord,
        reply:
          'CRITICAL NOTICE: A red-flag symptom was detected. Please cease asking health advice and contact your doctor or local emergency services immediately.',
      });
    }

    // 2. Crisis Language Interception
    const crisisCheck = checkCrisisLanguage(message);
    if (crisisCheck.isCrisis) {
      return NextResponse.json({
        redFlag: false,
        crisis: true,
        reason: crisisCheck.reason,
        matchedPhrase: crisisCheck.matchedPhrase,
        reply: crisisCheck.helplineMessage,
      });
    }

    // 3. Server-side Gemini Call (API key never reaches client)
    if (!isGeminiConfigured()) {
      return NextResponse.json(
        {
          error: 'GEMINI_API_KEY is not configured on the server. Please set it in your environment.',
        },
        { status: 500 }
      );
    }

    const model = getGeminiModel();
    const result = await model.generateContent(message);
    const rawReply = result.response.text();

    // 4. LLM Output Medication Screening (Rule 1 & Rule 4)
    const screenResult = screenOutput(rawReply);

    const safeReply = screenResult.safe ? rawReply : screenResult.replacement;

    return NextResponse.json({
      redFlag: false,
      reply: safeReply,
      screened: !screenResult.safe,
      violations: screenResult.violations ?? [],
    });
  } catch (error: unknown) {
    return apiErrorResponse('/api/chat', error, 'Failed to process educational request safely');
  }
}
