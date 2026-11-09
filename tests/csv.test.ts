import { describe, expect, it } from 'vitest';
import { escapeCell, jobsToCsv } from '../src/csv';
import type { Job } from '../src/types';

describe('escapeCell: formula injection', () => {
  it.each(['=1+1', '+SUM(A1)', '-2+3', '@cmd', '\t=1', '\r=1'])('prefixes an apostrophe to %j', (input) => {
    const out = escapeCell(input);
    // CR forces quoting too; strip the quotes before checking the apostrophe.
    const unquoted = out.startsWith('"') ? out.slice(1, -1) : out;
    expect(unquoted.startsWith("'")).toBe(true);
    expect(unquoted.slice(1)).toBe(input);
  });

  it('exact outputs for the common cases', () => {
    expect(escapeCell('=HYPERLINK("http://evil","x")')).toBe(`"'=HYPERLINK(""http://evil"",""x"")"`);
    expect(escapeCell('=1+1')).toBe("'=1+1");
    expect(escapeCell('+1')).toBe("'+1");
    expect(escapeCell('-1')).toBe("'-1");
    expect(escapeCell('@SUM(1)')).toBe("'@SUM(1)");
    expect(escapeCell('\t1')).toBe("'\t1");
    expect(escapeCell('\r1')).toBe('"\'\r1"');
  });

  it('does not touch a trigger character that is not at the start', () => {
    expect(escapeCell('a=b')).toBe('a=b');
    expect(escapeCell('a-b+c@d')).toBe('a-b+c@d');
    expect(escapeCell('Acme - Backend')).toBe('Acme - Backend');
  });

  it('does not prefix a cell that starts with a space', () => {
    expect(escapeCell(' =1')).toBe(' =1');
  });

  it('only prefixes once', () => {
    expect(escapeCell("'=1")).toBe("'=1");
  });
});

describe('escapeCell: quoting', () => {
  it('quotes commas, quotes, LF and CRLF', () => {
    expect(escapeCell('a,b')).toBe('"a,b"');
    expect(escapeCell('say "hi"')).toBe('"say ""hi"""');
    expect(escapeCell('line1\nline2')).toBe('"line1\nline2"');
    expect(escapeCell('line1\r\nline2')).toBe('"line1\r\nline2"');
  });

  it('leaves plain text alone', () => {
    expect(escapeCell('plain text')).toBe('plain text');
    expect(escapeCell('')).toBe('');
  });

  it('handles null, undefined, numbers', () => {
    expect(escapeCell(null)).toBe('');
    expect(escapeCell(undefined)).toBe('');
    expect(escapeCell(5)).toBe('5');
  });

  it('applies the guard and then the quoting together', () => {
    expect(escapeCell('=A1,B1')).toBe('"\'=A1,B1"');
    expect(escapeCell('@"x"\nnext')).toBe('"\'@""x""\nnext"');
  });
});

const job = (over: Partial<Job>): Job => ({
  id: '1',
  url: 'https://example.com/jobs/1',
  title: 'Engineer',
  company: 'Acme',
  hostname: 'example.com',
  pageTitle: '',
  status: 'Saved',
  notes: '',
  savedDate: '2026-01-02',
  appliedDate: '',
  updatedAt: 0,
  ...over,
});

describe('jobsToCsv', () => {
  it('writes a BOM, header, CRLF rows and a trailing newline', () => {
    const csv = jobsToCsv([job({})]);
    expect(csv).toBe(
      '﻿Company,Job title,Status,Saved,Applied,URL,Notes\r\nAcme,Engineer,Saved,2026-01-02,,https://example.com/jobs/1,\r\n',
    );
  });

  it('protects every user-controlled column', () => {
    const csv = jobsToCsv([
      job({ company: '=cmd|calc', title: '+evil', notes: '@x\n-y', url: '=https://x.test/' }),
    ]);
    const body = csv.split('\r\n')[1] as string;
    expect(body.startsWith("'=cmd|calc,'+evil,Saved")).toBe(true);
    expect(body).toContain("'=https://x.test/");
    expect(body).toContain('"\'@x\n-y"');
  });

  it('header only for an empty list', () => {
    expect(jobsToCsv([])).toBe('﻿Company,Job title,Status,Saved,Applied,URL,Notes\r\n');
  });
});
