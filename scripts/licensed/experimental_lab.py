"""Append approved lab sprites to the private atlas without moving existing frames."""
import io
import json
import zipfile

from PIL import Image

PACK = "Experimental Lab Equipment Set A"
ARCHIVE = "Artificial_Kontrol_Experimental_Lab_A.zip"


def append_set(atlas, metadata, archive):
    frames = metadata["frames"]
    used = set(frames) | {item["id"] for item in metadata["items"]}
    additions = []
    with zipfile.ZipFile(archive) as bundle:
        rows = json.loads(bundle.read("manifest.json"))
        files = [name for name in bundle.namelist() if name.endswith(".png")]
        if len(rows) != 18 or len(files) != 18 or set(files) != {r["sheet"] for r in rows}:
            raise ValueError("Expected 18 individually named PNGs")
        for row in rows:
            key = row["id"]
            if key in used or row["pack"] != PACK or row["category"] != "Lab equipment":
                raise ValueError(f"Invalid collection entry: {key}")
            used.add(key)
            image = Image.open(io.BytesIO(bundle.read(row["sheet"]))).convert("RGBA")
            if (row["density"] != 32 or image.width != row["w"] * 32
                    or row["h"] not in (1, 2) or row["blocking"] is not True
                    or image.getchannel("A").getextrema() != (0, 255)):
                raise ValueError(f"Invalid footprint or transparency: {key}")
            additions.append((row, image))
    x, y, shelf = 0, atlas.height, 0
    for row, image in additions:
        if x + image.width + 2 > atlas.width:
            x, y, shelf = 0, y + shelf, 0
        key = row["id"]
        frames[key] = [x + 1, y + 1, image.width, image.height]
        metadata["density"][key] = 32
        metadata["items"].append({k: row[k] for k in ("id", "name", "pack", "category", "w", "h", "blocking")})
        x += image.width + 2
        shelf = max(shelf, image.height + 2)
    if y + shelf > 4096:
        raise ValueError("Collection exceeds the mobile atlas size limit")
    result = Image.new("RGBA", (atlas.width, y + shelf))
    result.paste(atlas, (0, 0))
    for row, image in additions:
        x, y, _, _ = frames[row["id"]]
        result.paste(image, (x, y))
    return result
