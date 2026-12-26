import { ItemStack, Player } from "@minecraft/server";
import { sting } from "./atmosphere.js";
import { fill } from "./dialogue.js";
import { dist, inside } from "./house.js";
import type { Diary, Mind } from "./memory.js";
import { spot } from "./motion.js";
import { dark, dateOf, hint, pick, rnd, Run, save, sound, tell, today } from "./run.js";
import { nextRule, remark, RuleId, sins, teach, times } from "./rules.js";
import { behindView } from "./stalking.js";

// ЧТО ЗДЕСЬ ПРОИЗОШЛО. Для команды. Игроку этого целиком не говорит никто и нигде.
//
// 1. Место в этом мире одно, а помнят его своим всегда двое: тот, кто внутри, и тот, кто снаружи.
// 2. Раз в тридцать дней они меняются. Кто вошёл, засыпает и к утру забывает, что стоял снаружи. Он просыпается
//    на траве с пустыми карманами и сразу идёт к дереву. Да, это начало любой игры в Minecraft. Это игрок.
// 3. Кто вышел, помнит всё, кроме себя: сначала стирается лицо, потом имя, потом слово «я». Это Следователь.
//    Он не учится быть игроком. Он вспоминает, как им был. Поэтому знает, где кровать и какая доска скрипит.
// 4. Силой войти он не может. Нужны три вещи, и все три отдают сами: дверь, имя, лицо. Правила защищают именно их.
// 5. До игрока здесь жили Вера (куры, кошка Муська, огород) и Гриша (шахта, снежки, шутки). Веру сменили, потому
//    что она пожалела гостя. Настоящий Гриша остался снаружи и стучал к себе домой три раза, как человек. Ему не
//    открыли: «Было четыре».
// 6. Смотритель — жилец, который догадался раньше срока. Он строил вторые дома, чтобы места хватило всем, а под
//    полом хранил листы. Перед тем как всё забыть, он переписывал правила для следующего. Следующим был он сам:
//    почерк в правилах — почерк игрока. Отсюда подпись на последней странице и «я научился писать твоей рукой».
// 7. Часть правил дописал Следователь. Примета честная: он пишет «мы». Вслух говорит «я», потому что повторяет за
//    игроком, а на бумаге забывается: внутри него все, кто был до. Его листы всегда тёплые или с мокрыми чернилами.
// 8. Четвёртый удар он добавляет не для жильца, а для себя: проверяет, есть ли он ещё. Он не злой. Ему холодно.
// 9. Тридцатый день — срок. Пять финалов — пять ответов на вопрос, кто сегодня ляжет спать в доме: разбить место,
//    отдать, выйти самому и всё помнить, жить вдвоём, вычеркнуть имя. «Новая история» — следующий круг.
// Голоса на листах: Вера, Гриша, Смотритель, он сам и почерк игрока о том, чего игрок ещё не делал.

export type Hand = "keeper" | "vera" | "grisha" | "him" | "you";
// Where a page may lie. Ctx of a scripted event fits as it is.
export type Where = { inHome?: boolean; deep?: boolean; open?: boolean; dark?: boolean; copy?: boolean };
export type Page = {
  id: string;
  day: number;
  hand: Hand;
  title: string;
  text: string;
  // Not given — the usual one of this hand.
  look?: string;
  // Not given — anywhere. After six days a page which has not met its place may turn up in any other.
  place?: (c: Where) => boolean;
  when?: (m: Diary, k: Mind) => boolean;
};
const home = (c: Where) => !!c.inHome,
  mine = (c: Where) => !!c.deep,
  road = (c: Where) => !!c.open,
  night = (c: Where) => !!c.inHome && !!c.dark,
  copy = (c: Where) => !!c.copy;
