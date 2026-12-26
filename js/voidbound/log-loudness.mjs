import { line } from './cold-plates-people.mjs';

// How loud the Captain speaks his log: a digit from 0 to z for every 1/30 s of the recording, from 5/30 s before it on. It rises and
// falls over about 0.15 s.
const early = 5, loudness = {
  0:'00001357bfknnliedehloqqpnkheb97643221111259fkorttsqoljjkmprssrqoljihhgecbabdhmprrpnlllmnnmkhfdca98653211111247bgkoqstuvwwutrqqrtuutrnkijknoppomlkjiihgecbbdhloppmjhfdcba9876679befgffefghjlmnnnmmljhfdccdeeedcba987654311',
  1:'0000137cinrtsqppruwyxwvspmkihgfedegkortttsqpnmkihfca9achlnnkgdcdgjlnnnlkjhfecbaabdfhiihfdca875421111137begfdbachlonlihilorrpmjhijjifcbbdfhiihhhhijkkjihfedccba8754311',
  40:'0001246afknoliffinswyyxvspnljigfdcceimruwvtqomkigecbcfiklljhedcccdcba864321111248cfhigecdfinrsrnhc86557aeimoomkihgffeedcb989acdeddcbbbbdeffec97543332211',
};

/** How loud he is at a second of the film, 0 to 1. */
export function loudnessAt(time) {
  for (const [n, digits] of Object.entries(loudness)) {
    const at = (time-line(+n).begins)*30+early, i = Math.floor(at), digit = k => parseInt(digits[k] ?? '0', 36)/35;
    if (i >= -1 && i < digits.length) return digit(i)*(1-at+i)+digit(i+1)*(at-i);
  }
  return 0;
}
