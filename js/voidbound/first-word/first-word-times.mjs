// The storyboard times from live/tools/export.mjs, mapped to the longer cut of the archive.
import { inFilm } from './glass-edit.mjs';

export const length = inFilm(504.4);
/** Before this second there is no music. */
export const musicStarts = 0;
export const plan = [
  {"name":"01-rim","from":0,"to":19.4,"melts":false,"lines":[0,1,2]},
  {"name":"09-library-at-dawn","from":19.4,"to":28.26,"melts":false,"lines":[3,4]},
  {"name":"09b-no-two-alike","from":28.26,"to":33.7,"melts":false,"lines":[5]},
  {"name":"02-why-somebody","from":33.7,"to":40.05,"melts":false,"lines":[6]},
  {"name":"02b-all-the-rows","from":40.05,"to":45.6,"melts":false,"lines":[7]},
  {"name":"03-every-row-differs","from":45.6,"to":52.422,"melts":false,"lines":[8]},
  {"name":"03b-one-shape","from":52.422,"to":64.973,"melts":false,"lines":[9,10]},
  {"name":"03c-faster-and-faster","from":64.973,"to":72.8,"melts":false,"lines":[11]},
  {"name":"04-it-moves","from":72.8,"to":87.742,"melts":false,"lines":[12,13,14,15]},
  {"name":"05-he-looks-at-her","from":87.742,"to":90.1,"melts":false,"lines":[]},
  {"name":"10-it-teaches-it-to-count","from":90.1,"to":97.8,"melts":false,"lines":[16,17]},
  {"name":"10b-twelve-digits","from":97.8,"to":111.33,"melts":false,"lines":[18,19]},
  {"name":"07b-what-changes","from":111.33,"to":142.4,"melts":false,"lines":[20,21,22,23,24,25,26]},
  {"name":"07c-where-else","from":142.4,"to":157.56,"melts":false,"lines":[27,28,29]},
  {"name":"07-the-first-word","from":157.56,"to":179.944,"melts":false,"lines":[30,31,32,33]},
  {"name":"08-the-back-of-the-slab","from":179.944,"to":197.96,"melts":false,"lines":[34,35,36,37]},
  {"name":"11-it-does-not-come-back","from":197.96,"to":213.86,"melts":false,"lines":[38,39]},
  {"name":"13-what-the-stone-keeps","from":213.86,"to":235.81,"melts":false,"lines":[40,41,42,43]},
  {"name":"13b-the-list","from":235.81,"to":245.353,"melts":false,"lines":[44,45]},
  {"name":"13d-the-whole-crater","from":245.353,"to":249.974,"melts":false,"lines":[]},
  {"name":"13c-looked-up","from":249.974,"to":267.782,"melts":false,"lines":[46,47,48,49,50]},
  {"name":"14-one-count","from":267.782,"to":285.291,"melts":false,"lines":[51,52,53,54]},
  {"name":"14b-the-manual","from":285.291,"to":309.521,"melts":false,"lines":[55,56,57,58]},
  {"name":"14c-go-down","from":309.521,"to":322.489,"melts":false,"lines":[59]},
  {"name":"15-the-line","from":322.489,"to":325.58,"melts":false,"lines":[60]},
  {"name":"16-the-first-word-we-use","from":325.58,"to":329.95,"melts":false,"lines":[]},
  {"name":"17-down","from":329.95,"to":336.25,"melts":false,"lines":[]},
  {"name":"17b-under-the-floor","from":336.25,"to":345.883,"melts":false,"lines":[61]},
  {"name":"17c-the-door","from":345.883,"to":358.10,"melts":false,"lines":[62,63]},
  {"name":"17d-the-lock","from":358.10,"to":368.4,"melts":false,"lines":[64,65]},
  {"name":"17e-into-the-dark","from":368.4,"to":377.9,"melts":false,"lines":[66]},
  {"name":"17f-the-light-comes","from":377.9,"to":398.9,"melts":false,"lines":[67]},
  {"name":"17f-the-whole-hall","from":398.9,"to":430.64,"melts":false,"lines":[68,69,70]},
  {"name":"17g-a-plate","from":430.64,"to":441.02,"melts":false,"lines":[71]},
  {"name":"17h-half-an-hour","from":441.02,"to":479.22,"melts":false,"lines":[72,73,74,75]},
  {"name":"18-the-last-burst","from":479.22,"to":495.64,"melts":false,"lines":[76,77,78]},
  {"name":"19-architect","from":495.64,"to":503.8,"melts":false,"lines":[79,80]},
].map(shot => ({ ...shot, from:inFilm(shot.from), to:inFilm(shot.to) }));
/** WORDS is what one says, AT when each of its words begins, counted from the beginning of the line. */
export const spoken = [
  {"n":0,"who":"pilot","begins":2.164,"lasts":4.82,"words":"We’re through the rubble, Captain. The library is right below us.","at":[0.04,0.2,0.4,0.58,1,2.27,2.38,3,3.48,3.86,4.18]},
  {"n":1,"who":"captain","begins":7.645,"lasts":1.52,"words":"Can we read it now?","at":[0.04,0.2,0.42,0.8,0.94]},
  {"n":2,"who":"hana","begins":9.735,"lasts":6.84,"words":"At dawn we’ll see every mark. But we won’t know what they mean, and there’s nobody left to ask.","at":[0.05,0.24,0.78,0.88,1.27,1.56,2.67,2.76,2.9,3.24,3.46,3.64,3.82,4.79,4.88,5.12,5.54,5.94,6.12]},
  {"n":3,"who":"engineer","begins":20.406,"lasts":3.72,"words":"I hope it says how you build a Dyson sphere.","at":[0.05,0.16,0.42,0.6,1.48,1.66,1.86,2.28,2.5,3.02]},
  {"n":4,"who":"pilot","begins":24.677,"lasts":3.22,"words":"Or where they all went and why.","at":[0.03,0.38,1.12,1.3,1.56,1.96,2.48]},
  {"n":5,"who":"hana","begins":28.386,"lasts":4.7,"words":"Or all their scientific breakthroughs in physics, chemistry, and engineering!","at":[0.05,0.2,0.5,0.7,1.28,2.04,2.18,2.93,3.62,3.7]},
  {"n":6,"who":"captain","begins":33.7,"lasts":6,"words":"Or why they wanted somebody to come. I’d like to know that before I send anyone down there.","at":[0.04,0.16,0.54,0.74,1.06,1.54,1.72,2.82,3,3.16,3.32,3.54,3.82,4.14,4.32,4.66,5.12,5.48]},
  {"n":7,"who":"hana","begins":40.1,"lasts":5.78,"words":"Then let’s find out! They built it to be read, so there has to be a place to start.","at":[0.05,0.24,0.66,0.96,1.88,2.04,2.42,2.61,2.7,2.84,3.64,3.78,3.96,4.26,4.42,4.54,4.69,4.94,5.14]},
  {"n":8,"who":"engineer","begins":47.093,"lasts":4.98,"words":"But with every flash we get another row, and every row is different.","at":[0.04,0.16,0.34,0.76,1.18,1.48,1.68,2.04,2.96,3.08,3.54,3.9,4.16]},
  {"n":9,"who":"hana","begins":52.52,"lasts":6.9,"words":"Not quite. This shape is in all five of them. And each time, it’s a little farther along.","at":[0.04,0.43,1.41,1.66,2.05,2.24,2.58,2.8,3.16,3.38,4.02,4.14,4.48,5.18,5.34,5.46,5.74,6.2]},
  {"n":10,"who":"engineer","begins":60.404,"lasts":4.22,"words":"Then it’s the same thing, just a moment later each time.","at":[0.05,0.24,0.46,0.6,0.94,1.92,2.14,2.28,2.68,3.14,3.54]},
  {"n":11,"who":"hana","begins":65.071,"lasts":10.38,"words":"Architect, your software saved them in order, didn’t it? We will let Kite learn their language just like it learned ours! Kite, look through all of them and try to understand them.","at":[0.04,0.84,1,1.44,1.88,2.02,2.16,2.66,2.84,3.27,3.44,3.62,3.82,4.18,4.52,4.74,5.22,5.6,5.88,6,6.24,7.13,7.73,7.94,8.14,8.46,8.6,8.78,8.98,9.24,9.4,9.86]},
  {"n":12,"who":"pilot","begins":76.642,"lasts":1.3,"words":"They’re swimming!","at":[0.04,0.34]},
  {"n":13,"who":"engineer","begins":78.41,"lasts":3.24,"words":"They’ve carved a whole story into stone!","at":[0.04,0.3,0.74,0.92,1.26,1.92,2.26]},
  {"n":14,"who":"hana","begins":82.203,"lasts":1.24,"words":"Is that them?","at":[0.05,0.24,0.64]},
  {"n":15,"who":"captain","begins":84.08,"lasts":3.11,"words":"The big one’s waiting for the little one.","at":[0.04,0.16,0.5,0.82,2.02,2.16,2.3,2.54]},
  {"n":16,"who":"engineer","begins":90.55,"lasts":2.98,"words":"It’s teaching the little one to count.","at":[0.05,0.37,0.76,1.08,1.32,2.07,2.18]},
  {"n":17,"who":"hana","begins":94.01,"lasts":3.22,"words":"And us! Numbers are something we both know.","at":[0.04,0.22,1.15,1.6,1.72,2.02,2.28,2.62]},
  {"n":18,"who":"kite","begins":98.16,"lasts":6.02,"words":"Every number has its own mark, up to eleven. Then twelve gets two digits.","at":[0.04,0.34,0.68,1.02,1.18,1.56,2.34,2.51,2.7,3.66,3.88,4.36,4.78,5.16]},
  {"n":19,"who":"engineer","begins":104.93,"lasts":5.74,"words":"Look at their hands. Twelve fingers! That’s why they count in twelves.","at":[0.04,0.22,0.39,0.52,1.66,2.06,3.47,3.84,4.02,4.2,4.56,4.82]},
  {"n":20,"who":"kite","begins":111.78,"lasts":2.24,"words":"The other signs could be words.","at":[0.03,0.22,0.5,0.98,1.26,1.44]},
  {"n":21,"who":"engineer","begins":114.68,"lasts":5.28,"words":"Here! The big one has one sign. With the little one, there are two.","at":[0.04,0.6,0.94,1.2,1.44,1.7,2.08,3.24,3.36,3.48,3.74,4.24,4.48,4.6]},
  {"n":22,"who":"pilot","begins":120.89,"lasts":4.76,"words":"It’s the same sign, only smaller. So it means “little one”!","at":[0.03,0.2,0.32,0.66,1.38,1.72,3.11,3.28,3.42,3.78,4.16]},
  {"n":23,"who":"engineer","begins":126.31,"lasts":4.44,"words":"Then what’s this? Big one, something, little one.","at":[0.04,0.22,0.58,1.76,1.94,2.46,3.6,3.88]},
  {"n":24,"who":"pilot","begins":131.68,"lasts":2.38,"words":"Easy! It’s turning around.","at":[0.05,1.21,1.4,1.66]},
  {"n":25,"who":"captain","begins":134.63,"lasts":3.01,"words":"Or it’s waiting. That fits, too.","at":[0.05,0.24,0.44,1.74,2.04,2.4]},
  {"n":26,"who":"hana","begins":138.21,"lasts":3.62,"words":"Then we need a second picture. Kite, where else is that sign?","at":[0.03,0.22,0.38,0.56,0.68,1,1.7,2.26,2.46,2.74,2.86,3.06]},
  {"n":27,"who":"kite","begins":142.94,"lasts":3.78,"words":"Under a light that goes out and comes on again.","at":[0.04,0.3,0.58,0.86,1.12,1.52,2.26,2.38,2.82,3.18]},
  {"n":28,"who":"engineer","begins":147.56,"lasts":4.08,"words":"A light can’t turn around. And it doesn’t wait.","at":[0.04,0.2,0.54,1,1.28,2.66,2.78,2.94,3.44]},
  {"n":29,"who":"pilot","begins":152.66,"lasts":2.84,"words":"No. But it comes back!","at":[0.03,1.31,1.4,1.61,1.94]},
  {"n":30,"who":"captain","begins":157.839,"lasts":3.53,"words":"That’s a nice guess. How do you know it’s right?","at":[0.05,0.28,0.36,0.58,2.09,2.24,2.36,2.48,2.68,2.92]},
  {"n":31,"who":"kite","begins":161.836,"lasts":7.15,"words":"I don’t, Captain. It fits the pictures I learned it from. We need one that nobody has seen.","at":[0.04,0.18,0.72,1.7,1.99,2.2,2.47,2.84,3.12,3.48,3.63,4.61,4.8,5.1,5.4,5.66,6.2,6.54]},
  {"n":32,"who":"hana","begins":169.509,"lasts":3.94,"words":"The sea goes on around the edge, so there’s another picture behind!","at":[0.05,0.2,0.46,0.78,1.04,1.24,1.44,1.94,2.22,2.46,2.82,3.22]},
  {"n":33,"who":"kite","begins":173.972,"lasts":8.16,"words":"Here the little one is alone, but the signs say that the big one comes back. So the next picture should show both.","at":[0,0.28,0.52,0.78,1.06,1.24,2.33,2.42,2.58,3.02,3.36,3.64,3.72,4.04,4.32,4.7,5.69,5.88,6.04,6.4,6.94,7.24,7.54]},
  {"n":34,"who":"pilot","begins":183.045,"lasts":2.42,"words":"I only see one.","at":[0,0.36,1.32,1.66]},
  {"n":35,"who":"engineer","begins":185.933,"lasts":6.1,"words":"Give me a moment. Our own lamp is tiny, and that’s a kilometre of stone.","at":[0.05,0.2,0.32,0.46,1.39,1.96,2.2,2.56,2.76,3.34,4,4.32,4.4,5.18,5.32]},
  {"n":36,"who":"hana","begins":193.782,"lasts":1,"words":"There it is!","at":[0.04,0.34,0.48]},
  {"n":37,"who":"engineer","begins":195.194,"lasts":2.02,"words":"Kite, you can read!","at":[0.05,0.87,1.02,1.24]},
  {"n":38,"who":"kite","begins":199.897,"lasts":5.46,"words":"The big one swims away. This time it doesn’t say “comes back”.","at":[0.03,0.2,0.5,0.84,1.24,2.46,2.76,3.14,3.53,3.91,4.24,4.78]},
  {"n":39,"who":"hana","begins":206.949,"lasts":1.23,"words":"It’ll come back.","at":[0.05,0.28,0.66]},
  {"n":40,"who":"pilot","begins":215.499,"lasts":2.14,"words":"Mara, your lamp is still on.","at":[0.02,0.75,0.88,1.24,1.38,1.62]},
  {"n":41,"who":"engineer","begins":218.144,"lasts":4.36,"words":"No, it isn’t. The stone is giving the light back!","at":[0.04,0.78,0.9,1.78,2.18,2.6,2.84,3.14,3.34,3.68]},
  {"n":42,"who":"kite","begins":223.008,"lasts":8.14,"words":"The inside is glass, and it’s full of digits! I store my words as numbers. Maybe they did, too.","at":[0.03,0.2,0.72,1.04,1.56,2.08,2.52,2.74,2.92,4.22,4.34,4.74,4.96,5.42,5.64,6.65,7,7.2,7.5]},
  {"n":43,"who":"hana","begins":231.585,"lasts":3.72,"words":"Then there has to be a list that says which number is which word.","at":[0.05,0.24,0.42,0.68,0.8,0.92,1.04,1.38,1.62,1.86,2.2,2.52,2.82,3.12]},
  {"n":44,"who":"kite","begins":236.288,"lasts":5.74,"words":"The corners! I took those for page numbers, but every picture has its own.","at":[0.03,0.23,1.42,1.52,1.83,2.08,2.3,2.68,3.55,3.66,4.1,4.58,4.92,5.08]},
  {"n":45,"who":"hana","begins":242.533,"lasts":4.82,"words":"It’s a dictionary. The whole crater is a dictionary!","at":[0.04,0.28,0.56,2.16,2.28,2.68,3.24,3.56,3.68]},
  {"n":46,"who":"kite","begins":250.247,"lasts":2.83,"words":"The first number stands for the little one.","at":[0.03,0.18,0.62,1.02,1.5,1.84,2,2.28]},
  {"n":47,"who":"pilot","begins":253.719,"lasts":0.86,"words":"“Comes back.”","at":[0.04,0.3]},
  {"n":48,"who":"engineer","begins":255.152,"lasts":1.11,"words":"And the light!","at":[0.05,0.2,0.34]},
  {"n":49,"who":"hana","begins":256.972,"lasts":3.64,"words":"The little one comes back to the light.","at":[0.04,0.22,0.54,1.53,1.82,2.68,2.78,2.94]},
  {"n":50,"who":"kite","begins":261.526,"lasts":5,"words":"The order matters, too. First who, then what they do, then where.","at":[0.02,0.16,0.5,0.98,1.8,2.08,2.73,2.96,3.2,3.4,4.06,4.34]},
  {"n":51,"who":"pilot","begins":267.919,"lasts":3.82,"words":"Then the little one left, too. And it got home.","at":[0.04,0.24,0.4,0.58,0.84,1.46,2.71,2.88,2.98,3.22]},
  {"n":52,"who":"captain","begins":272.38,"lasts":6.14,"words":"Or it hasn’t, and somebody’s calling it. “Little one, come back to the light.”","at":[0.04,0.2,0.36,1.43,1.56,2.22,2.6,3.62,3.84,4.86,5.08,5.34,5.48,5.62]},
  {"n":53,"who":"hana","begins":279.708,"lasts":2.72,"words":"Or the little one is us.","at":[0.05,1.04,1.14,1.38,1.72,2]},
  {"n":54,"who":"captain","begins":283.001,"lasts":1.58,"words":"That’s what worries me.","at":[0.04,0.46,0.66,1.08]},
  {"n":55,"who":"kite","begins":285.564,"lasts":11.84,"words":"Captain, I’ve decoded all sixty-six megabytes from our pictures. It’s a manual! It explains how to decode a much larger set of data, stored in glass plates.","at":[0.04,0.82,1,1.48,1.88,2.6,3.48,3.68,3.84,4.82,5,5.1,6.04,6.38,6.9,7.14,7.28,7.8,7.98,8.4,8.94,9.28,9.42,9.8,10.36,10.58,10.96]},
  {"n":56,"who":"engineer","begins":297.977,"lasts":4.76,"words":"It even says what kind of light you need, and how deep the layers are.","at":[0.05,0.18,0.5,0.84,1.18,1.5,1.66,1.98,2.2,2.54,3,3.24,3.64,3.9,4.22]},
  {"n":57,"who":"hana","begins":303.242,"lasts":1.37,"words":"And where are the plates?","at":[0.05,0.18,0.46,0.58,0.66]},
  {"n":58,"who":"kite","begins":305.185,"lasts":3.9,"words":"Under the surface. Where they left one place empty.","at":[0.04,0.3,0.5,1.62,1.78,1.94,2.36,2.72,3.16]},
  {"n":59,"who":"captain","begins":310.409,"lasts":11.37,"words":"Well, a spider doesn’t teach the flies to read. Go down, Sophia, and Malik will guide your pods. The next count gives you half an hour.","at":[0.05,0.69,0.84,1.3,1.74,2.04,2.26,2.68,2.92,4.41,4.56,5.04,5.91,6.02,6.48,6.66,7.02,7.22,8.81,8.94,9.26,9.66,10.06,10.26,10.64,10.86]},
  {"n":60,"who":"captain","begins":322.967,"lasts":2.04,"words":"I’ll keep the channel open.","at":[0.05,0.26,0.66,0.87,1.24]},
  {"n":61,"who":"hana","begins":339.676,"lasts":5.56,"words":"Captain, we’ve found them! Each plate holds more data than all the monoliths together.","at":[0.04,0.74,0.98,1.24,1.79,2.02,2.38,2.72,3.06,3.42,3.81,4.02,4.18,4.8]},
  {"n":62,"who":"hana","begins":346.143,"lasts":3.02,"words":"There’s a door here, but it has no handle.","at":[0.04,0.32,0.42,0.74,1.64,1.72,1.84,2.08,2.32]},
  {"n":63,"who":"kite","begins":349.723,"lasts":5.22,"words":"The manual is the key! Tilt your lamp until the light meets the mark.","at":[0.03,0.18,0.66,1.08,1.24,2.25,2.56,2.74,3.17,3.46,3.7,4.04,4.46,4.66]},
  {"n":64,"who":"hana","begins":358.972,"lasts":4.12,"words":"Look, the dust is floating! There’s gas in here.","at":[0.04,0.86,0.96,1.36,1.58,2.76,2.98,3.4,3.62]},
  {"n":65,"who":"engineer","begins":363.652,"lasts":3.06,"words":"It’s argon, so nothing in there ever rusts.","at":[0.05,0.34,0.98,1.06,1.48,1.66,1.88,2.26]},
  {"n":66,"who":"hana","begins":368.879,"lasts":3.32,"words":"Malik, turn off your lamp for a moment.","at":[0.04,1.04,1.38,1.74,1.94,2.41,2.62,2.78]},
  {"n":67,"who":"hana","begins":393.9,"lasts":3.26,"words":"They wanted somebody to see this.","at":[0.04,0.22,1.37,1.9,2.26,2.62]},
  {"n":68,"who":"captain","begins":410.4,"lasts":2.4,"words":"Sophia, what do you see?","at":[0.02,1.43,1.62,1.72,1.84]},
  {"n":69,"who":"hana","begins":414.95,"lasts":4.46,"words":"It goes down for kilometres, and every wall is full of plates!","at":[0.04,0.22,0.46,0.68,0.9,1.52,2.08,2.48,2.84,3.06,3.42,3.69]},
  {"n":70,"who":"captain","begins":420.227,"lasts":2.36,"words":"Take your time, Sophia.","at":[0.04,0.32,0.5,1.62]},
  {"n":71,"who":"hana","begins":435.02,"lasts":4.66,"words":"There aren’t any stairs. They swam in here, just like us!","at":[0.05,0.2,0.51,0.68,2.07,2.18,2.76,2.98,3.59,3.8,4.02]},
  {"n":72,"who":"pilot","begins":442.6,"lasts":2.74,"words":"Hold still. You’ve got “comes back” on your cheek.","at":[0.04,0.22,0.78,1.2,1.41,1.64,1.94,2.16,2.26]},
  {"n":73,"who":"hana","begins":446.6,"lasts":2.68,"words":"It’s the light through the plate. Look, now it’s on you!","at":[0.04,0.23,0.32,0.66,0.74,0.91,1.53,1.91,2.04,2.2,2.32]},
  {"n":74,"who":"pilot","begins":449.74,"lasts":1.26,"words":"Sophia, it’s all of them!","at":[0.03,0.5,0.58,0.84,0.94]},
  {"n":75,"who":"captain","begins":474.58,"lasts":4.14,"words":"That was one fifty-seven, Sophia. Come back.","at":[0.04,0.24,0.46,0.76,1.38,3.24,3.48]},
  {"n":76,"who":"captain","begins":479.358,"lasts":3.02,"words":"Mara, give them all the light we have.","at":[0.04,0.82,0.98,1.18,1.58,1.8,2.08,2.34]},
  {"n":77,"who":"hana","begins":483.691,"lasts":5.74,"words":"Stargazer, we’re coming up with twelve plates! There’s a drawing on the first one. I’m sending you a picture!","at":[0.03,0.92,1.04,1.28,1.48,1.68,1.92,2.79,2.96,3.02,3.36,3.54,3.64,3.92,4.54,4.68,4.94,5.1,5.25]},
  {"n":78,"who":"engineer","begins":491.42,"lasts":3.92,"words":"The breaker tripped! The radio’s been running on the same line as the lamp.","at":[0.04,0.12,0.38,1.06,1.38,1.8,1.92,2.2,2.36,2.48,2.76,3.06,3.26,3.36]},
  {"n":79,"who":"captain","begins":495.74,"lasts":1.62,"words":"Sophia, say again?","at":[0.03,0.88,1.02]},
  {"n":80,"who":"captain","begins":498.26,"lasts":3.64,"words":"Architect, I promised her an open channel.","at":[0.03,1.42,1.52,2.08,2.34,2.54,2.92]},
].map(line => ({ ...line, begins:inFilm(line.begins) }));
/** The one line that contains PART. Lines are found by their words, because numbers shift with every change of the script. */
export function line(part) {
  const found = spoken.filter(({ words }) => words.includes(part));
  if (found.length !== 1) throw new Error(`${found.length} lines of the clip contain “${part}”`);
  return found[0];
}
/** When the line that contains PART has been said. */
export const ends = part => { const { begins, lasts } = line(part); return begins+lasts; };
/** When PART itself is said: the second at which its first word begins. */
export function said(part) {
  const { words, begins, at } = line(part), before = words.slice(0, words.indexOf(part)).split(/\s+/).filter(word => /[\p{L}\p{N}]/u.test(word)).length;
  return begins+at[before];
}
/** The shot of that name. */
export function shot(name) {
  const found = plan.find(one => one.name === name);
  if (!found) throw new Error('The clip has no shot '+name);
  return found;
}
