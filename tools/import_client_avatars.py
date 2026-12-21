"""Import the dance costumes and short video-derived references from Nara Motion client.

Usage: python tools/import_client_avatars.py D:/GitHub/naramotion-client
The selected excerpts coincide with the field footage used in the website.
"""
from pathlib import Path
import argparse
import json
import math
import shutil


def smooth_rotation(frames, index, bone):
    reference = frames[index]["q"][bone]
    total = [0.0] * 4
    # A short centred filter reduces video-estimation jitter without delaying
    # the gesture. Quaternions with opposite signs represent the same rotation.
    for offset, weight in zip(range(-2, 3), (1, 4, 6, 4, 1)):
        rotation = frames[max(0, min(len(frames) - 1, index + offset))]["q"][bone]
        sign = 1 if sum(a * b for a, b in zip(reference, rotation)) >= 0 else -1
        for axis, value in enumerate(rotation):
            total[axis] += weight * sign * value
    length = math.sqrt(sum(value * value for value in total))
    return [round(value / length, 5) for value in total]


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("client", type=Path)
    args = parser.parse_args()
    source = args.client.resolve()
    destination = Path(__file__).resolve().parents[1] / "assets" / "3d" / "client"
    excerpts = {
        "pendet": ("penari-perempuan-pendet.glb", 60, 8, "00059.MTS"),
        "saman": ("penari-laki-laki-saman.glb", 96, 5.4, "00070.MTS"),
        "piring": ("penari-laki-laki-piring.glb", 51, 8, "00046.MTS"),
    }
    destination.mkdir(parents=True, exist_ok=True)
    clips = {}
    for dance, (avatar, start, duration, video) in excerpts.items():
        recording = f"tari-{dance}-cam.json"
        data = json.loads((source / "rekaman" / recording).read_text(encoding="utf-8"))
        fps = data["fps"]
        frames = [frame for frame in data["frames"] if start <= frame["t"] <= start + duration + 0.0001]
        if len(frames) < round(duration * fps) or any(any(q is None for q in frame["q"]) for frame in frames):
            raise ValueError(f"Incomplete motion excerpt for {dance}")
        clips[dance] = {
            "avatar": avatar,
            "recording": recording,
            "source": video,
            "start": start,
            "fps": fps,
            "duration": duration,
            "bones": data["tulang"],
            "fingerPose": data.get("sikapJari"),
            "frames": [
                {**{key: frame[key] for key in ("p", "g", "j", "jt") if key in frame},
                 "q": [smooth_rotation(frames, index, bone) for bone in range(len(data["tulang"]))],
                 "t": round(frame["t"] - start, 4)}
                for index, frame in enumerate(frames)
            ],
        }
        shutil.copy2(source / "app" / "web" / "avatar" / avatar, destination / f"{dance}.glb")
    (destination / "motion.json").write_text(json.dumps(clips, separators=(",", ":")), encoding="utf-8")


if __name__ == "__main__":
    main()
