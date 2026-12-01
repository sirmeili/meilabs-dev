// Entry files are named YYYY-MM-DD-<slug>.md. The slug is the Entry's id and
// its page address (/entries/<slug>/); the date must match the `date` field.

const ENTRY_FILENAME = /^(\d{4}-\d{2}-\d{2})-([a-z0-9]+(?:-[a-z0-9]+)*)\.md$/;

export interface EntryFilename {
  /** YYYY-MM-DD */
  date: string;
  slug: string;
}

/** The date and slug in an Entry's filename (a bare name or a path), or null if it isn't named that way. */
export function parseEntryFilename(file: string): EntryFilename | null {
  const name = file.split(/[\\/]/).pop() ?? '';
  const match = ENTRY_FILENAME.exec(name);
  return match ? { date: match[1], slug: match[2] } : null;
}

/** YYYY-MM-DD of a frontmatter date, whether YAML gave a Date or a string. */
export function isoDay(value: unknown): string | null {
  if (value instanceof Date && !Number.isNaN(value.getTime())) return value.toISOString().slice(0, 10);
  if (typeof value === 'string' && /^\d{4}-\d{2}-\d{2}/.test(value)) return value.slice(0, 10);
  return null;
}
