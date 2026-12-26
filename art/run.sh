#!/bin/bash
# run a part script and join its pictures:  run.sh helmet.py "h_*.png" sheet.png
cd "$(dirname "$0")"; PY=${BPY:-/tmp/claude-0/s/854306318348/scratchpad/tt/v/bin/python}; timeout ${T:-115} $PY $1 ${N:-24} 2>&1 | grep -E "Error|error|line [0-9]|DONE" ; cd out; n=$(ls $2 | wc -l); ffmpeg -y -loglevel error -pattern_type glob -i "$2" -filter_complex "tile=${C:-$n}x$(( (n + ${C:-$n} - 1) / ${C:-$n} ))" -frames:v 1 $3