export const pages: Page[] = [
  // These two are given by the scenes of 0.8. In the world they lie only after that.
  {
    id: "grisha_last",
    day: 10,
    hand: "grisha",
    title: "Гриша • дальше я сам",
    when: (m) => Number(m.lodger) >= 3,
    text: "Лампу оставляю, мне светло. Я вспомнил, куда шёл: к тёте Нюре, предупредить. Веру там встречу, может.\n\nТы дверь держи и считай до трёх. И жуй при гостях погромче, пусть завидуют.\n\nГ.\n\nБуква моя. Проверил два раза.",
  },
  {
    id: "vera_last",
    day: 6,
    hand: "vera",
    title: "Тетрадь Веры • подвал",
    when: (_, k) => k.seen.tenant !== undefined,
    text: "Он сидит у печки и не ест. Я ему суп, а он ложку держит, как я её вчера держала.\n\nЖалко его. Пустила ночевать наверх, сама постелила внизу.\n\nСверху ходят. Походка моя.",
  },
  {
    id: "grass",
    day: 1,
    hand: "keeper",
    title: "Лист на траве",
    text: "Ты проснулся на траве с пустыми карманами и сразу пошёл к дереву. Руки сами знали, что делать. Тебя это не удивило. Меня тоже, а зря.\n\nЯ оставлю тебе правила. Они будут попадаться по одному. Они короткие, потому что длинные я не успевал дописать.\n\nИ не спрашивай, откуда я знаю про дерево.",
  },
  {
    id: "hens",
    day: 3,
    hand: "vera",
    title: "Тетрадь Веры • куры",
    place: home,
    text: "Кур шесть. Я их не считаю, я их по хохолкам знаю. Вечером загнала шесть, утром открываю — семь. Седьмая к зерну не идёт. Стоит и смотрит, как я сыплю.\n\nК обеду она стала разгребать землю. Одной лапой, левой, и каждый раз потом отряхивала.\n\nКуры так не делают. Так делаю я.",
  },
  {
    id: "boots",
    day: 4,
    hand: "grisha",
    title: "Гриша • камень",
    place: mine,
    text: "Короче, сверху сыплется. Думал, гравий. Посветил: нормальный камень, ничего такого. Пошёл дальше. Сто блоков прошёл, опять сыплется. Опять посветил.\n\nТот же самый камень. Я его по ботинкам узнал.",
  },
  {
    id: "carrots",
    day: 5,
    hand: "vera",
    title: "Тетрадь Веры • морковь",
    place: home,
    text: "Ночью постучали, четыре раза. «Вера, открой, — говорит, — это Вера». Я не открыла.\n\nУтром на крыльце морковь. Вымытая, в пучке, и перевязана моим узлом. Я этот узел в детстве сама придумала.\n\nСижу вот, ем. Сладкая. Неудобно как-то, старался человек. В другой раз открою.",
  },
  {
    id: "beams",
    day: 5,
    hand: "keeper",
    title: "Сорок одна балка",
    place: home,
    text: "Проснулся и не смог встать. Он сидел на краю кровати, как сидят у больного. Я знал, что смотреть нельзя, и стал считать балки на потолке.\n\nНа сорок первой он вздохнул, поправил на мне одеяло и вышел.\n\nБалок в доме двенадцать.",
  },
  {
    id: "fourth",
    day: 7,
    hand: "keeper",
    title: "Почему четыре",
    place: home,
    text: "Люди стучат три раза и ждут. Он тоже стучит три и ждёт. Потом пугается, что его не слышно, что его, может, и нет совсем, и стучит ещё раз. По этому разу я его и узнаю.\n\nМне его жалко.\n\nДверь я не открываю.",
  },
  {
    id: "snowball",
    day: 8,
    hand: "grisha",
    title: "Гриша • снежок",
    place: mine,
    text: "Проверил, тупой он или нет. Кинул снежок за угол — пошёл на звук. Кинул второй — опять пошёл. Сижу ржу.\n\nТретий прилетел мне в спину.\n\nСзади стена, если что.",
  },
  {
    id: "cat",
    day: 9,
    hand: "vera",
    title: "Тетрадь Веры • Муська",
    place: home,
    text: "Муська третью ночь шипит на пустой угол. Я туда сундук поставила, чтобы ей смотреть было не на что. Стала шипеть на сундук.\n\nВчера полезла в него за нитками. Они на самом дне, рука ушла по плечо. Нитки достала.\n\nТеперь Муська шипит на меня.",
  },
  {
    id: "aunt",
    day: 10,
    hand: "vera",
    title: "Письмо тёте Нюре",
    place: road,
    text: "Тётя Нюра! Если я приду и не поздороваюсь, вы не пугайтесь и в дом не пускайте, это не я.\n\nА если поздороваюсь, тем более не пускайте. Вы же меня знаете, я вечно забываю.\n\nВаша Вера.\n\nЗдравствуйте.",
  },
  {
    id: "hand",
    day: 11,
    hand: "keeper",
    title: "Чужое правило",
    text: "Нашёл у себя правило, которого не писал. Буквы мои, нажим мой, даже клякса моя. Только сказано в нём «мы».\n\nЗапомни: в моих правилах этого слова нет. Встретишь — делай наоборот. Вслух он уже научился говорить «я», а на бумаге забывается.\n\nЯ-то здесь всегда один. Был.",
  },
  {
    id: "tally",
    day: 12,
    hand: "him",
    title: "Лист без подписи • опись",
    place: home,
    text: "Один сундук скрипит, другой нет. Домой приходит к {back}. Знакомых троп {roads}, любит одну. Порог перешагивает, сам не замечает. Ест стоя. Перед сном дверь проверяет дважды.\n\nДом мы выучили. Походку выучили.\n\nИмя он скажет сам.",
  },
  {
    id: "niche",
    day: 13,
    hand: "grisha",
    title: "Гриша • ниша",
    place: mine,
    text: "Если читаешь это, а я наверху сплю, то я не сплю. Я тут, в нише, с утра сижу, факел потушил. Слышу, как дома хлопнула дверь. Сапоги снял. Поел. Лёг.\n\nВсё правильно делает, гад. Даже дверь второй раз проверил. Я всегда проверяю два раза.\n\nПойду постучу.",
  },
  {
    id: "aloud",
    day: 14,
    hand: "him",
    title: "Лист без подписи • вслух",
    place: night,
    text: "{who}. {who}. Нет, мягче. {who}? Так спрашивают чужие. {who}. Вот, хорошо.\n\nВчера мы сказали это ночью, у самой подушки. Он не проснулся, но отозвался.\n\nЗначит, подходит.",
  },
  {
    id: "houses",
    day: 16,
    hand: "keeper",
    title: "Второй дом",
    text: "Вера ушла, а в её окнах по вечерам горел свет. Тогда я поставил рядом второй дом, такой же, доска в доску. Думал, пусть у каждого будет свой.\n\nОн вошёл, потрогал стены, полежал на кровати. Потом вышел и спросил:\n\n«А ты здесь где?»",
  },
  {
    id: "well",
    day: 17,
    hand: "him",
    title: "Тетрадь Веры • всё хорошо",
    look: "Лист из тетради. Укропом не пахнет. Бумага тёплая.",
    place: copy,
    text: "Сегодня мы посадили свёклу. Кур шесть, все едят. Муську мы отдали, она стала нервная. Спим крепко, гостей не ждём, у нас всё есть.\n\nДверь теперь не запираем, так удобнее.\n\nВера. Вера. Верра. Вера.",
  },
  {
    id: "three",
    day: 19,
    hand: "grisha",
    title: "Гриша • я стучал",
    place: road,
    text: "Стучу к себе домой. Три раза, по-человечески, я читал, что так надо. Он подходит, я слышу. Дышит. Не открывает.\n\nГоворю: это я, тут мой сундук, моя кирка, спроси что хочешь. А он мне через дверь, моим голосом:\n\n«Было четыре».",
  },
  {
    id: "lesson",
    day: 20,
    hand: "him",
    title: "Лист без подписи • утро",
    text: "Утром мы встаём. Мы идём к сундуку. Мы открываем его правой. Нет, левой. Мы едим стоя. Мы слышим шаг за стеной и замираем.\n\nМы говорим: «Показалось».\nМы говорим: «Показалось».\nМы говорим: «Показалось».\n\nУже похоже.",
  },
  {
    id: "pet",
    day: 21,
    hand: "you",
    title: "Твой почерк • порог",
    place: home,
    when: (_, k) => k.pets.length > 0,
    text: "{pet} не пускает меня в дом. Стоит на пороге, шерсть дыбом. Из комнаты сказали: «Свои», — и шерсть улеглась.\n\nГолос мой, только ласковее.\n\nЯ так не умею.",
  },
  {
    id: "tomorrow",
    day: 22,
    hand: "you",
    title: "Твой почерк • завтра",
    text: "Вернулся к {back}. Дверь была открыта, я закрыл. Всё на месте, только печь ещё тёплая, а я её с утра не топил.\n\nСел записать это, пока помню. На крыльце кто-то вытирает ноги. Долго, старательно.\n\nЭто я вернулся.",
  },
  {
    id: "place",
    day: 24,
    hand: "keeper",
    title: "Место",
    text: "Место одно, а помнят его двое. Раз в тридцать дней они меняются. Кто вошёл, ложится спать и к утру забывает, что стоял снаружи. Кто вышел, помнит всё: где кровать, какая доска скрипит, чем кормить собаку.\n\nТы думаешь, он учится быть тобой.\n\nОн вспоминает.",
  },
  {
    id: "opened",
    day: 25,
    hand: "you",
    title: "Твой почерк • дверь",
    place: home,
    text: "Было четыре. Я сосчитал и всё равно открыл.\n\nОн не влетел и не схватил. Он стоял и ждал, пока я отойду. Вытер ноги. Спросил, не занято ли.\n\nЯ подумал и сказал, что нет.",
  },
  {
    id: "owed",
    day: 26,
    hand: "you",
    title: "Твой почерк • счёт",
    when: (m) => sins(m) > 0 && !m.pages.includes("honest"),
    text: "Сел посчитать, сколько не слушался правил. Вышло {sins}. И каждый раз потом кто-то говорил мне из-за двери спасибо. Вежливо так.\n\nДверь, имя, лицо. Я всё искал, что он у меня украл.\n\nА он ни разу ничего не взял сам.",
  },
  {
    id: "honest",
    day: 26,
    hand: "you",
    title: "Твой почерк • крыльцо",
    when: (m) => sins(m) === 0 && !m.pages.includes("owed"),
    text: "Ни разу не ошибся. Не открыл, не назвался, не посмотрел. Он ходил вокруг дома, пока трава не вытопталась.\n\nВчера сел на крыльцо, спиной к двери, и спросил, как там внутри. Тепло, говорю.\n\nОн долго молчал. Потом сказал: «Да. Я помню».",
  },
  {
    id: "fair",
    day: 28,
    hand: "keeper",
    title: "Тринадцатая стопка",
    text: "Под полом двенадцать стопок. В каждой те же правила и тот же первый лист: «Ты проснулся на траве». Почерк везде мой. Я такого не писал.\n\nСажусь за тринадцатую. Завтра я всё забуду, а ему пригодится.\n\nЖаль, он опять не узнает свой почерк.",
  },
];
export const pageFor = (id: string) => pages.find((x) => x.id === id);

