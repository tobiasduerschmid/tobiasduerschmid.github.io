import { soft } from '../cold-plates-cameras.mjs';
import { scenes, when } from './glass-scenes.mjs';

// What suits and helmets get of the light of the two lamps in their hands once it has been thrown back by whatever stands around. In the lock that is lit gas and glass on all sides. When they sink out of it, it is the bronze of the hatch, near and warm: by that one sees for a few seconds whose bands are red and whose are blue.
// In the wide dark hall nothing throws anything back.

const inTheLock = [.125, .144, .165], fromTheHatch = [.150, .118, .082];
/** That light at so many SECONDS after the first of these shots, where the two are in a PLACE, see stagedAt of archive-staging.mjs. */
export function thrownBackAt(seconds, place) {
  if (place === 'lock') return inTheLock;
  const share = place === 'hall' && seconds >= scenes.dark ? 1-soft(seconds, when.lampsDown-.3, when.lampsDown+.2) : 0;
  return fromTheHatch.map(v => v*share);
}
