import { type Callout, onlyTrailingAfter, readBody, readCallouts } from "./body.js";
import { type Problem, problemAt } from "./problems.js";

/** Check an element's body against the perspective conventions: secret callouts and the closing sparks callout. */
export function checkPerspective(file: string, markdown: string): Problem[] {
  const body = readBody(markdown);
  const callouts = readCallouts(body);
  const problems: Problem[] = [];
  const report: Reporter = (code, index, message) => problems.push(problemAt(code, file, index + 1, message));

  const secrets = callouts.filter((c) => c.type === "secret");
  // Text that mentions [!secret] but isn't a callout header would show the truth as plain prose.
  body.lines.forEach((line, i) => {
    if (/\[!secret/i.test(line) && !secrets.some((s) => s.start === i)) {
      report("secret-malformed", i, 'this isn\'t a secret callout. Start a new blockquote with "> [!secret] audience: gm".');
    }
  });
  for (const secret of secrets) checkSecret(secret, report);

  const sparks = callouts.filter((c) => c.type === "sparks" && c.depth === 1).at(-1);
  if (!sparks) {
    problems.push({ code: "sparks-missing", file, message: `${file}: must end with a "> [!sparks]" callout of about five questions.` });
  } else if (!onlyTrailingAfter(body, sparks.end)) {
    report("sparks-not-last", sparks.start, "the sparks callout must be the last thing in the element.");
  }
  return problems;
}

/** gm, players, or reader-after-<point>, where <point> is a kebab-case marker such as chapter-12. Case doesn't matter. */
const AUDIENCE = /^(?:gm|players|reader-after-[a-z0-9][a-z0-9-]*)$/;
const NO_AUDIENCE = 'this secret has no audience. Write "> [!secret] audience: gm".';

type Reporter = (code: Problem["code"], index: number, message: string) => void;

function checkSecret(callout: Callout, report: Reporter): void {
  if (callout.content.every((l) => l.trim() === "")) {
    report("secret-malformed", callout.start, "this secret callout is empty. Put the truth on the lines below it.");
  }
  const match = /^audience:\s*(.*)$/i.exec(callout.title);
  if (callout.title !== "" && !match) {
    report("secret-malformed", callout.start, `can't read "${callout.title}". Write "audience: gm", "players" or "reader-after-<point>".`);
    return;
  }
  const audiences = (match?.[1] ?? "").split(",").map((a) => a.trim()).filter((a) => a !== "");
  if (audiences.length === 0) {
    report("secret-missing-audience", callout.start, NO_AUDIENCE);
    return;
  }
  const unknown = audiences.filter((a) => !AUDIENCE.test(a.toLowerCase()));
  if (unknown.length > 0) {
    report(
      "secret-unknown-audience",
      callout.start,
      `unknown audience ${unknown.map((a) => `"${a}"`).join(", ")}. Use gm, players or reader-after-<point>.`,
    );
  }
}
