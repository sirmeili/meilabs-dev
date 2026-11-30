// The Skills, read from the `skills` content collection, and the Entries that
// cite them. Pages use these, never getCollection('skills') directly.
import { getCollection, type CollectionEntry } from 'astro:content';
import { getPublishedEntries, type EntryRecord } from '../entries/collection.ts';
import { parseSource } from '../entries/model.ts';

export type SkillRecord = CollectionEntry<'skills'>;

/** Every Skill, by name. */
export async function getSkills(): Promise<SkillRecord[]> {
  const all = await getCollection('skills');
  return all.sort((a, b) => a.data.name.localeCompare(b.data.name) || a.id.localeCompare(b.id));
}

/** Published Entries citing a Skill as a Source (`skill: <id>`), newest first. */
export async function entriesCiting(skillId: string): Promise<EntryRecord[]> {
  return (await getPublishedEntries()).filter((e) =>
    e.data.sources.some((raw) => {
      const source = parseSource(raw);
      return source?.kind === 'skill' && source.id === skillId;
    }),
  );
}
