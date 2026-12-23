"""Build the portable classroom ZIP from the Jekyll output. See README.md."""

import argparse
from hashlib import sha256
from io import BytesIO
import json
from pathlib import Path
from posixpath import normpath
import re
import runpy
import tarfile
from tempfile import NamedTemporaryFile
from urllib.request import urlopen
from zipfile import ZIP_DEFLATED, ZIP_STORED, ZipFile, ZipInfo

HERE = Path(__file__).resolve().parent
ROOT = HERE.parents[2]
SITE = ROOT / '_site'
INTERVIEW = 'games/stargazer/interview/index.html'
STUDIO = 'SEBook/tools/architecture-studio.html'
BRIDGE = 'games/stargazer/index.html'
DEPTH = 'assets/voidbound/crew-depth.bin'
HANA_DEPTH = 'assets/voidbound/hana-depth.bin'
CURVES = 'assets/voidbound/metahuman/'
GAME_GLOBS = (
    'js/voidbound/**/*.mjs', 'js/voidbound/**/*.js',
    'assets/voidbound/**/*.webp', 'assets/voidbound/music/*.mp3', 'assets/voidbound/**/*.svg',
    'assets/voidbound/**/*.png', 'assets/voidbound/*.json', 'assets/voidbound/interview/**/*.json',
    'games/stargazer/**/*.json', 'css/voidbound*.css',
)
GLOBS = (
    'fonts/voidbound/*.woff2', 'fonts/voidbound/*OFL.txt', 'fonts/song-video/*.ttf',
    'fonts/song-video/*OFL.txt', 'fonts/glyphicons-halflings-regular.*',
    'js/architecture-studio/**/*.mjs', 'js/architecture-studio/proposal-patch-worker.js',
    'js/architecture-studio/code-frameworks/**/*', 'js/architecture-studio/skills/**/*.md',
    'js/stakeholder-interview/*.mjs', 'css/stakeholder-interview*.css',
    'js/vendor/dompurify/3.4.17/*', 'js/vendor/jsdiff/8.0.4/*', 'js/vendor/marked/18.4.0/*',
    'js/vendor/gpt-tokenizer/4.1.2/**/*.js', 'js/vendor/gpt-tokenizer/4.1.2/LICENSE',
)
EXTRAS = (
    'assets/voidbound/credits.txt', 'assets/voidbound/foley.mp3', DEPTH, HANA_DEPTH, CURVES + 'index.json',
    'js/ArchUML/css/diagram-view.css', 'js/ArchUML/css/callouts.css',
    'js/ArchUML/uml-bundle.js', 'js/ArchUML/LICENSE', 'js/ArchUML/REFERENCE.md',
    'js/ArchUML/diagram-editor/de-geometry.js', 'js/uml-auto-describe.js',
    'js/browser-llm/tutor-diagrams.mjs', 'assets/architecture-studio/thinkmate.svg',
    'js/song-video/timeline.js', 'js/song-video/kit.js', 'js/song-video/opera-cast.js',
    'js/song-video/figure-geometry.js', 'js/song-video/student-avatar.js',
    'js/song-video/cast-paint.mjs', 'js/song-video/articulated-hands.mjs', 'js/song-video/hand-rig.mjs',
    'js/video-narration-marks.js', 'js/narration-preferences.js',
    'assets/stakeholder-interviews/portrait.html', 'css/song-student-avatar.css', 'css/song-video-opera-cast.css',
)
SITE_CHROME = (
    'bootstrap-image-gallery.min', 'scrolling-nav', 'unslider', 'unslider-dots', 'hoverex-all',
    'info-pages', 'sebook-content-pages', 'sebook-bookmarks', 'sebook-quiz', 'sebook-flashcards',
    'regex-pages', 'spec-card', 'tutorial-uml-editor',
)
REMOVE_SCRIPTS = (
    'se-gym.js', 'se-bookmarks.js', 'confetti.js', 'c4-editor-link.js',
    'profile-sync-catalog.js',
)


