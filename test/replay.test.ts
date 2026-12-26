import { describe, expect, it } from 'vitest';
import recorded from '../public/replay.json';
import { build, type Recording } from '../src/web/replay.ts';

describe('the recorded run', () => {
  const replay = build(recorded as unknown as Recording);
  const have = (ms: number) => replay.viewAt(ms).people.filter((p) => p.status === 'current').length;
  it('starts with nobody confirmed and ends as the run did', () => {
    expect(replay.viewAt(0).people).toHaveLength(30);
    expect(have(0)).toBe(0);
    expect(have(replay.length)).toBe(28);
    expect(replay.viewAt(replay.length).phase).toBe('done');
  });
  it('can be entered anywhere', () => expect(replay.viewAt(31_500).strays[0]!.value).toBe('9:30'));
  it('has its chapters in order', () => {
    expect(replay.chapters.length).toBeGreaterThan(5);
    expect([...replay.chapters].sort((a, b) => a.at - b.at)).toEqual(replay.chapters);
  });
  it('was made by the model, not the stand-in', () => {
    const end = replay.viewAt(replay.length);
    expect(end.standIn).toBe(false);
    expect(end.modelDown).toBeNull();
    expect(end.modelCalls).toBeGreaterThan(0);
  });
});
