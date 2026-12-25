import { system } from "@minecraft/server";
export async function ask(ui, p) {
    let out = await ui.show(p);
    for (let i = 0; i < 40 && out.cancelationReason === "UserBusy" && p.isValid; i++) {
        await system.waitTicks(3);
        if (!p.isValid)
            break;
        out = await ui.show(p);
    }
    return out;
}
