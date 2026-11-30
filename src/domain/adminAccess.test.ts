/**
 * Who gets into the web dashboard and what they see (runbook S34 items 1 and 2;
 * specs/prd.md section 9; CLAUDE.md rule 8; D-72). Written before adminAccess.ts.
 */
import { ADMIN_MENU, adminAccess, canOpen, isStaffEmail, menuFor, pageAccess, signedInAsLine } from './adminAccess';

describe('adminAccess', () => {
  it('asks for the email when nobody is signed in', () => {
    expect(adminAccess({ signedIn: false, staff: null })).toEqual({ kind: 'signedOut' });
  });

  it('lets an admin in with their name and role', () => {
    expect(adminAccess({ signedIn: true, staff: { role: 'admin', display_name: 'Bright' } })).toEqual({
      kind: 'staff',
      role: 'admin',
      name: 'Bright',
    });
  });

  it('lets a teacher in with their name and role', () => {
    expect(adminAccess({ signedIn: true, staff: { role: 'teacher', display_name: 'Mrs Owusu' } })).toEqual({
      kind: 'staff',
      role: 'teacher',
      name: 'Mrs Owusu',
    });
  });

  it('keeps out anyone signed in without a staff profile, pupils included', () => {
    expect(adminAccess({ signedIn: true, staff: null })).toEqual({ kind: 'notStaff' });
  });

  it('ignores a staff row when nobody is signed in', () => {
    expect(adminAccess({ signedIn: false, staff: { role: 'admin', display_name: 'Bright' } })).toEqual({ kind: 'signedOut' });
  });
});

describe('the menu', () => {
  it('lists Flags, Pupils, Progress, Classes and AI usage in that order', () => {
    expect(ADMIN_MENU.map((m) => m.label)).toEqual(['Flags', 'Pupils', 'Progress', 'Classes', 'AI usage']);
  });

  it('shows an admin every item', () => {
    expect(menuFor('admin').map((m) => m.key)).toEqual(['flags', 'pupils', 'progress', 'classes', 'ai-usage']);
  });

  it('shows a teacher only Progress (their own class, read-only)', () => {
    expect(menuFor('teacher').map((m) => m.key)).toEqual(['progress']);
  });

  it('lets an admin open every page and a teacher only Progress', () => {
    for (const item of ADMIN_MENU) {
      expect(canOpen('admin', item.key)).toBe(true);
      expect(canOpen('teacher', item.key)).toBe(item.key === 'progress');
    }
  });

  it('refuses a page that is not in the menu', () => {
    expect(canOpen('admin', 'settings')).toBe(false);
  });
});

describe('pageAccess (runbook S37: a teacher typing an address)', () => {
  it('opens every menu page for an admin', () => {
    for (const item of ADMIN_MENU) expect(pageAccess('admin', item.key)).toBe('open');
  });

  it('opens Progress for a teacher', () => {
    expect(pageAccess('teacher', 'progress')).toBe('open');
  });

  it.each(['flags', 'pupils', 'classes', 'ai-usage'])('tells a teacher that /admin/%s is for the admin', (key) => {
    expect(pageAccess('teacher', key)).toBe('adminOnly');
  });

  it.each(['settings', 'audit', 'FLAGS', '', 'progress/7b', '../flags'])('knows no page called "%s", for either role', (key) => {
    expect(pageAccess('admin', key)).toBe('unknown');
    expect(pageAccess('teacher', key)).toBe('unknown');
  });

  it('agrees with canOpen for every role and page', () => {
    for (const role of ['admin', 'teacher'] as const) {
      for (const key of [...ADMIN_MENU.map((m) => m.key), 'settings']) {
        expect(pageAccess(role, key) === 'open').toBe(canOpen(role, key));
      }
    }
  });
});

describe('signedInAsLine', () => {
  it('names the person and their role', () => {
    expect(signedInAsLine('Bright', 'admin')).toBe('Signed in as Bright (admin)');
    expect(signedInAsLine('Mrs Owusu', 'teacher')).toBe('Signed in as Mrs Owusu (teacher)');
  });
});

describe('isStaffEmail', () => {
  it.each(['bright@example.com', ' Teacher.One@school.edu.gh '])('accepts %s', (email) => {
    expect(isStaffEmail(email)).toBe(true);
  });

  it.each(['', 'bright', 'bright@', '@example.com', 'a b@example.com', 'bright@example'])('refuses "%s"', (email) => {
    expect(isStaffEmail(email)).toBe(false);
  });
});
