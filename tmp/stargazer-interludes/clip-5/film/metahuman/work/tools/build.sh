#!/bin/zsh
# build.sh <name>: compiles tools/<name>.cpp against the engine's RigLogic library (headers from the engine, object files made earlier from its source).
cd ${0:A:h}; lib="/Users/Shared/Epic Games/UE_5.9/Engine/Plugins/Animation/RigLogic/Source/RigLogicLib/Public"
clang++ -std=c++17 -O2 -I"$lib" $1.cpp ../../../../study/keylight/contact/objects/*.o -o $1
