# /// script
# requires-python = ">=3.12,<3.13"
# dependencies = ["numpy", "scipy", "soundfile>=0.13", "pyloudnorm", "num2words", "mlx-whisper", "librosa"]
# ///
"""Record the crew's lines on Dead Air's board: the captain, Mara and Malik, each in their own cast voice.

The wordings are the board's own (scripts/stargazer-kite-board-lines.mjs walks the phases; a line with a number is
recorded once for each wording it can take). Each is assets/voidbound/speech/crew-<digest>.mp3, named by its words
(js/voidbound/crew-clips.mjs crewClip), with its take record in takes.json. Mouth timing comes after, from
scripts/align_board_crew.py.

Delivery as for the crew's interviews: the person's voice and reference (drama3-jules, drama3-mara, drama3-pilot), a
short direction for the line (and, where the feeling turns, one for a later sentence), three takes and three more on a slip. Whisper hears each; of the takes heard as
written, the one whose natural pace is nearest the person's usual pace (render_voidbound.py TEMPO) is kept, a
livelier pitch breaking near-ties. No time stretch: only silence is edited and the loudness matched.

  uv run scripts/render_board_crew.py --server http://127.0.0.1:8000 [--only CLIP ...] [--retake CLIP ...]

Writes js/voidbound/crew-clips.mjs: every crew wording the board can show, and which are recorded.
"""
import argparse
import hashlib
import json
import subprocess
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT / 'scripts'))
from narration_speech.audio import RATE, write_mp3  # noqa: E402
from render_kite_voice import KEPT, Speaker, choose, number_words, tidy, update_takes, sha256  # noqa: E402
from voidbound_mix import assistant_measure  # noqa: E402
import soundfile as sf  # noqa: E402

MEDIA = ROOT / 'assets/voidbound/speech'
CLIPS = ROOT / 'js/voidbound/crew-clips.mjs'
WORK = KEPT.parent / 'board-crew'
RULE = 'board-crew-1'
# The script's speaker, the cast's person (voidbound-cast.mjs voices) and that voice's usual pace (render_voidbound.py).
PEOPLE = {'Captain': ('captain', 'drama3-jules', 188), 'Mara': ('engineer', 'drama3-mara', 171), 'Malik': ('pilot', 'drama3-pilot', 172),
          'Sophia': ('sophia', 'drama3-sophia', 178)}
# Other exercises' boards, whose crew lines are listed under their own name (crew-clips.mjs exerciseCrewLines).
OTHER = {'new-instrument'}
# A short direction for each line of the script: the captain afraid for his crew, Mara shaken that her test lied.
DIRECTIONS = {
    'cap-a-know-2': 'firm, direct',
    'cap-open-1': 'quiet, shaken, protective', 'cap-open-2': ('decided, caring', {'I’d rather lose': 'lighter, an aside'}),
    'cap-a-never': 'firm, afraid for his crew', 'cap-a-know': ('plain, a little rueful', {'Today the same': 'grave'}), 'cap-a-build': 'dry, kind, a small smile',
    'cap-close': 'calm, decided',
    'mara-open-1': 'brisk, firm, friendly', 'mara-pin-power': 'firm, protective', 'mara-pin-reserve': 'firm, serious',
    'mara-a-build': ('keen', {'I haven’t measured': 'candid'}), 'mara-a-never': ('rueful', {'I’d only tested': 'plain'}), 'mara-a-know': 'matter of fact, wry',
    'mara-a-know-2': 'firm, determined', 'mara-close': 'fair, half smiling', 'mara-reserve': 'grave, plain',
    'mara-close-idea': 'eager, practical',
    'cr-covers': ('relieved, approving', {'Good.': 'looking up, pleased'}), 'cr-missing-rail-a': 'worried, pointed', 'cr-missing-rail-b': 'probing, concerned',
    'cr-missing-program': 'calm, a little wry',
    's2-malik-1': 'sober, steady, helpful', 's2-malik-2': 'precise, reporting',
    'mara-own-idea': 'surprised, rueful, then glad', 'out-reserve': 'firm, polite warning',
    'st-captain': ('uneasy', {'Can you do that?': 'honest, asking'}), 'rec-warm-captain': 'accepting, settled', 'rec-warm-mara': 'grateful, relieved',
    'rec-active-captain': 'satisfied, decided', 'rec-active-mara': 'practical, accepting', 'rec-active-captain-2': 'accepting, decisive',
    'mara-sixth-watt': 'weighing, reluctant',
    'cap-a-know': 'regretful, then firmly demanding', 's2-malik-1': 'sober, thinking ahead', 'cr-missing-program': 'calm, insisting',
    'd-captain': 'relieved, grateful, warm',
}


