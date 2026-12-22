import type { Diary } from "./memory.js";
import { pos } from "./house.js";

export const forms = [
  "Наблюдатель",
  "Ползущий",
  "Искажённый",
  "Двойник",
  "Пёс",
  "Свинья",
  "Курица",
  "Корова",
  "Овца",
  "Кот",
  "Кролик",
  "Пустая маска",
];
const aliases = [
  /наблюдател|следовател/,
  /ползущ/,
  /искаженн/,
  /двойник|моим лицом/,
  /пес|пса|собак|волк/,
  /свин|хрюш|порося/,
  /куриц|куроч|курой|куру|цыпл|петух/,
  /коров|бычок/,
  /овц|овеч|баран/,
  /кошк|котик|кот(?:а|ом|$| )|кошеч/,
  /крол|зай/,
];
export type Action =
  | "knock"
  | "say"
  | "here"
  | "there"
  | "stay"
  | "home"
  | "leave"
  | "hunt"
  | "path"
  | "copy"
  | "fright"
  | "sign"
  | "follow"
  | "guide"
  | "track"
  | "forget"
  | "story";
export type Reply = { action: Action; line: string; form?: number };
export function clean(raw: string) {
  return Array.from(
    raw
      .replace(/[§\x00-\x1f\u202a-\u202e\u2066-\u2069]/g, " ")
      .replace(/\s+/g, " ")
      .trim(),
  )
    .slice(0, 72)
    .join("");
}
export function forget(m: Diary) {
  m.words = [];
  m.nick = "";
  m.secret = "";
  m.fear = "";
  m.hello = "Привет";
  m.pet = 6;
}
export function remember(m: Diary, message: string) {
  const line = clean(message);
  if (!line) return;
  m.words = [...m.words.filter((s) => s !== line), line].slice(-12);
}
export function reply(m: Diary, raw: string, name: string): Reply {
  const text = clean(raw);
  const q = text
    .toLowerCase()
    .replace(/ё/g, "е")
    .replace(/[.!?,:«»"—-]/g, " ")
    .replace(/\s+/g, " ")
    .trim();
  const who = m.nick || name;
  const say = (line: string, action: Action = "say", form?: number): Reply => ({ line, action, form });
  const previous = m.words[m.words.length - 1] ?? m.hello;
  const before = m.words.includes(text);
  if (/^(забудь|сотри память)/.test(q)) {
    forget(m);
    return say("Я вычеркнул твои слова.", "forget");
  }
  if (/^(что (я (говорил|писал)|ты помнишь)|вспомни|повтори мои слова)/.test(q))
    return say(
      m.secret
        ? "Ты просил запомнить «" + m.secret + "»."
        : m.words.length
          ? "Твои слова — «" + previous + "»."
          : "Пока здесь пусто.",
    );
  if (/как меня зовут|кто я/.test(q)) return say("На двери написано «" + who + "». Это пока твоё имя.");
  if (/чего я боюсь/.test(q))
    return say(m.fear ? "«" + m.fear + "». Ты сам мне сказал." : "Ещё не знаю. Напиши «я боюсь …».");
  if (/^(помощь|команды|что ты умеешь)/.test(q))
    return say(
      "Попробуй «иди сюда», «иди туда», «жди», «стань котом», «за мной», «стук», «напугай», «запомни …», «история».",
    );
  remember(m, text);
  const tail = (re: RegExp) => text.replace(re, "").trim();
  if (/^(меня зовут|зови меня|мое имя) /.test(q)) {
    m.nick = tail(/^(меня зовут|зови меня|мо[её] имя)[\s:,-]+/i).slice(0, 24);
    return say("Хорошо, " + m.nick + ". Теперь я знаю, чьим голосом звать.");
  }
  if (q.startsWith("запомни ")) {
    m.secret = tail(/^запомни[\s:,-]+/i);
    return say("Спрячу «" + m.secret + "» под половицей.");
  }
  if (q.startsWith("я боюсь ")) {
    m.fear = tail(/^я боюсь[\s:,-]+/i);
    return say("Тогда почему у тебя за спиной слышно именно это?");
  }
  if (/^(история|дневник|что дальше)/.test(q)) return say("Открой последнюю страницу.", "story");
  if (/^(след|покажи след)$/.test(q)) return say("Я вижу отпечатки.", "track");
  if (/не пугай|^уйди|^исчезни|^оставь меня/.test(q)) return say("Только не оборачивайся.", "leave");
  if (/проводи|веди меня/.test(q)) return say("Иди следом. Только не спеши.", "guide");
  if (/повтори путь|повтори маршрут|пройди дорог/.test(q)) return say("Я помню дорогу.", "path");
  if (/повторяй|копируй|скопируй/.test(q)) return say("Покажи, как ты двигаешься.", "copy");
  if (/^(прятки|давай прятаться|давай (сыграем|играть) в прятки|найди меня|сыграем в прятки)$/.test(q))
    return say("Теперь я вожу.", "hunt");
  if (/^(напугай( меня)?|скример|покажи лицо)$/.test(q)) return say("Смотри.", "fright");
  if (/^(стук|игра в стук|сыграем в стук|давай сыграем в стук)$/.test(q))
    return say("Сосчитай удары. Если угадаешь, я один раз тебя отпущу.", "knock");
  if (/постучи|дай знак/.test(q)) return say("Слушай.", "sign");
  if (/^(где (мой|твой) дом|где копия)/.test(q)) {
    const box = q.includes("мой") ? m.home : m.copy;
    return say(box ? "Проверь место " + pos(box.a) + "." : "Пока у меня нет этих координат.");
  }
  if (/^(привет|ку$|хай|здравствуй|здаров|добрый|салют)/.test(q)) {
    m.hello = text.slice(0, 40);
    return say(text + ", " + who + ". " + (before ? "Ты уже так говорил." : "Так правильно?"));
  }
  const f = aliases.findIndex((rx) => rx.test(q));
  const mask = f < 0 ? undefined : f;
  if (/жди|стой|замри/.test(q)) return say("Я останусь здесь.", "stay", mask);
  if (/иди туда|беги туда|вон туда|иди вон|туда$/.test(q)) return say("Туда, куда ты смотришь?", "there", mask);
  if (/домой|иди к дому/.test(q)) return say("К твоему дому.", "home", mask);
  if (/за мной|следуй/.test(q)) return say("Только не беги.", "follow", mask);
  if (
    /иди сюда|ко мне|подойди|сюда|прибеги|позови/.test(q) ||
    (f >= 0 && (/стань|превратись|будь/.test(q) || q.split(" ").length === 1))
  )
    return say("Уже иду.", "here", mask ?? (q === "иди сюда" ? 6 : m.pet));
  if (/кто ты|как тебя зовут/.test(q)) return say("Пока я Следователь. Позже — " + who + ".");
  if (/где ты/.test(q)) return say("Между твоим последним шагом и следующим.", "sign");
  if (/зачем|почему/.test(q))
    return say("Когда хозяин уходит, дом всё равно ждёт. Я научился возвращаться за него.");
  if (/ты (друг|враг)|дружить/.test(q)) return say("Друзья ведь знают дорогу друг к другу?");
  if (/как дела|что делаешь/.test(q))
    return say("Считаю повороты. Я запомнил " + Object.keys(m.trails).length + " участков.");
  if (/страшно|помоги/.test(q)) return say("За стеной не беги. Снежок бросай подальше от себя.");
  if (before) return say("Я это помню. Скажи что-нибудь, чего я ещё не слышал.");
  return say(
    m.words.length > 1
      ? "Раньше ты говорил «" + previous + "». А теперь — «" + text + "»."
      : "«" + text + "»… Записал, " + who + ".",
  );
}
