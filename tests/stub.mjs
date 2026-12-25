// Lets the compiled scripts be imported in Node: the game modules are replaced with empty shells.
import { registerHooks } from "node:module";
const shells = {
  "@minecraft/server": `
    export class Player {} export class ItemStack { constructor(t,n=1){this.typeId=t;this.amount=n} }
    export const world = { getAllPlayers: () => [], getDay: () => 0, getTimeOfDay: () => 0, getDimension: () => ({}) };
    export const system = { currentTick: 0, run: (f) => f(), runInterval() {}, runTimeout() {}, runJob() {}, clearRun() {} };
    export const BlockPermutation = { resolve: (t) => ({ type: { id: t } }) };
    export const BlockTypes = { getAll: () => [] };
    export class BlockVolume { constructor(a,b){this.from=a;this.to=b} }
    const signal = new Proxy({}, { get: () => ({ subscribe() {} }) });
    world.afterEvents = signal; world.beforeEvents = signal; system.beforeEvents = signal; system.afterEvents = signal;
    export const SignSide = { Front: "Front", Back: "Back" };
    export const GameMode = {}, EasingType = {}, EntityDamageCause = {}, InputPermissionCategory = {}, EquipmentSlot = {}, CommandPermissionLevel = {}, CustomCommandParamType = {}, CustomCommandStatus = {}, WeatherType = {}, Direction = {}, StructureSaveMode = {}, TicksPerDay = 24000;
  `,
  "@minecraft/server-ui": `export class ActionFormData {} export class ModalFormData {}`,
};
registerHooks({
  resolve(name, context, next) {
    if (shells[name]) return { url: "data:text/javascript," + encodeURIComponent(shells[name]), shortCircuit: true, format: "module" };
    return next(name, context);
  },
});
