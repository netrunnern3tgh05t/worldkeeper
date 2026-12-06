import { readFileSync, writeFileSync } from "node:fs";
import { extname, join } from "node:path";
import type { Generator } from "./generator.js";

/**
 * The Google image adapter: Gemini's image models (the "Nano Banana" family) through the Gemini API's
 * generateContent endpoint. WORLD_GEMINI_URL replaces the API's address with a test server on this machine.
 */
export const DEFAULT_IMAGE_MODEL = "gemini-3.1-flash-image";
const GOOGLE_API = "https://generativelanguage.googleapis.com";
const apiUrl = () => process.env.WORLD_GEMINI_URL || GOOGLE_API;

/** Why the key mustn't be sent where WORLD_GEMINI_URL points (anywhere but this machine), or undefined. */
export function apiUrlProblem(): string | undefined {
  const url = process.env.WORLD_GEMINI_URL;
  if (!url) return undefined;
  const host = URL.canParse(url) ? new URL(url).hostname : "";
  return ["127.0.0.1", "localhost", "[::1]"].includes(host) ? undefined : `WORLD_GEMINI_URL (${url}) isn't a test server on this machine; the key goes only to Google or to localhost. Unset it.`;
}

const MIME: Record<string, string> = { ".png": "image/png", ".jpg": "image/jpeg", ".jpeg": "image/jpeg", ".webp": "image/webp" };
const EXTENSION: Record<string, string> = { "image/png": ".png", "image/jpeg": ".jpg", "image/webp": ".webp" };

/** An API failure, worded without the key: the HTTP status and Google's own message. */
async function failure(response: Response): Promise<Error> {
  const body = (await response.json().catch(() => undefined)) as { error?: { message?: string } } | undefined;
  return new Error(`Google's image API answered HTTP ${response.status}${body?.error?.message ? `: ${body.error.message}` : ""}`);
}

/** Ask Google whether the key works, by looking up the model. Resolves with why it doesn't, or undefined. */
export async function keyProblem(key: string, model = DEFAULT_IMAGE_MODEL): Promise<string | undefined> {
  try {
    const response = await fetch(`${apiUrl()}/v1beta/models/${model}`, { headers: { "x-goog-api-key": key } });
    return response.ok ? undefined : (await failure(response)).message;
  } catch (error) {
    return `couldn't reach Google's image API: ${(error as Error).message}`;
  }
}

interface Part {
  text?: string;
  inlineData?: { mimeType: string; data: string };
}

/** A generator that calls the model and saves each image it returns in the round's folder, as image-<n>. */
export function googleGenerator(key: string, model = DEFAULT_IMAGE_MODEL): Generator {
  return {
    async generate({ prompt, references, dir }) {
      const parts: Part[] = [
        { text: prompt },
        ...references.map((ref) => ({ inlineData: { mimeType: MIME[extname(ref).toLowerCase()] ?? "image/png", data: readFileSync(ref).toString("base64") } })),
      ];
      const response = await fetch(`${apiUrl()}/v1beta/models/${model}:generateContent`, {
        method: "POST",
        headers: { "x-goog-api-key": key, "content-type": "application/json" },
        body: JSON.stringify({ contents: [{ role: "user", parts }], generationConfig: { responseModalities: ["IMAGE"] } }),
      });
      if (!response.ok) throw await failure(response);
      const body = (await response.json()) as { candidates?: { content?: { parts?: Part[] } }[] };
      const images = (body.candidates ?? []).flatMap((c) => c.content?.parts ?? []).flatMap((p) => (p.inlineData ? [p.inlineData] : []));
      if (images.length === 0) throw new Error("Google's image API answered without an image (the prompt may have been refused)");
      return {
        mode: "live",
        images: images.map((image, i) => {
          const path = join(dir, `image-${i + 1}${EXTENSION[image.mimeType] ?? ".png"}`);
          writeFileSync(path, Buffer.from(image.data, "base64"));
          return path;
        }),
      };
    },
  };
}
