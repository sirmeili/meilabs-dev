// Recorded GitHub answers for testing the live GitHub source without the
// network. Each file in tests/github-source/recorded/ is one response GitHub
// gave: {request, note, status, headers, body}. `replayGitHub` swaps the
// global `fetch` for one that answers each URL from the table it's given and
// fails the test on any URL it wasn't given.
//
//   const calls = replayGitHub({
//     '/repos/cli/cli/languages': recorded('cli-languages'),
//   });
//
// Keys are the path and query after https://api.github.com. Call
// `vi.unstubAllGlobals()` after each test. A body that's a Uint8Array
// (`rawAnswer`) is sent as it is, not as JSON, like a raw file's contents.
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { vi } from 'vitest';
import { repoRoot } from '../../src/config.ts';

export interface RecordedResponse {
  status: number;
  headers: Record<string, string>;
  body: unknown;
}

/** A response from tests/github-source/recorded/<name>.json. */
export function recorded(name: string): RecordedResponse {
  const file = path.join(repoRoot, 'tests', 'github-source', 'recorded', `${name}.json`);
  const { status, headers, body } = JSON.parse(readFileSync(file, 'utf8')) as RecordedResponse;
  return { status, headers: headers ?? {}, body };
}

/** A response written in the test, for answers not worth a file (an empty list, a 409). */
export const answer = (status: number, body: unknown, headers: Record<string, string> = {}): RecordedResponse => ({ status, headers, body });

/** A 200 whose body is these bytes as they are, as GitHub answers for a raw file. */
export const rawAnswer = (bytes: Uint8Array): RecordedResponse => ({
  status: 200,
  headers: { 'content-type': 'application/octet-stream' },
  body: bytes,
});

const API = 'https://api.github.com';

/** Stubs `fetch` to answer from `routes`. Returns the URLs requested, in order, with the Authorization and Accept each carried. */
export function replayGitHub(routes: Record<string, RecordedResponse>): { url: string; authorization?: string; accept?: string }[] {
  const calls: { url: string; authorization?: string; accept?: string }[] = [];
  vi.stubGlobal('fetch', async (input: string | URL, init?: RequestInit) => {
    const url = String(input);
    const headers = (init?.headers ?? {}) as Record<string, string>;
    calls.push({ url, authorization: headers.Authorization, accept: headers.Accept });
    const route = url.startsWith(API) ? url.slice(API.length) : url;
    const hit = routes[route];
    if (!hit) throw new Error(`no recorded GitHub answer for ${route}`);
    const body = hit.body instanceof Uint8Array ? (hit.body as Uint8Array<ArrayBuffer>) : JSON.stringify(hit.body);
    return new Response(body, {
      status: hit.status,
      headers: { 'content-type': 'application/json', ...hit.headers },
    });
  });
  return calls;
}
