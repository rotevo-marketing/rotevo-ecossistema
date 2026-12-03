"""Compare only known synthetic screenshots from the pinned homologation."""
import base64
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

# Contact sheets retain readable source files alongside the compact inspection view.
groups = {
    "lista-cliente": "cliente-central-",
    "lista-equipe": "estrategista-central-",
    "kanban-cliente": "cliente-kanban-tela-",
    "kanban-equipe": "estrategista-kanban-tela-",
    "detalhes-cliente": "cliente-materiais-tela-",
    "detalhes-equipe": "estrategista-conversa-tela-",
    "visao-cliente": "cliente-visao-geral-com-atraso-tela-",
    "visao-equipe": "estrategista-visao-geral-tela-",
    "situacao-cliente": "cliente-menu-situacao-",
    "situacao-equipe": "estrategista-menu-situacao-",
    "prioridade": "estrategista-menu-prioridade-",
}
for label, prefix in groups.items():
    panel = Image.new("RGB", (1500, 792), "#e9ecf0")
    draw = ImageDraw.Draw(panel)
    for i, width in enumerate((1920, 1440, 1280, 1024, 768, 390)):
        x, y = (i % 3) * 500, (i // 3) * 396
        draw.text((x + 6, y + 4), f"{label} | {width}px", fill="black")
        with Image.open(out / f"{prefix}{width}.png") as pic:
            pic.thumbnail((496, 368))
            panel.paste(pic, (x + (500 - pic.width) // 2, y + 24))
    dest = out / f"inspecao-{label}.jpg"
    panel.save(dest, quality=80)
    encoded = base64.b64encode(dest.read_bytes()).decode("ascii")
    for index in range(0, len(encoded), 6000):
        print(f"PAINEL41 {label} {index // 6000} {encoded[index:index+6000]}")
