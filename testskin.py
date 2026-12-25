"""Opens the page with the skin in a real browser, builds a personal add-on and checks every archive.

    python3 testskin.py
    EDITION=-ChatBeta python3 testskin.py

The browser is driven by Playwright for Node.
"""
import io, json, os, subprocess, zipfile
from pathlib import Path
from PIL import Image, ImageChops

suffix = os.environ.get("EDITION", "")
out = Path("download").resolve()
browser = next((p for p in (os.environ.get("CHROME", ""), "/opt/pw-browsers/chromium", "/usr/bin/chromium") if p and Path(p).exists()), "")
script = """
const { chromium } = require('playwright');
(async () => {
  const [page, skin, target, exe] = process.argv.slice(1);
  const b = await chromium.launch(exe ? { executablePath: exe, args: ['--no-sandbox'] } : {});
  const p = await b.newPage();
  const errors = [];
  p.on('pageerror', e => errors.push(String(e)));
  await p.goto('file://' + page);
  await p.setInputFiles('#file', skin);
  await p.waitForFunction(() => !document.getElementById('go').disabled, null, { timeout: 9000 });
  const [d] = await Promise.all([p.waitForEvent('download', { timeout: 15000 }), p.click('#go')]);
  await d.saveAs(target);
  await b.close();
  if (errors.length) throw Error(errors.join());
  console.log(d.suggestedFilename());
})().catch(e => { console.error(e); process.exit(1); });
"""
r = subprocess.run(["node", "-e", script, str(out / f"Skin{suffix}.html"), str(Path("RP/textures/entity/echo/double.png").resolve()), str(Path("personal.mcaddon").resolve()), browser], capture_output=True, text=True, timeout=90)
assert r.returncode == 0, r.stderr
assert r.stdout.strip() == ("Echo-ChatBeta-Personal" if suffix else "Echo-Personal") + ".mcaddon", r.stdout
ids = {}
for f in [out / f"Echo-0.6{suffix}.mcaddon", Path("personal.mcaddon")]:
    with zipfile.ZipFile(f) as z:
        assert not z.testzip()
        assert sorted(z.namelist()) == ["Echo_BP.mcpack", "Echo_RP.mcpack"], z.namelist()
        version = [0, 6, 4 + (2 if suffix else 0) + (f.name == "personal.mcaddon")]
        for k in ("BP", "RP"):
            with zipfile.ZipFile(io.BytesIO(z.read(f"Echo_{k}.mcpack"))) as sub:
                assert not sub.testzip()
                names = sub.namelist()
                audio = {n for n in names if n.endswith((".ogg", ".wav", ".mp3", ".fsb"))}
                own = json.loads(sub.read("sounds/sound_definitions.json"))["sound_definitions"] if k == "RP" else {}
                assert audio == {s["name"] + ".ogg" for d in own.values() for s in d["sounds"]}, audio
                assert len(audio) > 40 or k == "BP"
                m = json.loads(sub.read("manifest.json"))
                assert m["header"]["version"] == version and all(x["version"] == version for x in m["modules"]), m["header"]["version"]
                ids.setdefault(k, set()).add((m["header"]["uuid"], *(x["uuid"] for x in m["modules"])))
                if k == "BP":
                    deps = {d.get("module_name", "pack"): d["version"] for d in m["dependencies"]}
                    assert deps["@minecraft/server"] == ("beta" if suffix else "2.2.0"), deps
                    assert deps["pack"] == version
                    assert "scripts/main.js" in names
                else:
                    pic = lambda n: Image.open(io.BytesIO(sub.read(f"textures/entity/echo/{n}.png"))).convert("RGB")
                    source = Image.open("RP/textures/entity/echo/double.png").convert("RGB")
                    assert ImageChops.difference(pic("double"), pic("fracture")).getbbox()
                    assert ImageChops.difference(pic("double"), pic("faceless")).getbbox()
                    assert pic("double").getpixel((10, 12)) == source.getpixel((10, 12))
                    # The whites of the two eyes on both halves of the head.
                    assert all(pic("fracture").getpixel(v)[0] >= 240 for v in ((9, 12), (14, 11)))
                print(f.name, k, version, len(names))
assert all(len(v) == 1 for v in ids.values()), ids
print("ok")
