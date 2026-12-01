#!/bin/bash
# Пересборка клипов тварей из WebM (VP9 + прозрачность) в HEVC с прозрачностью для iPhone.
# РАБОТАЕТ ТОЛЬКО НА macOS: кодировщик hevc_videotoolbox — это системный кодировщик Apple.
# На Windows/Linux такой файл собрать нельзя в принципе, поэтому скрипт запускается на Mac
# (свой или на бесплатном macOS-раннере GitHub — см. workflow-hevc-alpha.yml рядом).

set -euo pipefail

FF="${FF:-ffmpeg}"
FP="${FP:-ffprobe}"
IN_DIR="${1:-assets}"
OUT_DIR="${2:-assets}"
QUALITY="${ALPHA_QUALITY:-0.75}"   # качество альфа-канала, 0..1
BITRATE="${VIDEO_BITRATE:-6000k}"  # битрейт HEVC; 6 Мбит/с для 1080p — запас с головой

# Клипы тварей: имя файла без расширения .webm
CLIPS=(
  "mon_spider_move_green"
  "mon_octopus_move_green"
  "mon_eye_idle_green"
  "boss_sphere_closed_green"
  "boss_sphere_closed_green 1"
)

ok=0
fail=0
for name in "${CLIPS[@]}"; do
  src="$IN_DIR/$name.webm"
  dst="$OUT_DIR/$name.mov"
  if [ ! -f "$src" ]; then
    echo "ПРОПУСК: нет исходника $src"
    fail=$((fail+1)); continue
  fi
  echo "== $name"
  # -c:v libvpx-vp9 перед -i обязателен: только этот декодер отдаёт слой прозрачности WebM.
  # -an: звук тварей не используется, в .mov он только мешает.
  "$FF" -nostdin -hide_banner -loglevel warning -y \
    -c:v libvpx-vp9 -i "$src" \
    -an \
    -c:v hevc_videotoolbox \
    -alpha_quality "$QUALITY" \
    -q:v 60 -b:v "$BITRATE" \
    -tag:v hvc1 \
    -pix_fmt yuva420p \
    -movflags +faststart \
    "$dst"
  # Проверка результата по файлу, а не по слову «готово»
  pix=$("$FP" -v error -select_streams v:0 -show_entries stream=pix_fmt -of default=nw=1:nk=1 "$dst")
  size=$(wc -c < "$dst" | tr -d ' ')
  echo "   $dst  $((size/1024)) КБ  pix_fmt=$pix"
  case "$pix" in
    *a*) ok=$((ok+1)) ;;
    *) echo "   ВНИМАНИЕ: в результате нет альфа-канала (pix_fmt=$pix)"; fail=$((fail+1)) ;;
  esac
done

echo
echo "Готово: $ok, с замечаниями: $fail"
[ "$fail" -eq 0 ]
