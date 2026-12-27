import { ItemStack, system } from "@minecraft/server";
import { sting } from "./atmosphere.js";
import { front } from "./stagecraft.js";
import { hint, rnd, save, sessions } from "./run.js";
import { optional } from "./talk.js";
export const book = "echo:diary";
// The first thing a new player needs is a sign that everything is installed correctly.
export function greet(p, r) {
    const later = (ticks, f) => system.runTimeout(() => p.isValid && sessions.get(p.id) === r && f(), ticks);
    const chat = optional ? "Просто пиши в чат, он ответит." : "Поговорить с ним: дневник → «Написать ему» или /talk в чате.";
    if (r.m.greeted) {
        later(40, () => hint(p, "Следователь помнит тебя. " + chat));
        return;
    }
    r.m.greeted = true;
    give(p);
    save(p, r);
    later(30, () => p.sendMessage("§6Следователь 1.1 работает.§r\n§7◇ Дневник у тебя в инвентаре. Возьми его в руку и нажми «Открыть».\n◇ " + chat + "\n◇ Три дня он только пугает. На четвёртый побежит. Спокойная игра: дневник → «Настройки».\n◇ Играй на копии мира."));
    // Somebody with the same name has joined. Nobody has left.
    later(900 + rnd(500), () => {
        if (r.mode !== "idle" || r.m.quiet)
            return;
        // Word for word what the game itself says, in the language of the game.
        p.sendMessage({ rawtext: [{ text: "§e" }, { translate: "multiplayer.player.joined", with: [p.name] }] });
        later(60, () => sting(p, r.m.soft, "look", front(p, -9)));
    });
}
export function give(p) {
    try {
        const box = p.getComponent("minecraft:inventory")?.container;
        for (let i = 0; box && i < box.size; i++)
            if (box.getItem(i)?.typeId === book)
                return;
        const item = new ItemStack(book, 1);
        item.keepOnDeath = true;
        const left = box?.addItem(item);
        if (left)
            p.dimension.spawnItem(left, p.location);
    }
    catch (e) {
        console.warn("Echo: no diary. " + String(e));
    }
}