def crew_wordings():
    """The board's crew wordings with their script line: [{ clip, id, speaker, person, voice, text }]."""
    items = json.loads(subprocess.check_output(['node', str(ROOT / 'scripts/board-crew-wordings.mjs')], cwd=ROOT))
    for item in items:
        item['person'], item['voice'], item['pace'] = PEOPLE[item['speaker']]
    return items


def existing_lines():
    """The crew wordings crew-clips.mjs last listed, with their voices (their script ids are not kept there)."""
    code = "const { boardCrewLines } = await import(%s); console.log(JSON.stringify(boardCrewLines));" % json.dumps(str(CLIPS))
    items = json.loads(subprocess.check_output(['node', '--input-type=module', '-e', code], cwd=ROOT))
    for item in items:
        item['id'] = None
        item['person'], item['voice'], item['pace'] = PEOPLE[item['speaker']]
    return items


def other_lines():
    """The crew lines of the other exercises' boards, as last recorded: { exercise: [line] }."""
    return {name: json.loads((WORK / f'{name}-lines.json').read_text()) for name in sorted(OTHER) if (WORK / f'{name}-lines.json').exists()}


AWAITED = ROOT / 'js/voidbound/awaited-face-tracks.json'


def await_face_track(clip):
    """A crew line just recorded has no face track until it is painted: it goes on the list the mouth tests read."""
    if (ROOT / 'assets/voidbound/metahuman' / f'{clip}.json').is_file():
        return
    data = json.loads(AWAITED.read_text())
    if clip not in data['clips']:
        data['clips'] = sorted(data['clips'] + [clip])
        AWAITED.write_text(json.dumps(data, indent=1, ensure_ascii=False) + '\n')


def write_clips(items):
    others = other_lines()
    every = items + [line for lines in others.values() for line in lines]
    recorded = sorted({item['clip'] for item in every if (MEDIA / f"{item['clip']}.mp3").is_file()})
    lines = [dict(clip=item['clip'], speaker=item['speaker'], person=item['person'], text=item['text']) for item in items]
    exercise_lines = {name: [dict(clip=item['clip'], speaker=item['speaker'], person=item['person'], text=item['text']) for item in group]
                      for name, group in others.items()}
    CLIPS.write_text(
        '// Generated by scripts/render_board_crew.py. The crew\'s lines on Dead Air\'s board, named by their words.\n'
        'import { wordsClip } from \'./kite-clips.mjs\';\n\n'
        '/** The recording of a crew line on the board: "crew-" and a digest of its words. */\n'
        'export const crewClip = text => wordsClip(\'crew\', text);\n\n'
        '/** Every crew wording the board can show: its clip, the script\'s speaker, the cast\'s person and its words. */\n'
        f'export const boardCrewLines = {json.dumps(lines, indent=1, ensure_ascii=False)};\n\n'
        '/** The crew lines of the other exercises\' boards, by exercise: the same shape. */\n'
        f'export const exerciseCrewLines = {json.dumps(exercise_lines, indent=1, ensure_ascii=False)};\n\n'
        f'const recorded = new Set({json.dumps(recorded)});\n\n'
        '/** Whether the crew line `text` has a recording (its mouth timing is speech-cues.mjs performances[crewClip(text)]). */\n'
        'export const crewVoiced = text => recorded.has(crewClip(text));\n')


