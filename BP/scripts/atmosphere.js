// Event identifiers from Bedrock's sound_definitions. No audio files are bundled.
export const cues = {
    step: "step.wood",
    grass: "step.grass",
    gravel: "step.gravel",
    stone: "step.stone",
    ladder: "step.ladder",
    tap: "dig.wood",
    dig: "dig.stone",
    crumble: "dig.gravel",
    hit: "hit.stone",
    knock: "random.door_close",
    count: "mob.warden.heartbeat",
    scare: "mob.endermen.scream",
    breath: "mob.warden.sniff",
    hinge: "random.door_open",
    shut: "random.door_close",
    glass: "random.glass",
    pane: "hit.amethyst_block",
    wings: "mob.bat.takeoff",
    chime: "ambient.cave",
    scrape: "mob.warden.dig",
    pulse: "mob.warden.heartbeat",
    rattle: "mob.warden.clicking",
    crack: "mob.warden.roar",
    listen: "mob.warden.listening",
    near: "mob.warden.nearby_close",
    snarl: "mob.wolf.growl",
    whine: "mob.wolf.whine",
    hiss: "mob.cat.hiss",
    bell: "block.bell.hit",
    refusal: "mob.villager.no",
    mumble: "mob.villager.idle",
    haggle: "mob.villager.haggle",
    chest: "random.chestclosed",
    lid: "random.chestopen",
    iron: "mob.irongolem.walk",
    stare: "mob.endermen.stare",
    cave: "ambient.cave",
    eat: "random.eat",
    burp: "random.burp",
    drink: "random.drink",
    page: "item.book.page_turn",
    click: "random.click",
    lever: "random.lever_click",
    pop: "random.pop",
    splash: "random.splash",
    bow: "random.bow",
    anvil: "random.anvil_land",
    thunder: "ambient.weather.thunder",
    moan: "ambient.soulsand_valley.mood",
    whisper: "ambient.soulsand_valley.additions",
    hollow: "ambient.basalt_deltas.mood",
    ghost: "mob.ghast.moan",
    swoop: "mob.phantom.swoop",
    portal: "mob.endermen.portal",
    fizz: "random.fizz",
    baby: "mob.zombie.say",
    parrot: "mob.parrot.idle",
};
export function play(p, cue, soft, at, pitch = 1, volume = 1) {
    const key = cues[cue];
    if (!key)
        return;
    try {
        p.playSound(key, { location: at, pitch, volume: volume * (soft ? 0.24 : cue === "tap" ? 0.88 : 0.64) });
    }
    catch { }
}
const scoring = new Map();
export function score(p, soft) {
    try {
        p.playMusic("music.game.deep_dark", { volume: soft ? 0.14 : 0.43, fade: 2, loop: false });
        scoring.set(p.id, p);
    }
    catch { }
}
export function silence(owner) {
    if (!owner)
        return;
    const player = scoring.get(owner);
    if (!player)
        return;
    scoring.delete(owner);
    try {
        if (player.isValid)
            player.stopMusic();
    }
    catch { }
}
// One dark transition, not a series of rapid bright frames. Local to this camera.
export function blink(p, soft, hold = 0.12) {
    if (soft)
        return;
    darkness(p, soft, 75);
    try {
        p.camera.fade({
            fadeColor: { red: 0.008, green: 0.012, blue: 0.024 },
            fadeTime: { fadeInTime: 0.24, holdTime: hold, fadeOutTime: 0.52 },
        });
    }
    catch { }
}
export function darkness(p, soft, ticks = 80) {
    if (soft)
        return;
    try {
        if (!p.getEffect("darkness"))
            p.addEffect("darkness", ticks, { showParticles: false });
    }
    catch { }
}
// The air thickens around one player. Shaders which draw their own fog may ignore it.
export function haze(p, on, kind = "minecraft:fog_soulsand_valley") {
    try {
        p.runCommand(on ? "fog @s push " + kind + " echo" : "fog @s remove echo");
    }
    catch { }
}
export function tremble(p, soft, power = 0.25, seconds = 0.6) {
    if (soft)
        return;
    try {
        p.runCommand(`camerashake add @s ${power} ${seconds} rotational`);
    }
    catch { }
}
// Two seconds of looking at yourself from where he stands.
export function borrow(p, from, to) {
    try {
        p.camera.setCamera("minecraft:free", { location: from, facingLocation: to });
        return true;
    }
    catch {
        return false;
    }
}
export function giveBack(p) {
    try {
        p.camera.clear();
    }
    catch { }
}
const plain = { look: "stare", grab: "scare", crush: "crack", drop: "scare", burst: "shut", chase: "count", heart: "pulse", ceiling: "crumble", whisper: "whisper", page: "page" };
export function sting(p, soft, name, at) {
    play(p, plain[name] ?? "breath", soft, at);
}
export function ambience(p, m) {
    void p;
    void m;
}
