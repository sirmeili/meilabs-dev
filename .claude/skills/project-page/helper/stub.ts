// Reading a Project's Stub, for the `/project-page` helpers that need it
// (check.ts, custom-images.ts). Not a command of its own.
import { readFile } from 'node:fs/promises';
import path from 'node:path';
import { parse as parseYaml } from 'yaml';
import { stubFile } from '../../../../src/projects/model.ts';

export type Fields = Record<string, unknown>;

/** A YAML mapping's fields; anything else has none. */
export const fieldsOf = (data: unknown): Fields => (data && typeof data === 'object' && !Array.isArray(data) ? (data as Fields) : {});

/** A Stub that isn't valid YAML. Its message names the Stub and points at the content check. */
export class StubUnreadableError extends Error {}

/**
 * The Stub's fields from the content root's working tree, or null when
 * there's no Stub. Throws StubUnreadableError when it isn't valid YAML.
 */
export async function readStub(contentRoot: string, id: string): Promise<Fields | null> {
  const file = stubFile(id);
  let text: string;
  try {
    text = await readFile(path.join(contentRoot, file), 'utf8');
  } catch (e) {
    if ((e as NodeJS.ErrnoException).code === 'ENOENT') return null;
    throw e;
  }
  try {
    return fieldsOf(parseYaml(text));
  } catch (e) {
    throw new StubUnreadableError(`${file} isn't valid YAML (run npm run check:content and fix it first): ${(e as Error).message}`);
  }
}