def main():
    parser = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    parser.add_argument('--server', default='http://127.0.0.1:8000')
    parser.add_argument('--only', nargs='*', default=None)
    parser.add_argument('--retake', nargs='*', default=[])
    parser.add_argument('--six', action='store_true', help='six takes of every line recorded, the best by the usual checks')
    parser.add_argument('--ids', nargs='*', default=None, help='record only the lines of these script ids')
    parser.add_argument('--lists-only', action='store_true', help='record nothing: only write crew-clips.mjs from the game')
    parser.add_argument('--from-list', help='a JSON list of { id, speaker, text } to record before the game holds those texts')
    parser.add_argument('--exercise', default='dead-air', help='whose board the listed lines belong to (dead-air, or one of OTHER)')
    args = parser.parse_args()
    # With a list of final texts the game is being rewritten, so its walk may not run: the board's wordings are the
    # ones last generated, and the listed texts join them.
    items = existing_lines() if args.from_list else crew_wordings()
    if args.lists_only:
        write_clips(items)
        return
    order = {}
    board_items = items
    if args.from_list:
        # Final texts that reach the game later: recorded under the names the game will look them up by, and listed
        # beside the game's own wordings so they are found as soon as the texts arrive.
        from kite_pieces_guard import kite_clip
        listed = [dict(clip='crew-' + kite_clip(entry['text'])[5:], id=entry['id'], speaker=entry['speaker'], text=entry['text'],
                       feeling=entry.get('feeling'), pace=entry.get('pace'))
                  for entry in json.loads(Path(args.from_list).read_text()) if entry['speaker'] in PEOPLE]
        for item in listed:
            # An entry may set its own pace target (a line said a little brighter and quicker than the person's usual).
            own = item.pop('pace')
            item['person'], item['voice'], item['pace'] = PEOPLE[item['speaker']]
            item['pace'] = own or item['pace']
        if args.exercise in OTHER:
            # Another exercise's lines are listed on their own and never join Dead Air's.
            WORK.mkdir(parents=True, exist_ok=True)
            keep = [dict(clip=i['clip'], speaker=i['speaker'], person=i['person'], text=i['text']) for i in listed]
            (WORK / f'{args.exercise}-lines.json').write_text(json.dumps(keep, indent=1, ensure_ascii=False))
            board_items, items = items, []
        known = {item['text'] for item in items}
        items = [item for item in items if True] + [item for item in listed if item['text'] not in known]
        if args.ids is None:
            args.ids = [item['id'] for item in listed]
        order.update({item['text']: i for i, item in enumerate(listed)})
        items.sort(key=lambda item: order.get(item['text'], -1))
    speakers = {}
    WORK.mkdir(parents=True, exist_ok=True)
    log_path = WORK / 'log.json'
    log = json.loads(log_path.read_text()) if log_path.exists() else {}
    for item in items:
        clip, written = item['clip'], item['text']
        if args.only is not None and clip not in args.only:
            continue
        if args.ids is not None and item['id'] not in args.ids:
            continue
        if args.from_list and item['text'] not in order:
            continue
        # A direction is a short tag for the line, or the tag and a tag for a later sentence, placed before its words.
        # A line of another exercise carries its feeling from the script (its first clause is the tag).
        direction = DIRECTIONS.get(item['id']) if args.exercise == 'dead-air' else None
        direction = direction or item.get('feeling') or DIRECTIONS[item['id']]
        # A listed feeling may be [tag, {phrase: tag}] as JSON, like a tuple in DIRECTIONS.
        tag, shifts = direction if isinstance(direction, (tuple, list)) else (direction, {})
        said = written
        for phrase, later in shifts.items():
            if said.count(phrase) != 1:
                raise ValueError(f"{item['id']}: the direction's phrase “{phrase}” must occur once")
            said = said.replace(phrase, f'[{later}] {phrase}')
        spoken = f'[{tag}] ' + number_words(said)
        speaker = speakers.setdefault(item['voice'], Speaker(args.server, item['voice']))
        source = sha256(f"{RULE}/{item['voice']}:{speaker.voice.digest}/{spoken}".encode())
        takes_json = json.loads((MEDIA / 'takes.json').read_text())
        out = MEDIA / f'{clip}.mp3'
        if clip not in args.retake and takes_json.get(clip, {}).get('source') == source and out.exists() \
                and takes_json[clip]['recording'] == sha256(out.read_bytes()):
            continue
        # A retake asks for six new takes besides the cached ones.
        takes = speaker.takes(spoken, written, 0, 3) + (speaker.takes(spoken, written, 6, 6) if clip in args.retake
                                                         else speaker.takes(spoken, written, 3, 3) if args.six else [])
        best = choose(takes, written, item['pace'], item['pace'] - 12, item['pace'] + 12)
        if best['slip'] and not args.six:
            takes += speaker.takes(spoken, written, 3, 3)
            best = choose(takes, written, item['pace'], item['pace'] - 12, item['pace'] + 12)
        final = tidy(best['samples'])
        sf.write(WORK / f'{clip}.wav', best['samples'], RATE, subtype='FLOAT')
        temp = out.with_suffix('.tmp.mp3')
        write_mp3(temp, final)
        temp.replace(out)
        update_takes(clip, dict(source=source, recording=sha256(out.read_bytes())))
        await_face_track(clip)
        log[clip] = dict(text=written, id=item['id'], speaker=item['speaker'], voice=item['voice'], spoken=spoken, heard=best['heard'],
                         slip=round(best['slip'], 3), wpm=round(assistant_measure(final, written)['wpm']), seconds=round(len(final) / RATE, 2),
                         takes=[dict(i=t['index'], slip=round(t['slip'], 3), wpm=round(t['wpm'])) for t in takes])
        log_path.write_text(json.dumps(log, indent=1, ensure_ascii=False))
        write_clips(board_items if args.exercise in OTHER else items)
        print(f"{clip} {item['speaker']} {log[clip]['wpm']} wpm{' SLIP ' + best['heard'] if best['slip'] else ''}: {written[:70]}", flush=True)
    write_clips(board_items if args.exercise in OTHER else items)


if __name__ == '__main__':
    main()
