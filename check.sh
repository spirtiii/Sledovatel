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
if [ ! -x "$server/bedrock_server" ]; then
  echo "Нет сервера в $server, проверки в игре пропущены."
  exit $failed
fi
game() { run python3 tests/engine.py --server "$server" "$@"; }
game --seconds 90 motion replica dialog restart
game --seconds 130 hunt:open hunt:cupboard hunt:lure hunt:home
game --seconds 90 chat ending sound start lore
if [ "${CHAT_BETA:-1}" = "1" ]; then game --seconds 60 --beta chat:beta; fi
if [ "${1:-}" = "full" ]; then
  parts() { for i in 0 1 2 3 4 5; do echo "events:$i/6:$1"; done; }
  game --seconds 220 $(parts night:react)
  game --seconds 220 $(parts night:approach)
  game --seconds 220 $(parts day:react:clean)
  game --seconds 60 events:join:night:react
  game --seconds 110 days:1-6 days:7-12 days:13-19 days:20-26 days:26-32
  game --seconds 100 scenes:0/2 scenes:1/2 hunt:wall hunt:bush
fi
[ $failed = 0 ] && echo "Всё прошло." || echo "Есть ошибки, журналы в testlog/."
exit $failed
