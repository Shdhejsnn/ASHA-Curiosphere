import { NextResponse } from "next/server";
import { synthesizeSpeech } from "@/lib/gemini";

// POST { text } -> audio/wav. Questions repeat a lot ("Hb kitna hai?"), so
// answers are cached in memory for the life of the server process.
export const maxDuration = 30;

const cache = new Map<string, Buffer>();
const MAX_CACHE = 300;
const MAX_TEXT = 500;

export async function POST(request: Request) {
  let text = "";
  try {
    text = String(((await request.json()) as { text?: unknown }).text ?? "").trim();
  } catch {
    return NextResponse.json({ error: "Expected JSON { text }." }, { status: 400 });
  }
  if (!text) return NextResponse.json({ error: "No text." }, { status: 400 });
  if (text.length > MAX_TEXT) return NextResponse.json({ error: "Text too long." }, { status: 413 });

  let wav = cache.get(text);
  if (!wav) {
    try {
      wav = (await synthesizeSpeech(text)).wav;
    } catch (err) {
      return NextResponse.json({ error: "Speech is not available right now.", detail: String(err) }, { status: 502 });
    }
    if (cache.size >= MAX_CACHE) cache.delete(cache.keys().next().value as string);
    cache.set(text, wav);
  }
  return new NextResponse(new Uint8Array(wav), {
    headers: { "Content-Type": "audio/wav", "Cache-Control": "private, max-age=86400" },
  });
}
