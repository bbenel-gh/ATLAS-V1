/**
 * Words on the web dashboard (runbook S34; D-72). Staff read these, not pupils,
 * but the copy rules still hold: calm, short, no exclamation marks, no em dashes.
 */
import type { ConsentState } from '@/domain/adminForms';

export const ADMIN_COPY = {
  signIn: {
    title: 'ATLAS for teachers',
    body: 'Type your staff email. We will send you a link to sign in.',
    emailLabel: 'Staff email',
    send: 'Send me a link',
    badEmail: 'Type a full email address, like name@example.com.',
    sent: (email: string) => `If ${email} has a staff account, a sign-in link is on its way. Open it on this computer.`,
    again: 'Use a different email',
    failed: 'We could not send the link. Check the connection and try again.',
  },
  notStaff: {
    title: 'This page is for teachers.',
    body: 'Pupils sign in on the ATLAS app with their code and PIN.',
    signOut: 'Sign out',
  },
  shell: {
    signOut: 'Sign out',
    loadFailed: 'We could not reach ATLAS. Check the connection and try again.',
    notYours: 'This page is not part of your account.',
  },
  later: {
    flags: 'Flags arrive in session S35.',
    progress: 'The progress table arrives in session S36.',
    'ai-usage': 'AI usage arrives in session S37.',
  },
  classes: {
    title: 'Classes',
    add: 'Add a class',
    name: 'Class name',
    level: 'Level',
    teacher: 'Teacher',
    noTeacher: 'No teacher',
    pupils: 'Pupils',
    joinCode: 'Join code',
    save: 'Save',
    cancel: 'Cancel',
    edit: 'Edit',
    open: 'Pupils',
    none: 'No classes yet. Add the first one above.',
    saved: 'Saved.',
  },
  pupils: {
    title: 'Pupils',
    chooseClass: 'Class',
    noClass: 'Make a class first, on the Classes page.',
    addOne: 'Add one pupil',
    firstName: 'First name or nickname',
    addList: 'Paste a list',
    listHint: 'One first name per line. A pasted spreadsheet keeps its first column.',
    add: 'Add',
    addAll: (n: number) => `Add ${n} pupil${n === 1 ? '' : 's'}`,
    added: (n: number) => `Added ${n} pupil${n === 1 ? '' : 's'}. Print the code sheet next.`,
    print: 'Print code sheet',
    popupBlocked: 'The browser blocked the sheet. Allow pop-ups for this page and try again.',
    none: 'No pupils in this class yet.',
    name: 'Name',
    code: 'Code',
    pin: 'PIN',
    consent: 'Consent',
    actions: 'Actions',
    resetPin: 'Reset PIN',
    resetDone: 'PIN cleared. The pupil chooses a new PIN at their next sign-in.',
    unlock: 'Unlock',
    unlockDone: 'Code unlocked.',
    recordConsent: 'Record consent',
    withdraw: 'Withdraw consent',
    withdrawDone: 'Consent withdrawn. The pupil sees the waiting screen at their next sign-in.',
    consentDone: 'Consent recorded.',
    consentDate: 'Date signed (YYYY-MM-DD)',
    formRef: 'Form reference',
    saveConsent: 'Save consent',
    suspended: 'Suspended',
    failed: 'That did not save. Check the connection and try again.',
  },
} as const;

export function consentLabel(state: ConsentState): string {
  if (state.kind === 'none') return 'Not recorded';
  if (state.kind === 'withdrawn') return `Withdrawn ${state.withdrawnAt.slice(0, 10)}`;
  const how = state.method === 'paper' ? `paper, ${state.formRef ?? 'no reference'}` : 'guardian, in the app';
  return `Given ${state.givenAt.slice(0, 10)} (${how})`;
}
