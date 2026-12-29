#!/bin/zsh
# Run the audio solver locally with a disposable project and no graphics or sound.
set -eu
cd ${0:A:h}/../../../..
editor="/Users/Shared/Epic Games/UE_5.9/Engine/Binaries/Mac/UnrealEditor-Cmd"
work="$PWD/study/keylight/performance"
mkdir -p "$work/Content"
if pgrep -x UnrealEditor >/dev/null || pgrep -x UnrealEditor-Cmd >/dev/null; then
  echo "An editor is already running" >&2
  exit 9
fi
cat > "$work/StargazerCrew.uproject" <<'PROJECT'
{
  "FileVersion": 3, "EngineAssociation": "5.9", "Category": "Animation",
  "Plugins": [
    {"Name": "PythonScriptPlugin", "Enabled": true},
    {"Name": "EditorScriptingUtilities", "Enabled": true},
    {"Name": "MetaHuman", "Enabled": true}
  ]
}
PROJECT
nice -n 15 "$editor" "$work/StargazerCrew.uproject" \
  -run=pythonscript -script="$PWD/sketches/tools/sets/faces/performance.py" \
  -unattended -nullrhi -NoSound -nosplash -nop4 -RenderOffscreen -NoAnalytics \
  -NoLiveCoding -abslog="$work/performance.log" > "$work/console.log" 2>&1
tail -15 "$work/performance.log"
