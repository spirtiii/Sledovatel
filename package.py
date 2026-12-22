"""Build mutually exclusive standard and Beta APIs editions from the same game code."""
from pathlib import Path
import base64, json, zipfile, io, sys

def zipped(files):
    buf = io.BytesIO()
    with zipfile.ZipFile(buf,"w",zipfile.ZIP_DEFLATED) as z:
        for name, value in files.items():
            z.writestr(name, value)
    return buf.getvalue()

def files_for(folder, beta):
    files = {str(f.relative_to(folder)): f.read_bytes() for f in Path(folder).rglob("*") if f.is_file()}
    for key, blob in files.items():
        if key.endswith(".json"):
            json.loads(blob)
        if key.startswith("sounds/") or key.endswith((".ogg",".wav",".mp3")):
            raise ValueError(f"Only native Minecraft audio allowed: {key}")
    if beta:
        manifest = json.loads(files["manifest.json"])
        version = [0,4,2]
        manifest["header"].update(version=version, min_engine_version=[1,26,70])
        manifest["header"]["name"] += " • Chat Beta"
        for module in manifest["modules"]:
            module["version"] = version
        for dep in manifest.get("dependencies",[]):
            if "uuid" in dep:
                dep["version"] = version
            if dep.get("module_name") == "@minecraft/server":
                dep["version"] = "2.13.0-beta"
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
        (out/f"Echo-0.4{suffix}.mcaddon").write_bytes(zipped(packs))
        template=Path("skin-template.html").read_text()
        if beta:
            template=template.replace("BEDROCK 0.4","BEDROCK 0.4 • CHAT BETA").replace("[0,4,1]","[0,4,3]").replace("0.4.0 до 0.4.1","0.4.2 до 0.4.3").replace("Echo-Personal","Echo-ChatBeta-Personal").replace("Открой скачанный","Включи Beta APIs на копии мира. Открой скачанный")
        (out/f"Skin{suffix}.html").write_text(template.replace("__FILES__",json.dumps(data)))
    for p in [*Path("src").glob("*.ts"),*Path(".").glob("*.md"),*map(Path,["art.py","gallery.py","package.py","package.json","package-lock.json","tsconfig.json","skin-template.html","check.js","check.sh","testskin.py",".gitignore"])]:
        if p.is_file():src[str(p)]=p.read_bytes()
    (out/"Echo-Source.zip").write_bytes(zipped(src))
