"""Сборка покадровой анимации тварей из WebM с прозрачностью.

Зачем: Safari на iPhone играет WebM, но выбрасывает альфа-канал, и твари становятся
чёрными прямоугольниками. HEVC с альфой для iPhone требует macOS (кодировщик Apple),
а macOS-раннеры GitHub на бесплатном тарифе недоступны. Поэтому твари переводятся в
покадровую анимацию (атлас кадров с настоящей прозрачностью) — работает на всех
платформах одинаково и не зависит от видео.

Запуск: python tools/sprites/build_sprites.py
Результат: assets/sprites/<имя>.webp + печать размеров.
"""
import os, subprocess, sys, math, json
from PIL import Image

FF = r"C:\Users\lg603\AppData\Local\hermes\tools\ffmpeg-9.0.1-win32-x64\bin\ffmpeg.exe"
FP = FF.replace("ffmpeg.exe", "ffprobe.exe")
ROOT = r"C:\Users\lg603\Documents\GitHub\kwest"
ASSETS = os.path.join(ROOT, "assets")
OUT = os.path.join(ASSETS, "sprites")
TMP = os.path.join(os.environ.get("LOCALAPPDATA", ROOT), "Temp", "sprite_frames")

# Ключ -> (файл, область кадра из app.js mediaConfig.crops)
CLIPS = {
    "spider": ("mon_spider_move_green.webm", (276, 10, 1230, 1060)),
    "sphere": ("boss_sphere_closed_green 1.webm", (16, 16, 1888, 1048)),
    "octopus": ("mon_octopus_move_green.webm", (16, 16, 1888, 1048)),
    "eye": ("mon_eye_idle_green.webm", (560, 48, 779, 983)),
    "mother": ("boss_sphere_closed_green.webm", (527, 10, 864, 1044)),
}
FPS = 15
CELL = 256          # ширина кадра в атласе
COLS = 8


def codec_of(path):
    out = subprocess.run([FP, "-v", "error", "-select_streams", "v:0", "-show_entries",
                          "stream=codec_name", "-of", "default=nw=1:nk=1", path],
                         capture_output=True, text=True).stdout.strip()
    return out or "vp9"


def duration(path):
    out = subprocess.run([FP, "-v", "error", "-show_entries", "format=duration",
                          "-of", "default=nw=1:nk=1", path], capture_output=True, text=True).stdout
    return float(out.strip() or 0)


def build(key, name, crop):
    src = os.path.join(ASSETS, name)
    if not os.path.exists(src):
        print(f"ПРОПУСК {key}: нет {src}")
        return None
    dur = duration(src)
    n = max(1, int(round(dur * FPS)))
    w, h = crop[2], crop[3]
    cell_h = int(round(CELL * h / w / 2)) * 2          # чётная высота
    d = os.path.join(TMP, key)
    os.makedirs(d, exist_ok=True)
    for f in os.listdir(d):
        os.remove(os.path.join(d, f))
    # Прозрачность отдаёт только декодер libvpx: для VP9 — libvpx-vp9, для VP8 — libvpx.
    dec = "libvpx-vp9" if codec_of(src).startswith("vp9") else "libvpx"
    cmd = [FF, "-nostdin", "-hide_banner", "-loglevel", "error", "-c:v", dec,
           "-i", src, "-vf",
           f"crop={w}:{h}:{crop[0]}:{crop[1]},scale={CELL}:{cell_h}:flags=lanczos,fps={FPS}",
           "-frames:v", str(n), "-pix_fmt", "rgba",
           os.path.join(d, "f%03d.png")]
    r = subprocess.run(cmd, capture_output=True, text=True)
    if r.returncode != 0:
        print(f"ОШИБКА {key}: {r.stderr[-300:]}")
        return None
    files = sorted(os.listdir(d))
    if not files:
        print(f"ОШИБКА {key}: кадров нет")
        return None
    n = len(files)
    rows = math.ceil(n / COLS)
    atlas = Image.new("RGBA", (COLS * CELL, rows * cell_h), (0, 0, 0, 0))
    for i, fn in enumerate(files):
        im = Image.open(os.path.join(d, fn)).convert("RGBA")
        atlas.paste(im, ((i % COLS) * CELL, (i // COLS) * cell_h))
    os.makedirs(OUT, exist_ok=True)
    dst = os.path.join(OUT, f"{key}.webp")
    atlas.save(dst, "WEBP", quality=82, method=6)
    size = os.path.getsize(dst)
    print(f"{key:8s} кадров {n:3d}  сетка {COLS}x{rows}  ячейка {CELL}x{cell_h}  "
          f"атлас {atlas.width}x{atlas.height}  {size/1024:.0f} КБ  {dst}")
    return {"key": key, "cols": COLS, "rows": rows, "frames": n,
            "cellW": CELL, "cellH": cell_h, "fps": FPS, "bytes": size}


if __name__ == "__main__":
    meta = {}
    sizes = {}
    for k, (name, crop) in CLIPS.items():
        m = build(k, name, crop)
        if m:
            meta[k] = {kk: vv for kk, vv in m.items() if kk != "bytes"}
            sizes[k] = m.get("bytes", 0)
    with open(os.path.join(OUT, "atlas.json"), "w", encoding="utf-8") as fh:
        json.dump(meta, fh, ensure_ascii=False, indent=1)
    print("\nИТОГО:", {k: round(v / 1024) for k, v in sizes.items()}, "КБ")