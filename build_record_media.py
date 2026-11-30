"""Rebuild the offline recording assets after changing built-in media files."""
import base64
import json
from pathlib import Path
from tempfile import NamedTemporaryFile

root = Path(__file__).resolve().parent
assets = root / "assets"
paths = sorted([*root.glob("*.mp4"), *assets.rglob("*.jpg"), *assets.rglob("*.png")])
target = assets / "record-media.js"
with NamedTemporaryFile(mode="w", encoding="utf-8", dir=assets, delete=False) as out:
    temp = Path(out.name)
    try:
        out.write("window.liveStudioRecordingAssets={\n")
        for path in paths:
            name = json.dumps(path.relative_to(root).as_posix(), ensure_ascii=False)
            data = base64.b64encode(path.read_bytes()).decode("ascii")
            out.write(f'{name}:"{data}",\n')
        out.write("};\n")
    except BaseException:
        out.close()
        temp.unlink(missing_ok=True)
        raise
temp.replace(target)
