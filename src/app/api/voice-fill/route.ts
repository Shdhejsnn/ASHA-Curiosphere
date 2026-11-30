import { NextResponse } from "next/server";
import { extractJson, transcribeAudio } from "@/lib/gemini";
import { getForm } from "@/forms/registry";
import { buildVoicePrompt, buildVoiceSchema, transcriptionVocabulary, validateExtraction, VOICE_SYSTEM_INSTRUCTION, voiceFields } from "@/forms/voice";
import type { FormContext, SubjectMember, Values } from "@/forms/types";

// POST multipart form data:
//   audio     the recording (WAV from the app), or omit and send `transcript`
//   transcript  text instead of audio (used by tests and the typed fallback)
//   form      form code, e.g. "F6"
//   visit     visit label, e.g. "anc-2" (optional)
//   member    JSON of the person (optional)
//   values    JSON of the values already on the form
//   focus     field id when answering one follow-up question (optional)
//   question  the question that was asked (optional)
export const maxDuration = 60;

const MAX_AUDIO_BYTES = 15 * 1024 * 1024; // about 7 minutes of 16 kHz WAV

export async function POST(request: Request) {
  const started = Date.now();
  let body: FormData;
  try {
    body = await request.formData();
  } catch {
    return NextResponse.json({ error: "Expected multipart form data." }, { status: 400 });
  }

  const form = getForm(String(body.get("form") ?? ""));
  if (!form) return NextResponse.json({ error: "Unknown form." }, { status: 400 });

  const parse = <T,>(key: string, fallback: T): T => {
    const raw = body.get(key);
    if (typeof raw !== "string" || !raw) return fallback;
    try {
      return JSON.parse(raw) as T;
    } catch {
      return fallback;
    }
  };
  const values = parse<Values>("values", {});
  const member = parse<SubjectMember | null>("member", null);
  const visit = (body.get("visit") as string) || undefined;
  const focus = (body.get("focus") as string) || undefined;
  const question = (body.get("question") as string) || undefined;
  const ctx: FormContext = { visit, member, today: new Date() };

  const fields = voiceFields(form, values, ctx, focus);

  // 1. Speech to text (or use the given transcript).
  let transcript = String(body.get("transcript") ?? "").trim();
  let sttModel: string | null = null;
  const audio = body.get("audio");
  if (!transcript && audio instanceof Blob) {
    if (audio.size === 0) return NextResponse.json({ error: "The recording is empty." }, { status: 400 });
    if (audio.size > MAX_AUDIO_BYTES) return NextResponse.json({ error: "The recording is too long." }, { status: 413 });
    try {
      const base64 = Buffer.from(await audio.arrayBuffer()).toString("base64");
      const r = await transcribeAudio(base64, audio.type || "audio/wav", transcriptionVocabulary(fields));
      transcript = r.transcript;
      sttModel = r.model;
    } catch (err) {
      return NextResponse.json({ error: "Could not turn the speech into text. Please try again.", detail: String(err) }, { status: 502 });
    }
  }
  if (!transcript) return NextResponse.json({ error: "Nothing was heard." }, { status: 400 });
  const sttMs = Date.now() - started;

  // 2. Match the words to this form's fields.
  if (!fields.length) return NextResponse.json({ transcript, values: {}, lowConfidence: [], evidence: {}, rejected: [], sttModel, sttMs });
  try {
    const { json, model } = await extractJson(
      buildVoicePrompt({ form, fields, transcript, ctx, question }),
      buildVoiceSchema(fields),
      VOICE_SYSTEM_INSTRUCTION
    );
    const result = validateExtraction(fields, json, ctx.today, transcript);
    let secondModel: string | null = null;

    // Second, focused pass for fields the model linked to a statement but did not fill.
    const gaps = result.statedButEmpty ?? [];
    if (gaps.length) {
      const gapFields = fields.filter((f) => gaps.some((g) => g.field === f.id));
      const gapText = gaps.flatMap((g) => g.quotes).join(" । ");
      try {
        const second = await extractJson(
          buildVoicePrompt({ form, fields: gapFields, transcript: gapText, ctx }),
          buildVoiceSchema(gapFields),
          VOICE_SYSTEM_INSTRUCTION
        );
        secondModel = second.model;
        const extra = validateExtraction(gapFields, second.json, ctx.today, gapText);
        for (const [id, v] of Object.entries(extra.values)) {
          result.values[id] = v;
          result.evidence[id] = extra.evidence[id] ?? gaps.find((g) => g.field === id)?.quotes[0] ?? "";
          if (extra.lowConfidence.includes(id)) result.lowConfidence.push(id);
        }
        result.rejected.push(...extra.rejected);
      } catch {
        // Not fatal: the follow-up questions will ask for these fields.
      }
    }
    delete result.statedButEmpty;
    // Values already on the form (pre-filled or said earlier) are not news: leave their marking alone.
    for (const id of Object.keys(result.values)) {
      if (JSON.stringify(result.values[id]) === JSON.stringify(values[id])) {
        delete result.values[id];
        delete result.evidence[id];
        result.lowConfidence = result.lowConfidence.filter((x) => x !== id);
      }
    }
    return NextResponse.json({
      transcript,
      ...result,
      sttModel,
      extractModel: secondModel ? `${model} + ${secondModel}` : model,
      sttMs,
      extractMs: Date.now() - started - sttMs,
      totalMs: Date.now() - started,
      // Raw model output, for tuning; only on a developer's machine.
      ...(process.env.NODE_ENV !== "production" && body.get("debug") ? { raw: json } : {}),
    });
  } catch (err) {
    // The transcript is still useful: she can read it and fill by hand.
    return NextResponse.json(
      { error: "Heard you, but could not fill the fields. Please try again.", transcript, detail: String(err) },
      { status: 502 }
    );
  }
}
