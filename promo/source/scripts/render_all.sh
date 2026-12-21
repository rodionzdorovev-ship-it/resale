#!/bin/bash
cd /tmp/claude-0/s/256556885447/scratchpad
for w in 0 1 2 3; do
  node scripts/rframes.js full frames $w 4 > render_w$w.log 2>&1 &
done
wait
echo ALLDONE
