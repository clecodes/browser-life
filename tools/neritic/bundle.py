"""Build the Meadow field kit without replacing earlier archives."""
from html import escape
import json
import os
from urllib.parse import unquote
from pathlib import Path
import re
import subprocess
import sys
from tempfile import TemporaryDirectory
from zipfile import ZIP_DEFLATED, ZipFile

root = Path(__file__).resolve().parents[2]
output = (Path(sys.argv[1]).resolve() if len(sys.argv) > 1
          else root.parent / "Neritic-Meadow-61.zip")
study = root / "docs/neritic"
page = (study / "Fieldbook.html").read_text()
records = json.loads(page.split('<script id="data" type="application/json">', 1)[1]
                     .split("</script>", 1)[0])
worlds = [s for s in records["studies"] if not s.get("extended")]
latest = worlds[-1]
watch = next((s for s in records["studies"] if s["id"] == "fourth-watch"), None)
watch_link = (
    f'<a href="docs/neritic/Fieldbook.html#fourth-watch">Independent watch · {escape(watch["title"])}</a>'
    if watch else ""
)
links = "".join(
    f'<a href="docs/neritic/{escape(path)}">{escape(label)}</a>'
    for path, label in records["notes"]
)
launcher = f"""<!doctype html><html lang="en"><meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<title>Neritic · Meadow</title>
<style>
body{{margin:6vh auto;background:#061f2b;color:#e9fbf6;font:16px/1.5 system-ui;max-width:720px;padding:0 20px}}
h1{{font:normal 48px Georgia;letter-spacing:-.04em;margin:0}}
a{{color:#a3f2d6;text-underline-offset:4px}}img{{width:100%;border-radius:16px}}
nav{{display:flex;gap:18px;flex-wrap:wrap;margin:20px 0}}
</style>
<h1>Neritic</h1>
<p>Meadow · 61. A grove catches drifting food. Does successful growth follow when the grove moves?</p>
<a href="Estuary.html"><img src="docs/neritic/plates/61.jpg" alt="Open Meadow in the living estuary"></a>
<nav><a href="Estuary.html">Run the estuary · 42–61</a>
<a href="Estuary.html?round=61&amp;seed=6151&amp;crop=left">Move the groves</a>
<a href="docs/neritic/plates/lens61.mp4">Watch a bite and a bud</a>
<a href="docs/neritic/rounds/61.md">Read the habitat study</a>
<a href="docs/neritic/Weirbook.html">Sixth programme · films and data</a>
<a href="docs/neritic/SYNTHESIS-VI.md">Read the sixth synthesis</a>
<a href="docs/neritic/Tidebook.html">Fifth programme · films and data</a>
<a href="docs/neritic/SYNTHESIS-V.md">Read the fifth synthesis</a>
<a href="Neritic.html">Earlier aquariums · 01–41</a>
<a href="docs/neritic/Fieldbook.html#{latest['id']}">Earlier films and findings</a>
{watch_link}
<a href="docs/neritic/Descent.html">Trace a fragment through its family</a>
<a href="Shallows.html">Compare Shallows</a></nav>
<p>Open Gallery to change worlds. Guide replays one event. Tap a swimmer to inspect it, or press H to watch without controls. Each aquarium works on its own. Keep the rest of the folder together for the field book.</p>
<nav>{links}</nav>
<p>The notes use Markdown. Raw observations, research scripts and the TypeScript simulation are included. Development commands in the journal assume the full project checkout.</p></html>"""

files = set()
for folder in [
    "docs/neritic", "docs/shallows", "tools/neritic",
    "apps/lab/estuary", "apps/lab/src/estuary", "apps/lab/neritic", "apps/lab/shallows", "apps/lab/src/neritic",
    "apps/lab/src/shallows", "apps/lab/src/tidepool",
]:
    for file in (root / folder).rglob("*"):
        if file.is_file() and file.suffix in {
            ".ts", ".js", ".mjs", ".py", ".sh", ".html", ".css",
            ".md", ".json", ".jsonl", ".csv", ".jpg", ".png", ".mp4",
        }:
            files.add(file)
# Include transitive evidence cited by historical notebooks. Some historical
# review links use a repository prefix or name an earlier worktree. Relativize them in the zip only.
pending = [p for p in files if p.suffix == ".md"]
notes = {}
while pending:
    note = pending.pop()
    if note in notes:
        continue

    def local_link(match):
        raw = match.group(1)
        if raw.startswith("/Users/") and "/browser-life/" in raw:
            name = raw.split("/browser-life/", 1)[1]
        elif raw.startswith(("docs/", "apps/")) and not (note.parent / raw).exists():
            name = raw
        else:
            return match.group(0)
        path = root / re.sub(r":\d+$", "", name)
        return "](" + os.path.relpath(path, note.parent) + ")"

    src = re.sub(r"\]\(([^)]+)\)", local_link, note.read_text())
    notes[note] = src
    for target in re.findall(r"\]\((?!https?:)([^)#]+)", src):
        file = (note.parent / unquote(target.split("?", 1)[0])).resolve()
        if not file.is_relative_to(root) or not file.exists():
            raise ValueError(f"Missing local reference {file}")
        linked = [file] if file.is_file() else [
            p for p in file.rglob("*") if p.is_file() and p.suffix in {".md", ".ts"}
        ]
        for p in linked:
            if not p.resolve().is_relative_to(root):
                raise ValueError(p)
            files.add(p)
            if p.suffix == ".md" and p not in notes:
                pending.append(p)
for path in [
    "apps/lab/src/tidepool/matter.ts", "apps/lab/src/tidepool/water.ts",
    "apps/lab/test/estuary.test.ts", "apps/lab/test/inlet.test.ts", "apps/lab/test/shallows.test.ts", "docs/programme/standalone.mjs",
    "apps/lab/public/fonts/rubik-latin.woff2",
]:
    files.add(root / path)
files.update((root / "apps/lab/test").glob("neritic*.test.ts"))
files.update((root / "apps/lab/test").glob("delta*.test.ts"))
with TemporaryDirectory() as tmp:
    reference = Path(tmp) / "Shallows.html"
    subprocess.run(
        ["node", "docs/programme/standalone.mjs", str(reference), "shallows"],
        check=True, cwd=root,
    )
    with ZipFile(output, "w", compression=ZIP_DEFLATED) as kit:
        kit.writestr("Neritic/Start.html", launcher)
        kit.write(study / "Neritic.html", "Neritic/Neritic.html")
        kit.write(study / "Estuary.html", "Neritic/Estuary.html")
        kit.write(reference, "Neritic/Shallows.html")
        for file in sorted(files):
            name = "Neritic/" + file.relative_to(root).as_posix()
            if file in notes and notes[file] != file.read_text():
                kit.writestr(name, notes[file])
            else:
                kit.write(file, name)
with ZipFile(output) as kit:
    bad = kit.testzip()
    if bad:
        raise ValueError(bad)
    print(output, len(kit.namelist()), "files")
