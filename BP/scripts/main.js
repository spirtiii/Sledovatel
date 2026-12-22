import { world, system, Player, GameMode, EquipmentSlot } from "@minecraft/server";
import { ActionFormData, ModalFormData } from "@minecraft/server-ui";
import { add, block, bounds, build, dist, floor, free, inside, mid, pos, stand } from "./house.js";
import { fresh, learn, predict, roads } from "./memory.js";
import { id, prop, face, form, sight, spot, walk } from "./motion.js";
const sessions = new Map();
function state(p) {
    let r = sessions.get(p.id);
    if (!r) {
        let m = fresh();
        try {
            Object.assign(m, JSON.parse(String(p.getDynamicProperty('echo:diary') ?? '{}')));
        }
        catch { }
        r = { m, mode: "idle", until: 0, next: 240, now: 0, trail: [], running: 0, stick: 0, hit: 0, ask: 0, busy: false, rage: false, danger: false, seen: 0, searchAt: 0, points: [], entry: 0, noise: 0, retry: 0, form: 0, expires: 0, lures: 0 };
        sessions.set(p.id, r);
    }
    return r;
}
const save = (p, r) => p.setDynamicProperty('echo:diary', JSON.stringify(r.m));
const rnd = (n) => Math.floor(Math.random() * n);
const pick = (a) => a[rnd(a.length)];
const tell = (p, s) => p.sendMessage('§6[Следователь] §f' + s);
const hint = (p, s) => p.sendMessage('§7◇ ' + s);
const say = (p, s) => p.onScreenDisplay.setActionBar('§e' + s);
const sound = (p, k, loc) => { try {
    p.playSound('echo.' + k, { volume: .8, location: loc });
}
catch { } };
const night = (r) => r.danger && world.getAllPlayers().length === 1;
function remove(r) {
    if (r.actor?.isValid)
        try {
            r.actor.remove();
        }
        catch { }
    r.actor = undefined;
    r.way = undefined;
}
function rest(r) {
    remove(r);
    r.mode = "idle";
    r.rage = false;
    r.next = r.now + 380 + rnd(330);
    r.entry = 0;
    r.ask = 0;
}
function spawn(p, r, n, v, mode, sec) {
    remove(r);
    const e = p.dimension.spawnEntity(id, v);
    r.actor = e;
    r.mode = mode;
    r.until = r.now + sec * 5;
    r.form = n;
    e.setDynamicProperty("echo:owner", p.id);
    form(e, n);
    face(e, p.location);
    return e;
}
function watch(p, r, n = 0) {
    const d = p.dimension, c = p.location;
    const track = roads(r.m, c).find(t => t.n > 1 && stand(d, t.p) && dist(c, t.p) < 24);
    const v = track?.p ?? spot(d, c, 9, 21, n === 0);
    if (!v)
        return false;
    spawn(p, r, n, v, "watch", 21);
    sound(p, 'knock', v);
    return true;
}
function animal(p, r, dog) {
    const d = p.dimension;
    const wolf = dog ? d.getEntities({ type: "minecraft:wolf", location: p.location, maxDistance: 18 }).find(w => w.getComponent("minecraft:tameable")?.tamedToPlayerId === p.id) : undefined;
    const v = wolf ? add(wolf.location, 1, 0, 0) : spot(d, p.location, 5, 11);
    if (!v)
        return false;
    const e = spawn(p, r, dog ? 4 : 5, stand(d, v) ? v : spot(d, p.location, 3, 7) ?? p.location, "animal", 44);
    if (wolf) {
        e.nameTag = wolf.nameTag;
        if (night(r)) {
            e.teleport(wolf.location);
            wolf.kill();
        }
    }
    return true;
}
function mirror(p, r, exact = false) {
    const v = spot(p.dimension, p.location, 7, 13);
    if (!v)
        return false;
    spawn(p, r, exact ? 3 : 2, v, "mirror", 28);
    if (exact)
        tell(p, r.m.hello + ', ' + p.name + '.');
    return true;
}
function patrol(p, r) {
    const m = r.m, d = p.dimension;
    for (const start of roads(m, p.location)) {
        if (start.n < 2 || !stand(d, start.p))
            continue;
        const path = [];
        let t = start;
        for (let i = 0; i < 9 && t.next; i++) {
            const next = m.trails[t.next];
            if (!next || !stand(d, next.p) || path.some(v => dist(v, next.p) < 1))
                break;
            path.push(next.p);
            t = next;
        }
        if (!path.length)
            continue;
        spawn(p, r, 3, start.p, 'route', 35);
        r.points = path;
        r.searchAt = r.now + 45;
        tell(p, m.hello + ' Я сегодня пойду вместо тебя.');
        return true;
    }
    hint(p, 'Пройди дважды одной дорогой длиной хотя бы 15 блоков и останься рядом.');
    return false;
}
function hunt(p, r, rage = false, trap = false) {
    const m = r.m, d = p.dimension;
    let v;
    if (trap && m.copy) {
        const c = m.copy;
        for (let x = c.a.x + 1; x < c.b.x; x++)
            for (let z = c.a.z + 1; z < c.b.z; z++) {
                const at = { x: x + .5, y: c.a.y + 1, z: z + .5 };
                if (stand(d, at) && dist(at, p.location) > 1.5 && (!v || dist(at, p.location) < dist(v, p.location)))
                    v = at;
            }
    }
    v = v ?? spot(d, p.location, 8, 17);
    if (!v) {
        hint(p, 'Слишком тесно для охоты.');
        return false;
    }
    const sec = trap ? 6 : rage ? 10 : 17;
    spawn(p, r, trap ? 2 : 3, v, "hide", sec);
    r.rage = rage;
    r.ask = 0;
    r.last = undefined;
    r.seen = 0;
    r.points = roads(m, v).slice(0, 6).map(t => t.p);
    if (m.home && dist(mid(m.home), v) < 42)
        r.points.push(mid(m.home));
    r.points.unshift(floor(p.location));
    r.searchAt = 0;
    r.noise = 0;
    r.lures = 0;
    r.expires = 0;
    tell(p, trap ? 'Зачем ты вошёл? Считаю до шести.' : rage ? 'Ты сломал мой дом. Десять секунд.' : 'Я буду тобой. А ты прячься. Считаю до семнадцати.');
    sound(p, 'count', v);
    return true;
}
function scare(p, r) {
    r.mode = "scare";
    r.until = r.now + 5;
    const e = r.actor, v = p.getViewDirection(), a = p.getHeadLocation();
    form(e, 2);
    prop(e, 'hit', 1);
    const ahead = add(a, v.x * .94, v.y * .94 - 1.72, v.z * .94);
    e.teleport(ahead);
    face(e, p.location);
    sound(p, 'scare');
    p.onScreenDisplay.setTitle('§4НАШЁЛ', { fadeInDuration: 0, stayDuration: 14, fadeOutDuration: 4, subtitle: '§7' + p.name });
}
function search(p, r, e) {
    const v = p.location, d = p.dimension, c = e.location, range = dist(c, v);
    const visible = range < (p.isSneaking ? 10 : 21) && sight(d, add(c, 0, 1.52), p.getHeadLocation());
    const heard = r.noise > r.now && range < 15;
    if (visible || heard) {
        if (!r.last && r.seen === 0)
            tell(p, visible ? 'Вижу.' : 'Слышу.');
        r.expires = r.now + 38;
        r.last = floor(v);
        r.last = add(r.last, .5, 0, .5);
        r.way = undefined;
    }
    if (visible && range < 1.65)
        r.seen++;
    else
        r.seen = 0;
    if (r.seen >= 3) {
        scare(p, r);
        return;
    }
    if (!visible && !heard && r.last && (dist(c, r.last) < 1.1 || r.now > r.expires)) {
        r.last = undefined;
        r.way = undefined;
        tell(p, 'Здесь кто-то был.');
    }
    if (!r.last && (!r.heard || r.searchAt <= r.now || dist(c, r.heard) < 1)) {
        r.heard = r.points.shift() ?? spot(d, c, 4, 10);
        r.searchAt = r.now + 38;
        r.way = undefined;
        if (rnd(4) === 0)
            tell(p, pick(['Я знаю эту тропу.', 'Ты обычно сворачиваешь здесь.', 'Сделай ещё шаг.', 'Ты всё ещё там?']));
    }
    const goal = r.last ?? r.heard;
    if (goal)
        r.way = walk(e, goal, r.last ? (r.rage ? 1 : .86) : .58, r.way);
    if (r.now % 5 === 0) {
        say(p, (visible ? 'Беги! ' : heard ? 'Он слышит тебя. ' : 'Охота · ') + Math.ceil((r.until - r.now) / 5) + ' с');
        if (range < 10)
            sound(p, 'step', c);
    }
    if (r.until <= r.now) {
        tell(p, 'В следующий раз я буду искать там сначала.');
        r.m.wins++;
        rest(r);
        save(p, r);
    }
}
function tickActor(p, r) {
    const e = r.actor;
    if (r.mode === "scare") {
        if (r.now >= r.until) {
            rest(r);
            save(p, r);
            if (p.getGameMode() === GameMode.Survival || p.getGameMode() === GameMode.Adventure)
                p.kill();
            else
                hint(p, 'В творческом режиме поимка не убивает.');
        }
        return;
    }
    if (!e?.isValid || dist(p.location, e.location) > 65) {
        rest(r);
        return;
    }
    const a = e.location;
    if (r.mode === "hide") {
        if (r.now >= r.until) {
            form(e, 3);
            r.mode = "search";
            r.until = r.now + (r.rage ? 95 : 60) * 5;
            r.heard = undefined;
            tell(p, 'Я иду.');
            sound(p, 'knock', a);
        }
        else if (r.now % 5 === 0)
            say(p, 'Спрячься · ' + Math.ceil((r.until - r.now) / 5) + ' с · за стеной двигайся крадучись');
        return;
    }
    if (r.mode === "search") {
        search(p, r, e);
        return;
    }
    if (r.now >= r.until) {
        rest(r);
        return;
    }
    if (r.mode === "route") {
        if (!r.points.length) {
            r.mode = "watch";
            r.until = r.now + 35;
            prop(e, "walking", 0);
            return;
        }
        if (dist(a, r.points[0]) < .9 || r.now >= r.searchAt) {
            r.points.shift();
            r.searchAt = r.now + 45;
            r.way = undefined;
        }
        if (r.points.length)
            r.way = walk(e, r.points[0], .64, r.way);
    }
    else if (r.mode === "watch") {
        face(e, p.location);
        if (dist(a, p.location) < 5) {
            form(e, 5);
            r.mode = "animal";
            r.until = r.now + 110;
        }
    }
    else if (r.mode === "animal") {
        if (dist(a, p.location) > 3.5)
            r.way = walk(e, p.location, .42, r.way);
        else {
            prop(e, "walking", 0);
            face(e, p.location);
        }
    }
    else if (r.mode === "mirror") {
        const t = r.trail;
        const i = t.length - 1 - (r.form === 3 ? 1 : 4);
        if (i < 1)
            return;
        const f = t[i], old = t[i - 1];
        prop(e, 'duck', +f.duck);
        prop(e, 'hit', +f.hit);
        prop(e, 'look', f.look);
        e.setRotation({ x: 0, y: f.yaw });
        const dx = f.p.x - old.p.x, dz = f.p.z - old.p.z;
        const next = add(a, dx, f.p.y - old.p.y, dz);
        prop(e, 'walking', +(Math.hypot(dx, dz) > .04));
        if (dist(next, a) < 2.5 && free(e.dimension, next) && free(e.dimension, add(next, 0, 1)))
            e.teleport(next);
        if (r.form === 2 && r.until - r.now === 45) {
            form(e, 3);
            r.form = 3;
            tell(p, r.m.hello + '. Теперь похоже?');
        }
    }
}
function zombies(p) {
    let n = 0;
    for (let i = 0; i < 5; i++) {
        const v = spot(p.dimension, p.location, 8, 15);
        if (v) {
            p.dimension.spawnEntity('minecraft:zombie', v);
            n++;
        }
    }
    tell(p, n ? 'Я позвал ещё кое-кого.' : 'Я запомню твоё молчание.');
}
function retaliate(p, r, blast) {
    const home = r.m.home, d = p.dimension;
    if (!home || !night(r) || dist(mid(home), p.location) > 48)
        return false;
    const { a, b } = home;
    for (let y = a.y + 1; y <= b.y; y++)
        for (let x = a.x; x <= b.x; x++)
            for (let z = a.z; z <= b.z; z++) {
                const v = { x, y, z }, s = block(d, v);
                if (!s || !/(planks|log|wood|wool|cobblestone|brick|concrete|stone|glass)/.test(s.typeId))
                    continue;
                if (blast) {
                    d.createExplosion(v, 4, { breaksBlocks: true, causesFire: true });
                    return true;
                }
                if (!/planks|log|wood|wool/.test(s.typeId))
                    continue;
                for (const [i, j] of [[1, 0], [0, 1], [-1, 0], [0, -1]]) {
                    const f = block(d, add(v, i, 0, j));
                    if (f?.isAir) {
                        f.setType('minecraft:fire');
                        return true;
                    }
                }
            }
    return false;
}
function penalty(p, r) {
    r.ask = 0;
    r.m.miss++;
    save(p, r);
    if (r.m.miss % 3 === 0 && retaliate(p, r, true)) {
        tell(p, 'Теперь у тебя тоже нет стены.');
        watch(p, r);
    }
    else if (r.m.miss % 2 === 0 && retaliate(p, r, false)) {
        tell(p, 'В твоём окне снова светло.');
        watch(p, r);
    }
    else
        zombies(p);
}
async function question(p, r) {
    if (r.busy || r.ask)
        return;
    const q = pick(['Как ты здороваешься?', 'Что скажешь, если увидишь себя в окне?', 'Как позовёшь меня домой?', 'Что ты говоришь своей собаке?', 'Что обычно пишешь друзьям при встрече?']);
    r.busy = true;
    r.ask = r.now + 200;
    tell(p, q + ' У тебя 40 секунд.');
    try {
        const result = await new ModalFormData().title('Следователь').textField(q + '\n§7Я запомню эту реплику. Не пиши личные данные. Молчание разозлит меня.', 'Короткий ответ').submitButton('Ответить').show(p);
        if (!p.isValid || !r.ask || sessions.get(p.id) !== r)
            return;
        if (result.cancelationReason === "UserBusy") {
            r.ask = 0;
            r.next = r.now + 80;
            return;
        }
        const text = String(result.formValues?.[0] ?? '').replace(/[§\x00-\x1f]/g, '').trim().slice(0, 40);
        if (text) {
            r.m.hello = text;
            r.ask = 0;
            tell(p, text + ' … Так?');
            save(p, r);
        }
        else
            hint(p, 'Он ждёт. Пока идёт отсчёт, можно ответить через дневник.');
    }
    catch {
        r.ask = 0;
    }
    finally {
        r.busy = false;
    }
}
function recordCopy(p, r, v, manual = false) {
    const m = r.m;
    if (!m.home) {
        hint(p, 'Сначала задай два угла дома.');
        return;
    }
    if (m.copy) {
        hint(p, 'Копия уже стоит у ' + pos(m.copy.a));
        return;
    }
    const out = build(p.dimension, m.home, m.deluxe, v);
    if (typeof out === 'string') {
        if (manual)
            hint(p, out);
        return;
    }
    m.copy = out;
    m.broken = 0;
    m.entered = false;
    save(p, r);
    sound(p, 'knock', mid(out));
    tell(p, 'Я тоже закончил строить.');
    if (manual)
        hint(p, 'Угол копии · ' + pos(out.a));
}
function autoEvent(p, r) {
    r.next = r.now + 380 + rnd(350);
    const age = r.m.age;
    if (age < 130) {
        watch(p, r);
        return;
    }
    if (age < 260) {
        mirror(p, r);
        return;
    }
    const n = rnd(age >= 720 ? 10 : 9);
    if (n < 2)
        watch(p, r, n);
    else if (n === 2 || n === 3)
        animal(p, r, n === 2);
    else if (n === 4)
        void question(p, r);
    else if (n === 5) {
        const v = predict(r.m);
        if (v && stand(p.dimension, v) && dist(p.location, v) > 3)
            spawn(p, r, 3, v, 'watch', 26);
        else
            watch(p, r, 2);
    }
    else if (n === 6 && roads(r.m, p.location).some(t => t.n > 1 && t.next))
        patrol(p, r);
    else if (n === 6) {
        sound(p, 'knock');
        tell(p, r.m.hello + ' Ты дома?');
    }
    else if (n < 9)
        mirror(p, r, age > 480);
    else
        hunt(p, r);
}
async function menu(p, r) {
    r.busy = true;
    const m = r.m;
    const buttons = ['Наблюдатель', 'Ползущий', 'Повторяй за мной', 'Идеальная копия', 'Пёс с красными глазами', 'Свинья', 'Вопрос Следователя', 'Начать прятки', 'Дом и копия', 'Автособытия · ' + (m.quiet ? 'выкл' : 'вкл'), r.danger ? 'Отключить кошмар' : 'Режим «Кошмар»', 'Забыть мои слова и пути', 'Завершить сцену', 'Вместо тебя · повторить путь'];
    if (r.ask)
        buttons.unshift('Ответить сейчас');
    try {
        const ask = !!r.ask;
        const ui = new ActionFormData().title('Следователь • 0.2').body('Тропы · ' + Object.keys(m.trails).length + ' / 96   Побеги · ' + m.wins + '\nВ выживании поимка смертельна. В творческом режиме можно проверить сцены без смерти.\n' + (r.danger ? '§cКошмар включён' : '§7Поджог, взрыв и убийство волка отключены.'));
        buttons.forEach(b => ui.button(b));
        const result = await ui.show(p);
        if (!p.isValid || result.selection === undefined)
            return;
        const i = result.selection - (ask ? 1 : 0);
        if (i === -1) {
            if (!r.ask)
                return;
            const reply = await new ModalFormData().title('Ответ').textField('Ответь ему, пока он не ушёл', 'Короткая фраза').show(p);
            const phrase = String(reply.formValues?.[0] ?? '').replace(/[§\x00-\x1f]/g, '').trim().slice(0, 40);
            if (p.isValid && r.ask && phrase) {
                r.ask = 0;
                m.hello = phrase;
                tell(p, phrase + ' …');
                save(p, r);
            }
            return;
        }
        if (i === 8) {
            const homeUI = new ActionFormData().title('Два дома').body('Углы отмечаются под ногами. Стань на пол в наружном углу, потом по диагонали. Если высота та же, берутся 9 слоёв.\nОригинал · ' + (m.home ? pos(m.home.a) + ' — ' + pos(m.home.b) : m.corner ? pos(m.corner) : 'не отмечен') + '\nКопия · ' + (m.copy ? pos(m.copy.a) : 'нет'))
                .button('Первый угол').button('Второй угол').button(m.deluxe ? 'Фасад · улучшенный' : 'Фасад · как у тебя').button('Построить рядом').button('Участок · от меня +2 X, +2 Z').button('Автопостройка · ' + (m.auto ? 'вкл' : 'выкл')).button('Забыть границы обоих домов');
            const j = (await homeUI.show(p)).selection;
            if (!p.isValid)
                return;
            const v = add(floor(p.location), 0, -1);
            if (j === 0 || j === 1) {
                if (m.copy) {
                    hint(p, 'Сначала забудь старые границы.');
                    return;
                }
                if (j === 0) {
                    m.corner = v;
                    m.home = undefined;
                    hint(p, 'Первый угол · ' + pos(v));
                }
                else if (m.corner) {
                    m.home = bounds(m.corner, v);
                    hint(p, m.home ? 'Дом запомнен.' : 'Нужна ширина и длина от 5 до 15, высота от 4 до 12.');
                }
                else
                    hint(p, 'Отметь первый угол.');
            }
            else if (j === 2) {
                m.deluxe = !m.deluxe;
                hint(p, m.deluxe ? 'Второй дом будет наряднее.' : 'Он повторит фасад.');
            }
            else if (j === 3)
                recordCopy(p, r, undefined, true);
            else if (j === 4)
                recordCopy(p, r, add(floor(p.location), 2, 0, 2), true);
            else if (j === 5) {
                m.auto = !m.auto;
                hint(p, m.auto ? 'Автопостройка включена.' : 'Автопостройка выключена.');
            }
            else if (j === 6) {
                m.corner = m.home = m.copy = undefined;
                m.entered = false;
                m.broken = 0;
                hint(p, 'Память стёрта. Сами постройки остаются.');
            }
        }
        else if (i === 9) {
            m.quiet = !m.quiet;
            rest(r);
            hint(p, m.quiet ? 'Автособытия выключены.' : 'Автособытия включены.');
        }
        else if (i === 10) {
            if (r.danger)
                r.danger = false;
            else if (world.getAllPlayers().length === 1) {
                const confirm = await new ActionFormData().title('§4Настоящие потери').body('Только на копии мира. Он может убить приручённого волка, поджечь или взорвать дом. Огонь может выйти за границы. До выхода из мира.').button('Оставить выключенным').button('Включить разрушения и гибель волка').show(p);
                if (p.isValid && confirm.selection === 1)
                    r.danger = true;
            }
            if (p.isValid)
                hint(p, r.danger ? 'Кошмар включён.' : 'Кошмар выключен.');
        }
        else if (i === 11) {
            m.hello = 'Привет';
            m.trails = {};
            m.prev = undefined;
            hint(p, 'Тропы и ответ забыты.');
        }
        else {
            rest(r);
            let ok = true;
            if (i <= 1)
                ok = watch(p, r, i);
            if (i === 2 || i === 3)
                ok = mirror(p, r, i === 3);
            if (i === 4 || i === 5)
                ok = animal(p, r, i === 4);
            if (i === 6) {
                r.busy = false;
                await question(p, r);
            }
            if (i === 7)
                ok = hunt(p, r);
            if (i === 13)
                patrol(p, r);
            if (!ok)
                hint(p, 'Выйди на свободную площадку.');
        }
        if (p.isValid)
            save(p, r);
    }
    catch (e) {
        console.warn(String(e));
    }
    finally {
        r.busy = false;
    }
}
function tick(p, r) {
    const m = r.m, d = p.dimension;
    if (d.id !== "minecraft:overworld" || p.getGameMode() === GameMode.Spectator) {
        if (r.mode !== 'idle' || r.ask)
            rest(r);
        return;
    }
    r.now++;
    const a = p.location, rot = p.getRotation();
    if (r.now % 5 === 0) {
        if (!m.quiet) {
            m.age++;
            learn(m, a);
        }
        if (r.now % 50 === 0)
            save(p, r);
        if (world.getAllPlayers().length > 1)
            r.danger = false;
    }
    if (p.isSneaking && rot.x > 64 && p.getComponent('minecraft:equippable')?.getEquipment(EquipmentSlot.Mainhand)?.typeId === "minecraft:stick") {
        if (++r.stick === 8 && !r.busy)
            void menu(p, r);
    }
    else
        r.stick = 0;
    const t = r.trail, prev = t[t.length - 1];
    const length = prev ? Math.hypot(a.x - prev.p.x, a.z - prev.p.z) : 0;
    if (p.isSprinting && length > .25)
        r.noise = r.now + 5;
    if (length > .27)
        r.running++;
    else if (length < .04) {
        if (!m.quiet && r.running > 6 && r.mode === 'idle' && rnd(3) === 0) {
            const v = p.getViewDirection(), loc = add(a, -v.x * 2, 0, -v.z * 2);
            system.runTimeout(() => { if (p.isValid && dist(a, p.location) < 2)
                sound(p, 'step', loc); }, 9);
        }
        r.running = 0;
    }
    t.push({ p: a, yaw: rot.y, look: Math.round(Math.max(0, Math.min(120, rot.x + 60))), duck: p.isSneaking, jump: p.isJumping, hit: r.hit > r.now });
    if (t.length > 14)
        t.shift();
    if (r.ask && r.now >= r.ask)
        penalty(p, r);
    else if (r.ask && r.now % 5 === 0)
        say(p, 'Он ждёт ответ · ' + Math.ceil((r.ask - r.now) / 5) + ' с');
    if (r.mode !== 'idle')
        tickActor(p, r);
    if (m.quiet || r.busy || r.ask)
        return;
    if (m.copy && !m.entered && inside(m.copy, a, 1) && !['hide', 'search', 'scare'].includes(r.mode)) {
        if (++r.entry >= 6 && hunt(p, r, true, true)) {
            m.entered = true;
            save(p, r);
        }
    }
    else
        r.entry = 0;
    if (r.mode !== 'idle')
        return;
    if (m.auto && m.home && !m.copy && m.age >= 480 && r.now > r.retry && r.now % 10 === 0 && dist(mid(m.home), a) < 22) {
        r.retry = r.now + 600;
        recordCopy(p, r);
    }
    if (r.now >= r.next)
        autoEvent(p, r);
}
world.afterEvents.playerSpawn.subscribe(({ player: p, initialSpawn }) => {
    const r = state(p);
    if (!initialSpawn)
        rest(r);
    if (initialSpawn)
        hint(p, 'Следователь • Возьми палку, присядь и смотри себе под ноги 2 секунды, чтобы открыть дневник. Играй на копии мира.');
});
world.beforeEvents.playerLeave.subscribe(({ player: p }) => {
    const r = sessions.get(p.id);
    if (!r)
        return;
    sessions.delete(p.id);
    system.run(() => remove(r));
});
world.afterEvents.entityDie.subscribe(({ deadEntity: e }) => {
    if (e.typeId === 'minecraft:player') {
        const r = sessions.get(e.id);
        if (r)
            rest(r);
    }
});
function strike(p) {
    const r = state(p);
    r.hit = r.now + 2;
    r.noise = r.now + 7;
    if (r.actor?.isValid && r.mode === 'mirror')
        sound(p, 'tap', r.actor.location);
}
world.afterEvents.projectileHitBlock.subscribe(({ source, projectile, location, dimension }) => {
    if (!(source instanceof Player) || projectile.typeId !== 'minecraft:snowball')
        return;
    const r = sessions.get(source.id), e = r?.actor;
    if (!r || r.mode !== "search" || !e?.isValid || dist(e.location, location) > 24)
        return;
    if (sight(dimension, add(e.location, 0, 1.52), source.getHeadLocation()))
        return;
    if (++r.lures > 2) {
        tell(source, 'Я уже знаю этот звук.');
        return;
    }
    r.last = undefined;
    r.heard = spot(dimension, location, 0, 2) ?? location;
    r.searchAt = r.now + 40;
    r.noise = 0;
    r.way = undefined;
    tell(source, 'Там?');
    sound(source, "tap", location);
});
world.afterEvents.playerPlaceBlock.subscribe(({ player }) => strike(player));
world.afterEvents.entityHitEntity.subscribe(({ damagingEntity: e }) => { if (e instanceof Player)
    strike(e); });
world.afterEvents.playerBreakBlock.subscribe(({ player: p, block: b }) => {
    strike(p);
    const r = state(p), m = r.m;
    if (m.quiet || !m.copy || b.dimension.id !== 'minecraft:overworld' || !inside(m.copy, b.location))
        return;
    m.broken++;
    save(p, r);
    if (m.broken === 1)
        tell(p, 'Положи обратно.');
    if (m.broken === 3 || m.broken % 12 === 0) {
        if (m.broken >= 12)
            retaliate(p, r, true);
        hunt(p, r, true);
    }
});
system.runInterval(() => {
    for (const p of world.getAllPlayers())
        try {
            tick(p, state(p));
        }
        catch (e) {
            const r = sessions.get(p.id);
            if (r)
                rest(r);
            console.warn('Echo: ' + String(e));
        }
}, 4);
system.runInterval(() => {
    for (const e of world.getDimension("overworld").getEntities({ type: id })) {
        const owner = e.getDynamicProperty('echo:owner');
        if (typeof owner === 'string' && sessions.get(owner)?.actor?.id !== e.id)
            e.remove();
    }
}, 200);
