"""Runs test suites inside a real Bedrock Dedicated Server, each in its own world and process.

    python3 tests/engine.py [--server engine] [--beta] [--seconds 60] suite[:arg] ...

The server folder is never changed: every suite gets a copy made of hard links in a temporary folder.
A simulated player needs the Beta APIs experiment, so the first run creates a world and switches it on.
"""
import argparse, json, os, re, shutil, struct, subprocess, sys, tempfile, time, zipfile
from pathlib import Path

root = Path(__file__).resolve().parent.parent
sys.path.insert(0, str(root))

def with_beta(b):
    """Adds the experiment to a little-endian NBT level.dat."""
    ver, ln = struct.unpack("<ii", b[:8])
    body = b[8:8 + ln]
    name = b"\x0a" + struct.pack("<H", 11) + b"experiments"
    tag = lambda n: b"\x01" + struct.pack("<H", len(n)) + n + b"\x01"
    flags = tag(b"gametest") + tag(b"experiments_ever_used") + tag(b"saved_with_toggled_experiments") + b"\0"
    i = body.find(name)
    if i >= 0:
        j = i + len(name)
        while body[j] == 1:
            j += 3 + struct.unpack("<H", body[j + 1:j + 3])[0] + 1
        body = body[:i] + name + flags + body[j + 1:]
    else:
        body = body[:-1] + name + flags + b"\0"
    return struct.pack("<ii", ver, len(body)) + body

def copy(server, target):
    skip = {"worlds", "behavior_packs", "resource_packs", "development_behavior_packs", "development_resource_packs", "server.properties"}
    target.mkdir(parents=True)
    for f in server.iterdir():
        if f.name in skip:
            continue
        if f.is_dir():
            shutil.copytree(f, target / f.name, copy_function=os.link, symlinks=True)
        else:
            os.link(f, target / f.name)
    for kind in ("behavior_packs", "resource_packs"):
        (target / kind).mkdir()
        for f in (server / kind).iterdir():
            # Only the vanilla packs. Whatever else is installed there does not belong to the test.
            if re.match(r"(vanilla|chemistry|experimental|editor|server|minecraft)", f.name):
                shutil.copytree(f, target / kind / f.name, copy_function=os.link)
    text = (server / "server.properties").read_text()
    (target / "server.properties").write_text(text)

def configure(folder, port, level):
    path = folder / "server.properties"
    text = path.read_text()
    want = {"enable-lan-visibility": "false", "allow-cheats": "true", "content-log-console-output-enabled": "true", "content-log-file-enabled": "false",
            "server-port": port, "server-portv6": port + 1, "view-distance": 6, "tick-distance": 6, "max-threads": 2, "level-name": level, "gamemode": "survival", "difficulty": "normal"}
    for k, v in want.items():
        text, n = re.subn(rf"(?m)^{k}=.*$", f"{k}={v}", text)
        if not n:
            text += f"\n{k}={v}\n"
    path.write_text(text)

def launch(folder, log):
    env = dict(os.environ, LD_LIBRARY_PATH=".")
    if os.environ.get("SHIM"):
        env["LD_PRELOAD"] = os.environ["SHIM"]
    return subprocess.Popen(["./bedrock_server"], cwd=folder, stdin=subprocess.PIPE, stdout=log, stderr=subprocess.STDOUT, env=env)

def stop(p):
    try:
        p.stdin.write(b"stop\n"); p.stdin.flush()
        p.wait(20)
    except Exception:
        p.kill()

def level(server, work):
    seed = server / "worlds" / "echo-seed" / "level.dat"
    if not seed.exists():
        folder = work / "seed"
        copy(server, folder)
        configure(folder, 48190, "echo-seed")
        with open(work / "seed.log", "wb") as log:
            p = launch(folder, log)
            made = folder / "worlds" / "echo-seed" / "level.dat"
            for _ in range(60):
                time.sleep(1)
                if made.exists(): break
            time.sleep(3)
            stop(p)
        seed.parent.mkdir(parents=True, exist_ok=True)
        seed.write_bytes(made.read_bytes())
    return with_beta(seed.read_bytes())

