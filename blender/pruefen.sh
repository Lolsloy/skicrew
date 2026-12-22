#!/bin/sh
# Misst alle Bewegungen auf Durchdringung, Überdrehung und Sprünge (ohne Export)
B="${BLENDER:-/c/Program Files/Blender Foundation/Blender 5.3/blender.exe}"
for k in board ski; do CHECK=only "$B" -b --factory-startup -P "$(dirname "$0")/build.py" -- $k "${TMPDIR:-.}/x_$k.glb" 2>&1 | grep "CHECK\|Error\|line " & done; wait
