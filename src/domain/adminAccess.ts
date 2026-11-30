/**
 * Who gets into the web dashboard and what they see (runbook S34 items 1 and 2;
 * specs/prd.md section 9; D-72).
 *
 * Pure TypeScript. The database decides what each person can read (CLAUDE.md
 * rule 8); this only decides which pages the shell offers, so a teacher is not
 * shown pages that would come back empty.
 */

export type StaffRole = 'admin' | 'teacher';

export type StaffRow = { role: StaffRole; display_name: string } | null;

export type Access = { kind: 'signedOut' } | { kind: 'notStaff' } | { kind: 'staff'; role: StaffRole; name: string };

/** Only a signed-in user with a staff row gets in. Pupils have no staff row. */
export function adminAccess(input: { signedIn: boolean; staff: StaffRow }): Access {
  if (!input.signedIn) return { kind: 'signedOut' };
  if (!input.staff) return { kind: 'notStaff' };
  return {
    kind: 'staff',
    role: input.staff.role,
    name: input.staff.display_name,
  };
}

export type MenuKey = 'flags' | 'pupils' | 'progress' | 'classes' | 'ai-usage';

export type MenuItem = {
  key: MenuKey;
  label: string;
  roles: readonly StaffRole[];
};

/** The left menu, in order (runbook S34 item 2). Teachers see the progress table only (prd section 9). */
export const ADMIN_MENU: readonly MenuItem[] = [
  { key: 'flags', label: 'Flags', roles: ['admin'] },
  { key: 'pupils', label: 'Pupils', roles: ['admin'] },
  { key: 'progress', label: 'Progress', roles: ['admin', 'teacher'] },
  { key: 'classes', label: 'Classes', roles: ['admin'] },
  { key: 'ai-usage', label: 'AI usage', roles: ['admin'] },
];

export function menuFor(role: StaffRole): MenuItem[] {
  return ADMIN_MENU.filter((m) => m.roles.includes(role));
}

export function canOpen(role: StaffRole, key: string): boolean {
  return ADMIN_MENU.some((m) => m.key === key && m.roles.includes(role));
}

export type PageAccess = 'open' | 'adminOnly' | 'unknown';

/**
 * What a typed address gets (runbook S37 item 3): the page, "This page is for
 * the admin." for a menu page this role may not open, or "no page here" for an
 * address that is not a menu page at all. The database refuses the data
 * either way; this only decides the words.
 */
export function pageAccess(role: StaffRole, key: string): PageAccess {
  const item = ADMIN_MENU.find((m) => m.key === key);
  if (!item) return 'unknown';
  return item.roles.includes(role) ? 'open' : 'adminOnly';
}

export function signedInAsLine(name: string, role: StaffRole): string {
  return `Signed in as ${name} (${role})`;
}

const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

/** A plain shape check before asking Supabase for a magic link. */
export function isStaffEmail(email: string): boolean {
  return EMAIL.test(email.trim());
}
