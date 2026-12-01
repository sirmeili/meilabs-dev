// Every source reader: each .ts file in readers/ default-exports a SourceReader.
// Adding a kind of Source is adding one file there; nothing here changes.
import { readdir } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import type { SourceReader } from './types.ts';

const READERS = path.join(path.dirname(fileURLToPath(import.meta.url)), 'readers');

export async function loadReaders(): Promise<SourceReader[]> {
  const files = (await readdir(READERS)).filter((f) => f.endsWith('.ts')).sort();
  return Promise.all(
    files.map(async (f) => ((await import(pathToFileURL(path.join(READERS, f)).href)) as { default: SourceReader }).default),
  );
}
