set -eu
node_modules/.bin/tsc
cd engine
sed -i 's/^enable-lan-visibility=true/enable-lan-visibility=false/;s/^allow-cheats=false/allow-cheats=true/;s/^content-log-console-output-enabled=false/content-log-console-output-enabled=true/;s/^server-port=.*/server-port=48203/;s/^server-portv6=.*/server-portv6=48204/;s/^view-distance=.*/view-distance=6/;s/^max-threads=.*/max-threads=2/' server.properties
qa="echoqa3-$$"
sed -i "s/^level-name=.*/level-name=$qa/" server.properties
mkdir -p "worlds/$qa"
cp -r ../BP behavior_packs/
cp -r ../RP resource_packs/
echo '[{"pack_id":"fcae049d-bd29-4cb7-b7cb-a665d93f1219","version":[0,3,0]}]' > "worlds/$qa"/world_behavior_packs.json
echo '[{"pack_id":"5d2f6ce4-19bc-4670-90cb-1126f717b35b","version":[0,3,0]}]' > "worlds/$qa"/world_resource_packs.json
cat ../check.js >> behavior_packs/BP/scripts/main.js
{ sleep 4; echo 'tickingarea add circle 0 180 0 3 test'; sleep 11; echo stop; } | LD_LIBRARY_PATH=. timeout 25 ./bedrock_server > ../log 2>&1 || true
cd ..
tail -30 log
grep -q 'TEST: supports and both sign sides passed' log
grep -q 'TEST: knock challenge passed' log
grep -q 'TEST: replay, trap' log
grep -q 'TEST: dialogue and story passed' log
grep -q 'TEST: all 100 scenes passed' log
if grep -E 'TEST: FAILED|ERROR.*Scripting' log; then exit 1; fi
