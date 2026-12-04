// D-82 (4 Dec 2026): the download tests (filesForTopic, planDownload, photos,
// byte counts) were removed with the download feature; videos stream now.
import { pickVideo, QUALITIES, shouldPlay, toQuality, visibleFraction, type TopicMedia } from './videoPlan';

const v = (id: string, segmentCode: string, label: string, extra: Partial<TopicMedia['versions'][number]> = {}) => ({
  id,
  segmentCode,
  label,
  url360: `https://media.test/${segmentCode}-${label}-360.mp4`,
  url480: `https://media.test/${segmentCode}-${label}-480.mp4`,
  posterUrl: `https://media.test/${segmentCode}-${label}.jpg`,
  captionsUrl: `https://media.test/${segmentCode}-${label}.vtt`,
  boardColour: '#F6F0E6',
  durationSeconds: 120,
  ...extra,
});

describe('visibleFraction', () => {
  // A board 200 tall at y 100 inside the scroll content. The screen shows 600.
  it('is 1 when the whole board is on screen', () => {
    expect(visibleFraction({ top: 100, height: 200 }, { scrollY: 0, viewportHeight: 600 })).toBe(1);
  });

  it('is 0.5 when half the board has scrolled off the top', () => {
    expect(visibleFraction({ top: 100, height: 200 }, { scrollY: 200, viewportHeight: 600 })).toBe(0.5);
  });

  it('is 0 when the board is fully off screen, above or below', () => {
    expect(visibleFraction({ top: 100, height: 200 }, { scrollY: 400, viewportHeight: 600 })).toBe(0);
    expect(visibleFraction({ top: 900, height: 200 }, { scrollY: 0, viewportHeight: 600 })).toBe(0);
  });

  it('is 0 for a board with no height yet', () => {
    expect(visibleFraction({ top: 0, height: 0 }, { scrollY: 0, viewportHeight: 600 })).toBe(0);
  });
});

describe('shouldPlay (P4 to P8)', () => {
  const base = { ready: true, ended: false, userPaused: false, appActive: true, visible: 1 };

  it('plays when ready, on screen, in the foreground and not paused by the pupil', () => {
    expect(shouldPlay(base)).toBe(true);
  });

  it('pauses when the pupil paused it', () => {
    expect(shouldPlay({ ...base, userPaused: true })).toBe(false);
  });

  it('pauses when the app is in the background', () => {
    expect(shouldPlay({ ...base, appActive: false })).toBe(false);
  });

  it('pauses when less than half the board is on screen, plays at exactly half', () => {
    expect(shouldPlay({ ...base, visible: 0.49 })).toBe(false);
    expect(shouldPlay({ ...base, visible: 0.5 })).toBe(true);
  });

  it('does not play before the file is ready, or after the end', () => {
    expect(shouldPlay({ ...base, ready: false })).toBe(false);
    expect(shouldPlay({ ...base, ended: true })).toBe(false);
  });
});

describe('pickVideo (360p to 1080p)', () => {
  const all = v('id-x', '1A', 'a', { url720: 'https://media.test/x-720.mp4', url1080: 'https://media.test/x-1080.mp4' });
  const basic = v('id-y', '1A', 'b');

  it('lists the qualities from lowest to highest', () => {
    expect(QUALITIES).toEqual(['360', '480', '720', '1080']);
  });

  it('gives the asked quality when the version has it', () => {
    expect(pickVideo(all, '360')).toEqual({ quality: '360', url: 'https://media.test/1A-a-360.mp4' });
    expect(pickVideo(all, '480')).toEqual({ quality: '480', url: 'https://media.test/1A-a-480.mp4' });
    expect(pickVideo(all, '720')).toEqual({ quality: '720', url: 'https://media.test/x-720.mp4' });
    expect(pickVideo(all, '1080')).toEqual({ quality: '1080', url: 'https://media.test/x-1080.mp4' });
  });

  it('steps down to the best lower quality when the asked one is missing', () => {
    expect(pickVideo(basic, '1080')).toEqual({ quality: '480', url: 'https://media.test/1A-b-480.mp4' });
    expect(pickVideo({ ...all, url720: null }, '720')).toEqual({ quality: '480', url: 'https://media.test/1A-a-480.mp4' });
    expect(pickVideo({ ...all, url720: null }, '1080')).toEqual({ quality: '1080', url: 'https://media.test/x-1080.mp4' });
  });

  it('reads a quality setting safely, 360 for anything unknown', () => {
    expect(toQuality('720')).toBe('720');
    expect(toQuality('4k')).toBe('360');
    expect(toQuality(null)).toBe('360');
  });
});
