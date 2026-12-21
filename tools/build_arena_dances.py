"""Bangun tari rekaman NaraMotion (Pendet, Piring, Saman) untuk Dance Arena.

Pakai: python tools/build_arena_dances.py <folder-Naramotion>
       (folder repo/klien Nara Motion yang berisi rekaman/tari-*-cam.json dan assets/audio/tari-*-cam.ogg)

Keluaran di assets/arena/tari/:
  index.json      metadata per tari (fps, jumlah frame, urutan tulang, audio, sumber)
  <tari>.bin      Int16 [frame][20 tulang x 4 kuaternion x 32767, posisi pinggul x,z dalam mm]
                  lalu Int8 [frame][24 sudut ruas jari, derajat]
  <tari>.mp3      hanya dengan --audio: iringan asli rekaman (mono 96 kbps, diputar sinkron dengan gerak).
                  Bawaan tanpa audio: izin musik rekaman lapangan belum jelas untuk situs publik.

Format biner (bukan JSON) dipilih agar ringan untuk perangkat low spec: Pendet 3,6 menit menjadi ±1,2 MB,
dibaca langsung sebagai typed array tanpa parsing. Rotasi dihaluskan filter 5 tap yang sama dengan
tools/import_client_avatars.py, tanda kuaternion dibuat berkesinambungan agar interpolasi mulus.
"""
from pathlib import Path
import argparse
import json
import math
import shutil
import struct
import subprocess

# Sikap jari dasar per tari (indeks, tengah, manis, kelingking x 3 ruas), sama dengan js/client-avatars.mjs.
PRESETS = {
    "pendet": [[-30, -12, 3], [-3, -12, 1], [35, -10, 2], [20, -5, -2]],
    "saman": [[0, 0, 0], [0, 0, 0], [0, 0, 0], [0, 0, 0]],
    "piring": [[5, 6, 4], [5, 6, 4], [5, 6, 4], [5, 6, 4]],
}
DANCES = {
    # id: (berkas rekaman, video sumber, judul, daerah)
    "pendet": ("tari-pendet-cam", "00059.MTS", "Tari Pendet", "Bali"),
    "piring": ("tari-piring-cam", "00046.MTS", "Tari Piring", "West Sumatra"),
    "saman": ("tari-saman-cam", "00070.MTS", "Tari Saman", "Aceh"),
}


def smooth_rotation(frames, index, bone):
    reference = frames[index]["q"][bone]
    total = [0.0] * 4
    for offset, weight in zip(range(-2, 3), (1, 4, 6, 4, 1)):
        rotation = frames[max(0, min(len(frames) - 1, index + offset))]["q"][bone]
        sign = 1 if sum(a * b for a, b in zip(reference, rotation)) >= 0 else -1
        for axis, value in enumerate(rotation):
            total[axis] += weight * sign * value
    length = math.sqrt(sum(value * value for value in total))
    return [value / length for value in total]


def smoothstep(x, a, b):
    t = max(0.0, min(1.0, (x - a) / (b - a)))
    return t * t * (3 - 2 * t)


def finger_angles(dance, frame, side):
    out = []
    recorded = (frame.get("jt") or [None, None])[side]
    for index, base in enumerate(PRESETS[dance]):
        curl = ((frame.get("j") or [None, None])[side] or [None] * 5)[index]
        if curl is None:
            curl = (frame.get("g") or [0, 0])[side] or 0
        for joint in range(3):
            if recorded:
                value = max(-60, min(100, recorded[index * 3 + joint]))
            else:
                value = base[joint] + [42, 55, 30][joint] * smoothstep(curl, 0.15, 0.85)
            out.append(int(round(max(-128, min(127, value)))))
    return out


def main():
    parser = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    parser.add_argument("source", type=Path)
    parser.add_argument("--audio", action="store_true", help="sertakan iringan asli rekaman (MP3)")
    args = parser.parse_args()
    source = args.source.resolve()
    destination = Path(__file__).resolve().parents[1] / "assets" / "arena" / "tari"
    destination.mkdir(parents=True, exist_ok=True)
    ffmpeg = shutil.which("ffmpeg")
    index = {}
    for dance, (name, video, title, region) in DANCES.items():
        data = json.loads((source / "rekaman" / f"{name}.json").read_text(encoding="utf-8"))
        frames = data["frames"]
        if any(any(q is None for q in frame["q"]) for frame in frames):
            raise ValueError(f"Rekaman {name} punya tulang kosong")
        bones = data["tulang"]
        quats, previous = [], [None] * len(bones)
        for i in range(len(frames)):
            row = []
            for b in range(len(bones)):
                q = smooth_rotation(frames, i, b)
                if previous[b] and sum(x * y for x, y in zip(q, previous[b])) < 0:
                    q = [-x for x in q]
                previous[b] = q
                row.extend(int(round(x * 32767)) for x in q)
            p = frames[i].get("p") or [0, 0]
            row.extend(int(round(max(-32.767, min(32.767, v)) * 1000)) for v in p)
            quats.append(row)
        fingers = [finger_angles(dance, frame, 0) + finger_angles(dance, frame, 1) for frame in frames]
        stride = len(bones) * 4 + 2
        blob = b"".join(struct.pack(f"<{stride}h", *row) for row in quats)
        blob += b"".join(struct.pack("<24b", *row) for row in fingers)
        (destination / f"{dance}.bin").write_bytes(blob)

        audio = None
        ogg = source / "assets" / "audio" / f"{name}.ogg"
        if args.audio and ogg.exists() and ffmpeg:
            mp3 = destination / f"{dance}.mp3"
            subprocess.run([ffmpeg, "-loglevel", "error", "-y", "-i", str(ogg), "-ac", "1", "-b:a", "96k", str(mp3)], check=True)
            audio = {"file": f"assets/arena/tari/{dance}.mp3", "offset": (data.get("audio") or {}).get("offset", 0)}
        index[dance] = {
            "title": title, "region": region, "source": video, "recording": name,
            "fps": data["fps"], "frames": len(frames), "duration": round(len(frames) / data["fps"], 3),
            "bones": bones, "hasPosition": "p" in frames[0], "audio": audio,
            "handStyle": dance if dance != "pendet" and not any(frame.get("jt") or frame.get("j") or frame.get("g") for frame in frames) else None,
        }
        print(dance, len(frames), "frame", f"{len(blob) / 1e6:.2f} MB", "audio" if audio else "tanpa audio")
    (destination / "index.json").write_text(json.dumps(index, indent=1), encoding="utf-8")


if __name__ == "__main__":
    main()
