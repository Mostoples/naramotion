"""Adapt the original Trowulan GLB's brick colours while preserving geometry and UVs.

Usage: python tools/recolor_trowulan.py original.glb assets/arena/trowulan.glb
"""
import argparse
import io
import json
import struct
from pathlib import Path

from PIL import Image, ImageOps


def recolor(source: Path, output: Path) -> None:
    data = source.read_bytes()
    json_length, _ = struct.unpack_from("<II", data, 12)
    model = json.loads(data[20:20 + json_length])
    bin_header = 20 + json_length
    bin_length, _ = struct.unpack_from("<II", data, bin_header)
    buffer = bytearray(data[bin_header + 8:bin_header + 8 + bin_length])

    # All brick materials reference the single grayscale brick texture.
    brick = model["materials"][0]["pbrMetallicRoughness"]["baseColorTexture"]["index"]
    image_index = model["textures"][brick]["extensions"]["EXT_texture_webp"]["source"]
    view = model["bufferViews"][model["images"][image_index]["bufferView"]]
    start = view.get("byteOffset", 0)
    image = Image.open(io.BytesIO(buffer[start:start + view["byteLength"]])).convert("L")
    brickwork = ImageOps.colorize(ImageOps.autocontrast(image, cutoff=1),
                                  black=(83, 35, 24), mid=(153, 71, 45), white=(218, 146, 106))
    encoded = io.BytesIO()
    brickwork.save(encoded, format="WEBP", quality=95)
    # Append the replacement image so meshopt and geometry offsets remain valid.
    buffer.extend(b"\x00" * (-len(buffer) % 4))
    view.update(byteOffset=len(buffer), byteLength=len(encoded.getvalue()))
    buffer.extend(encoded.getvalue())
    buffer.extend(b"\x00" * (-len(buffer) % 4))
    model["buffers"][0]["byteLength"] = len(buffer)

    for material in model["materials"]:
        pbr = material["pbrMetallicRoughness"]
        if material["name"].startswith("brick"):
            previous = pbr.get("baseColorFactor", [1, 1, 1, 1])[0]
            shade = 0.72 + 0.28 * previous
            pbr["baseColorFactor"] = [shade, shade, shade, 1]
        elif material["name"] == "wall2":
            pbr["baseColorFactor"] = [0.60, 0.42, 0.32, 1]
        else:
            pbr["baseColorFactor"] = [0.28, 0.14, 0.08, 1]
        pbr.update(metallicFactor=0, roughnessFactor=0.92)
        material.pop("emissiveTexture", None)

    metadata = json.dumps(model, separators=(",", ":")).encode()
    metadata += b" " * (-len(metadata) % 4)
    length = 12 + 8 + len(metadata) + 8 + len(buffer)
    output.write_bytes(struct.pack("<4sII", b"glTF", 2, length)
                       + struct.pack("<I4s", len(metadata), b"JSON") + metadata
                       + struct.pack("<I4s", len(buffer), b"BIN\x00") + buffer)


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("source", type=Path)
    parser.add_argument("output", type=Path)
    args = parser.parse_args()
    recolor(args.source, args.output)
