/** Makes something when it is asked for the first time, and keeps it. */
export const lazily = make => { let made; return () => made ??= make(); };