def builtin_head(page):
    """Keep the site's display preferences, print guard, opt-out, native page styles and scripts."""
    page = re.sub(r'<!--.*?-->', '', page, flags=re.S)
    page = re.sub(r'<link [^>]*href="https?:[^>]+>', '', page)
    page = re.sub(r'<script [^>]*src="https?:[^>]+></script>', '', page)
    page = re.sub(r'<script>\s*MathJax = .*?</script>', '', page, flags=re.S)
    page = re.sub(r'<meta (?:name="(?:google-site-verification|archuml-c4-editor|twitter:card)"|property=)[^>]*>', '', page)
    for name in SITE_CHROME:
        page = re.sub(r'<link [^>]*href="/css/' + re.escape(name) + r'\.css[^>]*>', '', page)
    for name in REMOVE_SCRIPTS:
        page = re.sub(r'<script [^>]*src="/js/' + re.escape(name) + r'[^>]*></script>', '', page)
    return page


def studio_html(raw):
    """Preserve Studio, preferences, fullscreen, printing and confirmations without the unrelated site shell."""
    main, tail = raw.split('</main>', 1)
    scripts = re.findall(r'<script>.*?</script>', tail, re.S)
    switches = next((tag for tag in scripts if 'function initToggles()' in tag), None)
    tooltips = next((tag for tag in scripts if 'window.initAccessibleTooltips' in tag), None)
    confirm = re.search(r'<link rel="stylesheet" href="/css/confirmation-dialog\.css".*?</template>'
                        r'.*?<link [^>]*href="/css/print-light\.css"[^>]*>', tail, re.S)
    if not switches or not confirm or not tooltips:
        raise RuntimeError('Studio layout changed. Review its controls, confirmations and print styles.')
    dependencies = '<script src="/libs/jquery/dist/jquery.min.js"></script>\n<script src="/libs/bootstrap/js/tooltip.js"></script>\n'
    main = main.replace('href="/SEBook/">SE Book</a>', 'href="/games/stargazer/" target="_blank" rel="noopener" aria-label="Stargazer (new tab)">Stargazer</a>')
    main = main.replace('href="/">Tobias Dürschmid</a>', 'href="/">Architecture Studio</a>')
    main = re.sub(r'<details class="studio-book-menu">.*?</details>', '', main, flags=re.S)
    main = re.sub(r'<div class="toggle-control-row">\s*<button id="tts-read-btn".*?</div>', '', main, flags=re.S)
    main = re.sub(r'<div id="bookmarkBtnWrapper".*?</div>', '', main, flags=re.S)
    main = re.sub(r'<a href="https?://[^>]*>([^<]+)</a>', r'\1', main)
    main = main.replace(' data-assistant-demo=""', '')
    main = main.replace('<label class="studio-assistant-switch">', '<label class="studio-assistant-switch" hidden>')
    main = main.replace('<input type="checkbox" data-assistant-enabled=', '<input type="checkbox" disabled data-assistant-enabled=')
    main = re.sub(r'<a href="/SEBook/tools/architecture-studio-lesson">.*?</a>', '', main)
    main = main.replace(' data-studio-code-run=""', ' hidden="" data-studio-code-run=""')
    return '\n'.join((main, '</main>', '</div>', '</div>', switches, confirm.group(), dependencies + tooltips,
                      '</body>', '</html>', ''))


def local_page(path, page):
    if path == STUDIO:
        page = studio_html(page)
    if path == INTERVIEW:
        page = re.sub(r'<link rel="stylesheet" href="https://[^"]*fontawesome-free[^>]*>',
                      '<link rel="stylesheet" href="/icons/css/fontawesome.min.css">\n'
                      '<link rel="stylesheet" href="/icons/css/solid.min.css">', page)
    page = builtin_head(page)
    page = re.sub(r'<a href="/SEBook/">Back to SE Book</a>', '', page)
    page = re.sub(r' <a href="/SEBook/architectural_tactics.html">[^<]*</a>\.', '', page)
    if re.search(r'(src|href)="https?://', page):
        raise RuntimeError('External reference remaining on ' + path)
    if '<meta name="tdm-reservation"' not in page:
        raise RuntimeError('Missing opt-out on ' + path)
    return page.encode()


