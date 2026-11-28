import { describe, expect, it } from 'vitest';
import { hasProgress, sanitizeSave } from '../services/localSave';

const goodSave = {
  version: 1,
  savedAt: '2026-11-20T10:00:00.000Z',
  collectibles: [{ id: 'chest-coral-crown', by: 'both' }, { id: 'shell-queen-conch' }],
  landmarkIds: ['landmark-turtle-shrine'],
  wildlife: [{ id: 'wildlife-octopus', befriended: true }],
  seaweedEaten: 4,
  dayTimeHours: 17.5,
  weatherMood: 'gentle_rain',
  momPosition: [1, -3, 2],
  babyPosition: [3, -3, 4],
  completionCelebrated: false,
  celebratedTotal: 31,
};

describe('sanitizeSave', () => {
  it('keeps a well-formed save as it is', () => {
    expect(sanitizeSave(goodSave)).toEqual(goodSave);
  });

  it('rejects things that are not saves', () => {
    expect(sanitizeSave(null)).toBeNull();
    expect(sanitizeSave('hello')).toBeNull();
    expect(sanitizeSave({ version: 2, collectibles: [] })).toBeNull();
    expect(sanitizeSave({ version: 1 })).toBeNull();
  });

  it('fills in missing lists instead of failing', () => {
    const save = sanitizeSave({ version: 1, collectibles: [{ id: 'chest-coral-crown' }] });
    expect(save).not.toBeNull();
    expect(save!.landmarkIds).toEqual([]);
    expect(save!.wildlife).toEqual([]);
    expect(save!.seaweedEaten).toBe(0);
    expect(save!.weatherMood).toBe('sunlit_calm');
    expect(hasProgress(save)).toBe(true);
  });

  it('drops damaged entries and keeps the good ones', () => {
    const save = sanitizeSave({
      ...goodSave,
      collectibles: [null, { id: 7 }, { id: 'pearl-aurora-rose', by: 'nobody' }],
      landmarkIds: ['landmark-sanctuary-bell', 3, null],
      wildlife: [{ befriended: true }, { id: 'wildlife-manta', befriended: 'yes' }],
    })!;
    expect(save.collectibles).toEqual([{ id: 'pearl-aurora-rose' }]);
    expect(save.landmarkIds).toEqual(['landmark-sanctuary-bell']);
    expect(save.wildlife).toEqual([{ id: 'wildlife-manta', befriended: false }]);
  });

  it('drops positions that are not three finite numbers', () => {
    const nan = sanitizeSave({ ...goodSave, momPosition: [1, NaN, 2] })!;
    expect(nan.momPosition).toBeUndefined();
    expect(nan.babyPosition).toBeUndefined();
    const short = sanitizeSave({ ...goodSave, babyPosition: [1, 2] })!;
    expect(short.momPosition).toBeUndefined();
  });

  it('keeps numbers within sensible limits', () => {
    const save = sanitizeSave({ ...goodSave, dayTimeHours: 99, seaweedEaten: -5, weatherMood: 'hail' })!;
    expect(save.dayTimeHours).toBe(23.9);
    expect(save.seaweedEaten).toBe(0);
    expect(save.weatherMood).toBe('sunlit_calm');
  });
});
