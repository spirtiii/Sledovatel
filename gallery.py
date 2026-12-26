"""Pictures for the README. Drawn by view.py from the same geometry and clips that go into the pack.

    python3 gallery.py          download/Forms.png and download/Moves.png
    python3 gallery.py motion   download/Motion.gif as well
"""
import sys
import numpy as np
from pathlib import Path
from PIL import Image, ImageDraw, ImageFont, ImageFilter
import view
from moves import poses, gaits

out = Path("download")
out.mkdir(exist_ok=True)
gold = "#f4bf71"
fonts = "/usr/share/fonts/truetype/dejavu/DejaVuSans"

def field(W, H, warm=.6):
    y, _ = np.mgrid[0:H, 0:W]
    r = warm * np.exp(-((y - H * .41) / (H * .36)) ** 2) + .36 * (y / H)
    return Image.fromarray(np.uint8(np.stack([12 + r * 42, 20 + r * 65, 29 + r * 76], -1)))
def label(d, p, s, n, col="#e9e5d6", bold=False, anchor="la"):
    d.text(p, s, font=ImageFont.truetype(fonts + ("-Bold" if bold else "") + ".ttf", n), anchor=anchor, fill=col)
def stand(bg, cx, base, scale, **kw):
    """A figure with a shadow, its feet at base."""
    ground = 10.4 * scale
    size = (int(84 * scale), int(ground + (92 if kw.get("name") == "tall" else 64) * scale))
    pic = view.frame(size=size, scale=scale, ground=ground, **kw)
    box = pic.getbbox()
    w = (box[2] - box[0]) if box else 60
    shadow = Image.new("RGBA", (bg.width, 130))
    ImageDraw.Draw(shadow).ellipse((cx - w * .5, 48, cx + w * .5, 84), fill=(3, 7, 12, 170))
    shadow = shadow.filter(ImageFilter.GaussianBlur(12))
    bg.paste(shadow, (0, base - 70), shadow)
    bg.paste(pic, (cx - size[0] // 2, int(base - size[1] + ground)), pic)

def forms():
    W, H = 2280, 1420
    bg = field(W, H)
    d = ImageDraw.Draw(bg)
    label(d, (76, 45), "СЛЕДОВАТЕЛЬ", 53, bold=True)
    label(d, (2204, 65), "ОН УЧИТСЯ    /    BEDROCK    0.9", 24, gold, True, "ra")
    d.line((76, 133, 2204, 133), "#688290", 2)
    rows = [
        [("double", "Незнакомец", "Твой рост и твоя походка", {}), ("watcher", "Наблюдатель", "Улыбка до самых ушей", {"pose": "tilt", "t": 1}), ("porter", "Привратник", "Открывает двери изнутри", {"t": 1}), ("faceless", "Безликий", "Лицо ещё не выбрано", {"t": .4}), ("guest", "Гриша", "Просит переночевать", {"t": .6})],
        [("fracture", "Искажённый", "Отражение в окне", {"pose": "broken", "t": 1}), ("crawler", "Ползущий", "Ладони касаются земли", {"gait": "crawl", "pace": 25, "t": .3, "angle": -48}), ("hollow", "Пустая маска", "Последняя встреча", {"pose": "reach", "t": 1}), ("small", "Маленький", "Зовёт поиграть", {"pose": "beckon", "t": .5}), ("tall", "Высокий", "Не помещается в дверь", {"gait": "heron", "pace": 9, "t": .9, "angle": -40})],
    ]
    for j, row in enumerate(rows):
        base = 610 if j == 0 else 1290
        for i, (name, title, sub, kw) in enumerate(row):
            cx = 250 + i * 445
            stand(bg, cx, base, 7.4, name=name, **{"angle": -26, "tilt": -6, **kw})
            label(d, (cx, base + 26), title, 28, bold=True, anchor="ma")
            label(d, (cx, base + 66), sub, 20, gold, anchor="ma")
    bg.save(out / "Forms.png", optimize=True)

moves = [
    ("watcher", "peek_left", "выглядывает", 1), ("double", "scan", "осматривает", 1.2), ("faceless", "listen", "слушает", 1), ("porter", "knock", "стучит", .5), ("crawler", "unfold", "раскрывается", .9), ("double", "smile", "улыбается", 2),
    ("fracture", "bridge", "мостик", 1), ("watcher", "squat", "сидит на корточках", 1), ("double", "headless", "держит голову", 1.5), ("hollow", "twitch", "дёргается", .7), ("small", "laugh", "смеётся", 1), ("watcher", "peep", "у низкого окна", 1.5),
    ("porter", "grab", "хватает", .3), ("double", "shush", "просит тишины", 1), ("watcher", "beckon", "манит", 1), ("fracture", "leap", "прыгает", .3), ("double", "owl", "поворот головы", 1.6), ("faceless", "rage", "в ярости", 1),
]
def sheet():
    W, H = 1920, 1180
    bg = field(W, H, .45)
    d = ImageDraw.Draw(bg)
    label(d, (76, 40), f"{len(poses) - 1} ПОЗА И {len(gaits)} ПОХОДОК", 40, bold=True)
    label(d, (1844, 52), "ВОСЕМНАДЦАТЬ ИЗ НИХ", 22, gold, True, "ra")
    d.line((76, 108, 1844, 108), "#688290", 2)
    for i, (name, pose, title, t) in enumerate(moves):
        cx, base = 206 + i % 6 * 302, 405 + i // 6 * 340
        stand(bg, cx, base, 5.1, name=name, pose=pose, t=t, angle=-34, tilt=-7)
        label(d, (cx, base + 22), title, 20, anchor="ma")
    bg.save(out / "Moves.png", optimize=True)

def motion():
    """A loop of three figures: everything is sampled exactly like in the game, twenty times a second."""
    W, H, n, fps = 900, 330, 60, 15
    frames = []
    back = field(W, H, .5)
    for k in range(n):
        t = k / fps
        bg = back.copy()
        d = ImageDraw.Draw(bg)
        cells = [("double", dict(gait="walk", pace=30, angle=-58), "идёт как ты"), ("crawler", dict(gait="crawl", pace=26, angle=-58), "ползёт"), ("watcher", dict(pose="tilt", angle=-20), "смотрит"), ("porter", dict(pose="knock", angle=-40), "стучит")]
        for i, (name, kw, title) in enumerate(cells):
            cx = 118 + i * 222
            stand(bg, cx, 268, 4.6, name=name, t=t, tilt=-6, **kw)
            label(d, (cx, 288), title, 17, gold, anchor="ma")
        frames.append(bg.quantize(160, method=Image.Quantize.MEDIANCUT, dither=Image.Dither.NONE))
    frames[0].save(out / "Motion.gif", save_all=True, append_images=frames[1:], duration=round(1000 / fps), loop=0, optimize=True)

if __name__ == "__main__":
    forms()
    sheet()
    if "motion" in sys.argv:
        motion()
