/**
 * The web dashboard's server calls (runbook S34; D-72). Imported only by the
 * app/admin/*.web.tsx routes, so none of this reaches the Android bundle.
 *
 * Every read and write goes through Row Level Security as the signed-in staff
 * member (CLAUDE.md rule 8). The audit is written by the database (triggers
 * and the admin_* functions), never from here.
 */
import { consentGivenAt, type ConsentRow } from '@/domain/adminForms';
import type { StaffRow } from '@/domain/adminAccess';
import { generateUniqueCodes } from '@/domain/pupilCode';

import { supabase } from './supabase';

function fail(error: { message: string } | null): void {
  if (error) throw new Error(error.message);
}

// Staff sign-in -------------------------------------------------------------------

export async function fetchSignedIn(): Promise<{
  signedIn: boolean;
  staff: StaffRow;
}> {
  const { data } = await supabase.auth.getSession();
  const user = data.session?.user;
  if (!user) return { signedIn: false, staff: null };
  const { data: row, error } = await supabase.from('staff').select('role, display_name').eq('user_id', user.id).maybeSingle();
  fail(error);
  return { signedIn: true, staff: row ?? null };
}

/**
 * A magic link to an existing account only (shouldCreateUser false), so the
 * form cannot make accounts. The reply never says whether the email is known.
 */
export async function sendMagicLink(email: string, redirectTo: string): Promise<void> {
  const { error } = await supabase.auth.signInWithOtp({
    email: email.trim(),
    options: { shouldCreateUser: false, emailRedirectTo: redirectTo },
  });
  // An unknown email is refused by Supabase; treat it like a sent link.
  if (error && error.status !== 400 && error.status !== 422) throw new Error(error.message);
}

export async function signOutStaff(): Promise<void> {
  await supabase.auth.signOut();
}

// Classes --------------------------------------------------------------------------

export type ClassRow = {
  id: string;
  name: string;
  level: string;
  teacher_id: string | null;
  join_code: string | null;
  pupilCount: number;
};

export async function fetchClasses(): Promise<ClassRow[]> {
  const { data, error } = await supabase
    .from('classes')
    // Pupil ids, counted here: pupils(count) is refused, because the pupils
    // table grants named columns only (the PIN columns stay hidden, S05).
    .select('id, name, level, teacher_id, join_code, pupils(id)')
    .order('name');
  fail(error);
  return (data ?? []).map((c) => ({
    id: c.id,
    name: c.name,
    level: c.level,
    teacher_id: c.teacher_id,
    join_code: c.join_code,
    pupilCount: c.pupils.length,
  }));
}

export type TeacherRow = { id: string; display_name: string; can_read_flags: boolean };

export async function fetchTeachers(): Promise<TeacherRow[]> {
  const { data, error } = await supabase.from('staff').select('id, display_name, can_read_flags').eq('role', 'teacher').order('display_name');
  fail(error);
  return data ?? [];
}

export async function createClass(input: { name: string; level: string; teacherId: string | null }): Promise<void> {
  const { error } = await supabase.from('classes').insert({
    name: input.name,
    level: input.level,
    teacher_id: input.teacherId,
  });
  fail(error);
}

export async function updateClass(id: string, input: { name: string; level: string; teacherId: string | null }): Promise<void> {
  const { error } = await supabase
    .from('classes')
    .update({
      name: input.name,
      level: input.level,
      teacher_id: input.teacherId,
    })
    .eq('id', id);
  fail(error);
}

/** S35 (D-73): a teacher reads their class's flags only when an admin allows it. */
export async function setTeacherReadsFlags(staffId: string, allowed: boolean): Promise<void> {
  const { error } = await supabase.from('staff').update({ can_read_flags: allowed }).eq('id', staffId).eq('role', 'teacher');
  fail(error);
}

// Pupils ---------------------------------------------------------------------------

export type PupilRow = {
  id: string;
  display_name: string;
  code: string;
  status: 'active' | 'suspended';
  hasPin: boolean;
  lockedUntil: string | null;
  consents: ConsentRow[];
};

export async function fetchPupils(classId: string): Promise<PupilRow[]> {
  const [pupils, pins] = await Promise.all([
    supabase
      .from('pupils')
      .select('id, display_name, code, status, created_at, consents(id, method, given_at, form_ref, withdrawn_at)')
      .eq('class_id', classId)
      .order('created_at')
      .order('display_name'),
    supabase.rpc('admin_pin_states', { p_class_id: classId }),
  ]);
  fail(pupils.error);
  fail(pins.error);
  const pinBy = new Map((pins.data ?? []).map((p) => [p.pupil_id, p]));
  return (pupils.data ?? []).map((p) => ({
    id: p.id,
    display_name: p.display_name,
    code: p.code,
    status: p.status,
    hasPin: pinBy.get(p.id)?.has_pin ?? false,
    lockedUntil: pinBy.get(p.id)?.locked_until ?? null,
    consents: (p.consents ?? []) as ConsentRow[],
  }));
}

async function takenCodes(): Promise<Set<string>> {
  const [pupils, classes] = await Promise.all([
    supabase.from('pupils').select('code'),
    supabase.from('classes').select('join_code'),
  ]);
  fail(pupils.error);
  fail(classes.error);
  return new Set([
    ...(pupils.data ?? []).map((p) => p.code),
    ...(classes.data ?? []).map((c) => c.join_code).filter((c): c is string => c !== null),
  ]);
}

const secureRandom = (n: number) => crypto.getRandomValues(new Uint8Array(n));

/**
 * Adds pupils with codes from pupilCode.ts, drawn against every code in use.
 * Two admins adding at the same moment could still draw the same code: the
 * unique constraint refuses it, and one fresh draw is tried.
 */
export async function addPupils(input: { classId: string; level: string; names: string[] }): Promise<void> {
  for (let attempt = 0; attempt < 2; attempt++) {
    const codes = generateUniqueCodes(input.names.length, await takenCodes(), secureRandom);
    const { error } = await supabase.from('pupils').insert(
      input.names.map((name, i) => ({
        class_id: input.classId,
        display_name: name,
        class_level: input.level,
        code: codes[i] as string,
        signed_up_by: 'admin' as const,
      })),
    );
    if (!error) return;
    if (error.code !== '23505' || attempt === 1) throw new Error(error.message);
  }
}

export async function resetPin(pupilId: string): Promise<void> {
  const { error } = await supabase.rpc('admin_reset_pin', {
    p_pupil_id: pupilId,
  });
  fail(error);
}

export async function unlockCode(pupilId: string): Promise<void> {
  const { error } = await supabase.rpc('admin_unlock_code', {
    p_pupil_id: pupilId,
  });
  fail(error);
}

// Consent --------------------------------------------------------------------------

export async function recordConsent(input: { pupilId: string; date: string; formRef: string }): Promise<void> {
  const me = await supabase.rpc('current_staff_id');
  fail(me.error);
  const { error } = await supabase.from('consents').insert({
    pupil_id: input.pupilId,
    method: 'paper',
    recorded_by: me.data,
    given_at: consentGivenAt(input.date),
    form_ref: input.formRef,
  });
  fail(error);
}

/** Withdraws every active consent. The pupil's next sign-in shows the waiting screen. */
export async function withdrawConsent(pupilId: string): Promise<void> {
  const { error } = await supabase
    .from('consents')
    .update({ withdrawn_at: new Date().toISOString() })
    .eq('pupil_id', pupilId)
    .is('withdrawn_at', null);
  fail(error);
}
