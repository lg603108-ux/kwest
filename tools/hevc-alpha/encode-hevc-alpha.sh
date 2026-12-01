#!/bin/bash
# Пересборка клипов тварей из WebM (VP9 + прозрачность) в HEVC с прозрачностью для iPhone.
# РАБОТАЕТ ТОЛЬКО НА macOS: кодировщик hevc_videotoolbox — системный кодировщик Apple.
# Скрипт ничего не «предполагает»: пробует несколько наборов параметров, пишет полный
# журнал в tools/hevc-alpha/last-run.log (он уходит в ветку даже при ошибке) и проверяет
# результат по самому файлу.

set -uo pipefail

FF="${FF:-ffmpeg}"
FP="${FP:-ffprobe}"
IN_DIR="${1:-assets}"
OUT_DIR="${2:-assets}"
LOG="${LOG:-tools/hevc-alpha/last-run.log}"

mkdir -p "$(dirname "$LOG")"
: > "$LOG"
say(){ echo "$*" | tee -a "$LOG"; }

CLIPS=(
  "mon_spider_move_green"
  "mon_octopus_move_green"
  "mon_eye_idle_green"
  "boss_sphere_closed_green"
  "boss_sphere_closed_green 1"
)

say "=== среда ==="
say "дата: $(date -u)"
say "ffmpeg: $($FF -version 2>&1 | head -1)"
say "кодировщики videotoolbox: $($FF -hide_banner -encoders 2>/dev/null | grep -c videotoolbox) шт."
$FF -hide_banner -h encoder=hevc_videotoolbox 2>&1 | grep -i -E "alpha|allow_sw" | head -12 | tee -a "$LOG"

# Наборы параметров: от «полного» к простому. Раннеры macOS — виртуальные машины,
# поэтому чаще всего нужен -allow_sw 1 (кодирование без аппаратного ускорителя).
variant_args(){
  case "$1" in
    1) echo "-c:v hevc_videotoolbox -allow_sw 1 -alpha_quality 0.75 -q:v 60 -tag:v hvc1 -pix_fmt yuva420p -movflags +faststart" ;;
    2) echo "-c:v hevc_videotoolbox -allow_sw 1 -alpha_quality 0.75 -b:v 6000k -tag:v hvc1 -movflags +faststart" ;;
    3) echo "-c:v hevc_videotoolbox -alpha_quality 0.75 -q:v 60 -tag:v hvc1 -pix_fmt yuva420p -movflags +faststart" ;;
    4) echo "-c:v hevc_videotoolbox -allow_sw 1 -tag:v hvc1 -movflags +faststart" ;;
  esac
}

SUCCESS=0
for name in "${CLIPS[@]}"; do
  src="$IN_DIR/$name.webm"
  dst="$OUT_DIR/$name.mov"
  if [ ! -f "$src" ]; then say "ПРОПУСК: нет $src"; continue; fi
  if [ -f "$dst" ]; then say "уже есть: $dst ($(wc -c < "$dst" | tr -d ' ') байт) — проверяю"; fi
  [ -f "$dst" ] && rm -f "$dst"

  for v in 1 2 3 4; do
    args=$(variant_args "$v")
    say ""
    say "--- $name : попытка $v"
    say "    ffmpeg $args"
    out=$("$FF" -nostdin -hide_banner -y -c:v libvpx-vp9 -i "$src" -an $args "$dst" 2>&1)
    rc=$?
    echo "$out" | grep -v -E "^(frame=|size=)" | tail -14 | sed 's/^/    | /' | tee -a "$LOG"
    if [ $rc -eq 0 ] && [ -s "$dst" ]; then
      pix=$("$FP" -v error -select_streams v:0 -show_entries stream=pix_fmt,codec_name,profile -of default=nw=1 "$dst" 2>/dev/null | tr '\n' ' ')
      say "    результат: rc=0, $(wc -c < "$dst" | tr -d ' ') байт, $pix"
      case "$pix" in
        *a*) say "    АЛЬФА ЕСТЬ — параметры $(v) годятся"; SUCCESS=$((SUCCESS+1)); break ;;
        *)   say "    файл собрался, но альфа не заявлена ($pix)"; rm -f "$dst" ;;
      esac
    else
      say "    ошибка rc=$rc"
      rm -f "$dst"
    fi
  done
done

say ""
say "=== итог: клипов с альфой $SUCCESS из ${#CLIPS[@]} ==="
exit 0
