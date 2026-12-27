# /// script
# requires-python = ">=3.11"
# dependencies = ["numpy", "scipy", "soundfile", "pyloudnorm", "imageio-ffmpeg"]
# ///
"""The sound effects of the opening film, one recording beside the voices and the music: render.py [folder for the parts and the music, to check them]. Writes assets/voidbound/foley.mp3 and the film's track from it.
Takes from Stable Audio 3 Small SFX (make-takes.py), and what the computed effects of today do better: the pulse of the counting star and the weight of the blow.
Every moment comes from the film's own code (cues.mjs). How loud something is says LUFS, as an ear hears it, at its strongest moment. The scale is that of clip 2: voices -23, music -30, effects -34 to -46, and only what shakes the ship is louder.

One rule for each place. On the hill there is air, so one hears the night. Out in space there is none: there one hears only what the ship or the dock itself carries, dull and deep, as with a hand on the steel. Inside one hears the ship's
breath, and when the fans stop it is gone until the student has repaired it."""
import importlib.util, json, subprocess, sys
from pathlib import Path
sys.dont_write_bytecode = True
import numpy as np, pyloudnorm, soundfile as sf
from imageio_ffmpeg import get_ffmpeg_exe
from scipy.signal import butter, resample_poly, sosfilt, sosfiltfilt
B = Path(__file__).resolve().parent; G = B.parents[1]; R = 48000
def module(name, path): s = importlib.util.spec_from_file_location(name, path); m = importlib.util.module_from_spec(s); s.loader.exec_module(m); return m
polish = module('polish', B/'polish.py'); old = module('old', G/'scripts/render_voidbound_foley.py')
db = lambda v: 10**(np.asarray(v, float)/20)
def soft(x): x = np.clip(x, 0, 1); return x*x*(3-2*x)
def band(x, low, high, n=2): return sosfiltfilt(butter(n, ([low, high] if low and high else low or high), 'band' if low and high else 'high' if low else 'low', fs=R, output='sos'), x, axis=0)
def heard(x, seconds=.4):
    """How loud the loudest piece of so many seconds is, in LUFS."""
    m = pyloudnorm.Meter(R, block_size=seconds); n = int(seconds*R); x = np.pad(x, ((n, n), (0, 0))); return max(m.integrated_loudness(np.concatenate([x[i:i+n]]*2)) for i in range(0, len(x)-n, n//4))
C = json.loads(subprocess.check_output(['node', '--input-type=module', '-e', f"console.log(JSON.stringify((await import('{B}/cues.mjs')).cues))"]))
N = round(C['end']*R); T = np.arange(N)/R; parts = {}
def decoded(p): return np.frombuffer(subprocess.run([get_ffmpeg_exe(), '-loglevel', 'error', '-i', str(p), '-f', 'f32le', '-ar', str(R), '-ac', '2', '-'], capture_output=True, check=True).stdout, '<f4').reshape(-1, 2).astype(float)
# Steady sounds: here the noise is the sound itself. All others are cleaned.
STEADY = ('wind', 'launch', 'engines', 'tunnel', 'jump', 'fan', 'core', 'fry')
def take(name, a=0, b=None, rate=1, low=42, high=None):
    """A piece of a take, both sides equally loud, without what is too deep for a small speaker. A RATE below 1 makes it slower and deeper, and so larger."""
    x, r = sf.read(B/f'takes/{name}.ogg', always_2d=True); x = resample_poly(x, R//300, r//300, axis=0); x = x/np.maximum(x.std(0), 1e-9)*x.std(); x = x if name.split('-')[0] in STEADY else polish.clean(x); x = band(x, low, high, 2); x = x[int(a*R):int(b*R) if b else None]
    if rate != 1: x = np.stack([np.interp(np.arange(0, len(x)-1, rate), np.arange(len(x)), x[:, c]) for c in (0, 1)], 1)
    return x
def ends(x, comes=.005, goes=.05): t = np.arange(len(x))/R; return x*(soft(t/comes)*soft((t[-1]-t)/goes))[:, None]
def side(x, pan): a = (np.clip(pan, -1, 1)+1)*np.pi/4; return x*np.stack(np.broadcast_arrays(np.cos(a), np.sin(a)), -1)*2**.5
def level(x, lufs, seconds=.4): return x*db(lufs-heard(x, seconds))
def put(name, x, at):
    out = parts.setdefault(name, np.zeros((N, 2))); i = round(at*R); cut = max(0, -i); y = x[cut:max(0, N-i)]; out[i+cut:i+cut+len(y)] += y
def struck(x):
    """From where it is first heard. A take can begin with a moment of silence, and then the sound would come after the picture."""
    e = np.sqrt(np.convolve((x**2).sum(1), np.ones(96)/96, 'same')); return x[max(0, int(np.flatnonzero(e > .3*e.max())[0])-140):]
def curve(points, scale=lambda v: v): p = np.array(points, float); return scale(np.interp(T, p[:, 0], p[:, 1]))
def long(x, seconds, melt=2.):
    """A steady take made longer: its end melts into its beginning."""
    m = int(melt*R); w = np.sin(np.linspace(0, np.pi/2, m))[:, None]; loop = x[m:].copy(); loop[-m:] = x[-m:]*w[::-1]+x[:m]*w; return np.tile(loop, (int(seconds*R)//len(loop)+2, 1))[:int(seconds*R)]
def during(a, b, comes, goes): return soft((T-a)/comes)*soft((b-T)/goes)
S, J = C['shots'], C['jump']

# 1. The hill, 0:00 to 0:15. A quiet night with one cricket, and the wind that moves her hair. When the camera is beside her face the wind is nearer. It all goes with the picture, and then space is silent.
hill = C['hill']; away = during(-1, hill['gone'], .5, hill['gone']-hill['leaves'])*soft((T+.05)/.9)
crickets = sosfilt(butter(1, 2600, 'low', fs=R, output='sos'), take('night-1', .3, 29, .76, low=180), axis=0)  # Slower and so deeper, and softer at the top: Tobias found them a little sharp.
put('night', level(long(ends(crickets, .01, .3), 17), -43.4, 3), 0); parts['night'] *= away[:, None]
breeze = take('wind-3', .3, 19.5, .88, low=80); breeze = sosfilt(butter(1, 1300, 'low', fs=R, output='sos'), breeze+1.0*band(breeze, 130, 420), axis=0)  # Warmer, as Tobias asked: more of the soft deep of it, less hiss.
put('wind', level(long(ends(breeze, .01, .3), 17), -34, 3), 0); parts['wind'] *= (away*curve([(0, -4), (3, -2), (6, -5), (hill['closeUp']-.2, -4), (hill['closeUp']+.6, 1.5), (12, 0), (14, 1.5)], db))[:, None]
# 2. The star counts, as today: a soft pulse and no metal. Nobody knows yet that plates close there. Her numbers have no sound: Tobias did not want a pen there.
beat = np.zeros((N, 2), np.float32); old.count(beat, { 'count':C['dims'], 'dim':C['dims']['length'] }); parts['star'] = beat.astype(float)
# 3. The newspapers land on the board, each beside its place, and the headline on top of them.
def sheet(name, lufs): return ends(level(take(name, .05, 1.3, .74, low=110, high=1500), lufs), .09, .7)  # Soft paper laid down, deep and without a blow.
for k, (at, where) in enumerate(C['papers']): put('paper', side(sheet(f'page-{k+1}', -46), .4*where), at-.22)
put('paper', sheet('page-6', -44), C['headline']-.22)
# 4. The dock on the Moon, 0:53 to 1:07. No air, so all of it comes dull through the ground: strikes far off in the hall, the torches as long and as bright as they burn, the workboat, the arms that let go, and then the engines.
yard = C['yard']; put('yard', level(take('yard-2', 0, 9.6, low=60, high=900), -37), yard+.35); parts['yard'] *= during(yard, C['arms'][0]+.6, .4, 1.2)[:, None]
heat = np.array(C['weld']); s = C['weldFrom']+np.arange(len(heat))/25; torch = take('fry-3', .1, 7.5, low=90, high=12000); torch = level(long(ends(torch, .01, .01), 12, .5), -40, 1.5); put('torches', torch, C['weldFrom'])
parts['torches'] = side(parts['torches'], np.interp(T, s, (heat[:, 1]-836)/1300))*(np.interp(T, s, heat[:, 0]/3, right=0)*soft((T-yard)/.5))[:, None]
put('boat', level(take('boat-4', 0, None, low=90, high=1500), -36), 59.3-3.46)
# A latch that snaps open, the motors that fold the arms, and the clack with which they stop; under it a little of their weight.
put('arms', level(struck(take('latch-1', 0, 1.75, 1.0, low=130, high=6500)), -32), C['arms'][0]); put('arms', ends(level(struck(take('latch-4', 1.08, 1.6, low=130, high=6500)), -32), .001, .2), C['arms'][2]); put('arms', level(take('clamps-5', .08, None, 1.0, low=70, high=1600), -38), C['arms'][0]+.005)
put('launch', level(take('launch-3', .1, None, .92, low=45, high=1500), -29, 1.), C['cut']-.4-3.68/.92); parts['launch'] *= (soft((T-C['ignition']+.3)/1.6))[:, None]
# 5. Past the ship, 1:07 to 1:39. The engines are as loud as they are near, and wander out of the picture on the left. Before Mara says "look at this sunrise" they have faded: the sunrise belongs to the score alone.
drone = level(long(ends(take('engines-2', 1.5, 28.5, low=48, high=1100), .01, .01), 36), -34, 3); put('engines', drone, 68)
parts['engines'] = side(parts['engines'], curve([(68, -.2), (76, -.3), (82, -.45), (86, -.6), (90, -.8), (97, -.6)]))*(during(68, 99.4, 5, 2.6)*curve([(68, -6), (76, -4), (82, -1), (86, 0), (90, -4), (95, -8), (99, -12)], db))[:, None]
# 6. The Captain's console, 1:45 to 2:00: only the channel that opens and closes around his daughter's words.
call, over = C['lines'][19]
put('radio', level(take('radio-2', .08, .42, low=300, high=5000), -39), call-.94)
hiss = level(long(ends(take('radio-2', 1.45, 2.7, low=500, high=4200), .01, .01), over-call+.75, .4), -58, 1.); put('radio', ends(hiss, .3, .4), call-.85)  # No click at the end: the shared player joins two pieces of the film right after her last word.
# 7. The rings close and lock, the drive gathers, and she jumps. Today's effects stay below as the foundation; the takes give them a body.
cue = old.edit(); mix = np.zeros((N, 2), np.float32); old.rings(mix, cue); parts['rings'] = mix.astype(float)
for (_, at), name, rate, pan in zip(J['rings'], ('lock-3', 'lock-1'), (.80, .86), (-.2, .25)): put('rings', side(level(take(name, .10, None, rate, high=2600), -33), pan), at-.08)
mix = np.zeros((N, 2), np.float32); old.crossing(mix, cue); parts['drive'] = mix.astype(float)*db(-2.5)
put('jump', level(take('jump-4', 0, None), -25), J['start']-2.04); parts['jump'] *= during(0, J['start']+4.2, .1, 3)[:, None]
put('passage', level(take('tunnel-2', 1.5, 15.5, low=48), -31, 2), J['start']+.4); parts['passage'] *= during(J['start']+.4, J['off'], 3, .35)[:, None]
# 8. The rock. Weight and plates as today, and the real clatter of a hit hull above them, short, since Malik shouts at once. Then the frame bends into the dark.
mix = np.zeros((N, 2), np.float32); old.strike(mix, cue); parts['blow'] = mix.astype(float)*db(-1.5)
x = level(take('hit-2', .06, None, low=70), -24); t = np.arange(len(x))/R; put('blow', x*np.exp(-np.maximum(0, t-.12)/.42)[:, None], J['strike']-.02)
put('groan', ends(level(take('groan-3', 2.7, 6.6), -32), .5, 1.2), C['lines'][24][1]-.25)
# 9. The bridge after the jump, 2:27 to 2:57. No hum, as Tobias wished; the fan is heard more and more, and metal ticks as it cools. Then the breaker, and the fan runs down exactly as its blades do. What is left is the silence that the exercise is about.
speed = np.interp(T, C['fanFrom']+np.arange(len(C['fan']))/100, C['fan']); turn = np.cumsum(speed); first = int((S['arrival-dark']+.6)*R); fan = long(ends(take('fan-5', 1, 19, low=70, high=1500), .01, .01), 34, 3.); fan = level(fan, -29.5, 3)
at = turn[first:]-turn[first]; near = curve([(148, -14), (165, -8), (S['charter']-.02, -4), (S['charter']+.05, 0)], db)*during(first/R, 999, 3, 1); parts['fan'] = np.zeros((N, 2))
parts['fan'][first:] = np.stack([np.interp(at, np.arange(len(fan)), fan[:, c]) for c in (0, 1)], 1); parts['fan'] *= (near*speed**1.4)[:, None]
put('breaker', side(level(take('breaker-1', 1.38, 2.8, low=60), -30), .15), C['breaker']-.05)
for k, (at, pan, how) in enumerate([(149.2, -.6, 0), (152.9, .5, -4), (158.6, -.3, -2), (165.4, .7, -3), (174.9, -.7, -4), (215.6, .6, -2), (223.7, -.4, -3)]): a = [0, 3.0, 5.6, 6.2, 7.75, 9.6, 11.1, 13.2, 15.5][k]; put('ticks', side(ends(level(take('ticks-3', a, a+.7, low=250, high=7000), -44+how), .003, .3), pan), at)
# 10. The engine room, 3:03 to 3:19. The torn cable spits when one sees it spit. Just before the Captain says that the cabins are sealed, three doors shut, each farther away.
sparks = [('sparks-1', 0, .30), ('sparks-2', 1.42, .32), ('sparks-3', 0, .45), ('sparks-4', 1.42, .3), ('sparks-5', 1.84, .14), ('sparks-1', 1.50, .30), ('sparks-2', 2.2, .4), ('sparks-3', 1.9, .16), ('sparks-4', 3.0, .22), ('sparks-5', 1.48, .3), ('sparks-1', 2.32, .2)]
for (at, size), (name, a, lasts) in zip(C['sparks'], sparks): put('sparks', side(ends(struck(level(take(name, a, a+lasts, low=500, high=9000), -34+20*np.log10(size))), .002, .08), -.1), at)
for k, at in enumerate((194.55, 195.0, 195.5)): put('doors', side(level(take(f'doors-{(1, 3, 5)[k]}', .1, 2.4, (.95, .9, 1)[k], low=45, high=(900, 650, 450)[k]), -35-3*k), (-.3, .3, .6)[k]), at-.1)
# 11. The core of Kite, 3:25. The chord opens with the four steps of the light, now on the notes of the score, G and D, and below it hums the machine itself.
def chord(steps, until):
    out = np.zeros((N, 2), np.float32)
    for at, pitch, lvl, pan in zip(steps, [49, 98, 146.8, 196], [-35, -38, -41, -44], [0, -.25, .3, 0]):
        t = old.time(until-at); glide = pitch*(1-.16*np.exp(-3.1*t)); voice = old.oscillator(glide)+.45*old.oscillator(1.003*glide)+.24*old.oscillator(2*glide)+.07*old.oscillator(3*glide)
        old.place(out, at, old.edges(t, .3, 1.1)*old.ease(t/.9)*(.24+.76*np.exp(-1.15*np.maximum(0, t-.9)))*voice, lvl, pan)
    return out.astype(float)
parts['core'] = chord(C['core'], C['lines'][38][0]); put('core', ends(level(take('core-3', .2, 11.2, .98, low=44), -42, 2), .5, 1.6), C['core'][0]-.02); parts['core'] *= during(0, S['your-watch']+.6, .1, 1.4)[:, None]
put('breaker', level(take('breaker-2', 1.40, 2.6, low=80), -38), C['core'][0]-.05)

# Each place has its room: the dock a long dull one that lies in the ground, the ship a short one of metal. The hill, space and what sounds in an ear have none.
for name in ('arms', 'yard', 'torches'): parts[name] = polish.room(parts[name], 1.5, -13, 900, 3)
for name in ('breaker', 'ticks', 'doors'): parts[name] = polish.room(parts[name], .55, -14, 2600, 5)
parts['sparks'] = polish.room(parts['sparks'], .22, -17, 2600, 5)
# Tobias wanted all of the dock a tenth quieter.
for name in ('yard', 'torches', 'boat', 'arms', 'launch'): parts[name] *= .9
# While somebody speaks all of it steps back a little, as in clip 2. What the picture shows at that moment steps back less.
voices = np.zeros((N, 2))
for name, at in S.items():
    x = decoded(G/f'assets/voidbound/speech/{name}.mp3'); i = round((next(a for a, _ in C['lines'] if a >= at))*R); voices[i:i+len(x)] += x[:N-i]
e = np.sqrt(np.convolve(voices.mean(1)**2, np.ones(R//20)/(R//20), 'same')); talk = np.flatnonzero(e > db(-42)); held = [[talk[0], talk[0]]]
for k in talk[1:][np.diff(talk) > .5*R]: held.append([k, k])
for h, n in zip(held, held[1:]+[[N, N]]): h[1] = talk[np.searchsorted(talk, n[0])-1]
down = np.zeros(N)
for a, b in held: down = np.maximum(down, soft((T-a/R+.35)/.35)*soft((b/R+.6-T)/.6))
for name in parts: parts[name] *= db(-(4 if name in ('wind', 'night', 'engines', 'launch', 'steam', 'fan') else 0 if name in ('star', 'blow', 'drive') else 2)*down)[:, None]

def scored():
    """The music as the game plays it: at .15, more in the jump, and nearly nothing in the silences. See scoreScene in score.mjs."""
    m = decoded(G/'assets/voidbound/music/first-contact.mp3')[:N]; m = np.pad(m, ((0, N-len(m)), (0, 0))); target = [(0, .15, 0), (J['start'], .31, 2), (C['lines'][23][0]-1.6, .15, 1.3), (J['strike']-.2, .052, .24), (J['strike']+.35, .15, 1.3), (C['lines'][24][1], .052, .24), (C['lines'][25][0]-.68, .15, 1.3), (C['lines'][31][0]-1.5, .052, .24), (C['lines'][31][1], .15, 1.3)]
    g = np.full(N, .15); now = .15
    for k, (at, to, takes) in enumerate(target): i = round(at*R); now = g[i-1] if i else .15; g[i:] = now+(to-now)*np.clip((T[i:]-at)/max(takes, .01), 0, 1)
    return m*g[:, None]
if __name__ == '__main__':
    effects = polish.finish(sum(parts.values())); print('highest peak %.1f dB' % (20*np.log10(np.abs(effects).max())))
    stem = G/'assets/voidbound/foley.mp3'; subprocess.run([get_ffmpeg_exe(), '-loglevel', 'error', '-y', '-f', 'f32le', '-ar', str(R), '-ac', '2', '-i', '-', '-c:a', 'libmp3lame', '-b:a', '160k', str(stem)], input=effects.astype('<f4').tobytes(), check=True)
    subprocess.check_call(['uv', 'run', '-q', 'scripts/join_voidbound_tracks.py'], cwd=G)  # The film plays it from one track of its own, on the clock of the film.
    if len(sys.argv) > 1:
        out = Path(sys.argv[1]); (out/'parts').mkdir(parents=True, exist_ok=True)
        for name, x in (('effects', effects), ('music', scored()), ('voices', voices), *((f'parts/{n}', x) for n, x in parts.items())): sf.write(out/f'{name}.wav', x.astype('f4'), R, subtype='FLOAT')
