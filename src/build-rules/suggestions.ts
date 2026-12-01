// Build rules for Suggestions: closed ones missing the Owner's closing
// comment, and `kind:`/`track:`/`area:` label slugs that match nothing, as
// warnings; this repo's issues being unreadable, as an error. The rule ids
// come from src/suggestions/load.ts.
import { loadSuggestions } from '../suggestions/load.ts';
import type { BuildRule } from './index.ts';

export const suggestionRules: BuildRule = async (ctx) => {
  const { warnings, errors } = await loadSuggestions(ctx);
  return { warnings, errors };
};
