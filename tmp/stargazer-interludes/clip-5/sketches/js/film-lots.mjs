/** Numbers from 0 to 1 that look drawn by lot and are the same for the same SEED every time. */
export function lots(seed) { let n = seed; return () => (n = Math.imul(n, 1664525) + 1013904223 >>> 0)/4294967296; }
