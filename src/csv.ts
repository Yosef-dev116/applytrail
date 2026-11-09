import type { Job } from './types';

/**
 * CSV injection guard. A spreadsheet can treat a cell that starts with one of
 * these characters as a formula. A leading apostrophe makes it plain text.
 */
const FORMULA_START = /^[=+\-@\t\r]/;

export function escapeCell(value: unknown): string {
  let text = value === null || value === undefined ? '' : String(value);
  if (FORMULA_START.test(text)) text = `'${text}`;
  if (/[",\r\n]/.test(text)) text = `"${text.replace(/"/g, '""')}"`;
  return text;
}

export const CSV_COLUMNS = ['Company', 'Job title', 'Status', 'Saved', 'Applied', 'URL', 'Notes'] as const;

export function jobsToCsv(jobs: readonly Job[]): string {
  const rows: string[][] = [
    [...CSV_COLUMNS],
    ...jobs.map((j) => [j.company, j.title, j.status, j.savedDate, j.appliedDate, j.url, j.notes]),
  ];
  // The BOM helps Excel read UTF-8. RFC 4180 line endings.
  return '﻿' + rows.map((row) => row.map(escapeCell).join(',')).join('\r\n') + '\r\n';
}
