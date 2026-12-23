# Build the Stargazer classroom edition

This directory is excluded from Jekyll output. The builder reads the existing `_site` and leaves it unchanged. Start with a complete checkout, including the ArchUML submodule, and a fresh Jekyll build. Use Python 3.9 or newer to package. Players need only a current browser and either Python 3.8 or later or Node.js 18 or later.

From the repository root, run the following commands. On Windows, substitute `py -3` for `python3` and choose a local destination for the ZIP.

```sh
bundle exec jekyll build
python3 scripts/tools/voidbound-classroom/package.py --output ../Voidbound-classroom.zip
python3 scripts/tools/voidbound-classroom/package.py --output ../Voidbound-classroom.zip --verify
```

The first build retrieves three pinned release archives from the npm registry if the cache is empty. It checks each SHA-256 digest before reading named files, including their licenses. No package installation runs. The default cache is `~/.cache/voidbound-classroom`. For offline builds, use `--vendor-dir PATH --offline` with a directory containing all three archives.

- `jquery-3.7.1.tgz`
- `bootstrap-3.3.2.tgz`
- `fortawesome-fontawesome-free-6.7.2.tgz`

Use `--check` to validate the inputs without writing a ZIP. Use `--guide PATH` to supply an alternate instructor guide. Repeat the same options with `--verify` to compare every packaged byte with the inputs. Rebuild the site if a source asset and its copy disagree. In particular, keep the recorded speech and facial performance indexes in sync.

The builder writes a single archive in a stable order with fixed timestamps. The launchers read a shared catalog of packaged paths, content types and browser policies. They bind only to a fresh loopback port, serve resources on demand and support single byte ranges for seeking. Keep the extracted files together. See [the player instructions](README.txt) and [instructor guide](Instructor%20Guide.md).

## Release check

Extract the archive to a new folder. Run `python3 Launch.py --no-browser` or `node Launch.cjs --no-browser` there. Both print the game address on the first line. Keep the launcher open and block external network access while checking the game.

1. Play the opening, pause dialogue and skip to the bridge. Ask a Ship library question and try a follow-up.
2. Interview Mara and Minho, listen to a reply and pin both constraints. Open Architecture Studio and compare the power cuts. Open the full editor and run a simulation to exercise its module worker.
3. Record the decision, review the patch, deploy and export a Studio project. Repeat with the other launcher.

The learner edition keeps game features and the Studio editor available offline. It leaves out unrelated site navigation, remote assistants and the separate Python execution page. Optional browser dictation may depend on an external speech service. Typed input always works offline.
