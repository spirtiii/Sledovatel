import { Player, system } from "@minecraft/server";
import type { ActionFormData, ActionFormResponse, ModalFormData, ModalFormResponse } from "@minecraft/server-ui";

// A window cannot open while the chat is still closing: the game answers "UserBusy". So it is asked again for a while.
export async function ask(ui: ActionFormData, p: Player): Promise<ActionFormResponse>;
export async function ask(ui: ModalFormData, p: Player): Promise<ModalFormResponse>;
export async function ask(ui: ActionFormData | ModalFormData, p: Player) {
  let out = await ui.show(p);
  for (let i = 0; i < 40 && out.cancelationReason === "UserBusy" && p.isValid; i++) {
    await system.waitTicks(3);
    if (!p.isValid) break;
    out = await ui.show(p);
  }
  return out;
}