// ─── What each day adds ───────────────────────────────────────────────────────────────────────────────────

// One line for a day. "quiet" is a day when the player expects something: he gets nothing at all, not even a debt.
// Other pages of the list above are found in the world between these, at most one a day.
export type Beat = { day: number; note: string } & ({ kind: "rule"; id: RuleId } | { kind: "page"; id: string } | { kind: "say"; text: string } | { kind: "quiet" });
export const beats: Beat[] = [
  { day: 1, kind: "page", id: "grass", note: "Лист в кармане в первую же минуту. Мод работает, и кто-то знает про дерево." },
  { day: 2, kind: "rule", id: "knock", note: "Первое правило. Стучать начнут завтра." },
  { day: 3, kind: "rule", id: "bed", note: "Первые странности. Правило раньше самой сцены." },
  { day: 4, kind: "rule", id: "ceiling", note: "Пора в шахту. Там же лежит лист Гриши про ботинки." },
  { day: 5, kind: "rule", id: "name", note: "С этого дня он задаёт вопросы, и первый — как тебя зовут." },
  { day: 6, kind: "rule", id: "beast", note: "Одна лишняя в стаде." },
  { day: 7, kind: "say", text: "Неделя. Я выучил, где ты спишь. Теперь выучи ты, где здесь прячутся.", note: "Открываются прятки." },
  { day: 8, kind: "rule", id: "back", note: "«Не оборачивайся» уже звучит в событиях." },
  { day: 9, kind: "quiet", note: "После первых пряток ждёшь продолжения. Его нет." },
  { day: 10, kind: "rule", id: "window", note: "Подражание: своя фигура в своём окне." },
  { day: 11, kind: "page", id: "hand", note: "Примета. Дальше начнутся чужие правила." },
  { day: 12, kind: "rule", id: "voice", note: "По вечерам зовут по имени." },
  { day: 13, kind: "rule", id: "guest", note: "Первая ложь. Она прямо спорит с первым правилом." },
  { day: 14, kind: "rule", id: "count", note: "Смотритель снова честен. Легко решить, что честны все." },
  { day: 15, kind: "rule", id: "child", note: "Середина. Маленький уже мог выходить к игроку, теперь понятно зачем." },
  { day: 16, kind: "page", id: "houses", note: "Копия дома: зачем её вообще придумали." },
  { day: 17, kind: "rule", id: "chest", note: "Последнее настоящее правило." },
  { day: 18, kind: "quiet", note: "Копия стоит. Он ждёт, зайдёшь ли." },
  { day: 19, kind: "rule", id: "still", note: "Манипуляция: ложь про потолок." },
  { day: 20, kind: "page", id: "lesson", note: "Его упражнение. «Показалось»." },
  { day: 21, kind: "rule", id: "truth", note: "Ложь про имя." },
  { day: 22, kind: "page", id: "tomorrow", note: "Замещение: страница твоей рукой о том, чего не было." },
  { day: 23, kind: "quiet", note: "Передышка перед открытием, что место одно." },
  { day: 24, kind: "rule", id: "face", note: "Ложь про лицо. В мире уже лежит лист «Место»." },
  { day: 25, kind: "say", text: "Тебя сегодня спрашивали. Я сказал, что ты дома.", note: "Он отвечает за тебя." },
  { day: 26, kind: "rule", id: "last", note: "Последняя ложь. Написана на ладони." },
  { day: 27, kind: "quiet", note: "Активная охота, и ни слова." },
  { day: 28, kind: "page", id: "fair", note: "Чей это почерк." },
  { day: 29, kind: "quiet", note: "Канун. Тишина громче всего." },
  { day: 30, kind: "say", text: "Тридцать. Кто-то из нас сегодня вспомнит, как стоял на траве.", note: "Развязка. Дальше — окно в полу копии." },
];
// Kept inside the diary: revive() does not drop fields it does not know, so an older version reads such a save too.
export type Told = Diary & { beat?: number; leaf?: number; called?: number; turn?: number };
export const beatOf = (day: number) => beats[Math.max(1, Math.min(30, day)) - 1];
// What is owed today. Debts of skipped days come first and in order: nobody meets a false rule before the page
// which tells how to recognise it.
export function due(m: Told, day: number): Beat | undefined {
  if (day <= 30 && beatOf(day).kind === "quiet") return;
  const late = nextRule(m, day);
  if (late && m.sins[late.id]) return beats.find((b) => b.kind === "rule" && b.id === late.id);
  return beats.find(
    (b) =>
      b.day <= day &&
      (b.kind === "rule" ? !m.rules.includes(b.id) : b.kind === "page" ? !m.pages.includes(b.id) : b.kind === "say" && b.day === day && (Number(m.beat) || 0) < day),
  );
}

