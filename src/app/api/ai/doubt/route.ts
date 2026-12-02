import { NextRequest, NextResponse } from "next/server";
import { verifyIdToken, extractToken } from "@/lib/firebase-admin";
import { getVerifiedPlan } from "@/lib/get-verified-plan";
import { z } from "zod";

const SOLUTION_PLANS = ["pro"];

const schema = z.object({
  question: z.string().min(5).max(2000),
  subject: z.string().optional(),
});

export async function POST(req: NextRequest) {
  try {
    const token = extractToken(req.headers.get("authorization"));
    if (!token) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    const { uid } = await verifyIdToken(token);

    const body = await req.json();
    const parsed = schema.safeParse(body);
    if (!parsed.success) return NextResponse.json({ error: "Invalid request" }, { status: 400 });

    const { question, subject } = parsed.data;
    const userPlan = await getVerifiedPlan(uid);

    // Check plan access
    if (!SOLUTION_PLANS.includes(userPlan)) {
      return NextResponse.json({
        error: "AI Doubt Solving requires the Pro plan.",
        upgradeRequired: true,
      }, { status: 403 });
    }

    const systemPrompt = `You are an expert ECET (Engineering Common Entrance Test) tutor for Andhra Pradesh diploma students. 
You provide clear, step-by-step solutions to engineering questions covering subjects like ${subject || "Engineering"}.
Keep answers concise, use numbered steps, show formulas clearly, and explain in simple English.
If the question involves calculation, show all steps.`;

    // Try HuggingFace first, fallback to Grok
    let answer: string | null = null;

    // 1. Try HuggingFace custom model
    if (process.env.HUGGINGFACE_API_KEY && process.env.HUGGINGFACE_MODEL_URL) {
      try {
        const hfRes = await fetch(process.env.HUGGINGFACE_MODEL_URL, {
          method: "POST",
          headers: {
            "Authorization": `Bearer ${process.env.HUGGINGFACE_API_KEY}`,
            "Content-Type": "application/json",
          },
          body: JSON.stringify({
            inputs: `${systemPrompt}\n\nQuestion: ${question}\n\nSolution:`,
            parameters: { max_new_tokens: 600, temperature: 0.3 },
          }),
          signal: AbortSignal.timeout(15000),
        });
        if (hfRes.ok) {
          const hfData = await hfRes.json();
          if (Array.isArray(hfData) && hfData[0]?.generated_text) {
            answer = hfData[0].generated_text.split("Solution:").pop()?.trim() || null;
          } else if (hfData?.generated_text) {
            answer = hfData.generated_text.split("Solution:").pop()?.trim() || null;
          }
        }
      } catch (err) {
        console.warn("HuggingFace failed, trying Grok:", err);
      }
    }

    // 2. Fallback to Grok (xAI)
    if (!answer && process.env.GROK_API_KEY) {
      try {
        const grokRes = await fetch(`${process.env.GROK_API_URL || "https://api.x.ai/v1"}/chat/completions`, {
          method: "POST",
          headers: {
            "Authorization": `Bearer ${process.env.GROK_API_KEY}`,
            "Content-Type": "application/json",
          },
          body: JSON.stringify({
            model: "grok-beta",
            messages: [
              { role: "system", content: systemPrompt },
              { role: "user", content: question },
            ],
            max_tokens: 600,
            temperature: 0.3,
          }),
          signal: AbortSignal.timeout(20000),
        });
        if (grokRes.ok) {
          const grokData = await grokRes.json();
          answer = grokData?.choices?.[0]?.message?.content || null;
        }
      } catch (err) {
        console.warn("Grok also failed:", err);
      }
    }

    if (!answer) {
      return NextResponse.json({
        error: "AI service temporarily unavailable. Please try again later.",
      }, { status: 503 });
    }

    return NextResponse.json({ answer: answer.trim() });
  } catch (err) {
    console.error("POST /api/ai/doubt:", err);
    return NextResponse.json({ error: "Internal error" }, { status: 500 });
  }
}
