// Build rules for Projects and Prototypes: every stub must load (its repo's
// meilabs file exists and checks out) and its refs must resolve. Some, such as
// a Wordmark that may vanish on one theme, only warn. The rule ids come from
// src/projects/load.ts.
import { loadCatalog } from '../projects/load.ts';
import type { BuildRule } from './index.ts';

export const projectRules: BuildRule = async (ctx) => {
  const { errors, warnings } = await loadCatalog(ctx);
  return { errors, warnings };
};
