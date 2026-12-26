// Whether the light of the star changes gently in a story clip. Its hard blinks and the many mirrors that turn before it can
// flash more often than is safe for some people (WCAG 2.2, success criterion 2.3.1). Whoever chooses "Reduce flicker" in the
// player sees the same story, and the star still counts, but in shallow waves. The choice holds until the page is left.
let chosen = false;
export const gentle = () => chosen;
export function setGentle(on) { chosen = on; }
