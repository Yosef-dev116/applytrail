import { BRAND_SLUG } from './brand';
import { collectPageSignals } from './collect';
import { jobsToCsv } from './csv';
import { detect } from './detect';
import {
  countByStatus,
  deleteJob,
  exportBackup,
  filterJobs,
  loadJobs,
  mergeImport,
  parseBackup,
  saveJobs,
  todayString,
  updateJob,
  upsertCapture,
  type Filter,
} from './store';
import { STATUSES, type Job, type PageSignals } from './types';
import { hostnameOf, isSavableUrl } from './url';

const $ = <T extends HTMLElement>(id: string): T => {
  const el = document.getElementById(id);
  if (!el) throw new Error(`Missing element #${id}`);
  return el as T;
};

const state = { jobs: [] as Job[], query: '', filter: 'All' as Filter, open: new Set<string>() };

const saveButton = $<HTMLButtonElement>('save');
const message = $('message');
const search = $<HTMLInputElement>('search');
const chips = $('chips');
const list = $('list');
const empty = $('empty');

function say(text: string, kind: 'ok' | 'error' = 'ok'): void {
  message.textContent = text;
  message.dataset['kind'] = kind;
}

async function persist(jobs: Job[]): Promise<void> {
  state.jobs = jobs;
  await saveJobs(jobs);
  render();
}

function formatDate(iso: string): string {
  const [y, m, d] = iso.split('-').map(Number);
  if (!y || !m || !d) return iso;
  return new Date(y, m - 1, d).toLocaleDateString(undefined, { month: 'short', day: 'numeric' });
}

function el<K extends keyof HTMLElementTagNameMap>(
  tag: K,
  props: Partial<HTMLElementTagNameMap[K]> & { className?: string } = {},
  ...children: (Node | string)[]
): HTMLElementTagNameMap[K] {
  const node = Object.assign(document.createElement(tag), props);
  node.append(...children);
  return node;
}

function renderChips(): void {
  const counts = countByStatus(state.jobs);
  const filters: Filter[] = ['All', ...STATUSES];
  chips.replaceChildren(
    ...filters.map((f) => {
      const button = el('button', { type: 'button', className: 'chip' });
      button.dataset['focus'] = `chip:${f}`;
      button.setAttribute('aria-pressed', String(state.filter === f));
      button.append(f, el('span', { className: 'count', textContent: String(counts[f]) }));
      button.addEventListener('click', () => {
        state.filter = f;
        render();
      });
      return button;
    }),
  );
}

function renderCard(job: Job): HTMLLIElement {
  const label = [job.company, job.title].filter(Boolean).join(', ') || job.hostname;
  const li = el('li', { className: `card status-${job.status.toLowerCase()}` });
  li.dataset['id'] = job.id;

  const link = el('a', { href: job.url, target: '_blank', rel: 'noreferrer noopener', textContent: job.title || job.pageTitle || job.url });
  const meta = [job.hostname, `Saved ${formatDate(job.savedDate)}`];
  if (job.appliedDate) meta.push(`Applied ${formatDate(job.appliedDate)}`);

  const select = el('select', { id: `status-${job.id}` });
  select.dataset['focus'] = `${job.id}:status`;
  for (const s of STATUSES) select.append(el('option', { value: s, textContent: s, selected: s === job.status }));
  select.addEventListener('change', () => {
    const status = STATUSES.find((s) => s === select.value);
    if (status) void persist(updateJob(state.jobs, job.id, { status }));
  });

  const top = el(
    'div',
    { className: 'card-main' },
    el(
      'div',
      { className: 'card-text' },
      el('p', { className: 'company', textContent: job.company || job.hostname }),
      el('p', { className: 'title' }, link),
      el('p', { className: 'meta', textContent: meta.join(' · ') }),
    ),
    el(
      'div',
      { className: 'card-status' },
      el('label', { className: 'visually-hidden', htmlFor: select.id, textContent: `Status for ${label}` }),
      select,
    ),
  );

  const details = el('details', { open: state.open.has(job.id) });
  details.addEventListener('toggle', () => {
    if (details.open) state.open.add(job.id);
    else state.open.delete(job.id);
  });
  const summary = el('summary', { textContent: 'Edit and notes' });
  summary.dataset['focus'] = `${job.id}:summary`;

  const company = el('input', { id: `company-${job.id}`, type: 'text', value: job.company, maxLength: 300 });
  const title = el('input', { id: `title-${job.id}`, type: 'text', value: job.title, maxLength: 300 });
  const notes = el('textarea', { id: `notes-${job.id}`, rows: 3, value: job.notes, maxLength: 20000 });
  const field = (text: string, control: HTMLElement) =>
    el('div', { className: 'field' }, el('label', { htmlFor: control.id, textContent: text }), control);

  const del = el('button', { type: 'button', className: 'danger', textContent: 'Delete' });
  let armed: number | undefined;
  del.addEventListener('click', () => {
    if (armed === undefined) {
      del.textContent = 'Confirm delete';
      del.setAttribute('aria-label', `Confirm delete ${label}`);
      armed = window.setTimeout(() => {
        armed = undefined;
        del.textContent = 'Delete';
        del.removeAttribute('aria-label');
      }, 4000);
      return;
    }
    window.clearTimeout(armed);
    state.open.delete(job.id);
    say(`Deleted ${label}.`);
    void persist(deleteJob(state.jobs, job.id));
  });

  const form = el(
    'form',
    { className: 'edit' },
    field('Company', company),
    field('Job title', title),
    field('Notes', notes),
    el(
      'div',
      { className: 'row' },
      el('button', { type: 'submit', textContent: 'Save changes' }),
      del,
    ),
  );
  form.addEventListener('submit', (event) => {
    event.preventDefault();
    say(`Saved changes to ${label}.`);
    void persist(
      updateJob(state.jobs, job.id, { company: company.value.trim(), title: title.value.trim(), notes: notes.value }),
    );
  });

  details.append(summary, form);
  li.append(top, details);
  return li;
}

