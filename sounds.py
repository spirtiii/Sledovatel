"""Real recordings for the scares: RP/sounds/echo/*.ogg and RP/sounds/sound_definitions.json.

    python3 sounds.py            downloads what is not in the folder yet and builds everything
    python3 sounds.py ~/voices   the same, but the downloads are kept in this folder

Nothing is synthesised here. Every file is a recording somebody has put into the public domain (CC0) on opengameart.org.
A piece is cut out, made mono, brought to the same loudness and packed. Needs ffmpeg and NumPy, two archives need py7zr.
"""
import io, json, shutil, subprocess, sys, tempfile, urllib.parse, urllib.request, zipfile
from pathlib import Path
import numpy as np

root = Path(__file__).resolve().parent
site = "https://opengameart.org/"
rate = 44100
# key: page, author, file
SOURCES = {
    "screams": ("female-high-pitched-scream-sfx", "WuxiaScrub", "screams.ogg"),
    "actress": ("female-scream-1", "Nocturnal_Vanguard (AuraVoice)", "female_scream_1.ogg"),
    "mariel": ("girly-scream", "Ferk, голос Mariel Carmona Varo", "wscream_2.ogg"),
    "men": ("male-gruntyelling-sounds", "HaelDB", "yelling sounds.zip"),
    "trolls": ("big-scary-troll-sounds", "Darsycho", "troll-roars.ogg"),
    "trolls2": ("big-scary-troll-sounds", "Darsycho", "scrapped-troll-sounds.ogg"),
    "trolls3": ("big-scary-troll-sounds", "Darsycho", "troll-idle-noises.ogg"),
    "snarls": ("monster-snarls", "Darsycho", "monster-snarls.ogg"),
    "beasts": ("monster-or-beast-sounds", "pauliuw", "monsters_or_beasts.7z"),
    "ghosts": ("ghost-voice-pack", "Sorth", "ghost_and_lich_voice_pack.zip"),
    "creature": ("evil-creature", "qubodup", "asfx.mp3"),
    "cackle": ("ghostly-cackle-laugh-1", "Nocturnal_Vanguard (AuraVoice)", "ghostly_cackle_laugh_1.ogg"),
    "cackle2": ("evil-cackle-laugh-2", "Nocturnal_Vanguard (AuraVoice)", "evil_cackle_laugh_2.ogg"),
    "maniac": ("maniacal-laughter-pack-1", "Nocturnal_Vanguard (AuraVoice)", "maniacal_laughter_pack_1.ogg"),
    "humming": ("ghostly-humming", "Nocturnal_Vanguard (AuraVoice)", "ghostly_humming.ogg"),
    "dying": ("grunts-male-death-and-pain", "thebardofblasphemy", "death pain grunts.wav"),
    "breaks": ("fleshy-bone-breaksnap-sfx", "Zane Little Music", "wet_breaks.zip"),
    "splatter": ("2-wooden-squish-splatter-sequences", "independent.nu, выложил qubodup", "independent_nu_ljudbank-extreme_splatter.7z"),
    "impacts": ("8-wet-squish-slurp-impacts", "independent.nu, выложил qubodup", "independent_nu_ljudbank-wet_squish_slurp_impacts.7z"),
    "madness": ("voices-of-madness", "eugeneloza", "preview_38.mp3"),
    "ritual": ("creepy-incoherent-chanting", "OwlishMedia", "preview_mixdown.ogg"),
    "cough": ("old-man-cough", "AntumDeluge", "old-man-cough_0.ogg"),
    "sick": ("sick-noises", "frosty ham", "sickness.wav"),
    "tired": ("breathing-tired", "mikeask", "breathing tired.wav"),
    "hinge": ("creaky-door-hinge-spooky", "w.forster.1", "creaky_door_hinge.wav"),
    "mech": ("mech-stomp-step-sound", "hc", "stomp.flac"),
    "undead": ("undead-moans", "AntumDeluge", "undead-moans.zip"),
    "moody": ("4-atmospheric-ghostly-loops", "independent.nu, выложил qubodup", "independent_nu_ljudbank-atmosphere_moody.7z"),
}
# event: loudness of the loudest half second in dB, then the pieces: key, file in the archive, from, to
CLIPS = {
    "scream": (-9, [("screams", "", 0.03, 1.72), ("screams", "", 1.78, 3.38), ("screams", "", 3.4, 5.18), ("screams", "", 5.2, 6.6),
                    ("actress", "", 0.42, 1.55), ("mariel", "", 0, 0.61)]),
    "yell": (-9, [("men", "3yell14.wav", 0.2, 1.2), ("men", "yell10.wav", 0.27, 1.9), ("men", "yell11.wav", 0.43, 2.2), ("men", "3yell13.wav", 0, 2.6)]),
    "roar": (-9, [("trolls", "", 7.03, 8.78), ("trolls2", "", 8.12, 9.5), ("snarls", "", 9.55, 12.8), ("beasts", "Dieing Beast.wav", 0, 1.42)]),
    "growl": (-13, [("ghosts", "output (10).wav", 0, 3.6), ("ghosts", "output (11).wav", 0, 2.6), ("trolls3", "", 0, 3.65), ("snarls", "", 4.85, 8.8)]),
    "breath": (-16, [("ghosts", "output (5).wav", 0, 3.7), ("ghosts", "output (6).wav", 0, 4.6), ("beasts", "Beast Growl.wav", 0, 0.85), ("creature", "", 12, 16)]),
    "laugh": (-12, [("cackle", "", 0.35, 4.1), ("cackle2", "", 0.1, 2.6), ("maniac", "", 15.45, 17.75), ("maniac", "", 4.25, 6.65)]),
    "kids": (-14, [("beasts", "Children Spirit Sounds.wav", 0, 3.45), ("beasts", "Children Spirit Sounds.wav", 3.45, 6.9)]),
    "sob": (-14, [("men", "2yell4.wav", 0.6, 2.0)]),
    "hum": (-12, [("humming", "", 41.05, 48.55), ("humming", "", 41.05, 44.9)]),
    "choke": (-13, [("dying", "", 17.35, 18.7), ("dying", "", 20.25, 22.2), ("dying", "", 33.45, 34.9), ("dying", "", 8.35, 9.3)]),
    "bone": (-13, [("breaks", "Wet Break 3.wav", 0, 0.8), ("breaks", "Wet Break 4.wav", 0, 0.9), ("breaks", "Wet Break 7.wav", 0, 0.9), ("breaks", "Wet Break 8.wav", 0, 0.9)]),
    "crush": (-9, [("splatter", "crack11.mp3.flac", 0, 1.5), ("splatter", "crack12.mp3.flac", 0.05, 1.5), ("splatter", "crack12.mp3.flac", 4.25, 5.9)]),
    "flesh": (-12, [("impacts", "impactsplat03.mp3.flac", 0, 1), ("impacts", "impactsplat05.mp3.flac", 0, 1.8), ("impacts", "impactsplat08.mp3.flac", 0, 0.7)]),
    "whisper": (-16, [("ritual", "", 36, 40), ("madness", "", 11.95, 15.2), ("madness", "", 8.9, 11.95)]),
    "chant": (-15, [("beasts", "Demon Call.wav", 4, 8), ("ritual", "", 4, 8)]),
    "cough": (-14, [("cough", "", 0.12, 1.55), ("cough", "", 1.5, 2.5), ("sick", "", 4.8, 7.4)]),
    "gasp": (-17, [("tired", "", 0, 3.16)]),
    "creak": (-14, [("hinge", "", 0.34, 3.3), ("hinge", "", 0.34, 1.35)]),
    "stomp": (-9, [("mech", "", 0, 0.58)]),
    "groan": (-14, [("undead", "undead-1.ogg", 0.15, 2.28), ("undead", "undead-2.ogg", 0.1, 1.87), ("undead", "undead-4.ogg", 0.1, 1.51)]),
    "drone": (-15, [("moody", "atmoseerie03.mp3.flac", 0, 10), ("moody", "atmoseerie04.mp3.flac", 0, 10)]),
}


