#!/bin/zsh
# With no arguments, solve Clip 5. A manifest selects an isolated project.
set -eu
exec nice -n 15 python3 -B "${0:A:h}/capture.py" "$@"