function renderEmpty(visible: Job[]): void {
  const none = state.jobs.length === 0;
  empty.hidden = visible.length > 0;
  if (visible.length > 0) return;
  $('empty-title').textContent = none ? 'Nothing saved yet' : 'No matches';
  $('empty-text').textContent = none
    ? 'Open a job posting and press "Save this page". It shows up here.'
    : 'Try a different search or choose another status.';
}

function render(): void {
  const focusKey = (document.activeElement as HTMLElement | null)?.dataset?.['focus'];
  const visible = filterJobs(state.jobs, state.query, state.filter);
  renderChips();
  list.replaceChildren(...visible.map(renderCard));
  renderEmpty(visible);
  if (focusKey) document.querySelector<HTMLElement>(`[data-focus="${CSS.escape(focusKey)}"]`)?.focus();
}

async function captureActiveTab(): Promise<PageSignals | null> {
  const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
  if (!tab?.id || !isSavableUrl(tab.url)) return null;
  try {
    const [result] = await chrome.scripting.executeScript({ target: { tabId: tab.id }, func: collectPageSignals });
    if (result?.result) return result.result as PageSignals;
  } catch {
    // The page blocks scripts, for example the Chrome Web Store. Use what the tab gives us.
  }
  return { url: tab.url, title: tab.title ?? '', jsonLd: [], ogSiteName: '', ogTitle: '' };
}

async function onSave(): Promise<void> {
  saveButton.disabled = true;
  try {
    const signals = await captureActiveTab();
    if (!signals || !isSavableUrl(signals.url)) {
      say('This page cannot be saved. Open a job posting on a web page and try again.', 'error');
      return;
    }
    const found = detect(signals);
    const result = upsertCapture(state.jobs, {
      url: signals.url,
      title: found.title || signals.title,
      company: found.company,
      pageTitle: signals.title,
    });
    state.filter = 'All';
    state.query = '';
    search.value = '';
    await persist(result.jobs);
    const name = [result.job.company, result.job.title].filter(Boolean).join(', ') || hostnameOf(result.job.url);
    say(result.created ? `Saved: ${name}` : `Already saved. Updated: ${name}`);
  } catch (error) {
    say(`Could not save this page. ${error instanceof Error ? error.message : ''}`.trim(), 'error');
  } finally {
    saveButton.disabled = false;
  }
}

function download(filename: string, text: string, type: string): void {
  const url = URL.createObjectURL(new Blob([text], { type }));
  const a = el('a', { href: url, download: filename });
  document.body.append(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 5000);
}

async function onImport(file: File): Promise<void> {
  try {
    const imported = parseBackup(await file.text());
    const merged = mergeImport(state.jobs, imported);
    await persist(merged.jobs);
    say(`Restored ${merged.added} new and ${merged.replaced} updated.`);
  } catch (error) {
    say(error instanceof Error ? error.message : 'Could not read this file.', 'error');
  }
}

async function init(): Promise<void> {
  state.jobs = await loadJobs();
  saveButton.addEventListener('click', () => void onSave());
  search.addEventListener('input', () => {
    state.query = search.value;
    render();
  });
  const today = todayString();
  $('export-csv').addEventListener('click', () => {
    download(`${BRAND_SLUG}-jobs-${today}.csv`, jobsToCsv(state.jobs), 'text/csv;charset=utf-8');
    say(`Exported ${state.jobs.length} jobs to CSV.`);
  });
  $('export-json').addEventListener('click', () => {
    download(`${BRAND_SLUG}-backup-${today}.json`, exportBackup(state.jobs), 'application/json');
    say(`Backed up ${state.jobs.length} jobs.`);
  });
  const file = $<HTMLInputElement>('import-file');
  $('import-json').addEventListener('click', () => file.click());
  file.addEventListener('change', () => {
    const chosen = file.files?.[0];
    file.value = '';
    if (chosen) void onImport(chosen);
  });
  render();
}

void init();
