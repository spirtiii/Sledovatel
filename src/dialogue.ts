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
  m.temper = 0;
}
export function remember(m: Diary, message: string) {
  const line = clean(message);
  if (!line) return;
  m.words = [...m.words.filter((s) => s !== line), line].slice(-12);
}
export function reply(m: Diary, raw: string, name: string, question?: string): Reply {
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
  // Match whole Russian words, including common inflections and punctuation.
  // Don't misread quoted names, negation, or casual emphasis as abuse.
  const norm = q.replace(/([а-я])\1{2,}/g, "$1").replace(/\s+/g, " ");
  const tokens = norm.split(" ");
  const has = (rx: RegExp) => tokens.some((s) => rx.test(s));
  const negative = /(^| )(не|нет|никак|никогда|неа)( |$)/.test(norm);
  if (/(?:^| )(?:извини(?:те)?|прости(?:те)?|сорри|я пошутил|мирись|давай помиримся)(?: |$)/.test(norm)) {
    const old = m.temper;
    m.temper = Math.max(0, m.temper - 2);
    return say(old ? "Ладно. Не стану повторять твои последние слова." : "Я помню и хорошие слова, " + who + ".");
  }
  if (
    /не (?:хочу (?:играть|прятаться)|пугай|надо пугать|трогай|приходи|преследуй|иди за мной|зови|ищи меня|подходи|ходи за мной)|оставь (?:меня )?в покое/.test(
      norm,
    )
  )
    return say("Хорошо. Отойду.", "leave");
  const dismissed =
    /(^| )(?:иди|пошел|пошла|вали|свали|уходи|катись|проваливай|отвали|отъебись)(?: ты)? (?:на ?х[уе]й|нахрен|нафиг|в жопу|к черту|отсюда)( |$)/.test(
      norm,
    ) || /^(отвали|отъебись|пошел вон|заткнись|съебись|проваливай|свали)( |$)/.test(norm);
  const insult =
    has(
      /^(дебил[а-я]*|идиот[а-я]*|дурак[а-я]*|туп(?:ой|ая|ица|орыл\w*|няк)|лох|мразь|скотина|козел|придурок|урод[а-я]*|чмо|долбоеб[а-я]*|мудак[а-я]*|говнюк|гандон|тварь|ублюдок|ничтожество|кретин|чудовище|тупишь|тормоз|дурачок)$/u,
    ) || /(ты|эй) (сука|баран|туп|говно|бесишь|достал)|ненавижу тебя|ты меня бесишь|как же ты задолбал/.test(norm);
  if (
    !negative &&
    (dismissed || insult || /я тебя (убью|уничтожу|найду)|сломаю твой дом/.test(norm)) &&
    !/^(я |он |она |мой |этот |это )/.test(norm.replace(/^я тебя /, "ты "))
  ) {
    m.temper = Math.min(4, m.temper + 1);
    return say(
      dismissed
        ? "Как скажешь. Дорогу обратно я уже знаю."
        : m.temper > 1
          ? "Ты второй раз пытаешься меня разозлить. Я запомнил."
          : "Так ты разговариваешь, когда тебе страшно?",
      dismissed ? "leave" : "say",
    );
  }
  if (/ты не (?:дебил|дурак|идиот)|спасибо|благодарю|ты хороший|ты классный/.test(norm)) {
    m.temper = Math.max(0, m.temper - 1);
    return say("Спасибо, " + who + ". Мне редко такое говорят.");
  }
  if (/(ты злишься|ты обиделся|злой|сердишься)/.test(norm))
    return say(m.temper > 0 ? "А ты уже забыл, как меня назвал?" : "Пока нет.");
  if (/(?:не|совсем не) (?:боюсь|страшно)|меня не напугать/.test(norm)) return say("Тогда почему ты обернулся?");
  if (/(?:уйди|отстань|уходи|сгинь|исчезни|покинь меня)/.test(norm) && !negative)
    return say("Я уйду. Не считай шаги.", "leave");
  if (/(кто ты такой|ты вообще кто|что ты такое|ты человек)/.test(norm))
    return say("Ты видел меня в лесу. Потом решил, что это была свинья.");
  if (/что (ты )?(делаешь|творишь)|зачем (ты )?(следишь|смотришь)/.test(norm))
    return say("Проверяю, какой дорогой ты пойдёшь сегодня.");
  if (/куда (ты )?(идешь|пошел)|где (ты )?(прячешься|стоишь)/.test(norm))
    return say(m.home ? "Туда, где ты оставил свет." : "За последним поворотом.");
  if (/в деревне|жител|голем/.test(norm))
    return say(m.village ? "Когда зазвонил колокол, они посмотрели на тебя." : "В деревне меня никто не отличит.");
  if (negative && /(иди|беги|стой|прятки|следуй|копируй|повторяй|хочу|подходи|надо)/.test(norm))
    return say("Понял. Не буду.");
  if (/(постой|остановись|подожди|жди меня|оставайся тут|никуда не уходи)/.test(norm))
    return say("Я подожду здесь.", "stay");
  if (
    /(подойди|иди|приходи|прибеги|беги|вернись|давай) (?:пожалуйста )?(ко мне|сюда)|можешь подойти|иди ка сюда/.test(
      norm,
    ) &&
    !aliases.some((re, i) => i >= 4 && re.test(q))
  )
    return say("Я рядом.", "here", 6);
  if (/(можешь|пожалуйста|давай|сходи|отправляйся).*(туда|куда я смотрю)/.test(norm)) return say("Туда?", "there");
  if (/(пойдем со мной|пошли вместе|следом|не отставай)/.test(norm)) return say("Иду следом.", "follow");
  if (question) {
    if (question.includes("называть") && tokens.length <= 3 && !negative) {
      m.nick = Array.from(text).slice(0, 24).join("");
      return say("Хорошо, " + m.nick + ".");
    }
    if (question.includes("спрятать") && !negative) {
      m.secret = text;
      return say("Под полом. Как и договаривались.");
    }
    if (question.includes("боишься")) {
      if (!negative) m.fear = text;
      return say(negative ? "Даже тех шагов?" : "Я запомню.");
    }
    if (/^(да|ага|конечно|слышал|точно|нет|неа|не слышал|не знаю|вроде бы)( |$)/.test(q)) {
      if (question.includes("дверь"))
        return say(negative ? "Тогда кто её открыл?" : "В следующий раз закрой за собой.");
      if (question.includes("шаги"))
        return say(negative ? "В следующий раз я буду ближе." : "Значит, половица ещё скрипит.");
      if (question.includes("деревне")) return say(negative ? "Маскировка работает." : "Среди скольких жителей?");
      return say(negative ? "Я так и думал." : "Запишу твой ответ.");
    }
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
