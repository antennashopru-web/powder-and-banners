#!/bin/sh
# Пересобрать музыку и звуки игры: numpy + ffmpeg (libvorbis).
set -e
cd "$(dirname "$0")/../.."
tmp=$(mktemp -d)
python3 tools/audio/gen.py "$tmp"
mkdir -p app/src/main/assets/audio
for f in "$tmp"/*.wav; do
  n=$(basename "$f" .wav)
  case "$n" in s_march*) continue ;; esac
  ffmpeg -loglevel error -y -i "$f" -c:a libvorbis -q:a 2 "app/src/main/assets/audio/$n.ogg"
done
rm -rf "$tmp"
