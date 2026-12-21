"""Original NaraMotion sound identity and ambient loop.

All tones are synthesized from oscillators and seeded noise. No samples,
recordings, or existing melodies are used. Run: python tools/naramotion_sound.py
Requires numpy and FFmpeg (or the imageio-ffmpeg Python package).
"""
from pathlib import Path
import shutil
import subprocess
import tempfile
import wave
import numpy as np


RATE = 44100
RNG = np.random.default_rng(20261221)
LARAS = {1: 282.0, 2: 325.0, 3: 372.0, 5: 430.0, 6: 494.0}


def timeline(seconds):
    return np.arange(round(seconds * RATE)) / RATE


def envelope(t, attack, decay):
    return np.minimum(1, t / attack) * np.exp(-t / decay)


def metal(note, seconds, octave=1.0, softness=1.0):
    """An imagined struck bronze bar with slightly detuned resonances."""
    f = LARAS[note] * octave
    t = timeline(seconds)
    sound = np.zeros_like(t)
    for ratio, gain, decay in [(1, 1, 1.25), (2.73, 0.24, 0.38), (5.22, 0.08, 0.13)]:
        phase = RNG.uniform(0, 2 * np.pi)
        tone = np.sin(2 * np.pi * f * ratio * t + phase)
        tone += 0.30 * np.sin(2 * np.pi * (f * ratio + 1.4) * t + phase)
        sound += tone * envelope(t, 0.004, decay * softness) * gain
    return sound


def gong(seconds=6.0, frequency=69.0):
    t = timeline(seconds)
    sound = np.zeros_like(t)
    for ratio, gain, decay in [(1, 1, 3.0), (1.49, 0.36, 1.65), (2.12, 0.16, 0.85), (3.38, 0.07, 0.45)]:
        sound += gain * np.sin(2 * np.pi * frequency * ratio * t) * envelope(t, 0.035, decay)
    return sound * (0.86 + 0.14 * np.cos(2 * np.pi * 0.65 * t))


def suling(note, seconds):
    """Breathy, flute-like synthesis inspired by bamboo instruments."""
    t = timeline(seconds)
    frequency = LARAS[note] * 2
    phase = 2 * np.pi * frequency * t + 0.17 * np.sin(2 * np.pi * 4.8 * t)
    breath = np.convolve(RNG.normal(0, 1, len(t)), np.hanning(31) / 15, mode="same")
    shape = np.sin(np.pi * t / seconds) ** 0.8
    return (np.sin(phase) + 0.18 * np.sin(phase * 2) + 0.05 * breath) * shape


def drum():
    t = timeline(0.32)
    phase = 2 * np.pi * (65 * t + 3.5 * (1 - np.exp(-t / 0.036)))
    return np.sin(phase) * envelope(t, 0.003, 0.1)


def place(mix, sound, when, gain, pan=0, wrap=False):
    start = round(when * RATE)
    stereo = sound[:, None] * gain * np.array([np.sqrt((1 - pan) / 2), np.sqrt((1 + pan) / 2)])
    size = min(len(stereo), len(mix) - start)
    if size > 0:
        mix[start:start + size] += stereo[:size]
    if wrap and size < len(stereo):
        mix[:len(stereo) - size] += stereo[size:]


def space(mix, wrap=False):
    output = mix.copy()
    for delay, gain in [(0.073, 0.16), (0.149, 0.12), (0.271, 0.08), (0.497, 0.045)]:
        samples = round(delay * RATE)
        echo = np.roll(mix[:, ::-1], samples, axis=0)
        if not wrap:
            echo[:samples] = 0
        output += echo * gain
    return output


def signature():
    mix = np.zeros((round(7.6 * RATE), 2))
    place(mix, gong(6, 61), 0.05, 0.30)
    for when, note, octave, pan in [(0.52, 1, 0.5, -0.15), (1.27, 3, 1, 0.17),
                                  (2.04, 5, 1, -0.20), (2.65, 6, 1, 0.2),
                                  (3.52, 5, 2, 0.32), (4.24, 2, 1, -0.18),
                                  (5.2, 1, 1, 0)]:
        place(mix, metal(note, 2.7, octave), when, 0.24 if octave == 2 else 0.46, pan)
    place(mix, suling(5, 2.7), 1.8, 0.10, -0.3)
    place(mix, drum(), 4.98, 0.13)
    place(mix, gong(4.5, 70.5), 5.15, 0.40)
    output = space(mix)
    output[-round(0.7 * RATE):] *= np.linspace(1, 0, round(0.7 * RATE))[:, None]
    return output * (0.86 / np.max(np.abs(output)))


def ambient():
    beat = 0.75
    melody = [
        1, None, 3, 5, None, 6, 5, None,
        2, None, 5, 6, None, 5, 3, None,
        1, 2, None, 3, 5, None, 2, None,
        3, None, 6, 5, None, 3, 2, None,
        5, None, 6, None, 5, 3, None, 2,
        1, None, 3, 5, None, 2, 1, None,
        2, 3, None, 5, 6, None, 5, None,
        3, None, 2, None, 1, None, None, None,
    ]
    mix = np.zeros((round(len(melody) * beat * RATE), 2))
    for i, note in enumerate(melody):
        if note is not None:
            place(mix, metal(note, 3.0, 1, 1.4), i * beat, 0.18, -0.28 if i % 2 else 0.26, wrap=True)
            if i % 4 == 0:
                place(mix, metal(note, 3.4, 0.5, 1.5), i * beat, 0.11, 0.1, wrap=True)
        if i % 16 == 0:
            place(mix, gong(6, 70.5), i * beat, 0.16, wrap=True)
        if i % 8 == 6:
            place(mix, drum(), i * beat, 0.045, wrap=True)
    for when, note in [(4.5, 3), (15.0, 5), (27.0, 6), (38.25, 2)]:
        place(mix, suling(note, 4.5), when, 0.065, -0.34, wrap=True)
    output = space(mix, wrap=True)
    return output * (0.50 / np.max(np.abs(output)))


def encode(name, sound, directory):
    ffmpeg = shutil.which("ffmpeg")
    if not ffmpeg:
        import imageio_ffmpeg
        ffmpeg = imageio_ffmpeg.get_ffmpeg_exe()
    with tempfile.TemporaryDirectory(prefix="naramotion-audio-") as stage:
        source = Path(stage) / "mix.wav"
        with wave.open(str(source), "wb") as wav:
            wav.setnchannels(2)
            wav.setsampwidth(2)
            wav.setframerate(RATE)
            wav.writeframes((np.clip(sound, -1, 1) * 32767).astype("<i2").tobytes())
        output = directory / name
        subprocess.run([ffmpeg, "-hide_banner", "-loglevel", "error", "-y",
                        "-i", str(source), "-c:a", "libmp3lame", "-b:a", "128k", str(output)], check=True)
        print(f"{output.name}: {len(sound) / RATE:.1f}s", flush=True)


if __name__ == "__main__":
    folder = Path(__file__).resolve().parent.parent / "assets" / "music"
    encode("naramotion-signature.mp3", signature(), folder)
    encode("naramotion-ambient.mp3", ambient(), folder)