// ─── Pages as things ──────────────────────────────────────────────────────────────────────────────────────

const daily = new Set(beats.flatMap((b) => (b.kind === "page" ? [b.id] : [])));
// The next page which may be found here and now. Nothing on quiet days, one a day at most.
export function nextPage(r: Run, c: Where): Page | undefined {
  const m = r.m as Told,
    day = dateOf(r);
  if (m.ending || (Number(m.leaf) || 0) >= day || (day <= 30 && beatOf(day).kind === "quiet")) return;
  return pages.find(
    (x) => !daily.has(x.id) && x.day <= day && !m.pages.includes(x.id) && (!x.when || x.when(m, r.k)) && (!x.place || x.place(c) || day > x.day + 6),
  );
}
const looks: Record<Hand, string> = {
  keeper: "Плотный лист, ровный почерк.",
  vera: "Лист из тетради. Пахнет укропом.",
  grisha: "Обрывок в каменной пыли. Карандаш.",
  him: "Без подписи. Бумага тёплая.",
  you: "Почерк твой. Ты этого не писал.",
};
const look = (x: Page) => x.look ?? looks[x.hand];
const label = "§r§e";
export const sheet = "echo:page";
// An item of our own only for the sake of the button "read" on a touch screen. The text is not in the item: it is read in a form and may mention the player.
export function pageItem(id: string) {
  const x = pageFor(id),
    s = new ItemStack(sheet, 1);
  if (!x) return s;
  s.nameTag = label + x.title;
  // The engine allows twenty lines of fifty characters. Checked in tests/engine/lore.js.
  s.setLore([...look(x).split(/(?<=\.) /).map((l) => "§r§7" + l), "§r§8Коснись экрана, чтобы прочесть."]);
  return s;
}
export function read(item: ItemStack | undefined): Page | undefined {
  if (item?.typeId !== sheet || !item.nameTag?.startsWith(label)) return;
  const title = item.nameTag.slice(label.length);
  return pages.find((x) => x.title === title);
}
// Title and body of a form. Words and habits of the player are put in at the moment of reading.
export function leaf(p: { name: string }, r: Run, id: string) {
  const x = pageFor(id);
  if (!x) return { title: "Пустой лист", body: "Здесь ничего нет. Кто-то стёр." };
  const m = r.m,
    k = r.k,
    n = sins(m),
    pet = k.pets[0];
  const s = x.text
    .replace("{sins}", n ? times(n) : "ни разу")
    .replace("{pet}", pet?.n || (pet?.t.includes("cat") ? "Кот" : "Пёс"));
  return {
    title: x.title,
    body: "§8" + look(x) + "§r\n\n" + fill({ m, k, name: p.name, today: today(), day: dateOf(r), time: 0, place: "" }, s),
  };
}
// Everything found so far, newest first.
export const found = (r: Run) => r.m.pages.map(pageFor).filter((x): x is Page => !!x).reverse();
// A page has got into the player's hands.
export function find(p: Player, r: Run, id: string) {
  const x = pageFor(id),
    m = r.m as Told;
  if (!x || m.pages.includes(id)) return false;
  m.pages.push(id);
  if (!daily.has(id)) m.leaf = dateOf(r);
  sting(p, m.soft, "page");
  hint(
    p,
    "§f" + x.title + "\n§7" + look(x) +
      (id === "grass" && m.turn ? " Сгиб на том же месте, что в прошлый раз." : "") +
      (m.pages.length < 3 ? "\n§8Возьми лист в руку и коснись экрана. Или открой дневник, «Страницы»." : ""),
  );
  save(p, r);
  return true;
}
// Into the pocket. If things in the world must not be touched, only the diary knows about the page.
export function slipIn(p: Player, r: Run, id: string) {
  if (r.m.pages.includes(id) || !pageFor(id)) return false;
  if (r.m.touch)
    try {
      const rest = p.getComponent("minecraft:inventory")?.container?.addItem(pageItem(id));
      if (rest) p.dimension.spawnItem(rest, p.location);
    } catch {}
  return find(p, r, id);
}
// On the floor behind the player: first the sound of paper, then he turns round. Counts only when picked up.
export function leave(p: Player, r: Run, id: string) {
  const d = p.getViewDirection(),
    a = p.location;
  for (let i = 0; i < 12; i++) {
    const v = spot(p.dimension, a, 2.5, 6);
    // Behind the back, not merely behind a wall: he has to find it.
    if (!v || (v.x - a.x) * d.x + (v.z - a.z) * d.z > 0 || !behindView(p, v)) continue;
    try {
      const e = p.dimension.spawnItem(pageItem(id), { x: v.x, y: v.y + 0.2, z: v.z });
      e.clearVelocity();
      sound(p, "page", v, 0.9, 1);
      return e;
    } catch {}
  }
}

