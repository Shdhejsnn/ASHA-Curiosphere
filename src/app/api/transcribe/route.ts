import { NextResponse } from "next/server";
import { transcribeAudio } from "@/lib/gemini";

// POST multipart: audio (WAV). Returns { transcript }. Used to open a form by voice.
export const maxDuration = 30;

export async function POST(request: Request) {
  try {
    const body = await request.formData();
    const audio = body.get("audio");
    if (!(audio instanceof Blob) || audio.size === 0) return NextResponse.json({ error: "No audio." }, { status: 400 });
    if (audio.size > 2 * 1024 * 1024) return NextResponse.json({ error: "Too long; say just the form name." }, { status: 413 });
    const base64 = Buffer.from(await audio.arrayBuffer()).toString("base64");
    const { transcript } = await transcribeAudio(base64, audio.type || "audio/wav", ["एएनसी", "एचबीएनसी", "सीबैक", "टीका", "टीबी", "मलेरिया"]);
    return NextResponse.json({ transcript });
  } catch (e) {
    return NextResponse.json({ error: e instanceof Error ? e.message : String(e) }, { status: 502 });
  }
}
