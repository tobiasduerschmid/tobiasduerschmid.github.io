"""Takes for the sound of the opening film, made like those of clip 2 with Stable Audio 3 Small SFX: make-takes.py <out folder> <takes each> [name ...]. Run it with ~/stable-audio-3/.venv/bin/python."""
import sys, time
from pathlib import Path
import torch, soundfile as sf
from stable_audio_3 import StableAudioModel
# The model cuts off whatever is louder than full scale, and one hears that as a crackle. Here the sound stays whole, and a take that is too loud is made softer as a whole.
cut = torch.Tensor.clamp
torch.Tensor.clamp = lambda x, *a, **k: x if a == (-1, 1) and x.dim() == 3 else cut(x, *a, **k)
S = 'TrackType: SFX, '
sounds = {
    # The hill. The only place in the film with air, grass and animals.
    'night': (30, S+'calm summer night outdoors on a grassy mountain hill, soft distant crickets, very quiet, natural field recording, no birds, no voices, no music'),
    'wind': (20, S+'gentle night breeze moving through long dry grass and pine trees, soft gusts that rise and fall, natural field recording, no birds, no voices'),
    'pen': (3, S+'one short stroke of a pencil writing a number on paper, close, dry, quiet room'),
    'paper': (3, S+'a single newspaper sheet lands on a wooden table, one soft paper slap with a short rustle, close, dry room'),
    'page': (3, S+'gently laying down one large soft sheet of paper, warm light paper rustle, delicate, cosy, close, quiet room'),
    # The dock on the Moon, as one hears it through the ground and the steel.
    'yard': (24, S+'huge shipyard hall far away, deep muffled metal clanks and slow cranes, heard through a thick wall, low resonant, sparse, no voices'),
    'weld': (8, S+'arc welding, soft electric crackle and sizzle, distant, steady'),
    'arc': (8, S+'MIG welding steel in a workshop, continuous electric arc buzz with sizzling and crackling sparks, realistic field recording, close'),
    'latch': (4, S+'large industrial robot arm unlocks, crisp metallic latch clicks open, then a short precise servo motor whirr and a sharp mechanical clack, clean, dry'),
    'stick': (8, 'stick welding, electric arc welder, crackling and buzzing, metal workshop, field recording'),
    'fry': (8, 'arc welder at work, loud irregular crackle like bacon frying over a low 100 Hz electric buzz, short pauses, recorded in a large steel hall'),
    'boat': (7, S+'small spacecraft thruster flies past, soft smooth jet hiss from left to right, slow doppler, clean'),
    'clamps': (5, S+'giant docking clamps release a ship, deep heavy metal unlatch, short hydraulic hiss, slow, enormous scale, clean recording'),
    'launch': (14, S+'enormous spaceship engines ignite and lift off slowly, deep smooth rumble that swells and fades into the distance, no crackle, cinematic'),
    'engines': (30, S+'giant spaceship engines running, deep warm smooth steady drone, soft airy hiss of hot gas, no music, no voices'),
    'sunrise': (10, S+'soft warm glowing swell, airy gentle shimmer that slowly blooms and fades, calm, wide stereo, cinematic'),
    # The jump.
    'radio': (3, S+'soft radio channel opens, short quiet click and light static, headset, close'),
    'lock': (4, S+'one enormous metal ring locks into place, deep heavy clunk with a long soft resonance, clean recording'),
    'jump': (7, S+'massive energy surge, deep rising whoosh that bursts open into a wide powerful rush, spaceship jump, cinematic, clean'),
    'tunnel': (20, S+'rushing at enormous speed through a tunnel of energy, deep smooth wind roar with streaks passing by left and right, steady, cinematic, no music'),
    'hit': (5, S+'large rock smashes into the thick metal hull of a ship, heard from inside, one deep heavy boom, plates ring, small debris rattles'),
    'groan': (7, S+'the metal hull of a huge ship groans and creaks under stress, deep slow bending steel, heard from inside'),
    # The damaged ship.
    'settle': (24, S+'quiet inside of a large metal ship after an accident, sparse small ticks and creaks of cooling metal, very quiet, no voices'),
    'fan': (20, S+'large ventilation fan running steadily, soft even air flow with a low blade hum, close, clean recording'),
    'breaker': (3, S+'one large electrical circuit breaker trips, heavy dry clack, metal cabinet, close'),
    'sparks': (4, S+'short burst of electrical sparks from a torn cable, crisp crackle and zap, close, dry'),
    'steam': (20, S+'soft steady hiss of leaking gas from a pipe in a large engine room, quiet, no voices, no music'),
    'alarm': (4, S+'one low soft alarm tone of a ship, far away behind a thick wall, muffled, slow fade'),
    'doors': (4, S+'heavy metal bulkhead door closes and seals, deep thud with a short pressure hiss, distant, down a long corridor'),
    'ticks': (20, S+'tiny sparse metallic ticks of hot metal cooling down, irregular, very quiet, dry, close, long pauses, no voices'),
    'glow': (10, S+'one long soft breath of warm air that slowly swells and fades away, no tone, no melody, wide stereo, very gentle'),
    'core': (12, S+'large machine core slowly powers up, warm electric hum that rises smoothly and stays, soft glassy resonance, clean, no music'),
}
if __name__ == '__main__':
    out = Path(sys.argv[1]); out.mkdir(parents=True, exist_ok=True); model = StableAudioModel.from_pretrained('small-sfx')
    for name in sys.argv[3:] or sounds:
        seconds, prompt = sounds[name]
        for seed in range(1, int(sys.argv[2])+1):
            path = out/f'{name}-{seed}.wav'
            if path.exists(): continue
            began = time.time(); audio = model.generate(prompt=prompt, duration=seconds, seed=seed)
            x = audio[0].to(torch.float32).cpu(); top = float(x.abs().max())
            sf.write(path, (x/max(1, top/.98)).T.numpy(), getattr(model.model, 'sample_rate', 44100), subtype='PCM_24'); print(name, seed, f'peak {top:.2f}', f'{time.time()-began:.1f} s', flush=True)
