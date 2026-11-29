// Reader contract for the morning digest (plan.md § 1). Types only; the reader lives elsewhere.

// Status of one run, as written in the log's `status` field.
export type RunStatus = 'ok' | 'retry' | 'fail';

// One job's night, folded from its valid log lines.
// Times are the raw `at` strings from the log, offset kept, never converted.
export type DigestRow = {
  job: string;
  // `null` when the log says so; the row is kept and shown with `—` as owner.
  owner: string | null;
  // Valid lines for this job.
  runs: number;
  // Lines for this job with status `retry`.
  retries: number;
  // Status of the job's last line.
  lastStatus: RunStatus;
  // Most recent `error` seen for this job (a retry that later went ok keeps it); `null` if none.
  lastError: string | null;
  // `at` of the job's first line.
  firstAt: string;
  // `at` of the job's last line.
  lastAt: string;
};

// Valid log lines by status. Bad lines are not counted here.
export type NightCounts = { ok: number; retry: number; fail: number };

// One night's run log, read.
export type Night = {
  // The night, `YYYY-MM-DD`, as in `runs/<night>.jsonl`.
  night: string;
  // One row per job, sorted by job. Empty for an empty file ("nothing ran").
  rows: DigestRow[];
  // Lines that didn't parse. Counted, never thrown.
  badLines: number;
  counts: NightCounts;
};

// Reads `<runsDir>/<night>.jsonl`. `null` means no file for that night (404);
// an empty file gives a Night with `rows: []`.
export type ReadNight = (runsDir: string, night: string) => Night | null;
