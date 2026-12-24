import { describe, expect, it } from 'vitest';
import { formatHud, fpsBetween, isSmooth } from '../../src/features/reels/frameStats';

describe('fpsBetween', () => {
  it('30 presented frames in 500 ms → 60 fps', () => {
    expect(fpsBetween({ presentedFrames: 100, now: 1000 }, { presentedFrames: 130, now: 1500 })).toBe(60);
  });

  it('no elapsed time or a counter reset never gives a negative or infinite rate', () => {
    expect(fpsBetween({ presentedFrames: 10, now: 1000 }, { presentedFrames: 40, now: 1000 })).toBe(0);
    expect(fpsBetween({ presentedFrames: 40, now: 1000 }, { presentedFrames: 0, now: 1500 })).toBe(0);
  });
});

describe('formatHud / isSmooth', () => {
  it('formats rate, dropped frames and their share', () => {
    expect(formatHud({ fps: 59.6, dropped: 3, total: 600 })).toBe('60 fps · 3 dropped (0.5%)');
    expect(formatHud({ fps: null, dropped: 0, total: 0 })).toBe('— fps · 0 dropped');
  });

  it('smooth = at least 55 fps and under 1% dropped', () => {
    expect(isSmooth({ fps: 59.8, dropped: 2, total: 600 })).toBe(true);
    expect(isSmooth({ fps: 48, dropped: 0, total: 600 })).toBe(false);
    expect(isSmooth({ fps: 60, dropped: 12, total: 600 })).toBe(false);
    expect(isSmooth({ fps: null, dropped: 0, total: 0 })).toBe(false);
  });
});