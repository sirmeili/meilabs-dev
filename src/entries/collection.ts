// The published Entries, read from the content collection. Drafts are dropped
// here, so no page, list or count ever sees one.
import { getCollection, type CollectionEntry } from 'astro:content';

export type EntryRecord = CollectionEntry<'entries'>;

/** Published Entries, newest first by `date` (ties: by slug). */
export async function getPublishedEntries(): Promise<EntryRecord[]> {
  const all = await getCollection('entries', (e) => !e.data.draft);
  return all.sort((a, b) => b.data.date.getTime() - a.data.date.getTime() || a.id.localeCompare(b.id));
}
