import type { Detected, PageSignals } from './types';

/**
 * Company and job title detection. Pure functions, no DOM access.
 * Order for each field:
 *   1. JSON-LD JobPosting
 *   2. og:site_name / og:title
 *   3. document.title patterns ("Role at Company", "Role - Company", "Role | Company")
 *   4. hostname (company only)
 */

const MAX_FIELD = 160;

const JOB_BOARD =
  /^(linkedin|indeed|glassdoor|handshake|wellfound|angellist|ziprecruiter|monster|simplyhired|greenhouse|lever|workday|ashby|smartrecruiters|icims|jobvite|builtin|dice)(\.[a-z]{2,3})?( jobs)?$/i;
const GENERIC_SEGMENT =
  /^(careers?|jobs?|job (board|openings?|application|posting|details?)|apply( now)?|home|current openings|open positions|join us|work with us)$/i;
const ROLE_WORD =
  /\b(engineer|developer|intern|internship|manager|analyst|designer|scientist|architect|specialist|associate|consultant|coordinator|director|administrator|researcher|technician|co-?op|programmer|lead|representative|assistant|officer|swe|sde)\b/i;
const SEPARATOR = /\s+[|·•–—-]\s+/;

/** Hosts where the first path segment is the company slug, such as jobs.lever.co/acme/123. */
const SLUG_HOSTS = /(^|\.)(greenhouse\.io|lever\.co|ashbyhq\.com|workable\.com|smartrecruiters\.com)$/i;
const HOST_NOISE = new Set(['www', 'jobs', 'careers', 'career', 'boards', 'job-boards', 'apply', 'hire', 'work']);

function clean(value: unknown): string {
  if (typeof value !== 'string') return '';
  const decoded = value
    .replace(/&amp;/gi, '&')
    .replace(/&lt;/gi, '<')
    .replace(/&gt;/gi, '>')
    .replace(/&quot;/gi, '"')
    .replace(/&#0?39;/g, "'");
  return decoded.replace(/\s+/g, ' ').trim().slice(0, MAX_FIELD);
}

function isNotACompany(name: string): boolean {
  return !name || JOB_BOARD.test(name) || GENERIC_SEGMENT.test(name);
}

function findJobPosting(node: unknown, depth = 0): Record<string, unknown> | null {
  if (!node || typeof node !== 'object' || depth > 4) return null;
  if (Array.isArray(node)) {
    for (const item of node) {
      const hit = findJobPosting(item, depth + 1);
      if (hit) return hit;
    }
    return null;
  }
  const obj = node as Record<string, unknown>;
  const type = obj['@type'];
  const types = Array.isArray(type) ? type : [type];
  if (types.includes('JobPosting')) return obj;
  return findJobPosting(obj['@graph'], depth + 1) ?? findJobPosting(obj['mainEntity'], depth + 1);
}

function orgName(value: unknown): string {
  if (typeof value === 'string') return clean(value);
  if (Array.isArray(value)) return orgName(value[0]);
  if (value && typeof value === 'object') return clean((value as Record<string, unknown>)['name']);
  return '';
}

export function fromJsonLd(blocks: unknown): Detected {
  const empty: Detected = { company: '', title: '' };
  if (!Array.isArray(blocks)) return empty;
  for (const block of blocks) {
    if (typeof block !== 'string') continue;
    let data: unknown;
    try {
      data = JSON.parse(block);
    } catch {
      continue;
    }
    const posting = findJobPosting(data);
    if (!posting) continue;
    return {
      company: orgName(posting['hiringOrganization']),
      title: clean(posting['title']) || clean(posting['name']),
    };
  }
  return empty;
}

interface ParsedTitle {
  role: string;
  company: string;
}

/** Split a page or og title into a role and, when the pattern allows, a company. */
export function parseTitle(raw: unknown): ParsedTitle {
  const text = clean(raw).replace(/^job application for\s+/i, '');
  if (!text) return { role: '', company: '' };

  const segments = text
    .split(SEPARATOR)
    .map((s) => s.trim())
    .filter((s) => /[\p{L}\p{N}]/u.test(s) && !JOB_BOARD.test(s) && !GENERIC_SEGMENT.test(s));
  const [first = '', second = ''] = segments;
  if (!first) return { role: '', company: '' };

  if (!second) {
    // LinkedIn: "Acme hiring Software Engineer in New York, NY"
    const hiring = first.match(/^(.+?)\s+hiring\s+(.+?)(?:\s+in\s+.+)?$/i);
    if (hiring) return { company: clean(hiring[1]), role: clean(hiring[2]) };
    // "Software Engineer at Acme"
    const at = first.match(/^(.+)\s+(?:at|@)\s+(.+)$/i);
    if (at) return { role: clean(at[1]), company: clean(at[2]) };
    return { role: first, company: '' };
  }

  // The order varies: "Role - Company" on most boards, "Company - Role" on Lever.
  if (!ROLE_WORD.test(first) && ROLE_WORD.test(second)) {
    return { role: second, company: first };
  }
  return { role: first, company: second };
}

/** Company from the hostname. Returns a slug-based name for common ATS hosts. */
export function companyFromUrl(url: string): string {
  let parsed: URL;
  try {
    parsed = new URL(url);
  } catch {
    return '';
  }
  const host = parsed.hostname.toLowerCase();
  if (!host) return '';
  if (SLUG_HOSTS.test(host)) {
    const slug = parsed.pathname.split('/').find(Boolean);
    if (slug && !/^(jobs?|embed|j)$/i.test(slug)) {
      let decoded = slug;
      try {
        decoded = decodeURIComponent(slug);
      } catch {
        // keep the raw slug
      }
      return decoded
        .split(/[-_]/)
        .filter(Boolean)
        .map((w) => w.charAt(0).toUpperCase() + w.slice(1))
        .join(' ');
    }
  }
  const labels = host.split('.');
  while (labels.length > 2 && HOST_NOISE.has(labels[0] as string)) labels.shift();
  return labels.join('.');
}

export function detect(signals: Partial<PageSignals> | null | undefined): Detected {
  try {
    const s = signals ?? {};
    const ld = fromJsonLd(s.jsonLd);
    const og = parseTitle(s.ogTitle);
    const doc = parseTitle(s.title);
    const siteName = clean(s.ogSiteName);

    const company =
      ld.company ||
      (isNotACompany(siteName) ? '' : siteName) ||
      og.company ||
      doc.company ||
      companyFromUrl(typeof s.url === 'string' ? s.url : '');
    const title = ld.title || og.role || doc.role;
    return { company, title };
  } catch {
    return { company: '', title: '' };
  }
}
