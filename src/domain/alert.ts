/**
 * Safeguarding alert rules (runbook S27 item 1; CLAUDE.md rules 2 and 14;
 * specs/prd.md section 10; D-65). Pure TypeScript, run by the alert-admin
 * Edge Function.
 *
 * - One alert per safeguarding flag. A failed send is retried at 2, 5 and 10
 *   minutes after the flag (3 retries over 10 minutes). After that it is marked
 *   failed and stays visible to the admin: never dropped.
 * - The email is built from the time and the class name only. It never holds
 *   a pupil's name or words: the function takes no other field.
 */

export const ALERT_RETRY_MINUTES = [2, 5, 10] as const;
export const ALERT_SUBJECT = 'A safeguarding flag needs review in the ATLAS dashboard';
const CLASS_MAX = 80;

export type AlertStep = { status: 'pending'; nextTryAt: string } | { status: 'failed' };

/** After send number `tries` (1 is the first send) failed. */
export function afterAlertFailure(a: { tries: number; createdAt: string }): AlertStep {
  if (!Number.isInteger(a.tries) || a.tries < 1) throw new Error('tries must be 1 or more');
  const offset = ALERT_RETRY_MINUTES[a.tries - 1];
  if (offset === undefined) return { status: 'failed' };
  return { status: 'pending', nextTryAt: new Date(new Date(a.createdAt).getTime() + offset * 60_000).toISOString() };
}

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

/** Africa/Accra is UTC all year, with no summer time. */
export function formatAccraTime(iso: string): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return 'time unknown';
  const hh = String(d.getUTCHours()).padStart(2, '0');
  const mm = String(d.getUTCMinutes()).padStart(2, '0');
  return `${d.getUTCDate()} ${MONTHS[d.getUTCMonth()]} ${d.getUTCFullYear()}, ${hh}:${mm}`;
}

/** The alert email. Only these two fields are read, whatever else is passed. */
export function alertEmail(a: { flaggedAt: string; className: string | null }): { subject: string; text: string } {
  const firstLine = (a.className ?? '').replace(/[\r\n][\s\S]*$/, '').trim().slice(0, CLASS_MAX);
  const cls = firstLine || 'not in a class';
  return {
    subject: ALERT_SUBJECT,
    text: [
      `${ALERT_SUBJECT}.`,
      '',
      `Time: ${formatAccraTime(a.flaggedAt)} (Ghana time)`,
      `Class: ${cls}`,
      '',
      'Open the dashboard to read it. This email holds no pupil details.',
    ].join('\n'),
  };
}
