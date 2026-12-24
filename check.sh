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
if [ ! -x "$server/bedrock_server" ]; then
  echo "Нет сервера в $server, проверки в игре пропущены."
  exit $failed
fi
game() { run python3 tests/engine.py --server "$server" "$@"; }
game --seconds 90 motion replica dialog restart
game --seconds 110 hunt:open hunt:cupboard hunt:lure hunt:home
game --seconds 60 chat ending
if [ "${CHAT_BETA:-1}" = "1" ]; then game --seconds 60 --beta chat:beta; fi
if [ "${1:-}" = "full" ]; then
  game --seconds 220 events:0/4:night:react events:1/4:night:react events:2/4:night:react events:3/4:night:react
  game --seconds 220 events:0/4:day:approach:clean events:1/4:day:approach:clean events:2/4:day:approach:clean events:3/4:day:approach:clean
  game --seconds 100 days:1-6 days:7-13 days:14-20
  game --seconds 100 days:21-26 days:27-32 scenes:0/2 scenes:1/2
fi
[ $failed = 0 ] && echo "Всё прошло." || echo "Есть ошибки, журналы в testlog/."
exit $failed
