"""python3 tools/takes.py: the clean recordings of the film's lines (no music, no room) with silence round them, for Epic's audio-driven animation.
Every take is checked against the film's sound at its place (correlation). -> work/performance/wav/NN.wav, manifest.json"""
import json, wave, subprocess
from pathlib import Path
import numpy as np
CLIP = Path(__file__).resolve().parents[4]; OUT = CLIP/'film/metahuman/work/performance'; RATE = 48000; BEFORE, AFTER = .5, .7
board = json.loads((CLIP/'sketches/assets/clip5/ember-dialogue-v3-board.json').read_text())['lines']
film = np.frombuffer(subprocess.check_output(['/opt/homebrew/bin/ffmpeg', '-v', 'error', '-i', str(CLIP/'sketches/assets/clip5/ember-dialogue-v3.m4a'), '-ac', '1', '-ar', str(RATE), '-f', 's16le', 'pipe:1']), '<i2').astype(float)
retake = {24: '24-Sophia-v3', 27: '27-Sophia-v3', 46: '46-Sophia', 48: '48-Sophia'}
def read(p):
    return np.frombuffer(subprocess.check_output(['/opt/homebrew/bin/ffmpeg', '-v', 'error', '-i', str(p), '-ac', '1', '-ar', str(RATE), '-f', 's16le', 'pipe:1']), '<i2').astype(float)
m = {}
for l in board:
    n = l['n']; p = CLIP/'film/dialogue-retakes'/f'{retake[n]}.wav' if n in retake else CLIP/'draft/voices-4'/f'{n:02}.wav'
    if l['speaker'] == 'Kite': continue
    x = read(p); a = max(0, int((l['start'] - .4)*RATE)); y = film[a:a + len(x) + int(.8*RATE)]; N = 1 << int(np.ceil(np.log2(len(x) + len(y)))); c = np.fft.irfft(np.fft.rfft(y, N)*np.conj(np.fft.rfft(x, N)), N)[:len(y) - len(x)]
    at = int(c.argmax()); r = c[at]/np.linalg.norm(x)/np.linalg.norm(y[at:at + len(x)]); start = (a + at)/RATE
    peak = abs(x).max(); s = x*min(1, 26000/peak) if peak > 26000 else x*(20000/peak); s = np.r_[np.zeros(int(BEFORE*RATE)), s, np.zeros(int(AFTER*RATE))].round().astype('<i2')
    with wave.open(str(OUT/'wav'/f'line{n:02}.wav'), 'wb') as w: w.setnchannels(1); w.setsampwidth(2); w.setframerate(RATE); w.writeframes(s.tobytes())
    m[f'line{n:02}'] = dict(n=n, speaker=l['speaker'], text=l['text'], source=str(p.relative_to(CLIP)), film_start=round(start - BEFORE, 4), voice_at=BEFORE, voice_length=round(len(x)/RATE, 4), duration=round(len(s)/RATE, 4), board_start=l['start'], correlation=round(float(r), 3))
    if r < .8 or abs(start - l['start']) > .02: print(n, l['speaker'], 'board', l['start'], 'found', round(start, 3), 'r', round(r, 3), 'len', len(x)/RATE, l['length'])
(OUT/'manifest.json').write_text(json.dumps(m, indent=1, ensure_ascii=False)); print(len(m), 'takes', round(sum(v['duration'] for v in m.values())), 's')
