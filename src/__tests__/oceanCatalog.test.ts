import { describe, expect, it } from 'vitest';
import { INITIAL_COLLECTIBLES, INITIAL_LANDMARKS, INITIAL_WILDLIFE } from '../data/oceanCatalog';

// Saved games refer to these ids, so they must never change or collide.
const KNOWN_IDS = [
  'chest-coral-crown', 'chest-galleon-stern', 'chest-kelp-sanctuary', 'chest-brigantine-bow',
  'chest-twilight-grotto', 'chest-lagoon-shallows', 'shell-golden-cowrie',
  'shell-chambered-nautilus', 'shell-queen-conch', 'shell-sunburst-scallop',
  'shell-starry-trochus', 'shell-giant-triton', 'pearl-aurora-rose', 'pearl-celestial-cyan',
  'pearl-moonlit-silver', 'pearl-emerald-atoll', 'artifact-wayfinder-compass',
  'artifact-jade-turtle', 'artifact-brass-astrolabe', 'artifact-porcelain-amphora',
  'artifact-TIDAL-sundial', 'landmark-coconut-nursery', 'landmark-turtle-shrine',
  'landmark-starlight-galleon', 'landmark-sanctuary-bell', 'wildlife-manta', 'wildlife-dolphin',
  'wildlife-whaleshark', 'wildlife-reef-school', 'wildlife-crabs', 'wildlife-jellyfish',
  'wildlife-pufferfish', 'wildlife-seahorse', 'wildlife-octopus',
];

describe('ocean catalog', () => {
  const all = [...INITIAL_COLLECTIBLES, ...INITIAL_LANDMARKS, ...INITIAL_WILDLIFE];

  it('has no duplicate ids', () => {
    const ids = all.map((entry) => entry.id);
    expect(new Set(ids).size).toBe(ids.length);
  });

  it('still contains every id that saved games may refer to', () => {
    const ids = new Set(all.map((entry) => entry.id));
    for (const id of KNOWN_IDS) expect(ids.has(id), id).toBe(true);
  });

  it('starts with nothing found', () => {
    expect(INITIAL_COLLECTIBLES.some((c) => c.discovered)).toBe(false);
    expect(INITIAL_LANDMARKS.some((l) => l.inspected)).toBe(false);
    expect(INITIAL_WILDLIFE.some((w) => w.discovered || w.befriended)).toBe(false);
  });

  it('places every treasure and landmark inside the playable area', () => {
    for (const entry of [...INITIAL_COLLECTIBLES, ...INITIAL_LANDMARKS]) {
      expect(Math.abs(entry.position[0]), entry.id).toBeLessThanOrEqual(85);
      expect(Math.abs(entry.position[2]), entry.id).toBeLessThanOrEqual(85);
    }
  });
});
