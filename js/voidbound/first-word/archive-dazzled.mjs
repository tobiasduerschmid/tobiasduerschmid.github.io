import { soft } from '../cold-plates-cameras.mjs';
import { flashAt, when } from './glass-scenes.mjs';

// How far our eyes are blinded by the gold. They are at once when it comes, but they need a while to see again in the dark. So nobody gets brighter while the gold beside them goes out.

/** For so many seconds they stay as they were, and after so many they see again. */
const stays = .5, sees = 2.6, every = .1, looksBack = Array.from({ length:Math.round(sees/every) }, (_, i) => i*every);
/** The part of the gold that still blinds us so many SECONDS after the first of these shots, 0 to 1. With the cut to half an hour later our eyes have rested. */
export function dazzledAt(seconds) {
  const since = seconds >= when.writes ? when.writes : 0;
  return Math.max(...looksBack.filter(ago => ago === 0 || seconds-ago >= since).map(ago => flashAt(seconds-ago).gold*(1-soft(ago, stays, sees))));
}
