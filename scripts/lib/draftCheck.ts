/**
 * Release guard (runbook S41; specs/prd.md section 12; D-79): no "DRAFT:"
 * text goes to pupils. Used by content:import -- --prod (refuses) and
 * content:check -- --release (fails). Pure.
 */

const SHOWN = 5;

/** The place of every string that starts with "DRAFT:" (leading spaces ignored), as a JSON path. */
export function draftPaths(value: unknown, path = ''): string[] {
  if (typeof value === 'string') return value.trimStart().startsWith('DRAFT:') ? [path] : [];
  if (Array.isArray(value)) return value.flatMap((v, i) => draftPaths(v, `${path}[${i}]`));
  if (value !== null && typeof value === 'object') {
    return Object.entries(value as Record<string, unknown>).flatMap(([k, v]) => draftPaths(v, path === '' ? k : `${path}.${k}`));
  }
  return [];
}

export function refuseDraftsForProd(content: unknown): void {
  const found = draftPaths(content);
  if (found.length === 0) return;
  const listed = found.slice(0, SHOWN).join(', ') + (found.length > SHOWN ? `, and ${found.length - SHOWN} more` : '');
  throw new Error(`Refusing to import to prod: ${found.length} texts still start with "DRAFT:" (${listed}).`);
}
