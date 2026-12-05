import { sh } from "./shell.js";

export interface Verdict {
  criterion: string;
  pass: boolean;
  reason: string;
}

/**
 * Ask a model to judge a run against criteria a script can't check, such as "every canon fact
 * comes from the creator's notes". Sees the notes, the conversation and the files the run wrote.
 */
export function judge(criteria: string[], evidence: { notes: string; transcript: string; files: string }, model: string): Verdict[] {
  const prompt = `You are checking an AI agent's work in an automated test. Judge strictly, from the evidence only.

THE BRIEF (the creator's notes, everything they knew and wanted; or the task the agent was given):
<notes>
${evidence.notes}
</notes>

THE CONVERSATION between the agent and the creator, in order, then the agent's report and the GitHub issues:
<conversation>
${evidence.transcript}
</conversation>

THE FILES THE AGENT WROTE:
<files>
${evidence.files}
</files>

For each criterion below, decide pass or fail and give a one-sentence reason quoting the evidence.
${criteria.map((c, i) => `${i + 1}. ${c}`).join("\n")}

Reply with only a JSON array, one object per criterion, in order: [{"pass": true, "reason": "..."}]`;
  const result = sh("claude", ["-p", "--model", model, "--tools", "", "--setting-sources", "project", "--strict-mcp-config", "--no-session-persistence", "--settings", JSON.stringify({ autoMemoryEnabled: false })], {
    input: prompt,
  });
  const json = /\[[\s\S]*\]/.exec(result.stdout)?.[0];
  let answers: { pass?: unknown; reason?: unknown }[] = [];
  try {
    answers = json ? JSON.parse(json) : [];
  } catch {
    /* handled below: every criterion fails */
  }
  return criteria.map((criterion, i) => ({
    criterion,
    pass: answers[i]?.pass === true,
    reason: typeof answers[i]?.reason === "string" ? (answers[i].reason as string) : `the judge gave no verdict: ${result.stdout.slice(0, 300)}`,
  }));
}
