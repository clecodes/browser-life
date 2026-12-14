# The round 5 panel, from the clean checkout of the frozen commit. Restartable: run it again and only what is missing runs.
cd /Users/nicholas/develop/browser-life-emergent-panel
export PATH=/Users/nicholas/.nvm/versions/node/v24.2.0/bin:$PATH
git status --short | grep -q . && { echo "checkout not clean" >> /Users/nicholas/develop/browser-life-emergent/docs/emergence/rounds/05/panel.log; exit 1; }
git rev-parse HEAD >> /Users/nicholas/develop/browser-life-emergent/docs/emergence/rounds/05/panel.log
node docs/emergence/tools/panel.mjs docs/emergence/rounds/05/run.ts /Users/nicholas/develop/browser-life-emergent/docs/emergence/rounds/05/panel.jsonl >> /Users/nicholas/develop/browser-life-emergent/docs/emergence/rounds/05/panel.log 2>&1
echo "panel exit $? at $(date)" >> /Users/nicholas/develop/browser-life-emergent/docs/emergence/rounds/05/panel.log
touch /Users/nicholas/develop/browser-life-emergent/docs/emergence/rounds/05/panel.done
