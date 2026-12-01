/**
 * Progress made offline counts on Home and for the exam unlock (runbook S38
 * item 5). Written before src/domain/phoneProgress.ts.
 */
import { examUnlocked } from './examUnlock';
import { withPhoneProgress } from './phoneProgress';

const SEGMENTS = [
  { id: 's-ov', code: 'OV' },
  { id: 's-1a', code: '1A' },
  { id: 's-1b', code: '1B' },
];

describe('withPhoneProgress', () => {
  it('keeps the server status when the phone has nothing', () => {
    expect(withPhoneProgress({ 's-1a': 'complete' }, SEGMENTS, {})).toEqual({ 's-1a': 'complete' });
  });

  it('adds a part finished on the phone that the server has not heard about', () => {
    expect(withPhoneProgress({}, SEGMENTS, { '1A': 'complete', '1B': 'moved_on' })).toEqual({
      's-1a': 'complete',
      's-1b': 'moved_on',
    });
  });

  it('keeps the further of the two, because a status never goes down', () => {
    expect(withPhoneProgress({ 's-1a': 'in_progress' }, SEGMENTS, { '1A': 'complete' })).toEqual({ 's-1a': 'complete' });
    expect(withPhoneProgress({ 's-1a': 'complete' }, SEGMENTS, { '1A': 'in_progress' })).toEqual({ 's-1a': 'complete' });
    expect(withPhoneProgress({ 's-1a': 'moved_on' }, SEGMENTS, { '1A': 'complete' })).toEqual({ 's-1a': 'complete' });
    expect(withPhoneProgress({ 's-1a': 'complete' }, SEGMENTS, { '1A': 'moved_on' })).toEqual({ 's-1a': 'complete' });
    expect(withPhoneProgress({ 's-1a': 'not_started' }, SEGMENTS, { '1A': 'in_progress' })).toEqual({ 's-1a': 'in_progress' });
  });

  it('ignores phone copies of parts that are not in this topic', () => {
    expect(withPhoneProgress({}, SEGMENTS, { '9Z': 'complete' })).toEqual({});
  });

  it('does not change the server copy it was given', () => {
    const server = { 's-1a': 'in_progress' as const };
    withPhoneProgress(server, SEGMENTS, { '1A': 'complete' });
    expect(server).toEqual({ 's-1a': 'in_progress' });
  });

  it('opens the exam when the last part was finished offline', () => {
    const server = { 's-1a': 'complete' as const };
    expect(examUnlocked(SEGMENTS, server)).toBe(false);
    expect(examUnlocked(SEGMENTS, withPhoneProgress(server, SEGMENTS, { '1B': 'moved_on' }))).toBe(true);
  });
});