// ─── The quiet clock of the story ─────────────────────────────────────────────────────────────────────────

type Pace = { from: number; last: number; call: number; lying?: { id: string; e: { isValid: boolean } } };
const paces = new WeakMap<Run, Pace>();
export const whereabouts = (p: Player, r: Run): Where => ({
  inHome: !!r.m.home && inside(r.m.home, p.location, 1),
  copy: !!r.m.copy && dist(r.m.copy.a, p.location) < 24,
  deep: p.location.y < 52,
  open: p.location.y >= 60 && !r.home,
  dark: dark(),
});
// Called once a second while nothing else happens to the player. Returns true if something was told.
export function tale(p: Player, r: Run): boolean {
  const m = r.m as Told,
    day = dateOf(r);
  let t = paces.get(r);
  if (!t) paces.set(r, (t = { from: r.now, last: -9999, call: 0 }));
  if (t.call && r.now - t.call > 200) {
    // Silence was the right answer. Somebody stands for a while and goes away.
    t.call = 0;
    if (r.k.asked === "call") {
      r.k.asked = "";
      sound(p, "step", p.location, 0.7, 0.5);
    }
  }
  if (m.ending || r.now - t.from < 150) return false;
  // Two minutes between two papers, otherwise a world which jumps over a week turns into a mail box.
  if (r.now - t.last >= 600) {
    const b = due(m, day);
    if (b) {
      t.last = r.now;
      if (b.kind === "rule") return teach(p, r, b.id);
      if (b.kind === "page") return slipIn(p, r, b.id);
      if (b.kind === "say") {
        m.beat = day;
        tell(p, b.text);
        save(p, r);
        return true;
      }
    }
  }
  if (day <= 30 && beatOf(day).kind === "quiet") return false;
  if (r.now - t.last < 150) return false;
  // In the evening he remembers what the player has done, but not on the same minute.
  if (dark() && r.k.grudges.length && rnd(90) === 0) {
    const s = remark(m, r.k);
    if (s) {
      t.last = r.now;
      tell(p, s);
      save(p, r);
      return true;
    }
  }
  // The voice from the rule "voice". Whoever writes anything in answer has answered, see reply() in dialogue.ts.
  if (m.rules.includes("voice") && (dark() || p.location.y < 52) && day - (Number(m.called) || 0) >= 3 && !r.k.asked && rnd(150) === 0) {
    m.called = day;
    t.call = t.last = r.now;
    r.k.asked = "call";
    // Where plain chat is available, the answer must be heard without a sign.
    r.privateUntil = Math.max(r.privateUntil, r.now + 200);
    sting(p, m.soft, "whisper");
    p.sendMessage("§8§o" + (m.nick || p.name) + pick(["?", "…", "."]));
    save(p, r);
    return true;
  }
  if (!m.touch || (t.lying && t.lying.e.isValid) || rnd(45)) return false;
  const x = nextPage(r, whereabouts(p, r)),
    e = x && leave(p, r, x.id);
  if (!x || !e) return false;
  t.lying = { id: x.id, e };
  return true;
}
