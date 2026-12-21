"""Create English-label copies of the team's original research figures.

Only label regions are redrawn. The axes, plotted measurements and curves
remain the source image pixels. Originals stay available for provenance.
"""
from pathlib import Path

from PIL import Image, ImageDraw, ImageFont


ROOT = Path(__file__).resolve().parents[1] / "assets" / "research"
FONT = "arial.ttf"
INK = "#191919"
MUTED = "#636363"


class Figure:
    def __init__(self, name, reference):
        self.name = name
        self.image = Image.open(ROOT / f"{name}.png").convert("RGB")
        self.source = self.image.copy()
        self.sx = self.image.width / reference[0]
        self.sy = self.image.height / reference[1]
        self.draw = ImageDraw.Draw(self.image)

    def box(self, rect):
        return tuple(round(value * scale) for value, scale in zip(rect, (self.sx, self.sy) * 2))

    def erase(self, rect, sample_y=None, sample_x=None):
        x1, y1, x2, y2 = self.box(rect)
        width, height = x2 - x1, y2 - y1
        if sample_y is not None:
            y = round(sample_y * self.sy)
            patch = self.source.crop((x1, y, x2, y + 1)).resize((width, height), Image.Resampling.NEAREST)
            self.image.paste(patch, (x1, y1))
        elif sample_x is not None:
            x = round(sample_x * self.sx)
            patch = self.source.crop((x, y1, x + 1, y2)).resize((width, height), Image.Resampling.NEAREST)
            self.image.paste(patch, (x1, y1))
        else:
            self.draw.rectangle((x1, y1, x2 - 1, y2 - 1), fill=self.source.getpixel((0, 0)))
        return x1, y1, x2, y2

    def text(self, rect, value, size, color=INK, *, align="left", sample_y=None, sample_x=None):
        x1, y1, x2, y2 = self.erase(rect, sample_y=sample_y, sample_x=sample_x)
        font = ImageFont.truetype(FONT, round(size * self.sy))
        spacing = round(2 * self.sy)
        while True:
            left, top, right, bottom = self.draw.multiline_textbbox((0, 0), value, font=font, spacing=spacing)
            if right - left <= x2 - x1 - 2 and bottom - top <= y2 - y1 - 1:
                break
            font = ImageFont.truetype(FONT, font.size - 1)
        x = x1 + 1 - left if align == "left" else (x1 + x2 - right - left) / 2
        y = (y1 + y2 - bottom - top) / 2
        self.draw.multiline_text((x, y), value, font=font, fill=color, spacing=spacing, align=align)

    def vertical(self, rect, value, size):
        x1, y1, x2, y2 = self.erase(rect)
        font = ImageFont.truetype(FONT, round(size * self.sy))
        left, top, right, bottom = font.getbbox(value)
        label = Image.new("RGBA", (right - left + 4, bottom - top + 4))
        ImageDraw.Draw(label).text((2 - left, 2 - top), value, font=font, fill=MUTED)
        label = label.rotate(90, expand=True)
        label.thumbnail((x2 - x1, y2 - y1), Image.Resampling.LANCZOS)
        self.image.paste(label, ((x1 + x2 - label.width) // 2, (y1 + y2 - label.height) // 2), label)

    def save(self):
        self.image.save(ROOT / f"{self.name}-en.png", optimize=True)


def directional_error():
    f = Figure("direction-error", (1102, 527))
    for rect, label in [((284, 31, 477, 66), "No calibration"), ((557, 31, 730, 66), "Initial calibration"), ((816, 31, 1080, 66), "Initial calibration + DTW")]:
        f.text(rect, label, 23, sample_x=120)
    f.vertical((8, 83, 48, 372), "Median directional error (°)", 25)
    for center, label in zip((237, 475, 714, 953), ("Pendet\nUpper arm", "Pendet\nForearm", "Saman\nUpper arm", "Piring\nLeft upper arm")):
        f.text((center - 115, 448, center + 115, 514), label, 25, MUTED, align="center")
    # Values are copied from the source labels; only the decimal separator changes.
    for x, y, value in [(177, 109, "24.1°"), (237, 247, "13.3°"), (296, 269, "11.6°"),
                        (415, 159, "20.2°"), (475, 125, "22.8°"), (535, 187, "18.0°"),
                        (654, 247, "13.3°"), (714, 208, "16.3°"), (774, 239, "14.0°"),
                        (893, 221, "15.2°"), (953, 190, "17.7°"), (1012, 259, "12.4°")]:
        f.text((x - 29, y - 11, x + 30, y + 12), value, 21, align="center", sample_x=110)
    f.save()


def tracker_jumps():
    f = Figure("tracker-jumps", (1000, 900))
    for rect, label in [((105, 15, 314, 49), "Right upper arm"), ((392, 15, 620, 49), "Right forearm"), ((701, 15, 955, 49), "Left upper arm (Piring)")]:
        f.text(rect, label, 21)
    for title_y, range_x, range_y, top, bottom, x_y, name in [
        (72, 794, 78, 100, 270, 305, "Pendet"), (348, 786, 355, 377, 546, 583, "Saman"), (626, 679, 633, 654, 826, 858, "Piring")
    ]:
        f.text((95, title_y - 5, 500, title_y + 24), f"{name} IMU recording", 21)
        f.text((range_x, range_y, range_x + 125, range_y + 21), "Video interval", 17, MUTED, align="center")
        f.vertical((8, top, 38, bottom), "Jumps/min", 21)
        f.text((325, x_y, 765, x_y + 26), "Minutes since IMU recording started", 21, MUTED, align="center")
    f.save()


def local_timing():
    f = Figure("local-timing", (1135, 900))
    for y, name, top, bottom in [(13, "Pendet: median 67 ms", 51, 259), (290, "Saman (right upper arm): median 33 ms", 326, 535), (566, "Piring (left upper arm): median 33 ms", 602, 811)]:
        f.text((128, y, 780, y + 32), name, 24)
        f.vertical((8, top, 43, bottom), "Time shift (ms)", 24)
    f.text((410, 854, 820, 884), "Seconds since video started", 24, MUTED, align="center")
    f.save()


def heading_drift():
    f = Figure("heading-drift", (1123, 503))
    for y, name in [(37, "Pendet"), (75, "Saman"), (112, "Piring")]:
        f.text((217, y, 369, y + 32), name, 26)
    f.vertical((12, 81, 45, 338), "Yaw shift (°)", 25)
    f.text((295, 452, 940, 489), "Seconds since video start (20 s window centre)", 25, MUTED, align="center")
    f.save()


def pendet_comparison():
    f = Figure("pendet-comparison", (925, 900))
    f.text((493, 16, 708, 51), "Video after DTW", 22)
    for y, title in [(60, "Right upper-arm elevation"), (317, "Right forearm elevation"), (572, "Right elbow flexion angle")]:
        f.text((98, y, 500, y + 28), title, 23)
    f.text((330, 859, 675, 889), "IMU recording time (s)", 21, MUTED, align="center")
    f.save()


def long_comparison(name, reference, side, x, calibration_x):
    f = Figure(name + "-comparison", reference)
    f.text((x - 3, 13, 790, 44), f"{side} upper-arm elevation throughout {name.title()}", 25)
    f.text((calibration_x, 55, calibration_x + 190, 81), "Calibration segment", 21, MUTED, sample_y=86)
    f.text((x - 3, 396, 440, 430), "30-second excerpt", 25)
    for top, bottom in [(53, 297), (436, 679)]:
        f.vertical((9, top, 44, bottom), "Elevation (°)", 25)
    for y in (345, 729):
        f.text((450, y, 850, y + 36), "IMU recording time (s)", 25, MUTED, align="center")
    f.text((812, 448, 1035, 481), "Video after DTW", 22)
    f.save()


if __name__ == "__main__":
    directional_error()
    tracker_jumps()
    local_timing()
    heading_drift()
    pendet_comparison()
    long_comparison("saman", (1200, 775), "Right", 102, 152)
    long_comparison("piring", (1200, 776), "Left", 117, 174)
