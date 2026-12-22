set -eu
node_modules/.bin/tsc
cd engine
sed -i 's/^enable-lan-visibility=true/enable-lan-visibility=false/;s/^allow-cheats=false/allow-cheats=true/;s/^content-log-console-output-enabled=false/content-log-console-output-enabled=true/;s/^server-port=.*/server-port=48203/;s/^server-portv6=.*/server-portv6=48204/;s/^view-distance=.*/view-distance=6/;s/^max-threads=.*/max-threads=2/' server.properties
qa="echoqa4-$$"
sed -i "s/^level-name=.*/level-name=$qa/" server.properties
mkdir -p "worlds/$qa"
if [ "${CHAT_BETA:-0}" = "1" ]; then
  cp "${BETA_LEVEL:?Use a disposable Bedrock level.dat with Beta APIs enabled}" "worlds/$qa/level.dat"
fi
python3 - "$qa" <<'PY'
import os, json, sys, pathlib
sys.path.insert(0,os.path.abspath(".."))
os.chdir("..")
from package import files_for
for group,root in [("BP","behavior_packs"),("RP","resource_packs")]:
    files=files_for(group,os.getenv("CHAT_BETA")=="1")
    target=pathlib.Path("engine",root,group)
    for path,b in files.items():
        dest=target/path
        dest.parent.mkdir(parents=True,exist_ok=True)
        dest.write_bytes(b)
    header=json.loads(files["manifest.json"])["header"]
    world=pathlib.Path("engine","worlds",sys.argv[1])
    (world/("world_"+root+".json")).write_text(json.dumps([{"pack_id":header["uuid"],"version":header["version"]}]))
PY
cat ../check.js >> behavior_packs/BP/scripts/main.js
{ sleep 4; echo 'tickingarea add circle 0 180 0 3 test'; sleep 11; echo stop; } | LD_LIBRARY_PATH=. timeout 25 ./bedrock_server > ../log 2>&1 || true
cd ..
tail -30 log
grep -q 'TEST: supports and both sign sides passed' log
grep -q 'TEST: knock challenge passed' log
grep -q 'TEST: replay, trap' log
grep -q 'TEST: dialogue and story passed' log
grep -q 'TEST: all 100 scenes passed' log
grep -q 'TEST: days 1-6 and crosshair passed' log
grep -q 'TEST: language and 40s chat passed' log
if [ "${CHAT_BETA:-0}" = "1" ]; then
  grep -q 'TEST: chat subscription true' log
else
  grep -q 'TEST: chat subscription false' log
fi
grep -q 'TEST: villagers, golem and herd passed' log
grep -q 'TEST: roof descent, hunting ground and detour passed' log
if grep -E 'TEST: FAILED|ERROR.*Scripting' log; then exit 1; fi
