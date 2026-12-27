# /// script
# requires-python = ">=3.12,<3.13"
# dependencies = ["numpy", "scipy", "soundfile>=0.13", "pyloudnorm", "num2words", "mlx-whisper", "librosa"]
# ///
"""Record the student's lines in exercise 1's talks on the board, in both student voices.

The voices and file names are the interviews' own (js/voidbound/interviewer.mjs studentVoices and questionClip):
assets/voidbound/speech/ask-<female|male>-<id>.mp3, with take records in takes.json. Delivered as a junior colleague
asking people they respect: one short direction, three takes, three more on a slip and six more when the best is
hurried (over the usual pace by 40 words a minute), Whisper checking each, the take
nearest the voice's usual pace kept (render_voidbound.py TEMPO), no time stretch.

  uv run scripts/render_board_student.py --server http://127.0.0.1:8000

Writes js/voidbound/student-clips.mjs: each line's id, text, its two clips and their lengths in seconds.
"""
import argparse
import json
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT / 'scripts'))
from narration_speech.audio import RATE, write_mp3  # noqa: E402
from render_kite_voice import KEPT, Speaker, choose, tidy, update_takes, sha256  # noqa: E402
from voidbound_mix import assistant_measure  # noqa: E402
import soundfile as sf  # noqa: E402

MEDIA = ROOT / 'assets/voidbound/speech'
OUT = ROOT / 'js/voidbound/student-clips.mjs'
WORK = KEPT.parent / 'board-student'
RULE = 'board-student-1'
# interviewer.mjs studentVoices, with each voice's usual pace (render_voidbound.py TEMPO).
VOICES = {'female': ('drama3-female6', 174), 'male': ('drama3-male-a', 170)}
DIRECTION = 'interested, clear, unhurried'
LINES = [
    ('dead-air-cap-q-never', 'What must never happen again?'),
    ('dead-air-cap-q-know', 'How will you know a fix works?'),
    ('dead-air-cap-q-build', 'What would you like me to build?'),
    ('dead-air-mara-q-build', 'What would you build?'),
    ('dead-air-mara-q-never', 'What must not happen again?'),
    ('dead-air-mara-q-know', 'How would you check a fix?'),
    ('dead-air-mara-second', 'And the second?'),
    ('dead-air-talk-done', 'That’s all for now.'),
    ('dead-air-malik-log', 'Show me the log.'),
    # The student's answers to Kite's two closing questions: offered as an answer, not asked.
    ('dead-air-transfer-1-a', 'The shop stays down.'),
    ('dead-air-transfer-1-b', 'The standby takes over within seconds.'),
    ('dead-air-transfer-1-c', 'Half of the orders are lost.'),
    ('dead-air-transfer-2-a', 'The server is dropped although nothing failed.'),
    ('dead-air-transfer-2-b', 'Nothing: 3 seconds is too short to matter.'),
    ('dead-air-transfer-2-c', 'The server crashes.'),
]
ANSWER = 'thoughtful, offering an answer'


def other_lines():
    """Other exercises' student lines, as last listed: { exercise: [(id, text)] }."""
    return {path.stem.removesuffix('-lines'): [tuple(pair) for pair in json.loads(path.read_text())] for path in sorted(WORK.glob('*-lines.json'))}


