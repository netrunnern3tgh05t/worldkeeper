import { spawn, spawnSync } from "node:child_process";
import { chmodSync, readFileSync, readdirSync, statSync, writeFileSync } from "node:fs";
import { type Server, createServer } from "node:http";
import type { AddressInfo } from "node:net";
import { join } from "node:path";
import { afterEach, describe, expect, it } from "vitest";
import { type Bin, fixture, repoRoot, tempDir, worldWith } from "./helpers.js";

const KEY = "AIza-test-key-0123456789";
const PNG = readFileSync(join(fixture("visual-valid"), "references", "harbour-at-dusk.png"));

interface Seen {
  method: string;
  url: string;
  key: string | undefined;
  body: unknown;
}

/** A stand-in for Google's Gemini API: answers model lookups and generateContent with one image, or with `status`. */
function fakeGoogle(status = 200): Promise<{ url: string; seen: Seen[]; server: Server }> {
  const seen: Seen[] = [];
  const server = createServer((req, res) => {
    let raw = "";
    req.on("data", (chunk) => (raw += chunk));
    req.on("end", () => {
      seen.push({ method: req.method ?? "", url: req.url ?? "", key: req.headers["x-goog-api-key"] as string | undefined, body: raw ? JSON.parse(raw) : undefined });
      res.writeHead(status, { "content-type": "application/json" });
      if (status !== 200) return res.end(JSON.stringify({ error: { code: status, message: "API key not valid.", status: "INVALID_ARGUMENT" } }));
      if (req.method === "GET") return res.end(JSON.stringify({ name: req.url }));
      res.end(JSON.stringify({ candidates: [{ content: { parts: [{ text: "Here it is." }, { inlineData: { mimeType: "image/png", data: PNG.toString("base64") } }] } }] }));
    });
  });
  return new Promise((done) => server.listen(0, "127.0.0.1", () => done({ url: `http://127.0.0.1:${(server.address() as AddressInfo).port}`, seen, server })));
}

/** Run a CLI without blocking, so the fake server in this process can answer it. */
function runAsync(bin: Bin, args: string[], env: NodeJS.ProcessEnv, input?: string): Promise<{ status: number | null; stdout: string; stderr: string }> {
  return new Promise((done) => {
    const child = spawn(process.execPath, [join(repoRoot, "dist", "cli", `${bin}.js`), ...args], { cwd: tempDir(), env });
    let stdout = "";
    let stderr = "";
    child.stdout.on("data", (d) => (stdout += d));
    child.stderr.on("data", (d) => (stderr += d));
    child.on("close", (status) => done({ status, stdout, stderr }));
    child.stdin.end(input ?? "");
  });
}

/** A live world with the style bible and the locked concept art. */
function liveWorld() {
  const dir = worldWith("visual-valid", "visual-locked");
  writeFileSync(join(dir, "world.yaml"), "generation: live\n");
  return dir;
}

let server: Server | undefined;
afterEach(() => server?.close());
const envFor = (url: string): NodeJS.ProcessEnv => {
  const { GEMINI_API_KEY: _, ...env } = process.env;
  return { ...env, WORLD_GEMINI_URL: url };
};

describe("world-generate, live through Google's image model", () => {
  it("sends the prompt and the reference images, and saves the images it gets back in the round", async () => {
    const google = await fakeGoogle();
    server = google.server;
    const dir = liveWorld();
    writeFileSync(join(dir, ".env"), `OTHER=1\nGEMINI_API_KEY=${KEY}\n`);
    const result = await runAsync("world-generate", [dir, "a lamp", "--form", "Icon", "--from", "Harbour at Dusk", "--json"], envFor(google.url));
    expect(result.status).toBe(0);
    expect(result.stdout + result.stderr).not.toContain(KEY);
    const out = JSON.parse(result.stdout);
    expect(out.mode).toBe("live");
    expect(out.images).toEqual([join(out.dir, "image-1.png")]);
    expect(readFileSync(out.images[0])).toEqual(PNG);

    const call = google.seen.find((s) => s.method === "POST")!;
    expect(call.url).toBe("/v1beta/models/gemini-3.1-flash-image:generateContent");
    expect(call.key).toBe(KEY);
    const parts = (call.body as { contents: { parts: Record<string, unknown>[] }[] }).contents[0].parts;
    expect(parts[0]).toEqual({ text: out.prompt });
    expect(parts[1]).toEqual({ inlineData: { mimeType: "image/png", data: PNG.toString("base64") } });
  });

  it("uses the image model world.yaml names", async () => {
    const google = await fakeGoogle();
    server = google.server;
    const dir = liveWorld();
    writeFileSync(join(dir, "world.yaml"), "generation: live\nimage_model: gemini-3-pro-image\n");
    writeFileSync(join(dir, ".env"), `GEMINI_API_KEY=${KEY}\n`);
    expect((await runAsync("world-generate", [dir, "the harbour"], envFor(google.url))).status).toBe(0);
    expect(google.seen[0].url).toBe("/v1beta/models/gemini-3-pro-image:generateContent");
  });

  it("runs manually, without an error, when the world has no key (one in the shell environment doesn't count)", async () => {
    const dir = liveWorld();
    const result = await runAsync("world-generate", [dir, "the harbour"], { ...envFor("http://127.0.0.1:9"), GEMINI_API_KEY: KEY });
    expect(result.status).toBe(0);
    expect(result.stderr).toBe("");
    expect(result.stdout).toMatch(/no API key.*world-key/is);
    expect(result.stdout).toContain("Run this prompt in your image generator");
  });

  it("runs manually, saying why, when Google refuses the request", async () => {
    const google = await fakeGoogle(400);
    server = google.server;
    const dir = liveWorld();
    writeFileSync(join(dir, ".env"), `GEMINI_API_KEY=${KEY}\n`);
    const result = await runAsync("world-generate", [dir, "the harbour"], envFor(google.url));
    expect(result.status).toBe(0);
    expect(result.stdout).toMatch(/HTTP 400.*API key not valid/s);
    expect(result.stdout).toContain("Run this prompt in your image generator");
    expect(result.stdout).not.toContain(KEY);
  });
});

