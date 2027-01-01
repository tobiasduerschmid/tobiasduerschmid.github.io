#!/bin/zsh
# ue.sh <script.py> <log name> [gpu]  : one headless Unreal editor on the work copy, closed when the script quits.
# Without "gpu" it runs with -nullrhi (no graphics card); with "gpu" it renders offscreen.
# A watchdog kills the editor above 12 GB of memory (UE_MAXGB) or after 12 minutes (UE_MAXMIN).
# Waits (up to 40 min) until the one-minute load is below 11 and free memory is at least 35 %.
cd ${0:A:h}
script=$1; name=${2:-ue}; mode=${3:-null}
for i in {1..80}; do
  if pgrep -x UnrealEditor >/dev/null || pgrep -x UnrealEditor-Cmd >/dev/null; then echo "another Unreal is running, waiting"; sleep 30; continue; fi
  load=$(sysctl -n vm.loadavg | awk '{print $2}')
  free=$(memory_pressure -Q | awk '/percentage/ {print $NF+0}')
  if (( load < ${UE_MAXLOAD:-11} && free >= 35 )); then break; fi
  echo "load $load, free $free %: waiting"; sleep 30
done
if pgrep -x UnrealEditor >/dev/null || pgrep -x UnrealEditor-Cmd >/dev/null; then echo "another Unreal is still running, not starting"; exit 9; fi
echo "starting at load $load, free $free %"
editor="/Users/Shared/Epic Games/UE_5.9/Engine/Binaries/Mac/UnrealEditor.app/Contents/MacOS/UnrealEditor"
# With "gpu" shaders get compiled: only 3 compile workers are allowed, so that the machine stays usable.
if [[ $mode == gpu ]]; then rhi=(-RenderOffscreen "-ini:Engine:[DevOptions.Shaders]:NumUnusedShaderCompilingThreads=${UE_SPARE:-11},[DevOptions.Shaders]:PercentageUnusedShaderCompilingThreads=${UE_SPARE_PC:-80}"); else rhi=(-nullrhi); fi
export SG_MH_ROOT="${PWD:h}"
# UE_FRAMES=1: the script goes on over many frames (it registers a tick and quits by itself). -ExecutePythonScript would close the editor as soon as it returns.
if [[ -n $UE_FRAMES ]]; then run=(-ExecCmds="py $PWD/scripts/$script"); else run=(-ExecutePythonScript="$PWD/scripts/$script"); fi
nice -n 10 "$editor" "$PWD/Crew/Crew.uproject" "${run[@]}" ${=UE_ARGS} -unattended $rhi -NoSound -nosplash -nop4 -NoLiveCoding -NoMetaHumanAccountPortalLoginFallback -abslog="$PWD/logs/$name.log" > logs/$name.out 2>&1 &
pid=$!
# Watchdog: the editor is killed when it holds more than UE_MAXGB (12) GB or runs longer than UE_MAXMIN (12) minutes.
started=$SECONDS; peak=0
while kill -0 $pid 2>/dev/null; do
  sleep 5
  rss=$(ps -o rss= -p $pid 2>/dev/null | tr -d ' '); [[ -z $rss ]] && break
  # Memory of the graphics card's buffers is not in rss: take the larger of rss and the process footprint (KB).
  foot=$(footprint -p $pid 2>/dev/null | awk '/Footprint:/ {for(i=1;i<=NF;i++) if($i=="Footprint:"){v=$(i+1);u=$(i+2)}; if(u ~ /GB/)v*=1048576; else if(u ~ /MB/)v*=1024; printf "%d", v; exit}')
  [[ -n $foot ]] && (( foot > rss )) && rss=$foot
  (( rss > peak )) && peak=$rss
  if (( rss > ${UE_MAXGB:-12} * 1048576 )); then echo "WATCHDOG: killed at $(( rss / 1048576 )) GB after $(( SECONDS - started )) s" | tee -a logs/$name.out; kill -9 $pid; break; fi
  if (( SECONDS - started > ${UE_MAXMIN:-12} * 60 )); then echo "WATCHDOG: killed after $(( (SECONDS - started) / 60 )) min at $(( rss / 1048576 )) GB" | tee -a logs/$name.out; kill -9 $pid; break; fi
done
wait $pid 2>/dev/null
echo "exit $?, peak memory $(( peak / 1024 )) MB, $(( SECONDS - started )) s"