def main():
    parser = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    parser.add_argument('--server', default='http://127.0.0.1:8000')
    parser.add_argument('--from-list', help='another exercise\'s student lines, a JSON list of { id, text }')
    parser.add_argument('--retake', nargs='*', default=[], help='clips to take again, with six new takes')
    parser.add_argument('--exercise', default=None, help='the exercise the listed lines belong to, the prefix of their ids')
    parser.add_argument('--restore-records', action='store_true',
                        help='write the take record of every recorded clip whose words are still the line\'s and that has none; record nothing')
    args = parser.parse_args()
    WORK.mkdir(parents=True, exist_ok=True)
    if args.from_list:
        listed = [(entry['id'], entry['text']) for entry in json.loads(Path(args.from_list).read_text())]
        (WORK / f'{args.exercise}-lines.json').write_text(json.dumps(listed, indent=1, ensure_ascii=False))
    others = other_lines()
    every = LINES + [pair for pairs in others.values() for pair in pairs]
    log_path = WORK / 'log.json'
    log = json.loads(log_path.read_text()) if log_path.exists() else {}
    for name, (voice, pace) in VOICES.items():
        speaker = Speaker(args.server, voice)
        for line_id, written in every:
            clip = f'ask-{name}-{line_id}'
            # A question is asked; anything else the student says is an answer offered.
            if line_id.startswith('dead-air-'):
                direction = ANSWER if line_id.startswith('dead-air-transfer-') else DIRECTION
            else:
                direction = DIRECTION if written.rstrip().endswith('?') else ANSWER
            spoken = f'[{direction}] ' + written.replace('3 seconds', 'three seconds')
            source = sha256(f'{RULE}/{voice}:{speaker.voice.digest}/{spoken}'.encode())
            out = MEDIA / f'{clip}.mp3'
            record = json.loads((MEDIA / 'takes.json').read_text()).get(clip, {})
            # A hurried line is taken again once with more takes; after that its best take stands.
            fast = log.get(clip, {}).get('wpm', 0) > pace + 40 and not log.get(clip, {}).get('more_takes')
            if args.restore_records:
                if not record and out.exists() and log.get(clip, {}).get('text') == written:
                    takes_json = json.loads((MEDIA / 'takes.json').read_text())
                    takes_json[clip] = dict(recording=sha256(out.read_bytes()), source=source)
                    (MEDIA / 'takes.json').write_text(json.dumps(takes_json, indent=2, sort_keys=True) + '\n')
                    print('restored', clip, flush=True)
                continue
            if record.get('source') == source and out.exists() and record['recording'] == sha256(out.read_bytes()) and not fast \
                    and clip not in args.retake:
                continue
            takes = speaker.takes(spoken, written, 0, 3) + (speaker.takes(spoken, written, 12, 6) if clip in args.retake else [])
            best = choose(takes, written, pace, pace - 15, pace + 15)
            if best['slip']:
                takes += speaker.takes(spoken, written, 3, 3)
                best = choose(takes, written, pace, pace - 15, pace + 15)
            # A short question easily comes out hurried: six more takes when the best is far above the usual pace.
            if best['wpm'] > pace + 40:
                takes += speaker.takes(spoken, written, 6, 6)
                best = choose(takes, written, pace, pace - 15, pace + 15)
            final = tidy(best['samples'])
            sf.write(WORK / f'{clip}.wav', best['samples'], RATE, subtype='FLOAT')
            temp = out.with_suffix('.tmp.mp3')
            write_mp3(temp, final)
            temp.replace(out)
            update_takes(clip, dict(source=source, recording=sha256(out.read_bytes())))
            log[clip] = dict(more_takes=len(takes) > 6, text=written, voice=voice, heard=best['heard'], slip=round(best['slip'], 3),
                             wpm=round(assistant_measure(final, written)['wpm']), seconds=round(len(final) / RATE, 2))
            log_path.write_text(json.dumps(log, indent=1, ensure_ascii=False))
            print(f"{clip} {log[clip]['wpm']} wpm {log[clip]['seconds']} s{' SLIP ' + best['heard'] if best['slip'] else ''}", flush=True)
    def listed(pairs):
        out = []
        for line_id, written in pairs:
            entry = dict(id=line_id, text=written)
            for name in VOICES:
                clip = f'ask-{name}-{line_id}'
                info = sf.info(MEDIA / f'{clip}.mp3')
                entry[name] = dict(clip=clip, seconds=round(info.frames / info.samplerate, 2))
            out.append(entry)
        return out
    exercise_lines = {name: listed(pairs) for name, pairs in others.items()}
    lines = []
    for line_id, written in LINES:
        entry = dict(id=line_id, text=written)
        for name in VOICES:
            clip = f'ask-{name}-{line_id}'
            info = sf.info(MEDIA / f'{clip}.mp3')
            entry[name] = dict(clip=clip, seconds=round(info.frames / info.samplerate, 2))
        lines.append(entry)
    OUT.write_text(
        '// Generated by scripts/render_board_student.py. The student\'s lines in Dead Air\'s talks on the board, in both\n'
        '// student voices (interviewer.mjs studentVoices); each clip is assets/voidbound/speech/<clip>.mp3, played as every crew and student clip is (sound.mjs).\n'
        '/** [{ id, text, female: { clip, seconds }, male: { clip, seconds } }] */\n'
        f'export const boardStudentLines = {json.dumps(lines, indent=1, ensure_ascii=False)};\n\n'
        '/** Other exercises\' student lines, by exercise, in the same shape. */\n'
        f'export const exerciseStudentLines = {json.dumps(exercise_lines, indent=1, ensure_ascii=False)};\n\n'
        '/** The line with `id`, or undefined. */\n'
        'export const boardStudentLine = id => [...boardStudentLines, ...Object.values(exerciseStudentLines).flat()].find(line => line.id === id);\n')
    print('wrote', OUT.relative_to(ROOT), flush=True)


if __name__ == '__main__':
    main()
