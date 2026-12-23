import { describe, expect, it } from 'vitest';
import { initReplay, replayReducer, type ReplayState } from '../../src/features/streak/replayReducer';

const at = (round: number, lastRound = 13, playing = false): ReplayState => ({ round, lastRound, playing });

describe('replayReducer', () => {
  it('opens on the live round and does not auto-play (WCAG 2.2.2)', () => {
    expect(initReplay(13)).toEqual(at(13));
  });

  it('steps and jumps stay inside 1…lastRound and stop auto-play', () => {
    expect(replayReducer(at(1), { type: 'step', delta: -1 })).toEqual(at(1));
    expect(replayReducer(at(13), { type: 'step', delta: 1 })).toEqual(at(13));
    expect(replayReducer(at(5, 13, true), { type: 'goTo', round: 99 })).toEqual(at(13));
  });

  it('play from the live round restarts at round 1; ticks advance and stop on the live round', () => {
    let s = replayReducer(at(13), { type: 'togglePlay' });
    expect(s).toEqual(at(1, 13, true));
    for (let i = 0; i < 20; i++) s = replayReducer(s, { type: 'tick' });
    expect(s).toEqual(at(13, 13, false));
  });

  it('pause keeps the current round', () => {
    expect(replayReducer(at(6, 13, true), { type: 'togglePlay' })).toEqual(at(6));
  });

  it('new results: a viewer on the live round follows, a viewer replaying stays', () => {
    expect(replayReducer(at(13), { type: 'sync', lastRound: 14 })).toEqual(at(14, 14));
    expect(replayReducer(at(4), { type: 'sync', lastRound: 14 })).toEqual(at(4, 14));
  });
});