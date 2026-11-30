import { NextResponse } from "next/server";
import { generateText } from "@/lib/gemini";

// Quick end-to-end check that the Gemini key works, using the kind of task the
// app depends on: turning spoken Hindi numbers into digits.
export async function GET() {
  try {
    const { text, model } = await generateText(
      'Convert this spoken Hindi BP reading to digits in the form "120/80". Reply with the digits only: "ek sau pachaas by sau"'
    );
    return NextResponse.json({ ok: true, model, answer: text.trim() });
  } catch (err) {
    return NextResponse.json(
      { ok: false, error: err instanceof Error ? err.message : String(err) },
      { status: 502 }
    );
  }
}