def fetch(key, folder):
    page, _, name = SOURCES[key]
    path = folder / name
    if not path.exists():
        print("↓", name)
        ask = urllib.request.Request(site + "sites/default/files/" + urllib.parse.quote(name), headers={"User-Agent": "Mozilla/5.0"})
        path.write_bytes(urllib.request.urlopen(ask, timeout=120).read())
    return path


def unpack(path, inner):
    """One file out of an archive, looked up by its own name."""
    if path.suffix == ".zip":
        with zipfile.ZipFile(path) as z:
            return z.read(next(n for n in z.namelist() if n.rsplit("/", 1)[-1] == inner))
    import py7zr
    with tempfile.TemporaryDirectory() as tmp, py7zr.SevenZipFile(path) as z:
        name = next(n for n in z.getnames() if n.rsplit("/", 1)[-1] == inner and ".." not in n and not n.startswith("/"))
        z.extract(tmp, targets=[name])
        return (Path(tmp) / name).read_bytes()


def decode(blob):
    r = subprocess.run(["ffmpeg", "-v", "error", "-i", "pipe:0", "-ac", "1", "-ar", str(rate), "-f", "f32le", "-"], input=blob, capture_output=True, check=True)
    return np.frombuffer(r.stdout, "f4").copy()


def loudness(x, size=0.5):
    n = min(len(x), int(rate * size))
    total = np.concatenate([[0], np.cumsum(x.astype("f8") ** 2)])
    return 10 * np.log10(max(1e-12, (total[n:] - total[:-n]).max() / n))


