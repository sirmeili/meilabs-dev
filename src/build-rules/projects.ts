// Build rules for Projects and Prototypes: every stub must load (its repo's
// meilabs file exists and checks out) and its refs must resolve. The rule ids
// come from src/projects/load.ts.
import { loadCatalog } from '../projects/load.ts';
import type { BuildRule } from './index.ts';

export const projectRules: BuildRule = async (ctx) => {
  const { errors } = await loadCatalog(ctx);
  return { errors };
};