def include_static(path):
    source = SITE / path
    if SITE not in source.parents or not source.is_file() or source.resolve() != source:
        raise RuntimeError('Missing or invalid asset ' + path)
    if source.suffix == '.html':
        return local_page(path, source.read_text(encoding='utf-8'))
    if source.suffix == '.css':
        # The site's Bootstrap fork normally requests Open Sans from Google.
        css = re.sub(r'@import\s+url\([^\)]*https?://[^\)]*\);', '', source.read_text(encoding='utf-8'))
        return css.encode()
    return source.read_bytes()


# Match the releases used by Studio and the interview page. Only these named
# assets are needed, and none of the packages' installation code is executed.
VENDORS = (
    ('libs/jquery', 'jquery', 'jquery-3.7.1.tgz',
     '68a9f787516da47c680e09c187bcbac4536b6f85d90eb882844e12919e583f53',
     ('dist/jquery.min.js', 'LICENSE.txt')),
    ('libs/bootstrap', 'bootstrap', 'bootstrap-3.3.2.tgz',
     '420624a702d123958386c3d800446728de4efc266ec6d758f95a8e66b32f2109',
     ('js/tooltip.js', 'LICENSE')),
    ('icons', '@fortawesome/fontawesome-free', 'fortawesome-fontawesome-free-6.7.2.tgz',
     '794284b4ac7f3e30825bbeea1a073f542c45dff83f8146625f600f1015c9d52b',
     ('css/solid.min.css', 'css/fontawesome.min.css', 'webfonts/fa-solid-900.woff2',
      'webfonts/fa-solid-900.ttf', 'LICENSE.txt')),
)


def vendor_assets(directory, offline):
    for prefix, package, filename, checksum, names in VENDORS:
        cache = directory / filename
        cached = cache.is_file()
        if cached:
            payload = cache.read_bytes()
        elif offline:
            raise RuntimeError(f'Missing {cache}. Supply the pinned release or run once without --offline.')
        else:
            tarball = filename.removeprefix('fortawesome-')
            print(f'Fetching {filename} from the npm registry.')
            with urlopen(f'https://registry.npmjs.org/{package}/-/{tarball}', timeout=30) as response:
                payload = response.read()
        if sha256(payload).hexdigest() != checksum:
            raise RuntimeError(f'Wrong checksum for {filename}. Check the release in {directory}.')
        if not cached:
            directory.mkdir(parents=True, exist_ok=True)
            cache.write_bytes(payload)
        with tarfile.open(fileobj=BytesIO(payload), mode='r:gz') as archive:
            for name in names:
                yield prefix + '/' + name, archive.extractfile('package/' + name).read()


def collect_bundle(manifest, options):
    """Read each page once, and exclude retired assets left by incremental builds."""
    pages = (BRIDGE, STUDIO, INTERVIEW, 'assets/stakeholder-interviews/portrait.html')
    files = {name: include_static(name) for name in pages}
    required = {p.relative_to(ROOT).as_posix() for pattern in GAME_GLOBS for p in ROOT.glob(pattern)
                if p.is_file() and not p.name.startswith('.')}
    # Only production scenes belong in the offline download. The former
    # flight model and its pose atlas have been retired from playback, and
    # the painted nebula is only the source of a chart.
    required.difference_update({
        'assets/voidbound/nebula.webp',
        'assets/voidbound/pioneer-poses.webp', 'js/voidbound/first-flight.mjs',
        'js/voidbound/pioneer.mjs', 'js/voidbound/pioneer-geometry.mjs', 'js/voidbound/pioneer-wreck.mjs',
    })
    required.update('assets/voidbound/speech/' + clip + '.mp3' for clip in manifest)
    required.update(CURVES + clip + '.json' for clip in json.loads((ROOT / CURVES / 'index.json').read_bytes())['clips'])
    required.update(name for name in EXTRAS if name.startswith('assets/voidbound/'))
    assets = required.union(EXTRAS)
    for pattern in GLOBS:
        assets.update(source.relative_to(ROOT).as_posix() for source in ROOT.glob(pattern)
                      if source.is_file() and not source.name.startswith('.'))
    for page in files.values():
        assets.update(re.findall(r'(?:href|src)="/((?:css|js)/[^"?#]+)', page.decode()))
    for name in sorted(assets.difference(files)):
        payload = include_static(name)
        if name in required:
            if name.startswith('assets/voidbound/speech/'):
                original = manifest[Path(name).stem]['recording']
                current = sha256(payload).hexdigest() == original
            else:
                current = payload == (ROOT / name).read_bytes()
            if not current:
                raise RuntimeError(f'Stale {name}. Rebuild the site before packaging.')
        files[name] = payload
    files.update(vendor_assets(options.vendor_dir, options.offline))
    return files


