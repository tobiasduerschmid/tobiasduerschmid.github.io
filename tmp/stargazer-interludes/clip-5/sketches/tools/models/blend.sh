#!/bin/zsh
# Runs a script with Blender's Python (bpy 5.2.6, numpy, scipy, pillow, scikit-image, numba): blend.sh light|heavy|gpu script.py [arguments]
# light: builds and packs, under a minute, no rendering; three at once.
# heavy: renders and bakes on the processor; one at once, for all of clip 3 and clip 4.
# gpu:   the same in Blender 5.3.1 itself (numpy only), whose Cycles draws on the graphics card, usually ten times as fast; arguments after "--" as always there.
kind=$1; shift; here=${0:a:h}; locks=/private/tmp/claude-501/s/495723590918/scratchpad/blend/locks; mkdir -p $locks
export PYTHONDONTWRITEBYTECODE=1 NUMBA_CACHE_DIR=/private/tmp/claude-501/s/495723590918/scratchpad/blend/numba PYTHONPATH=$here
run=(uv run --offline --no-project --python 3.13 --with "bpy==5.2.6" --with numpy --with scipy --with pillow --with scikit-image --with numba python "$@")
heavy=$here/../../../../clip-3/live/tools/heavy.sh
[[ $kind == heavy ]] && exec $heavy $run
[[ $kind == gpu ]] && { script=$1; shift; exec $heavy /Applications/Blender.app/Contents/MacOS/Blender -b --factory-startup --python-exit-code 1 -P $script -- "$@" }
[[ $kind == light ]] || { echo "light, heavy or gpu"; exit 2 }
# Whoever has waited longest goes first. The ticket of somebody who has gone away does not count.
ticket=$locks/ticket-$(date +%s)-$$; echo $$ > $ticket; trap "rm -f $ticket" EXIT INT TERM
first() { for one in $locks/ticket-*(N); do kill -0 $(cat $one 2>/dev/null) 2>/dev/null && { [[ $one == $ticket ]]; return }; rm -f $one; done }
while :; do
  first || { sleep 1; continue }
  for slot in 1 2 3; do
    lock=$locks/light-$slot; owner=$(cat $lock/pid 2>/dev/null); [[ -n $owner ]] && ! kill -0 $owner 2>/dev/null && rm -rf $lock
    if mkdir $lock 2>/dev/null; then echo $$ > $lock/pid; rm -f $ticket; trap "rm -rf $lock" EXIT INT TERM; export OMP_NUM_THREADS=4; nice -n 15 $run; exit $?; fi
  done; sleep 1
done
