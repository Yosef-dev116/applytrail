import { describe, expect, it } from 'vitest';
import { companyFromUrl, detect, fromJsonLd, parseTitle } from '../src/detect';

const base = { url: '', title: '', jsonLd: [] as string[], ogSiteName: '', ogTitle: '' };

describe('JSON-LD JobPosting', () => {
  it('reads company and title from a plain object', () => {
    const ld = JSON.stringify({
      '@context': 'https://schema.org',
      '@type': 'JobPosting',
      title: 'Backend Engineer',
      hiringOrganization: { '@type': 'Organization', name: 'Northwind Labs' },
    });
    expect(detect({ ...base, jsonLd: [ld], title: 'Something else - Wrong Co' })).toEqual({
      company: 'Northwind Labs',
      title: 'Backend Engineer',
    });
  });

  it('finds a posting inside @graph and an array type', () => {
    const ld = JSON.stringify({
      '@graph': [
        { '@type': 'WebSite', name: 'Site' },
        { '@type': ['Thing', 'JobPosting'], title: 'Data Analyst', hiringOrganization: 'Contoso' },
      ],
    });
    expect(fromJsonLd([ld])).toEqual({ company: 'Contoso', title: 'Data Analyst' });
  });

  it('skips invalid blocks and non-job blocks, then uses a later valid one', () => {
    const good = JSON.stringify([{ '@type': 'JobPosting', title: 'QA Intern', hiringOrganization: [{ name: 'Fabrikam' }] }]);
    expect(fromJsonLd(['{not json', JSON.stringify({ '@type': 'Organization' }), good])).toEqual({
      company: 'Fabrikam',
      title: 'QA Intern',
    });
  });

  it('decodes common HTML entities and collapses whitespace', () => {
    const ld = JSON.stringify({ '@type': 'JobPosting', title: '  R&amp;D   Engineer ', hiringOrganization: { name: 'A &amp; B' } });
    expect(fromJsonLd([ld])).toEqual({ company: 'A & B', title: 'R&D Engineer' });
  });

  it('keeps JSON-LD company when the title is missing and falls back for the title', () => {
    const ld = JSON.stringify({ '@type': 'JobPosting', hiringOrganization: { name: 'Initech' } });
    expect(detect({ ...base, jsonLd: [ld], title: 'Support Engineer - Initech' })).toEqual({
      company: 'Initech',
      title: 'Support Engineer',
    });
  });
});

describe('LinkedIn-style pages', () => {
  it('parses "Role at Company | LinkedIn"', () => {
    const r = detect({ ...base, url: 'https://www.linkedin.com/jobs/view/123', title: 'Software Engineer Intern at Acme | LinkedIn', ogSiteName: 'LinkedIn' });
    expect(r).toEqual({ company: 'Acme', title: 'Software Engineer Intern' });
  });

  it('parses "Company hiring Role in Location | LinkedIn"', () => {
    const r = detect({
      ...base,
      title: '(3) Acme hiring Junior Developer in New York, NY | LinkedIn',
      ogTitle: 'Acme hiring Junior Developer in New York, NY | LinkedIn',
      ogSiteName: 'LinkedIn',
    });
    expect(r.company).toContain('Acme');
    expect(r.title).toBe('Junior Developer');
  });

  it('never reports the job board as the company', () => {
    const r = detect({ ...base, url: 'https://www.linkedin.com/jobs/view/1', title: 'Analyst | LinkedIn', ogSiteName: 'LinkedIn' });
    expect(r.company).toBe('linkedin.com');
    expect(r.title).toBe('Analyst');
  });
});

describe('Greenhouse and Lever style pages', () => {
  it('Greenhouse: "Job Application for Role at Company" with og:title as the role', () => {
    const r = detect({
      ...base,
      url: 'https://boards.greenhouse.io/acme/jobs/4567',
      title: 'Job Application for Platform Engineer at Acme Corp',
      ogTitle: 'Platform Engineer',
    });
    expect(r).toEqual({ company: 'Acme Corp', title: 'Platform Engineer' });
  });

  it('Lever: "Company - Role" is detected as company then role', () => {
    const r = detect({ ...base, url: 'https://jobs.lever.co/globex/abc', title: 'Globex - Software Engineer, Infrastructure' });
    expect(r).toEqual({ company: 'Globex', title: 'Software Engineer, Infrastructure' });
  });

  it('keeps "Role - Company" order when the role comes first', () => {
    expect(parseTitle('Product Designer - Hooli')).toEqual({ role: 'Product Designer', company: 'Hooli' });
    expect(parseTitle('Product Designer | Hooli')).toEqual({ role: 'Product Designer', company: 'Hooli' });
  });

  it('prefers og:site_name for company when it is not a board', () => {
    const r = detect({ ...base, ogSiteName: 'Umbrella Corp', ogTitle: 'Security Analyst', title: 'Security Analyst' });
    expect(r).toEqual({ company: 'Umbrella Corp', title: 'Security Analyst' });
  });

  it('falls back to the ATS slug from the URL when the title has no company', () => {
    expect(companyFromUrl('https://jobs.ashbyhq.com/blue-sky-labs/123')).toBe('Blue Sky Labs');
    expect(detect({ ...base, url: 'https://jobs.ashbyhq.com/blue-sky-labs/123', title: 'Staff Engineer' })).toEqual({
      company: 'Blue Sky Labs',
      title: 'Staff Engineer',
    });
  });
});

describe('hostname fallback', () => {
  it('drops noisy subdomains', () => {
    expect(companyFromUrl('https://careers.example.com/jobs/1')).toBe('example.com');
    expect(companyFromUrl('https://www.example.co.uk/x')).toBe('example.co.uk');
  });
});

describe('garbage input', () => {
  const empty = { company: '', title: '' };
  it('does not throw and returns empty values', () => {
    expect(detect(null)).toEqual(empty);
    expect(detect(undefined)).toEqual(empty);
    expect(detect({})).toEqual(empty);
    expect(detect({ url: 'not a url', title: '   ', jsonLd: ['', '{}', 'null', '[1,2]'] })).toEqual(empty);
  });

  it('survives wrong types', () => {
    const bad = { url: 42, title: { a: 1 }, jsonLd: 'nope', ogSiteName: [], ogTitle: false } as unknown as Parameters<typeof detect>[0];
    expect(detect(bad)).toEqual(empty);
    expect(fromJsonLd([123, null, { '@type': 'JobPosting' }])).toEqual(empty);
  });

  it('handles separators only and very long input', () => {
    expect(parseTitle(' - | - ')).toEqual({ role: '', company: '' });
    expect(parseTitle('x'.repeat(5000)).role.length).toBeLessThanOrEqual(160);
  });

  it('survives deeply nested JSON-LD', () => {
    let deep: unknown = { '@type': 'JobPosting', title: 'Deep' };
    for (let i = 0; i < 200; i++) deep = { '@graph': deep };
    expect(() => fromJsonLd([JSON.stringify(deep)])).not.toThrow();
  });
});