def validate_media(files):
    """Fail packaging if a story shot is missing its recording or artwork."""
    clips = re.findall(r"\bid: '([^']+)'", files['js/voidbound/narrative.mjs'].decode())
    expected = ['assets/voidbound/speech/' + name + '.mp3' for name in clips]
    expected.extend('assets/voidbound/music/' + name + '.mp3' for name in ('first-contact', 'hollow-signal', 'hollow-signal-2'))
    for name, payload in files.items():
        if name.startswith(('css/voidbound', 'js/voidbound/', 'games/stargazer/')):
            expected.extend(re.findall(r"/((?:assets|fonts)/voidbound/[\w./-]+\.[a-z0-9]+)(?=['\"?#)])", payload.decode()))
    for key in expected:
        if not files.get(key):
            raise RuntimeError('Missing media ' + key)


def validate_crew(files):
    """Compare the fitted mesh and every performance file against the source export."""
    for mesh, count in ((DEPTH, 3), (HANA_DEPTH, 1)):
        if len(files[mesh]) != count * 182 * 182 * 4:
            raise RuntimeError('Invalid fitted depth mesh ' + mesh)
    tracks = {key: json.loads(value) for key, value in files.items() if key.startswith(CURVES)}
    clips = tracks[CURVES + 'index.json'].get('clips')
    if not isinstance(clips, list) or any(not isinstance(c, str) for c in clips) or len(set(clips)) != len(clips):
        raise RuntimeError('Invalid clip list in the performance index.')
    # An empty index deliberately selects the built-in phoneme timing.
    if clips:
        validate = runpy.run_path(str(ROOT / 'scripts/voidbound-metahuman/voidbound_curves.py'))['validate']
        spoken = set(re.findall(r'^\s*"([^"]+)"\s*:\s*\[', files['js/voidbound/speech-cues.mjs'].decode(), re.M))
        for clip in clips:
            track = tracks.get(CURVES + clip + '.json')
            if clip not in spoken or not track or track.get('duration', 0) <= 0:
                raise RuntimeError('Missing performance or speech cues for ' + clip)
            validate(track, clip, track['duration'])
    opening = json.loads(files['assets/voidbound/opening-performances.json'])
    print(f'Checked {len(opening)} opening performances and {len(clips)} facial performances.')


def webp_dimensions(data):
    """Read the dimensions of extended, lossless and ordinary WebP images."""
    if data[:4] != b'RIFF' or data[8:12] != b'WEBP' or len(data) < 30:
        return None
    if data[12:16] == b'VP8X':
        return tuple(int.from_bytes(data[i:i + 3], 'little') + 1 for i in (24, 27))
    if data[12:16] == b'VP8L':
        packed = int.from_bytes(data[21:25], 'little')
        return (packed & 16383) + 1, ((packed >> 14) & 16383) + 1
    if data[12:16] == b'VP8 ':
        return tuple(int.from_bytes(data[i:i + 2], 'little') & 16383 for i in (26, 28))
    return None


