import "server-only";
import { GoogleGenAI } from "@google/genai";

// Server-side only: the Gemini key must never reach the browser.
const apiKey = process.env.GEMINI_API_KEY;

let client: GoogleGenAI | null = null;
function getClient(): GoogleGenAI {
  if (!apiKey) throw new Error("GEMINI_API_KEY is not set in .env");
  client ??= new GoogleGenAI({ apiKey });
  return client;
}

// Tried in order. The newest Flash models are often busy ("high demand"), so we
// fall back to older or lighter ones rather than failing the ASHA's visit.
export const TEXT_MODELS = [
  "gemini-3.8-flash",
  "gemini-3.7-flash",
  "gemini-3.5-flash",
  "gemini-3.5-flash-lite",
] as const;

// Errors worth trying the next model for: overload, rate limit, server errors.
function isRetryable(err: unknown): boolean {
  const status = (err as { status?: number })?.status;
  if (status && [429, 500, 502, 503, 504].includes(status)) return true;
  const message = err instanceof Error ? err.message : String(err);
  return /high demand|overloaded|unavailable|try again later|rate limit|quota/i.test(message);
}

export interface GeminiTextResult {
  text: string;
  model: string;
}

export async function generateText(prompt: string, models: readonly string[] = TEXT_MODELS): Promise<GeminiTextResult> {
  const ai = getClient();
  let lastError: unknown;
  for (const model of models) {
    try {
      const response = await ai.models.generateContent({ model, contents: prompt });
      return { text: response.text ?? "", model };
    } catch (err) {
      lastError = err;
      if (!isRetryable(err)) throw err;
    }
  }
  throw new Error(
    `All Gemini models are busy right now (${models.join(", ")}). Last error: ${
      lastError instanceof Error ? lastError.message : String(lastError)
    }`
  );
}