def level(x, want):
    """The same loudness for every piece. Peaks above the limit are bent softly, not cut."""
    x = x - x.mean()
    for _ in range(6):
        x = x * 10 ** ((want - loudness(x)) / 20)
        over = np.abs(x) > 0.7
        x[over] = np.sign(x[over]) * (0.7 + 0.24 * np.tanh((np.abs(x[over]) - 0.7) / 0.24))
    return x


def edges(x, start=0.004, end=0.12):
    a, b = int(rate * start), min(len(x) // 3, int(rate * end))
    x[:a] *= np.linspace(0, 1, a)
    x[-b:] *= np.linspace(1, 0, b) ** 1.5
    return x


def phone(x):
    """What is left above 500 Hz, for tests/sound.mjs."""
    f = np.fft.rfft(x)
    f[np.fft.rfftfreq(len(x), 1 / rate) < 500] = 0
    return np.fft.irfft(f, len(x)).astype("f4")


def main():
    folder = Path(sys.argv[1]).expanduser() if len(sys.argv) > 1 else root / "sounds-raw"
    folder.mkdir(parents=True, exist_ok=True)
    out = root / "RP" / "sounds" / "echo"
    shutil.rmtree(out, ignore_errors=True)
    out.mkdir(parents=True)
    defs, own, cache, size = {}, {}, {}, 0
    for event, (want, pieces) in CLIPS.items():
        files, db = [], []
        for i, (key, inner, a, b) in enumerate(pieces, 1):
            if (key, inner) not in cache:
                path = fetch(key, folder)
                cache[key, inner] = decode(unpack(path, inner) if inner else path.read_bytes())
            x = cache[key, inner][int(a * rate):int(b * rate)].copy()
            assert len(x) > rate * 0.3, (event, i, "is empty")
            x = edges(level(x, want))
            name = f"{event}{i}"
            subprocess.run(["ffmpeg", "-v", "error", "-y", "-f", "f32le", "-ar", str(rate), "-ac", "1", "-i", "pipe:0", "-map_metadata", "-1", "-fflags", "+bitexact",
                            "-flags:a", "+bitexact", "-c:a", "libvorbis", "-q:a", "3", str(out / f"{name}.ogg")], input=x.astype("f4").tobytes(), check=True)
            size += (out / f"{name}.ogg").stat().st_size
            # Without the last flag a phone with little memory does not play the sound at all.
            files.append({"name": f"sounds/echo/{name}", "load_on_low_memory": True, **({"stream": True} if b - a > 5 else {})})
            db.append((loudness(x), loudness(phone(x))))
        defs["echo." + event] = {"category": "hostile", "sounds": files}
        own["echo." + event] = {"from": "RP", "db": [round(min(d[k] for d in db), 1) for k in (0, 1)]}
    (root / "RP" / "sounds" / "sound_definitions.json").write_text(json.dumps({"format_version": "1.14.0", "sound_definitions": defs}, indent=1) + "\n")
    path = root / "tests" / "sounds.json"
    data = json.loads(path.read_text())
    lines = {k: v for k, v in data["sounds"].items() if not k.startswith("echo.")} | own
    path.write_text(json.dumps({"checked": data["checked"]}, indent=1)[:-2] + ',\n "sounds": {\n' +
                    ",\n".join(f'  {json.dumps(k)}: {{ {json.dumps(v)[1:-1]} }}' for k, v in sorted(lines.items())) + "\n }\n}\n")
    print(sum(len(p) for _, p in CLIPS.values()), "записей,", round(size / 1e6, 2), "МБ")


if __name__ == "__main__":
    main()