def validate_game(files, manifest):
    voices = [{key[len(prefix):] for key in manifest if key.startswith(prefix)}
              for prefix in ('ask-female-', 'ask-male-')]
    if not voices[0] or voices[0] != voices[1]:
        raise RuntimeError('Missing student voice alternatives')
    scenes = ('blackout', 'bridge', 'core', 'departure', 'jump', 'pioneer', 'orders',
              'lost', 'rescue', 'reunion', 'signal', 'yard')
    for scene in scenes:
        picture = files.get('assets/voidbound/retina/' + scene + '.webp', b'')
        if webp_dimensions(picture) != (3840, 2160):
            raise RuntimeError('Expected a 3840 × 2160 scene for ' + scene)
    for asset in ('alloy', 'basalt', 'crew', 'clouds', 'earth-day', 'earth-night', 'hull', 'machinery',
                  'hana', 'pioneer', 'yard-dock', 'flight/launch', 'flight/launch-empty', 'night', 'mist', 'space', 'cyclone', 'rift',
                  'passage-walls', 'passage-net'):
        if not files.get('assets/voidbound/' + asset + '.webp'):
            raise RuntimeError('Missing scene texture ' + asset)
    print(f'{len(scenes)} high-resolution scenes verified.')
    for key, labels in ((BRIDGE, ('Pause dialogue', 'Automatic crew voices', 'Read silently', 'Ship library')),
                        ('js/voidbound/prologue.mjs', ('Play intro', 'Pause dialogue')),
                        ('js/voidbound/narrative.mjs', ('Minho Ko', 'Sophia Ko', 'Stargazer', 'prime number'))):
        for label in labels:
            if label.encode() not in files[key]:
                raise RuntimeError(f'Missing {label} in {key}. Check the built page and scripts.')
    modules = re.compile(r"""(?:from\s*|import\s*\(?\s*|new URL\(\s*)['"](\.{1,2}/[^'"?#]+\.m?js)['"]""")
    for name, payload in files.items():
        if name.startswith(('js/voidbound/', 'js/stakeholder-interview/', 'js/architecture-studio/')) and name.endswith('.mjs'):
            for ref in modules.findall(payload.decode()):
                key = normpath((Path(name).parent / ref).as_posix())
                if key not in files:
                    raise RuntimeError('Missing module ' + key + ' needed by ' + name)
    print(f'{len(manifest)} recordings verified, including {len(voices[0])} pairs of student prompts.')
    validate_crew(files)
    validate_media(files)


# The launchers share one route table, MIME registry and browser policy.
MIME = {
    '.bin': 'application/octet-stream', '.css': 'text/css', '.html': 'text/html',
    '.js': 'text/javascript', '.mjs': 'text/javascript', '.json': 'application/json',
    '.mp3': 'audio/mpeg', '.webp': 'image/webp', '.png': 'image/png', '.jpg': 'image/jpeg',
    '.svg': 'image/svg+xml', '.ttf': 'font/ttf', '.woff': 'font/woff', '.woff2': 'font/woff2',
    '.eot': 'application/vnd.ms-fontobject',
}
HEADERS = {
    'Content-Security-Policy': (
        "default-src 'self'; script-src 'self' 'unsafe-inline'; style-src 'self' 'unsafe-inline'; "
        "img-src 'self' data: blob:; font-src 'self' data:; media-src 'self' data: blob:; "
        "worker-src 'self' blob:; frame-src 'self'; frame-ancestors 'self'; "
        "connect-src 'self' blob:; object-src 'none'; base-uri 'none'; form-action 'self'"
    ),
    'Cross-Origin-Resource-Policy': 'same-origin',
    'Cache-Control': 'private, max-age=300',
    'Referrer-Policy': 'no-referrer',
    'X-Content-Type-Options': 'nosniff',
    'Accept-Ranges': 'bytes',
}


