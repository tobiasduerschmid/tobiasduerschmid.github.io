#!/bin/sh
# Builds dna_dump and rig_truth against Epic's RigLogic library as installed (its objects: tools/sets/faces/rig_sdk.py).
set -e
cd "$(dirname "$0")"
SDK="/Users/Shared/Epic Games/UE_5.9/Engine/Plugins/Animation/RigLogic/Source/RigLogicLib"
OBJ=../../../../study/keylight/contact/objects
BIN=../../../../film/crew-check/rig/bin; mkdir -p "$BIN"
for t in "${@:-dna_dump rig_truth}"; do for name in $t; do
  nice -n 15 clang++ -std=c++20 -O2 -DRL_BUILD_WITH_XYZ_ROTATION_ORDER -DRL_BUILD_WITH_HALF_FLOATS -DTRIO_MMAP_AVAILABLE -DRL_AUTODETECT_SSE -DRL_AUTODETECT_HALF_FLOATS \
    -I"$SDK/Public" -I"$SDK/Private" $name.cpp $OBJ/*.o -o "$BIN/$name"; done; done
