"""Build the second Neritic field kit without replacing the first archive."""
from html import escape
import json
from pathlib import Path
import re
import subprocess
import sys
from tempfile import TemporaryDirectory
from zipfile import ZIP_DEFLATED, ZipFile

root = Path(__file__).resolve().parents[2]
output = (Path(sys.argv[1]).resolve() if len(sys.argv) > 1
          else root.parent / "Neritic-field-kit-II.zip")
study = root / "docs/neritic"
page = (study / "Fieldbook.html").read_text()
records = json.loads(page.split('<script id="data" type="application/json">', 1)[1]
                     .split("</script>", 1)[0])
worlds = [s for s in records["studies"] if not s.get("extended")]
latest = worlds[-1]
links = "".join(
    f'<a href="docs/neritic/{escape(path)}">{escape(label)}</a>'
    for path, label in records["notes"]
)
launcher = f"""<!doctype html><html lang="en"><meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<title>Neritic · Field kit</title>
<style>
body{{margin:6vh auto;background:#061f2b;color:#e9fbf6;font:16px/1.5 system-ui;max-width:720px;padding:0 20px}}
h1{{font:normal 48px Georgia;letter-spacing:-.04em;margin:0}}
a{{color:#a3f2d6;text-underline-offset:4px}}img{{width:100%;border-radius:16px}}
nav{{display:flex;gap:18px;flex-wrap:wrap;margin:20px 0}}
</style>
<h1>Neritic</h1>
<p>{len(worlds)} experimental aquariums, {len(records["studies"])} films and the reference that inspired them.</p>
<a href="Neritic.html"><img src="docs/neritic/plates/{latest['id']}.jpg" alt="Open {escape(latest['title'])}"></a>
<nav><a href="Neritic.html">Run the aquarium</a>
<a href="docs/neritic/Fieldbook.html">Watch the films and explore the data</a>
<a href="Shallows.html">Compare Shallows</a></nav>
<p>Open Gallery to change worlds. Guide replays one event. Tap a swimmer to inspect it, or press H to watch without controls. Each aquarium works on its own. Keep the rest of the folder together for the field book.</p>
<nav>{links}</nav>
<p>The notes use Markdown. Raw observations, research scripts and the TypeScript simulation are included. Development commands in the journal assume the full project checkout.</p></html>"""

files = set()
for folder in [
    "docs/neritic", "docs/shallows", "tools/neritic",
    "apps/lab/neritic", "apps/lab/shallows", "apps/lab/src/neritic",
    "apps/lab/src/shallows",
]:
    for file in (root / folder).rglob("*"):
        if file.is_file() and file.suffix in {
            ".ts", ".js", ".mjs", ".py", ".sh", ".html", ".css",
            ".md", ".json", ".jsonl", ".csv", ".jpg", ".png", ".mp4",
        }:
            files.add(file)
for note in study.rglob("*.md"):
    for target in re.findall(r"\]\((?!https?:)([^)#]+)", note.read_text()):
        file = (note.parent / target.split("?", 1)[0]).resolve()
        if not file.is_relative_to(root) or not file.is_file():
            raise ValueError(f"Missing local reference {file}")
        files.add(file)
for path in [
    "apps/lab/src/tidepool/matter.ts", "apps/lab/src/tidepool/water.ts",
    "apps/lab/test/shallows.test.ts", "docs/programme/standalone.mjs",
    "apps/lab/public/fonts/rubik-latin.woff2",
]:
    files.add(root / path)
files.update((root / "apps/lab/test").glob("neritic*.test.ts"))
with TemporaryDirectory() as tmp:
    reference = Path(tmp) / "Shallows.html"
    subprocess.run(
        ["node", "docs/programme/standalone.mjs", str(reference), "shallows"],
        check=True, cwd=root,
    )
    with ZipFile(output, "w", compression=ZIP_DEFLATED) as kit:
        kit.writestr("Neritic/Start.html", launcher)
        kit.write(study / "Neritic.html", "Neritic/Neritic.html")
        kit.write(reference, "Neritic/Shallows.html")
        for file in sorted(files):
            kit.write(file, "Neritic/" + file.relative_to(root).as_posix())
with ZipFile(output) as kit:
    bad = kit.testzip()
    if bad:
        raise ValueError(bad)
    print(output, len(kit.namelist()), "files")
