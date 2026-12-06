#!/usr/bin/env node
import { ENV_FILE, KEY_VAR, envFileTracked, writeApiKey } from "../api-key.js";
import { apiUrlProblem, keyProblem } from "../google-image.js";
import { formatProblem } from "../problems.js";
import { ignoresRule } from "../repo-setup.js";
import { readSettings } from "../settings.js";
import { parseArgs, requireDirectory } from "./args.js";

const spec = {
  usage:
    "Usage: world-key [world-dir] [--no-check]\n\n" +
    "The API key wizard, for live image generation through Google's API: run it yourself, in your own terminal. It asks for your\n" +
    "Google Gemini API key without showing what you type (or reads it from stdin), checks it with Google,\n" +
    `and saves it as ${KEY_VAR} in the world's ${ENV_FILE}, which git ignores. It never prints the key.\n` +
    "Get a key at https://aistudio.google.com/apikey. --no-check saves it without asking Google.\n" +
    `Exit 0: saved. Exit 1: nothing saved: no key, Google rejected it, or ${ENV_FILE} isn't git-ignored. Exit 2: usage error.\n`,
  flags: ["--no-check"],
  positionals: { min: 0, max: 1 },
};
const { flags, positionals } = parseArgs(spec, process.argv.slice(2));
const worldDir = positionals[0] ?? ".";
requireDirectory("world-key", worldDir);

function fail(message: string): never {
  process.stdout.write(`world-key: ${message}\n`);
  process.exit(1);
}

// The key must never reach git: refuse unless the world's ignore rules cover the env file.
if (!ignoresRule(worldDir, ENV_FILE)) fail(`${ENV_FILE} isn't ignored by the world's .gitignore, so the key could be committed. Add a line "${ENV_FILE}" to .gitignore, then run this again.`);
if (envFileTracked(worldDir)) fail(`git already tracks ${ENV_FILE}, so the key would be committed despite .gitignore. Run "git rm --cached ${ENV_FILE}" in the world's folder and commit that, then run this again.`);
const urlProblem = apiUrlProblem();
if (urlProblem) fail(urlProblem);
const settings = readSettings(worldDir);
if ("problem" in settings) fail(formatProblem(settings.problem));

/** Read one line without echoing it: hidden typing on a terminal, plain reading from a pipe. */
function readSecret(prompt: string): Promise<string> {
  return new Promise((done) => {
    const stdin = process.stdin;
    let value = "";
    if (!stdin.isTTY) {
      stdin.on("data", (chunk) => (value += chunk));
      stdin.on("end", () => done(value.split("\n")[0].trim()));
      return;
    }
    process.stdout.write(prompt);
    stdin.setRawMode(true);
    stdin.setEncoding("utf8");
    const finish = (result: string | undefined) => {
      stdin.setRawMode(false);
      stdin.removeListener("data", onData);
      stdin.pause();
      process.stdout.write("\n");
      if (result === undefined) process.exit(130);
      done(result.trim());
    };
    const onData = (chunk: string) => {
      for (const ch of chunk) {
        if (ch === "\r" || ch === "\n" || ch === "\u0004") return finish(value);
        if (ch === "\u0003") return finish(undefined);
        if (ch === "\u007f" || ch === "\b") value = value.slice(0, -1);
        else if (ch >= " ") value += ch;
      }
    };
    stdin.on("data", onData);
  });
}

if (process.stdin.isTTY) {
  process.stdout.write(
    "Live image generation uses your Google Gemini API key.\n" +
      "Get one at https://aistudio.google.com/apikey (sign in, then \"Create API key\"), and copy it.\n" +
      `It will be checked with Google, then kept in ${ENV_FILE} in this world's folder, which git ignores.\n\n`,
  );
}
const key = await readSecret("Paste your Gemini API key (it won't show): ");
if (key === "") fail("no key given; nothing saved.");
if (!flags.has("--no-check")) {
  const problem = await keyProblem(key, settings.settings.imageModel);
  if (problem) fail(`the key didn't work (${problem}); nothing saved.`);
}
writeApiKey(worldDir, key);
process.stdout.write(`world-key: saved in ${ENV_FILE} (git-ignored, readable only by you). Live generation will use it.\n`);
