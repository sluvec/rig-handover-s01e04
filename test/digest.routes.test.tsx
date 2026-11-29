import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { createApp } from '../src/app.js';
import type { RigConfig } from '../src/config.js';

type DigestJson = { rows: { job: string }[]; badLines: number };

const FIXTURE_JOBS = ['rig/rotate-logs', 'lane/sync', 'fixtures/refresh', 'notes/backup', 'digest/render'];

const BAD_NIGHT_LINES = [
  '{"at":"2026-10-31T00:00:01+01:00","job":"x/y","status":"ok","owner":"rook"}',
  '{"at":"2026-10-31T00:30:01+01:00","job":"x/y","status":"ok","owner":"rook"}',
  '{"at":"2026-10-31T01:00:00+01:00","job":"x/y"',
].join('\n');

let runsDir: string;
let config: RigConfig;

beforeAll(() => {
  // Copy the real night; never write into the repo's runs/ directory.
  const realNight = fs.readFileSync(path.join('runs', '2026-10-28.jsonl'), 'utf8');
  runsDir = fs.mkdtempSync(path.join(os.tmpdir(), 'rig-runs-'));
  fs.writeFileSync(path.join(runsDir, '2026-10-28.jsonl'), realNight);
  fs.writeFileSync(path.join(runsDir, '2026-10-30.jsonl'), '');
  fs.writeFileSync(path.join(runsDir, '2026-10-31.jsonl'), BAD_NIGHT_LINES + '\n');
  config = {
    adapter: 'shim',
    installed: '2026-10-29T14:06:00+01:00',
    beatEverySeconds: 60,
    runsDir,
  };
});

afterAll(() => {
  fs.rmSync(runsDir, { recursive: true, force: true });
});

describe('digest page (/digest/:night)', () => {
  it('renders each job of the night, with a warn marker', async () => {
    const res = await createApp(config).request('/digest/2026-10-28');
    const html = await res.text();
    expect(res.status).toBe(200);
    for (const job of FIXTURE_JOBS) {
      expect(html).toContain(job);
    }
    expect(html).toContain('class="warn"');
  });

  it('404s a night with no file', async () => {
    const res = await createApp(config).request('/digest/2026-11-01');
    expect(res.status).toBe(404);
  });

  it('says "nothing ran" for an empty night', async () => {
    const res = await createApp(config).request('/digest/2026-10-30');
    expect(res.status).toBe(200);
    expect(await res.text()).toContain('nothing ran');
  });

  it('renders a night with a bad line and keeps its valid rows', async () => {
    const res = await createApp(config).request('/digest/2026-10-31');
    expect(res.status).toBe(200);
    expect(await res.text()).toContain('x/y');
  });
});

describe('digest JSON (/api/digest/:night)', () => {
  it('404s a night with no file', async () => {
    const res = await createApp(config).request('/api/digest/2026-11-01');
    expect(res.status).toBe(404);
  });

  it('returns no rows for an empty night', async () => {
    const res = await createApp(config).request('/api/digest/2026-10-30');
    expect(res.status).toBe(200);
    const body = (await res.json()) as DigestJson;
    expect(body.rows).toEqual([]);
  });

  it('counts the bad line and keeps the valid rows', async () => {
    const res = await createApp(config).request('/api/digest/2026-10-31');
    expect(res.status).toBe(200);
    const body = (await res.json()) as DigestJson;
    expect(body.badLines).toBe(1);
    expect(body.rows.length).toBe(1);
  });

  it('lists the night\'s jobs sorted by name', async () => {
    const res = await createApp(config).request('/api/digest/2026-10-28');
    expect(res.status).toBe(200);
    const body = (await res.json()) as DigestJson;
    const jobs = body.rows.map((r) => r.job);
    expect(jobs).toEqual([...FIXTURE_JOBS].sort());
  });

  it('lists the jobs in the same order as the page', async () => {
    const json = (await (await createApp(config).request('/api/digest/2026-10-28')).json()) as DigestJson;
    const html = await (await createApp(config).request('/digest/2026-10-28')).text();
    const jobsInPageOrder = FIXTURE_JOBS.map((job) => ({ job, at: html.indexOf(job) }))
      .sort((a, b) => a.at - b.at)
      .map((x) => x.job);
    expect(json.rows.map((r) => r.job)).toEqual(jobsInPageOrder);
  });
});
