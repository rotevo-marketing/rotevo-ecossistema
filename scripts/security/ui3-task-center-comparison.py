"""Compare only known synthetic screenshots from the pinned homologation."""
import hashlib
import io
import json
import os
import zipfile
from pathlib import Path

from PIL import Image, ImageDraw

root = Path(os.environ["RUNNER_TEMP"])
out = root / "responsibility-evidence"
with zipfile.ZipFile(root / "baseline41.zip") as archive:
    entries = [name for name in archive.namelist() if not name.endswith("/")]
    images = [name for name in entries if name.endswith((".jpg", ".png"))]
    assert len(images) == 42 and "resultado.json" in entries, entries
    pairs = []
    for name in sorted(images):
        if not name.endswith(".png"):
            continue
        current = out / name
        assert current.is_file(), name
        previous = archive.read(name)
        pairs.append({"name": name, "before": hashlib.sha256(previous).hexdigest(),
                      "after": hashlib.sha256(current.read_bytes()).hexdigest()})
        sheet = Image.new("RGB", (1200, 510), "white")
        draw = ImageDraw.Draw(sheet)
        for index, source in enumerate((io.BytesIO(previous), current)):
            with Image.open(source) as picture:
                picture.thumbnail((596, 480))
                sheet.paste(picture, (index * 600, 28))
            draw.text((index * 600 + 4, 4), ("Anterior" if index == 0 else "Candidato") + " | " + name, fill="black")
        sheet.save(out / ("comparativo-" + Path(name).stem + ".jpg"), quality=83)
    (out / "comparacao.json").write_text(json.dumps({"commit": os.environ["GITHUB_SHA"],
        "baselineImages": len(images), "pairs": pairs}, indent=2))
