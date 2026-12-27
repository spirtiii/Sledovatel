#!/bin/bash
# Everything that can be checked without a phone.
#   bash check.sh            types, logic, the main suites on the server
#   bash check.sh full       plus every event twice and all thirty days
# The server is a clean Linux Bedrock Dedicated Server in engine/ (or SERVER=path). It is not changed: tests use copies.
set -u
cd "$(dirname "$0")"
server=${SERVER:-engine}
failed=0
run() { echo "── $*"; "$@" || failed=1; }
run node_modules/.bin/tsc
run node tests/logic.mjs
run node tests/sound.mjs
run node tests/lore.mjs
run python3 tests/resources.py
run python3 tests/anim.py
if [ ! -x "$server/bedrock_server" ]; then
  echo "Нет сервера в $server, проверки в игре пропущены."
  exit $failed
fi
game() { run python3 tests/engine.py --server "$server" "$@"; }
game --seconds 90 motion replica dialog restart
game --seconds 200 climb:ladder+vine climb:wall+hole climb:swim+lava+tough feast:pig+own feast:rip+behead
game --seconds 300 pursuit:run+stand+hit pursuit:door pursuit:hide pursuit:cow pursuit:herd pursuit:after pursuit:night1
game --seconds 250 life:roads life:mild life:waylay life:day life:door life:place life:house
game --seconds 180 hunt:open hunt:cupboard hunt:lure hunt:home
game --seconds 90 chat ending sound start lore
game --seconds 330 nights:grips $(for i in $(seq 0 13); do echo "nights:$i/14"; done)
game --seconds 330 nights:siege.close nights:siege.dark nights:siege.open nights:siege.out+flee
game --seconds 330 $(for i in $(seq 0 6); do echo "party:$i/7"; done)
game --seconds 90 acrobat acrobat:follow acrobat:look acrobat:early
game --seconds 170 acrobat:cave acrobat:pillar scares:0/8 scares:1/8
if [ "${CHAT_BETA:-1}" = "1" ]; then game --seconds 60 --beta chat:beta; fi
if [ -f download/Echo-Map.mcworld ]; then game --seconds 170 --beta --world download/Echo-Map.mcworld $(for i in 0 1 2 3 4 5 6 7; do echo "tour:$i/8"; done) tour:company; fi
if [ "${1:-}" = "full" ]; then
  parts() { for i in 0 1 2 3 4 5; do echo "events:$i/6:$1"; done; }
  game --seconds 240 $(parts night:react)
  game --seconds 240 $(parts night:approach)
  game --seconds 240 $(parts day:react:clean)
  game --seconds 60 events:join:night:react
  game --seconds 110 days:1-6 days:7-12 days:13-19 days:20-26 days:26-32
  game --seconds 100 scenes:0/2 scenes:1/2
  game --seconds 330 $(for i in $(seq 0 6); do echo "party:$i/7:abort party:$i/7:soft"; done) party:grip.save+grip.none+game.all:hard
  game --seconds 170 hunt:wall hunt:bush
  game --seconds 330 $(for i in $(seq 0 13); do echo "nights:$i/14:soft nights:$i/14:hard nights:$i/14:abort nights:$i/14:clean"; done)
  game --seconds 330 nights:siege.open:hard nights:siege.close:soft
  game --seconds 170 $(for i in 2 3 4 5 6 7; do echo "scares:$i/8"; done)
fi
[ $failed = 0 ] && echo "Всё прошло." || echo "Есть ошибки, журналы в testlog/."
exit $failed
