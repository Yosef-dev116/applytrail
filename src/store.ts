import { BRAND_SLUG } from './brand';
import { hostnameOf, normalizeUrl } from './url';
import { STATUSES, type Job, type Status } from './types';

export interface Capture {
  url: string;
  title: string;
  company: string;
  pageTitle: string;
}

/** Local date as YYYY-MM-DD. */
export function todayString(now: Date = new Date()): string {
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export interface UpsertResult {
  jobs: Job[];
  job: Job;
  created: boolean;
}

/**
 * Add a captured page, or update the existing entry for the same normalized URL.
 * An update keeps status, notes, dates, and any company or title the user already has.
 */
export function upsertCapture(
  jobs: readonly Job[],
  capture: Capture,
  now: Date = new Date(),
  makeId: () => string = () => crypto.randomUUID(),
): UpsertResult {
  const url = normalizeUrl(capture.url);
  const index = jobs.findIndex((j) => j.url === url);
  if (index >= 0) {
    const old = jobs[index] as Job;
    const job: Job = {
      ...old,
      company: old.company || capture.company,
      title: old.title || capture.title,
      pageTitle: capture.pageTitle || old.pageTitle,
      updatedAt: now.getTime(),
    };
    const next = [...jobs];
    next[index] = job;
    return { jobs: next, job, created: false };
  }
  const job: Job = {
    id: makeId(),
    url,
    title: capture.title,
    company: capture.company,
    hostname: hostnameOf(url),
    pageTitle: capture.pageTitle,
    status: 'Saved',
    notes: '',
    savedDate: todayString(now),
    appliedDate: '',
    updatedAt: now.getTime(),
  };
  return { jobs: [job, ...jobs], job, created: true };
}

export type JobPatch = Partial<Pick<Job, 'title' | 'company' | 'notes' | 'status'>>;

/** Apply an edit. Moving to Applied sets the applied date once. */
export function updateJob(jobs: readonly Job[], id: string, patch: JobPatch, now: Date = new Date()): Job[] {
  return jobs.map((job) => {
    if (job.id !== id) return job;
    const next: Job = { ...job, ...patch, updatedAt: now.getTime() };
    if (patch.status === 'Applied' && job.status !== 'Applied' && !job.appliedDate) {
      next.appliedDate = todayString(now);
    }
    return next;
  });
}

export function deleteJob(jobs: readonly Job[], id: string): Job[] {
  return jobs.filter((j) => j.id !== id);
}

export type Filter = Status | 'All';

export function countByStatus(jobs: readonly Job[]): Record<Filter, number> {
  const counts = { All: jobs.length } as Record<Filter, number>;
  for (const s of STATUSES) counts[s] = 0;
  for (const j of jobs) counts[j.status] += 1;
  return counts;
}

export function filterJobs(jobs: readonly Job[], query: string, status: Filter): Job[] {
  const q = query.trim().toLowerCase();
  return jobs.filter((j) => {
    if (status !== 'All' && j.status !== status) return false;
    if (!q) return true;
    return [j.company, j.title, j.notes, j.hostname, j.url].some((f) => f.toLowerCase().includes(q));
  });
}

// ---- Backup (JSON) ----

export const BACKUP_FORMAT = `${BRAND_SLUG}-backup`;

export function exportBackup(jobs: readonly Job[], now: Date = new Date()): string {
  return JSON.stringify({ format: BACKUP_FORMAT, version: 1, exportedAt: now.toISOString(), jobs }, null, 2);
}

function str(value: unknown, max: number): string {
  return typeof value === 'string' ? value.slice(0, max) : '';
}

const DATE = /^\d{4}-\d{2}-\d{2}$/;

/** Validate one record from a backup. Returns null if it is unusable. */
function sanitizeJob(raw: unknown, fallbackNow: number): Job | null {
  if (!raw || typeof raw !== 'object') return null;
  const r = raw as Record<string, unknown>;
  const url = normalizeUrl(str(r['url'], 2048));
  if (!url) return null;
  const status = STATUSES.find((s) => s === r['status']) ?? 'Saved';
  const saved = str(r['savedDate'], 10);
  const applied = str(r['appliedDate'], 10);
  return {
    id: str(r['id'], 100) || crypto.randomUUID(),
    url,
    title: str(r['title'], 300),
    company: str(r['company'], 300),
    hostname: hostnameOf(url),
    pageTitle: str(r['pageTitle'], 500),
    status,
    notes: str(r['notes'], 20000),
    savedDate: DATE.test(saved) ? saved : '',
    appliedDate: DATE.test(applied) ? applied : '',
    updatedAt: typeof r['updatedAt'] === 'number' && Number.isFinite(r['updatedAt']) ? r['updatedAt'] : fallbackNow,
  };
}

/** Parse a backup file. Throws an Error with a readable message if the file is not a backup. */
export function parseBackup(text: string, now: Date = new Date()): Job[] {
  let data: unknown;
  try {
    data = JSON.parse(text);
  } catch {
    throw new Error('This file is not valid JSON.');
  }
  const list = Array.isArray(data) ? data : (data as { jobs?: unknown } | null)?.jobs;
  if (!Array.isArray(list)) throw new Error('This file does not look like a backup.');
  const jobs = list.map((item) => sanitizeJob(item, now.getTime())).filter((j): j is Job => j !== null);
  if (list.length > 0 && jobs.length === 0) throw new Error('No usable entries found in this file.');
  return jobs;
}

/** Merge imported jobs into the list. An imported entry replaces an entry with the same URL. */
export function mergeImport(existing: readonly Job[], imported: readonly Job[]): { jobs: Job[]; added: number; replaced: number } {
  const byUrl = new Map(existing.map((j) => [j.url, j] as const));
  let added = 0;
  let replaced = 0;
  for (const job of imported) {
    const old = byUrl.get(job.url);
    if (old) {
      replaced += 1;
      byUrl.set(job.url, { ...job, id: old.id });
    } else {
      added += 1;
      byUrl.set(job.url, job);
    }
  }
  return { jobs: [...byUrl.values()], added, replaced };
}

// ---- chrome.storage.local ----

const KEY = 'jobs';

export async function loadJobs(): Promise<Job[]> {
  const data = await chrome.storage.local.get(KEY);
  const stored: unknown = data[KEY];
  return Array.isArray(stored) ? (stored as Job[]) : [];
}

export async function saveJobs(jobs: readonly Job[]): Promise<void> {
  await chrome.storage.local.set({ [KEY]: jobs });
}