def catalog(files):
    # Never serve user-supplied paths or anything added to the folder later.
    home = '/games/stargazer/'
    interview = home + 'interview/'
    studio = '/' + STUDIO.removesuffix('.html')
    routes = {'/' + key: key for key in files}
    routes.update({home: BRIDGE, interview: INTERVIEW, studio: STUDIO, studio + '/': STUDIO})
    redirects = {'/': home, home.rstrip('/'): home, interview.rstrip('/'): interview}
    metadata = {'home': home, 'headers': HEADERS, 'redirects': redirects, 'mime': MIME, 'routes': routes}
    return json.dumps(metadata, sort_keys=True, separators=(',', ':')).encode()


def package_files(options):
    manifest = json.loads((ROOT / 'assets/voidbound/speech/takes.json').read_bytes())
    files = collect_bundle(manifest, options)
    validate_game(files, manifest)
    contents = {'Voidbound.data/' + name: data for name, data in files.items()}
    contents['Voidbound.data/catalog.json'] = catalog(files)
    contents['Instructor Guide.md'] = options.guide.read_text(encoding='utf-8').encode()
    contents['LICENSE.txt'] = (SITE / 'LICENSE').read_bytes()
    contents['CREDITS.txt'] = files['assets/voidbound/credits.txt']
    for name in ('Launch.py', 'Launch.cjs', 'README.txt'):
        contents[name] = (HERE / name).read_text(encoding='utf-8').encode()
    compile(contents['Launch.py'], 'Launch.py', 'exec')
    return {'Voidbound/' + key: contents[key] for key in sorted(contents)}


def verify(path, expected):
    """Compare contents directly, including paths and duplicate entries."""
    with ZipFile(path) as archive:
        if sorted(archive.namelist()) != sorted(expected):
            raise RuntimeError('Unexpected, missing or duplicate archive entries.')
        for key, data in expected.items():
            if archive.read(key) != data:
                raise RuntimeError(f'Mismatched archive entry {key}')
    print(f'Checked {len(expected)} entries against the site and launcher sources.')


def write_archive(path, files):
    """Build a single deterministic ZIP. A failed build leaves prior releases intact."""
    if path.suffix.lower() != '.zip' or SITE in path.parents:
        raise RuntimeError('Choose a .zip output outside the built site.')
    path.parent.mkdir(parents=True, exist_ok=True)
    with NamedTemporaryFile(dir=path.parent, delete=False) as stream:
        temporary = Path(stream.name)
    try:
        with ZipFile(temporary, 'w') as archive:
            for key, payload in files.items():
                info = ZipInfo(key)
                info.create_system = 3
                info.external_attr = 0o100644 << 16
                if key.endswith(('.webp', '.woff2', '.png')):
                    archive.writestr(info, payload, compress_type=ZIP_STORED)
                else:
                    level = 1 if key.endswith('.mp3') else 6
                    archive.writestr(info, payload, compress_type=ZIP_DEFLATED, compresslevel=level)
        temporary.chmod(0o644)
        temporary.replace(path)
    finally:
        temporary.unlink(missing_ok=True)
    print(f'{path} ({path.stat().st_size:,} bytes, {len(files)} entries)')


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--output', type=Path, default=Path('Voidbound-classroom.zip'))
    parser.add_argument('--guide', type=Path, default=HERE / 'Instructor Guide.md')
    parser.add_argument('--vendor-dir', type=Path, default=Path.home() / '.cache' / 'voidbound-classroom',
                        help='Local cache of the pinned npm release archives.')
    parser.add_argument('--offline', action='store_true', help='Never download missing vendor archives.')
    mode = parser.add_mutually_exclusive_group()
    mode.add_argument('--check', action='store_true', help='Validate inputs only.')
    mode.add_argument('--verify', action='store_true', help='Compare an existing ZIP to the expected build.')
    options = parser.parse_args()
    try:
        files = package_files(options)
        if options.verify:
            verify(options.output, files)
        elif not options.check:
            write_archive(options.output.resolve(), files)
    except (OSError, RuntimeError, ValueError) as error:
        parser.exit(1, f'Packaging failed. {error}\n')


if __name__ == '__main__':
    main()
