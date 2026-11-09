import { describe, expect, it } from 'vitest';
import {
  countByStatus,
  deleteJob,
  exportBackup,
  filterJobs,
  mergeImport,
  parseBackup,
  todayString,
  updateJob,
  upsertCapture,
} from '../src/store';

const day1 = new Date(2026, 0, 5, 10);
const day2 = new Date(2026, 0, 9, 10);
let n = 0;
const id = () => `id-${++n}`;
const cap = (url: string, over = {}) => ({ url, title: 'Engineer', company: 'Acme', pageTitle: 'Engineer at Acme', ...over });

describe('upsertCapture', () => {
  it('creates a Saved job with today as the saved date', () => {
    const r = upsertCapture([], cap('https://x.test/jobs/1?utm_source=a#h'), day1, id);
    expect(r.created).toBe(true);
    expect(r.job).toMatchObject({ url: 'https://x.test/jobs/1', status: 'Saved', savedDate: '2026-01-05', appliedDate: '', hostname: 'x.test' });
  });

  it('updates instead of duplicating, keeping status, notes and dates', () => {
    const first = upsertCapture([], cap('https://x.test/jobs/1'), day1, id);
    const edited = updateJob(first.jobs, first.job.id, { status: 'Applied', notes: 'sent', company: 'My edit' }, day1);
    const again = upsertCapture(edited, cap('https://x.test/jobs/1/?utm_campaign=z#apply', { pageTitle: 'New title' }), day2, id);
    expect(again.created).toBe(false);
    expect(again.jobs).toHaveLength(1);
    expect(again.job).toMatchObject({ status: 'Applied', notes: 'sent', company: 'My edit', pageTitle: 'New title', savedDate: '2026-01-05', appliedDate: '2026-01-05' });
    expect(again.job.updatedAt).toBe(day2.getTime());
  });

  it('fills an empty company or title on re-save', () => {
    const first = upsertCapture([], cap('https://x.test/a', { company: '', title: '' }), day1, id);
    const again = upsertCapture(first.jobs, cap('https://x.test/a'), day2, id);
    expect(again.job).toMatchObject({ company: 'Acme', title: 'Engineer' });
  });

  it('puts new jobs first', () => {
    const a = upsertCapture([], cap('https://x.test/a'), day1, id);
    const b = upsertCapture(a.jobs, cap('https://x.test/b'), day1, id);
    expect(b.jobs.map((j) => j.url)).toEqual(['https://x.test/b', 'https://x.test/a']);
  });
});

describe('updateJob', () => {
  const start = upsertCapture([], cap('https://x.test/a'), day1, id);
  it('sets the applied date when status becomes Applied', () => {
    const jobs = updateJob(start.jobs, start.job.id, { status: 'Applied' }, day2);
    expect(jobs[0]?.appliedDate).toBe('2026-01-09');
  });
  it('does not set it for other statuses', () => {
    const jobs = updateJob(start.jobs, start.job.id, { status: 'Interviewing' }, day2);
    expect(jobs[0]?.appliedDate).toBe('');
  });
  it('does not overwrite an existing applied date', () => {
    const a = updateJob(start.jobs, start.job.id, { status: 'Applied' }, day1);
    const b = updateJob(updateJob(a, start.job.id, { status: 'Rejected' }, day2), start.job.id, { status: 'Applied' }, day2);
    expect(b[0]?.appliedDate).toBe('2026-01-05');
  });
  it('edits notes without touching other jobs', () => {
    const two = upsertCapture(start.jobs, cap('https://x.test/b'), day1, id);
    const jobs = updateJob(two.jobs, start.job.id, { notes: 'call Tuesday' }, day2);
    expect(jobs.find((j) => j.id === start.job.id)?.notes).toBe('call Tuesday');
    expect(jobs.find((j) => j.id === two.job.id)?.notes).toBe('');
  });
  it('deletes', () => {
    expect(deleteJob(start.jobs, start.job.id)).toEqual([]);
  });
});

describe('counts and filters', () => {
  let jobs = upsertCapture([], cap('https://x.test/a', { company: 'Acme', title: 'Backend' }), day1, id).jobs;
  jobs = upsertCapture(jobs, cap('https://y.test/b', { company: 'Globex', title: 'Frontend' }), day1, id).jobs;
  jobs = upsertCapture(jobs, cap('https://z.test/c', { company: 'Initech', title: 'Data' }), day1, id).jobs;
  jobs = updateJob(jobs, jobs[0]?.id ?? '', { status: 'Offer', notes: 'Great team' }, day1);
  jobs = updateJob(jobs, jobs[1]?.id ?? '', { status: 'Applied' }, day1);

  it('counts per status', () => {
    expect(countByStatus(jobs)).toEqual({ All: 3, Saved: 1, Applied: 1, Interviewing: 0, Offer: 1, Rejected: 0 });
  });
  it('filters by status', () => {
    expect(filterJobs(jobs, '', 'Offer').map((j) => j.company)).toEqual(['Initech']);
  });
  it('searches company, title, notes and host, case-insensitively', () => {
    expect(filterJobs(jobs, 'glob', 'All')).toHaveLength(1);
    expect(filterJobs(jobs, 'FRONTEND', 'All')).toHaveLength(1);
    expect(filterJobs(jobs, 'great team', 'All')).toHaveLength(1);
    expect(filterJobs(jobs, 'x.test', 'All')).toHaveLength(1);
    expect(filterJobs(jobs, 'nothing', 'All')).toHaveLength(0);
  });
  it('combines search and status', () => {
    expect(filterJobs(jobs, 'glob', 'Offer')).toHaveLength(0);
  });
});

describe('todayString', () => {
  it('uses the local date with zero padding', () => {
    expect(todayString(new Date(2026, 2, 4, 23, 59))).toBe('2026-03-04');
  });
});

describe('JSON backup', () => {
  const source = upsertCapture([], cap('https://x.test/a'), day1, id).jobs;

  it('round-trips', () => {
    expect(parseBackup(exportBackup(source, day1))).toEqual(source);
  });
  it('accepts a bare array too', () => {
    expect(parseBackup(JSON.stringify(source))).toEqual(source);
  });
  it('rejects non-JSON and wrong shapes with readable errors', () => {
    expect(() => parseBackup('nope')).toThrow(/not valid JSON/);
    expect(() => parseBackup('{"a":1}')).toThrow(/does not look like a backup/);
    expect(() => parseBackup('{"jobs":[1,null,{"x":1}]}')).toThrow(/No usable entries/);
  });
  it('sanitizes entries: unknown status, bad dates, extra fields', () => {
    const [job] = parseBackup(
      JSON.stringify({ jobs: [{ url: 'https://q.test/1?utm_x=1', status: 'Hacked', savedDate: 'yesterday', title: 5, __proto__: { x: 1 }, evil: '<img>' }] }),
    );
    expect(job).toMatchObject({ url: 'https://q.test/1', status: 'Saved', savedDate: '', title: '' });
    expect(job).not.toHaveProperty('evil');
  });
  it('merges: same URL is replaced and keeps the local id, others are added', () => {
    const imported = parseBackup(JSON.stringify({ jobs: [{ id: 'other', url: 'https://x.test/a', status: 'Offer', title: 'T' }, { url: 'https://n.test/1' }] }));
    const merged = mergeImport(source, imported);
    expect(merged).toMatchObject({ added: 1, replaced: 1 });
    expect(merged.jobs).toHaveLength(2);
    expect(merged.jobs.find((j) => j.url === 'https://x.test/a')).toMatchObject({ id: source[0]?.id, status: 'Offer' });
  });
});