def install(folder, suite, arg, beta, dat, world, seconds):
    from package import files_for
    for group, kind in (("BP", "behavior_packs"), ("RP", "resource_packs")):
        files = files_for(str(root / group), beta)
        head = json.loads(files["manifest.json"])
        if group == "BP":
            head["dependencies"].append({"module_name": "@minecraft/server-gametest", "version": "1.0.0-beta"})
            for m in head["modules"]:
                if m["type"] == "script": m["entry"] = "scripts/test.js"
            for f in (root / "tests" / "engine").glob("*.js"):
                files["scripts/tests/" + f.name] = f.read_bytes()
            files["scripts/test.js"] = f'import "./main.js";\nimport {{ begin }} from "./tests/lib.js";\nimport * as suite from "./tests/{suite}.js";\nbegin({json.dumps(suite)}, suite.default, {json.dumps(arg)}, {seconds});\n'.encode()
            files["manifest.json"] = json.dumps(head).encode()
        target = folder / kind / ("Echo_" + group)
        if target.exists(): shutil.rmtree(target)
        for path, b in files.items():
            dest = target / path
            dest.parent.mkdir(parents=True, exist_ok=True)
            dest.write_bytes(b)
        w = folder / "worlds" / world
        w.mkdir(parents=True, exist_ok=True)
        (w / f"world_{kind}.json").write_text(json.dumps([{"pack_id": head["header"]["uuid"], "version": head["header"]["version"]}]))
    if not (w / "level.dat").exists():
        (w / "level.dat").write_bytes(dat)

def main():
    a = argparse.ArgumentParser()
    a.add_argument("suites", nargs="+")
    a.add_argument("--server", default="engine")
    a.add_argument("--beta", action="store_true")
    a.add_argument("--seconds", type=int, default=60)
    a.add_argument("--port", type=int, default=48200)
    a.add_argument("--verbose", action="store_true")
    a.add_argument("--world", help="a .mcworld to run the suites in, instead of an empty world")
    a.add_argument("--keep", help="folder for full logs")
    o = a.parse_args()
    server = (root / o.server).resolve()
    if not (server / "bedrock_server").exists():
        sys.exit(f"Нет сервера в {server}. Распакуй туда чистый Bedrock Dedicated Server для Linux.")
    work = Path(tempfile.mkdtemp(prefix="echo-test-", dir=server.parent))
    failed = []
    try:
        dat = level(server, work)
        runs = []
        for i, s in enumerate(o.suites):
            suite, _, arg = s.partition(":")
            folder = work / f"{i}"
            copy(server, folder)
            configure(folder, o.port + 2 * i, "test")
            if o.world:
                with zipfile.ZipFile(o.world) as z:
                    names = [n for n in z.namelist() if n.startswith("db/") or n in ("level.dat", "levelname.txt")]
                    z.extractall(folder / "worlds" / "test", names)
            install(folder, suite, arg, o.beta, dat, "test", o.seconds)
            log = open(work / f"{i}.log", "wb")
            runs.append((s, folder, launch(folder, log), work / f"{i}.log", time.time()))
        open_runs = list(runs)
        while open_runs:
            time.sleep(0.5)
            for r in list(open_runs):
                s, folder, p, path, t0 = r
                text = path.read_text(errors="replace")
                again = re.search(r"TEST: RESTART", text) and not re.search(r"TEST: (DONE|FAILED)", text.split("TEST: RESTART", 1)[1])
                if p.poll() is not None or re.search(r"TEST: (DONE|FAILED)|test\.js\] ran with error", text) or time.time() - t0 > o.seconds + 40:
                    stop(p); open_runs.remove(r)
                elif again and not getattr(p, "second", False):
                    # The same world after a real restart of the server.
                    stop(p)
                    log = open(path, "ab")
                    q = launch(folder, log); q.second = True
                    open_runs.remove(r)
                    open_runs.append((s, folder, q, path, time.time()))
        for s, folder, p, path, t0 in runs:
            text = path.read_text(errors="replace")
            lines = [re.sub(r"^.*?(TEST:)", r"\1", l) for l in text.splitlines() if "TEST:" in l]
            errors = [l for l in text.splitlines() if re.search(r"ERROR|Echo:|Echo event|Echo menu|\[Scripting\]\[error\]|Unhandled", l) and "TEST:" not in l and not re.search(r"Port \[|IPv6|telemetry", l)]
            ok = any("TEST: DONE" in l for l in lines) and not any("TEST: FAILED" in l or "TEST: ✗" in l for l in lines) and not errors
            print(("✔ " if ok else "✘ ") + s)
            for l in lines:
                if o.verbose or not ok or "✗" in l or "TEST: note" in l: print("   " + l[:400])
            for l in errors[:14]: print("   ! " + l[:600])
            if o.keep:
                Path(o.keep).mkdir(parents=True, exist_ok=True)
                (Path(o.keep) / (re.sub(r"\W", "_", s) + ".log")).write_text(text)
            if not ok:
                failed.append(s)
                keep = root / "testlog"; keep.mkdir(exist_ok=True)
                (keep / (re.sub(r"\W", "_", s) + ".log")).write_text(text)
    finally:
        shutil.rmtree(work, ignore_errors=True)
    if failed:
        sys.exit("Не прошли: " + ", ".join(failed))

if __name__ == "__main__":
    main()
