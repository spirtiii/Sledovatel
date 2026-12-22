import type { Diary } from "./memory.js";
// Each entry is a timed encounter. Position is relative to the player's view at the start.
export type Place = "any" | "night" | "home" | "mine" | "wake" | "road" | "build" | "run" | "copy" | "talk";
type Trick =
  | "freeze"
  | "blink"
  | "orbit"
  | "echo"
  | "approach"
  | "vanish"
  | "rush"
  | "stare"
  | "swap"
  | "flee"
  | "behind"
  | "drift"
  | "still"
  | "sound";
type Side = "front" | "back" | "left" | "right" | "path" | "door" | "below" | "above";
type Cue =
  | "step"
  | "tap"
  | "knock"
  | "count"
  | "breath"
  | "hinge"
  | "glass"
  | "wings"
  | "chime"
  | "scrape"
  | "pulse"
  | "rattle";
export type Scene = {
  title: string;
  place: Place;
  side: Side;
  trick: Trick;
  mask: number;
  next: number;
  cue: Cue;
  line: string;
};
const cards: Scene[] = [];
function group(place: Place, rows: [string, Side, Trick, number, number, Cue, string][]) {
  for (const [title, side, trick, mask, next, cue, line] of rows)
    cards.push({ title, place, side, trick, mask, next, cue, line });
}
group("any", [
  ["Забытый шаг", "back", "sound", 0, 0, "step", "Я остановился чуть позже."],
  ["Берёза", "front", "freeze", 0, 1, "scrape", "Если моргнёшь, я успею."],
  ["Перо", "right", "approach", 6, 2, "wings", "Я нашёл твой голос в траве."],
  ["Не та тень", "left", "echo", 2, 3, "tap", "{name}, а какая у тебя ведущая рука?"],
  ["Счёт до трёх", "back", "behind", 1, 11, "count", "Три."],
  ["Башмак", "left", "drift", 0, 5, "step", "Ты слышал, куда я пошёл?"],
  ["За спиной", "back", "blink", 3, 6, "rattle", "Ты обернулся слишком рано."],
  ["Красная нитка", "front", "stare", 4, 0, "breath", "Он отзывается на твой голос. Я тоже."],
  ["Дикий звон", "left", "orbit", 7, 1, "chime", "Ты всё время в центре."],
  ["Щель", "right", "vanish", 11, 2, "glass", "Теперь ты видел, что внутри."],
]);
group("night", [
  ["Слепое пятно", "front", "freeze", 1, 11, "breath", "Не своди с меня глаз."],
  ["Белый комок", "right", "swap", 8, 0, "hinge", "Это шерсть или кора?"],
  ["Лунный заяц", "front", "flee", 10, 2, "tap", "Догони, если узнаешь."],
  ["Обход", "left", "orbit", 9, 4, "rattle", "У кошки девять жизней. Нам хватит двух."],
  ["Звёзды внизу", "below", "sound", 3, 3, "chime", "Я вижу ночь сквозь пол."],
  ["Пустая маска", "front", "rush", 0, 11, "glass", "Ночь короткая. Ближе."],
  ["Ночная смена", "path", "echo", 3, 2, "step", "Ложись. Я закончу за тебя."],
  ["Над макушкой", "above", "sound", 6, 0, "wings", "У тебя над головой кто-то дышит."],
  ["Бессонница", "back", "still", 2, 11, "pulse", "Стой спокойно. Я послушаю."],
  ["Длинная шея", "left", "behind", 6, 0, "scrape", "Скажи, что это была птица."],
]);
group("home", [
  ["Ключ", "door", "swap", 3, 0, "hinge", "Мой ключ тоже подходит."],
  ["Крыша", "above", "sound", 0, 0, "step", "Я считаю доски у тебя над головой."],
  ["Подвал", "below", "sound", 0, 0, "knock", "А ты точно строил подвал?"],
  ["Пустой ошейник", "door", "approach", 4, 9, "rattle", "Открой мне. Я замёрз."],
  ["Второе окно", "front", "stare", 0, 3, "glass", "Как тебе вид изнутри?"],
  ["Четыре стены", "back", "orbit", 1, 2, "scrape", "У тебя четыре стены. Откуда пятый угол?"],
  ["Вместо хозяина", "door", "echo", 3, 11, "tap", "{hello} Я уже дома."],
  ["Гость", "right", "freeze", 11, 8, "breath", "Я подожду, пока ты отвернёшься."],
  ["Вход с улицы", "door", "flee", 5, 0, "hinge", "Пойдём. Покажу запасной вход."],
  ["Чей свет", "left", "blink", 8, 3, "chime", "Я не гасил свет. А ты?"],
]);
group("mine", [
  ["Соседний штрек", "left", "sound", 0, 0, "tap", "Между нами осталось два блока."],
  ["Порода", "below", "sound", 0, 0, "scrape", "Я слышу кирку снизу."],
  ["Чёрная жила", "front", "freeze", 1, 2, "pulse", "Не копай в мою сторону."],
  ["Забой", "back", "rush", 2, 11, "knock", "Осторожно. Сзади обвал."],
  ["Вторая смена", "front", "echo", 3, 0, "tap", "Сколько ты уже добыл?"],
  ["Канарейка", "right", "vanish", 6, 1, "wings", "Если птица замолчала, беги."],
  ["Дыра в потолке", "above", "sound", 1, 0, "rattle", "Я нашёл лестницу вниз."],
  ["Заблудился", "path", "approach", 4, 2, "step", "Можешь вывести меня?"],
  ["Угольные глаза", "front", "stare", 9, 11, "breath", "Сколько глаз ты видишь?"],
  ["Чужая вагонетка", "back", "drift", 5, 3, "hinge", "Здесь когда-то были рельсы."],
]);
group("wake", [
  ["Раньше солнца", "front", "vanish", 3, 2, "hinge", "Я встал первым."],
  ["Тёплое место", "back", "sound", 2, 3, "breath", "Ты во сне сказал «{word}»."],
  ["Будильник", "left", "approach", 6, 11, "wings", "Тебе пора вставать."],
  ["Сон наяву", "right", "blink", 2, 3, "chime", "Кажется, один из нас ещё спит."],
  ["Вторая подушка", "back", "behind", 8, 0, "step", "Я всю ночь лежал тихо."],
  ["Лапы на одеяле", "front", "swap", 9, 4, "rattle", "Кого ты оставил у кровати?"],
  ["Тихий час", "above", "sound", 0, 0, "knock", "Можно я ещё немного здесь побуду?"],
  ["Уже утро", "left", "drift", 0, 7, "pulse", "Если спросят, я ушёл до рассвета."],
  ["Не просыпайся", "front", "still", 1, 11, "scrape", "Ещё пять секунд. Не двигайся."],
  ["Первое слово", "door", "echo", 3, 2, "glass", "{hello} Скажи ещё раз, как вчера."],
]);
group("road", [
  ["Яма", "path", "drift", 3, 5, "step", "Мы всё ещё обходим это место."],
  ["Срезал путь", "path", "blink", 0, 3, "knock", "Ты опоздал, {name}."],
  ["Попутчик", "path", "approach", 7, 3, "chime", "Я доведу тебя до поворота."],
  ["Пропавший след", "path", "vanish", 4, 0, "rattle", "Пойдёшь за мной или обратно?"],
  ["Встречное движение", "front", "rush", 3, 1, "step", "Уступи дорогу."],
  ["Обочина", "left", "freeze", 10, 0, "tap", "Каждый раз ты проходишь мимо."],
  ["Знак", "path", "stare", 6, 11, "wings", "Запомни этот перекрёсток."],
  ["Круг", "right", "orbit", 5, 2, "pulse", "Мы уже были здесь."],
  ["Чужой походкой", "back", "echo", 2, 3, "scrape", "На этом участке ты всегда ускоряешься."],
  ["Проводник", "path", "flee", 9, 4, "hinge", "Есть и другая дорога."],
]);
group("build", [
  ["Лишний гвоздь", "right", "sound", 0, 0, "tap", "На один больше."],
  ["Замерщик", "front", "stare", 0, 2, "knock", "Мне нужны точные размеры."],
  ["Строитель", "left", "echo", 3, 0, "hinge", "Покажи ещё раз, как ставить этот блок."],
  ["Новая комната", "below", "sound", 0, 0, "hinge", "Я уже сделал дверь внизу."],
  ["Чертёж", "back", "blink", 2, 8, "glass", "Тут у меня будет окно."],
  ["Фундамент", "front", "still", 1, 11, "pulse", "Не шевелись. Проверяю, ровно ли."],
  ["Жилец", "right", "approach", 9, 3, "rattle", "Оставишь мне угол?"],
  ["Леса", "above", "sound", 0, 0, "scrape", "Сверху ты кажешься маленьким."],
  ["Проверка стен", "left", "orbit", 0, 6, "knock", "Где у тебя самое слабое место?"],
  ["Снос", "front", "rush", 1, 11, "tap", "Не трогай эту стену!"],
]);
group("run", [
  ["Одышка", "back", "sound", 0, 0, "breath", "Один из нас не устал."],
  ["Наперегонки", "right", "flee", 10, 3, "step", "До первого дерева!"],
  ["След в след", "back", "echo", 2, 4, "pulse", "Попаду в каждый твой след."],
  ["Не споткнись", "front", "blink", 1, 6, "wings", "Смотри под ноги."],
  ["Пастух", "left", "orbit", 8, 4, "chime", "Никуда не сворачивай."],
  ["Погоня понарошку", "back", "rush", 4, 11, "rattle", "А если я быстрее?"],
  ["Замри", "front", "still", 3, 11, "count", "Если остановишься, я тоже."],
  ["Третий бегун", "right", "sound", 1, 2, "step", "Нас уже трое."],
  ["Перехват", "front", "approach", 7, 0, "hinge", "Проезд закрыт."],
  ["Длинный прыжок", "left", "behind", 10, 1, "scrape", "Я перепрыгнул через тебя."],
]);
group("copy", [
  ["Стекло в полу", "below", "sound", 0, 0, "glass", "Они стучат изнутри."],
  ["Другая дверь", "door", "stare", 3, 11, "hinge", "Тебе сюда больше нельзя."],
  ["Переселение", "front", "echo", 2, 3, "chime", "Возьми моё имя. Я заберу твоё."],
  ["Чужой пёс", "door", "swap", 4, 3, "rattle", "Здесь хозяин я."],
  ["Под порогом", "back", "freeze", 1, 0, "knock", "Ты принёс землю из первого дома."],
  ["Верхний этаж", "above", "sound", 3, 0, "pulse", "Сверху у нас ещё одна улица."],
  ["Живая мебель", "left", "still", 8, 11, "scrape", "Эта комната двигалась, пока ты спал."],
  ["Вторая тень", "right", "vanish", 0, 2, "step", "Угадай, кто из нас дома."],
  ["Перепутанные окна", "front", "behind", 11, 2, "glass", "Теперь ты по мою сторону."],
  ["Выход", "door", "flee", 6, 9, "wings", "Сюда. Он не увидит."],
]);
group("talk", [
  ["Забытое имя", "back", "sound", 3, 0, "breath", "{name}… Так звали предыдущего."],
  ["Диктовка", "front", "echo", 3, 2, "tap", "Я записал «{word}». Исправить?"],
  ["Пароль", "left", "swap", 6, 3, "wings", "{secret} — правильно?"],
  ["Страх", "back", "behind", 1, 11, "pulse", "Ты говорил «{fear}»."],
  ["Письмо", "path", "drift", 2, 0, "step", "Я оставил «{word}» на дороге."],
  ["Неверный голос", "right", "stare", 7, 3, "chime", "{hello} Так звучит твой голос снаружи."],
  ["Не отвечай", "front", "still", 11, 1, "count", "{name}, я знаю, когда ты замолкаешь."],
  ["Шёпот в щели", "below", "sound", 0, 0, "knock", "Я научил доски говорить «{word}»."],
  ["Зов", "front", "approach", 10, 0, "rattle", "Ты звал меня, {name}?"],
  ["Последняя строчка", "left", "blink", 9, 2, "glass", "Подпись есть. Теперь мне нужен твой почерк."],
]);
export const scenes: readonly Scene[] = cards;
export function choose(m: Diary, places: Place[], random = Math.random) {
  const available = cards.map((_, i) => i).filter((i) => places.includes(cards[i].place) && !m.recent.includes(i));
  const unseen = available.filter((i) => !m.discovered.includes(i));
  const pool = unseen.length
    ? unseen
    : available.length
      ? available
      : cards.map((_, i) => i).filter((i) => places.includes(cards[i].place));
  return pool[Math.floor(random() * pool.length)];
}
export function line(s: Scene, m: Diary, name: string) {
  const vars: Record<string, string> = {
    name: m.nick || name,
    word: m.words[Math.floor(Math.random() * m.words.length)] || m.hello,
    hello: m.hello,
    secret: m.secret || m.hello,
    fear: m.fear || "мне страшно",
  };
  return s.line.replace(/\{(\w+)\}/g, (_, k) => vars[k] || "…");
}
