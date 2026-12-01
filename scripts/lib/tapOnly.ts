/**
 * Runbook S41 item 3 (D-79): the check questions the 7 Dec quality gate
 * marked tap-only, compared with content/materials.json. Pure; used by
 * scripts/checkTapOnly.ts. A question is "<part>-<try>", for example 1B-2:
 * part 1B, its second check question.
 */

type ContentShape = { segments: { code: string; checkQuestions: { tapOnly?: boolean }[] }[] };

const KEY = /^([0-9]{1,2}[A-Z]{1,2})-([1-3])$/;

export function parseTapOnlyList(text: string): { keys: string[]; bad: string[] } {
  const keys: string[] = [];
  const bad: string[] = [];
  for (const raw of text.split(/\r?\n/)) {
    const line = raw.replace(/#.*$/, '').trim().toUpperCase();
    if (line === '') continue;
    if (KEY.test(line)) {
      if (!keys.includes(line)) keys.push(line);
    } else bad.push(raw.replace(/#.*$/, '').trim());
  }
  return { keys, bad };
}

export function compareTapOnly(
  content: ContentShape,
  listed: readonly string[],
): { ok: boolean; notMarked: string[]; notInList: string[]; unknown: string[] } {
  const marked = new Map<string, boolean>();
  for (const s of content.segments) {
    s.checkQuestions.forEach((q, i) => marked.set(`${s.code}-${i + 1}`, q.tapOnly === true));
  }
  const unknown = listed.filter((k) => !marked.has(k));
  const notMarked = listed.filter((k) => marked.get(k) === false);
  const notInList = [...marked.entries()].filter(([k, on]) => on && !listed.includes(k)).map(([k]) => k);
  return { ok: unknown.length === 0 && notMarked.length === 0 && notInList.length === 0, notMarked, notInList, unknown };
}
