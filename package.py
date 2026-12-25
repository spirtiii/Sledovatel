"""Build mutually exclusive standard and Beta APIs editions from the same game code."""
from pathlib import Path
import base64, json, zipfile, io, sys

RELEASE = "0.6"
# Stable, personal, Chat Beta and personal Chat Beta. The page with the skin adds one to its own edition.
STABLE, BETA = [0,6,8], [0,6,10]
FIXED = (2026,1,1,0,0,0)

def zipped(files):
    buf = io.BytesIO()
    with zipfile.ZipFile(buf,"w",zipfile.ZIP_DEFLATED) as z:
        for name, value in sorted(files.items()):
            # A constant date: the same sources always give the same archive.
            info = zipfile.ZipInfo(name, FIXED)
            info.compress_type = zipfile.ZIP_DEFLATED
            info.external_attr = 0o644 << 16
            z.writestr(info, value)
    return buf.getvalue()

def files_for(folder, beta):
    files = {f.relative_to(folder).as_posix(): f.read_bytes() for f in Path(folder).rglob("*") if f.is_file()}
    for key, blob in files.items():
        if key.endswith(".json"):
            json.loads(blob)
        # Only what sounds.py has taken from the public domain, see REFERENCES.md.
        if key.endswith((".ogg",".wav",".mp3",".fsb",".flac")) and not (key.startswith("sounds/echo/") and blob[:4]==b"OggS"):
            raise ValueError(f"An unknown recording: {key}")
    if beta:
        manifest = json.loads(files["manifest.json"])
        version = BETA
        manifest["header"].update(version=version, min_engine_version=[1,26,70])
        manifest["header"]["name"] += " • Chat Beta"
        for module in manifest["modules"]:
            module["version"] = version
        for dep in manifest.get("dependencies",[]):
            if "uuid" in dep:
                dep["version"] = version
            if dep.get("module_name") == "@minecraft/server":
                # Not a number: an exact beta version stops working with the next update of the game.
                dep["version"] = "beta"
        files["manifest.json"] = json.dumps(manifest,ensure_ascii=False,indent=2).encode()
    return files

if __name__=="__main__":
    out=Path("download")
    out.mkdir(exist_ok=True)
    src={}
    for beta in (False,True):
        data={}
        packs={}
        for folder in ["BP","RP"]:
            files=files_for(folder,beta)
            if not beta:
                src.update({folder+"/"+f:b for f,b in files.items()})
            packs["Echo_"+folder+".mcpack"]=zipped(files)
            data[folder]={path:base64.b64encode(b).decode() for path,b in files.items()}
        suffix="-ChatBeta" if beta else ""
        (out/f"Echo-{RELEASE}{suffix}.mcaddon").write_bytes(zipped(packs))
        template=Path("skin-template.html").read_text()
        base=BETA if beta else STABLE
        own=base[:2]+[base[2]+1]
        dots=lambda v: ".".join(map(str,v))
        words={"__EDITION__":RELEASE+(" • CHAT BETA" if beta else ""),"__OWN__":json.dumps(own).replace(" ",""),"__FROM__":dots(base),"__TO__":dots(own),
               "__SAVE__":"Echo-ChatBeta-Personal" if beta else "Echo-Personal","__FIRST__":"Включи Beta APIs на копии мира. " if beta else ""}
        for k,v in words.items():
            template=template.replace(k,v)
        if "__" in template.replace("__FILES__",""):
            raise ValueError("A placeholder is left in the page with the skin")
        (out/f"Skin{suffix}.html").write_text(template.replace("__FILES__",json.dumps(data)))
    single=["art.py","moves.py","items.py","sounds.py","maps.py","maps/build.js","acts.py","rig.py","film.py","film.js","view.py","gallery.py","package.py","package.json","package-lock.json","tsconfig.json","skin-template.html","check.sh","testskin.py",".gitignore"]
    for p in [*Path("src").glob("*.ts"),*Path("tests").rglob("*.*"),*Path(".").glob("*.md"),*map(Path,single)]:
        if p.is_file() and "__pycache__" not in p.parts:src[p.as_posix()]=p.read_bytes()
    (out/"Echo-Source.zip").write_bytes(zipped(src))