describe("world-key: the API key wizard", () => {
  it("checks the key with Google, then saves it in the world's ignored .env, never printing it", async () => {
    const google = await fakeGoogle();
    server = google.server;
    const dir = liveWorld();
    writeFileSync(join(dir, ".env"), "OTHER=1\n\n# mine\nGEMINI_API_KEY=old\n");
    chmodSync(join(dir, ".env"), 0o644);
    const result = await runAsync("world-key", [dir], envFor(google.url), `${KEY}\n`);
    expect(result.status).toBe(0);
    expect(result.stdout + result.stderr).not.toContain(KEY);
    expect(readFileSync(join(dir, ".env"), "utf8")).toBe(`OTHER=1\n\n# mine\nGEMINI_API_KEY=${KEY}\n`);
    expect(statSync(join(dir, ".env")).mode & 0o777).toBe(0o600);
    expect(google.seen[0]).toMatchObject({ method: "GET", url: "/v1beta/models/gemini-3.1-flash-image", key: KEY });
  });

  it("saves nothing when Google rejects the key", async () => {
    const google = await fakeGoogle(400);
    server = google.server;
    const dir = liveWorld();
    const result = await runAsync("world-key", [dir], envFor(google.url), `${KEY}\n`);
    expect(result.status).toBe(1);
    expect(result.stdout + result.stderr).not.toContain(KEY);
    expect(readdirSync(dir)).not.toContain(".env");
  });

  it("refuses when the world doesn't keep .env out of git", async () => {
    const dir = liveWorld();
    writeFileSync(join(dir, ".gitignore"), "visual/iterations/\n");
    const result = await runAsync("world-key", [dir, "--no-check"], envFor("http://127.0.0.1:9"), `${KEY}\n`);
    expect(result.status).toBe(1);
    expect(result.stdout).toContain(".gitignore");
    expect(readdirSync(dir)).not.toContain(".env");
  });

  it("refuses when git already tracks .env, since the ignore rule wouldn't keep the key out", async () => {
    const dir = liveWorld();
    writeFileSync(join(dir, ".env"), "OTHER=1\n");
    spawnSync("git", ["init", "-q", dir]);
    spawnSync("git", ["-C", dir, "add", "-f", ".env"]);
    const result = await runAsync("world-key", [dir, "--no-check"], envFor("http://127.0.0.1:9"), `${KEY}\n`);
    expect(result.status).toBe(1);
    expect(result.stdout).toMatch(/tracks \.env/);
    expect(readFileSync(join(dir, ".env"), "utf8")).toBe("OTHER=1\n");
  });

  it("only sends the key to Google, or to a test server on this machine", async () => {
    const dir = liveWorld();
    writeFileSync(join(dir, ".env"), `GEMINI_API_KEY=${KEY}\n`);
    const elsewhere = await runAsync("world-generate", [dir, "the harbour"], envFor("http://example.com"));
    expect(elsewhere.status).toBe(1);
    expect(elsewhere.stdout).toContain("WORLD_GEMINI_URL");
  });

  it("needs a key", async () => {
    const dir = liveWorld();
    expect((await runAsync("world-key", [dir, "--no-check"], envFor("http://127.0.0.1:9"), "\n")).status).toBe(1);
  });
});
