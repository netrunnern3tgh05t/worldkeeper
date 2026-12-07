import { spawnSync } from "node:child_process";
import { chmodSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { fixture, repoRoot, tempDir, worldWith } from "./helpers.js";

const PNG = readFileSync(join(fixture("visual-valid"), "references", "harbour-at-dusk.png"));

/**
 * Stand-ins for the Codex and Antigravity CLIs, as they behave headless: each prints its run's id on its JSON
 * stream and saves the image in its own folder under $HOME, never in the folder it runs in.
 * FAKE_MODE: ok (one image), none (no image), fail (exits 1, not logged in), hang (ignores SIGTERM, and a child
 * holds its output open). Each records its arguments,
 * stdin and working folder in $HOME/call.json.
 */
const FAKE = `#!/usr/bin/env node
const fs = require("node:fs"), path = require("node:path");
const kind = path.basename(process.argv[1]);
const args = process.argv.slice(2);
const stdin = kind === "codex" ? fs.readFileSync(0, "utf8") : "";
const home = process.env.HOME;
fs.writeFileSync(path.join(home, "call.json"), JSON.stringify({ kind, args, stdin, cwd: process.cwd() }));
const mode = process.env.FAKE_MODE || "ok";
if (mode === "fail") { process.stderr.write("Error: not logged in. Run " + kind + " to log in.\\n"); process.exit(1); }
if (mode === "hang") { process.on("SIGTERM", () => {}); require("node:child_process").spawn("sleep", ["600"], { stdio: "inherit" }); setInterval(() => {}, 1000); return; }
const id = "run-" + kind + "-1";
const folder = kind === "codex"
  ? path.join(process.env.CODEX_HOME || path.join(home, ".codex"), "generated_images", id)
  : path.join(home, ".gemini", "antigravity-cli", "brain", id);
fs.mkdirSync(folder, { recursive: true });
if (mode === "ok") fs.copyFileSync(process.env.FAKE_IMAGE, path.join(folder, kind === "codex" ? "exec-abc.png" : "harbour_1796.jpg"));
const said = mode === "ok" ? "Generated the image." : "I can't make that image.";
if (kind === "codex") {
  console.log(JSON.stringify({ type: "thread.started", thread_id: id }));
  console.log(JSON.stringify({ type: "item.completed", item: { type: "agent_message", text: said } }));
  console.log(JSON.stringify({ type: "turn.completed" }));
} else {
  console.log(JSON.stringify({ event: "step_update", step_update: { conversation_id: id, step_type: "subagent", state: "DONE" } }));
  console.log(JSON.stringify({ event: "result", result: { conversation_id: id, status: "SUCCESS", response: said } }));
}
`;

/** A home with the fake CLIs on PATH (or none of them), and the environment to run world-generate in. */
function machine(mode = "ok", installed = true) {
  const home = tempDir();
  const bin = join(home, "bin");
  mkdirSync(bin);
  if (installed) {
    for (const name of ["codex", "agy"]) {
      writeFileSync(join(bin, name), FAKE);
      chmodSync(join(bin, name), 0o755);
    }
  }
  const image = join(home, "made.png");
  writeFileSync(image, PNG);
  const { CODEX_HOME: _, ...env } = process.env;
  return { home, env: { ...env, HOME: home, PATH: installed ? `${bin}:/usr/bin:/bin` : "/usr/bin:/bin", FAKE_MODE: mode, FAKE_IMAGE: image } };
}

/** A live world, with the style bible and the locked concept art, set to this generator. */
function liveWorld(generator: string) {
  const dir = worldWith("visual-valid", "visual-locked");
  writeFileSync(join(dir, "world.yaml"), `generation: live\nimage_generator: ${generator}\n`);
  return dir;
}

function generate(dir: string, env: NodeJS.ProcessEnv, extra: string[] = []) {
  const result = spawnSync(process.execPath, [join(repoRoot, "dist", "cli", "world-generate.js"), dir, "a lamp", ...extra, "--json"], { encoding: "utf8", env });
  return { status: result.status, out: JSON.parse(result.stdout || "{}"), stdout: result.stdout, stderr: result.stderr };
}

const call = (home: string) => JSON.parse(readFileSync(join(home, "call.json"), "utf8")) as { kind: string; args: string[]; stdin: string; cwd: string };

describe("world-generate, live through Codex (the creator's ChatGPT subscription)", () => {
  it("runs codex read-only in the round's folder, with the prompt and the references, and saves the image it made in the round", () => {
    const { home, env } = machine();
    const result = generate(liveWorld("codex"), env, ["--form", "Icon", "--from", "Harbour at Dusk"]);
    expect(result.status).toBe(0);
    expect(result.out.mode).toBe("live");
    expect(result.out.images).toEqual([join(result.out.dir, "image-1.png")]);
    expect(readFileSync(result.out.images[0])).toEqual(PNG);

    const { args, stdin, cwd } = call(home);
    expect(cwd).toBe(result.out.dir);
    expect(args.slice(0, 1)).toEqual(["exec"]);
    expect(args.join(" ")).toContain(`--sandbox read-only --cd ${result.out.dir}`);
    expect(args.join(" ")).toContain(`--image ${join(result.out.dir, "references", "Harbour at Dusk.png")}`);
    expect(stdin).toContain(result.out.prompt);
  });
});

describe("world-generate, live through Antigravity (the creator's Google subscription)", () => {
  it("runs agy sandboxed in the round's folder, allowed only to read, and saves the image it made in the round", () => {
    const { home, env } = machine();
    const result = generate(liveWorld("antigravity"), env, ["--form", "Icon", "--from", "Harbour at Dusk"]);
    expect(result.status).toBe(0);
    expect(result.out.mode).toBe("live");
    expect(result.out.images).toEqual([join(result.out.dir, "image-1.jpg")]);
    expect(readFileSync(result.out.images[0])).toEqual(PNG);

    const { args, cwd } = call(home);
    expect(cwd).toBe(result.out.dir);
    expect(args).toContain("--sandbox");
    expect(args.join(" ")).toContain(`--add-dir ${result.out.dir}`);
    expect(JSON.parse(args[args.indexOf("--settings") + 1])).toEqual({ permissions: { deny: ["command(*)", "write_file(*)", "mcp(*)", "read_url(*)"] } });
    const prompt = args[args.indexOf("-p") + 1];
    expect(prompt).toContain(result.out.prompt);
    expect(prompt).toContain(join(result.out.dir, "references", "Harbour at Dusk.png"));
  });
});

describe("world-generate, when a subscription generator can't make the image", () => {
  it.each(["codex", "antigravity"])("%s failing (not logged in, say) runs the round manually, saying why", (generator) => {
    const { env } = machine("fail");
    const result = generate(liveWorld(generator), env);
    expect(result.status).toBe(0);
    expect(result.out.mode).toBe("manual");
    expect(result.out.note).toMatch(/exited with code 1.*not logged in/s);
  });

  it.each(["codex", "antigravity"])("%s finishing without an image runs the round manually, with what it said", (generator) => {
    const { env } = machine("none");
    const result = generate(liveWorld(generator), env);
    expect(result.out.mode).toBe("manual");
    expect(result.out.note).toContain("I can't make that image.");
  });

  it.each([
    ["codex", "codex"],
    ["antigravity", "agy"],
  ])("%s not installed runs the round manually, naming the command", (generator, command) => {
    const { env } = machine("ok", false);
    const result = generate(liveWorld(generator), env);
    expect(result.out.mode).toBe("manual");
    expect(result.out.note).toContain(`${command} isn't installed`);
  });
});

describe("world-generate, when a subscription generator hangs", () => {
  it("stops it and everything it started at the time limit, and runs the round manually", () => {
    const { env } = machine("hang");
    const started = Date.now();
    const result = generate(liveWorld("codex"), { ...env, WORLD_GENERATE_TIMEOUT_MS: "1500" });
    expect(Date.now() - started).toBeLessThan(15_000);
    expect(result.out.mode).toBe("manual");
    expect(result.out.note).toContain("codex made no image within 2 seconds");
  });
});

describe("world.yaml's image_generator", () => {
  it.each(["midjourney", "google"])("must name a generator the tool has (%s isn't one)", (generator) => {
    const dir = worldWith("visual-valid");
    writeFileSync(join(dir, "world.yaml"), `generation: live\nimage_generator: ${generator}\n`);
    const result = spawnSync(process.execPath, [join(repoRoot, "dist", "cli", "world-check.js"), dir, "--json"], { encoding: "utf8" });
    expect(result.status).toBe(1);
    expect(JSON.parse(result.stdout).problems).toContainEqual(expect.objectContaining({ code: "settings-invalid", field: "image_generator", message: expect.stringContaining("antigravity or codex") }));
  });

  it("says, for google, that its API route is gone and Antigravity replaces it", () => {
    const dir = worldWith("visual-valid");
    writeFileSync(join(dir, "world.yaml"), "generation: live\nimage_generator: google\n");
    const result = spawnSync(process.execPath, [join(repoRoot, "dist", "cli", "world-check.js"), dir, "--json"], { encoding: "utf8" });
    expect(JSON.parse(result.stdout).problems[0].message).toMatch(/API route was removed.*antigravity/s);
  });

  it("left out, a live world uses Antigravity", () => {
    const { home, env } = machine();
    const dir = worldWith("visual-valid");
    writeFileSync(join(dir, "world.yaml"), "generation: live\n");
    const result = generate(dir, env);
    expect(result.out.mode).toBe("live");
    expect(call(home).kind).toBe("agy");
  });
});
