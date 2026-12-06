/** Every problem code world-check can report. Documented in docs/world-check.md. */
export type ProblemCode =
  | "purpose-missing"
  | "purpose-invalid-frontmatter"
  | "purpose-missing-field"
  | "schema-invalid"
  | "element-invalid-frontmatter"
  | "element-missing-field"
  | "element-invalid-field"
  | "element-wrong-type"
  | "element-unknown-subtype"
  | "element-unresolved-link"
  | "secret-malformed"
  | "secret-missing-audience"
  | "secret-unknown-audience"
  | "sparks-missing"
  | "sparks-not-last"
  | "inferred-marker"
  | "lfs-missing-tracking"
  | "ignore-missing-rule"
  | "settings-missing"
  | "settings-invalid"
  | "visual-missing-section"
  | "visual-unknown-section"
  | "visual-duplicate-section"
  | "visual-missing-prompt"
  | "visual-extra-prompt"
  | "visual-shape-missing"
  | "visual-material-invalid"
  | "visual-unexpected-file"
  | "reference-missing-image"
  | "reference-invalid-note"
  | "reference-unresolved-link"
  | "locked-missing-image"
  | "locked-missing-note"
  | "locked-invalid-note"
  | "locked-unknown-name"
  | "locked-derived-without-concept-art";

export interface Problem {
  /** Stable identifier of the defect class. */
  code: ProblemCode;
  /** Path relative to the world repo root. */
  file: string;
  /** The field at fault, when the problem is about one field. */
  field?: string;
  /** The 1-based line in `file`, when the problem is at one line. */
  line?: number;
  /** Human-readable explanation. */
  message: string;
  /** For a link that doesn't resolve: the files it could have meant, when there is more than one. */
  candidates?: string[];
}

export interface Report {
  ok: boolean;
  problems: Problem[];
  /** With --fix: the repairs made before checking. */
  fixed?: Problem[];
}

/** One readable line per problem, as the CLIs print them. */
export const formatProblem = (p: Problem) => `  [${p.code}] ${p.message}`;

/** A problem at one line of a file. */
export const problemAt = (code: ProblemCode, file: string, line: number, message: string): Problem => ({
  code,
  file,
  line,
  message: `${file}:${line}: ${message}`,
});
