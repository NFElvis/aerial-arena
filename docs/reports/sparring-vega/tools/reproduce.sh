#!/bin/bash
# Re-run every table in README.md. Run from the repo root on the event's host.
# Needs an event created with Windows x64 Node 24 (tools/duet/setup.mjs ... --seats=2), because bench/bout
# load that event's sealed private/pilot-worker.cjs. Plain Node 24 on Linux can then run the games.
#   CUP=versions/duets/<event>   (default: versions/duets/sonnet-bench1)
# Everything runs under `nice -n 19`. JOBS controls parallel processes.
set -e
REPO=$(pwd); CUP=${CUP:-$REPO/versions/duets/sonnet-bench1}; JOBS=${JOBS:-6}
T=docs/reports/sparring-vega/tools
# 织女星源码不公开：VEGA_DIR 指向私有仓库 skyduel-engine 分支 sparring/vega 的 vega/pilots
P=${VEGA_DIR:?set VEGA_DIR=<skyduel-engine sparring/vega>/vega/pilots}; V=$P/../variants; OUT=${OUT:-.cache/sparring-vega}
mkdir -p $OUT; python3 $T/ablate.py $OUT/variants
bench(){ nice -n 19 node $T/bench.mjs "$REPO" "$CUP" "$1" "$2" "$3" "$4" > "$OUT/$5.json"; }
export -f bench; export REPO CUP T OUT P V
ACES="voyager gull wick post bell shear needle echo forge"
{
  # 1. generalization of v1 (gen1)
  for a in $ACES; do echo "$P/vega-v1.pilot.js $a 2 gen1 gen_$a"; done
  # 2. held-out v1 vs v2 (heldout-r2)
  for v in v1 v2; do for a in $ACES; do echo "$P/vega-$v.pilot.js $a 2 heldout-r2 heldout_${v}_$a"; done; done
  # 3. voyager constant ablation (abl1)
  for v in v0 p10s1 p10s2 p10s3 p25s1 p25s2 p25s3 round; do for o in shear wick echo bell $P/vega-v1.pilot.js; do echo "$OUT/variants/$v.pilot.js $o 1 abl1 abl_${v}_$(basename $o .pilot.js)"; done; done
  for g in env aim terrain maneuver steer predict; do for o in echo bell $P/vega-v1.pilot.js; do echo "$OUT/variants/g_$g.pilot.js $o 1 abl1 grp_${g}_$(basename $o .pilot.js)"; done; done
  # 4. hypotheses (heldout-r2)
  echo "$V/vega_noevade.pilot.js voyager 2 heldout-r2 H1_noevade_vs_voyager"
  echo "$P/vega-v2.pilot.js $T/variants/voyager_high.pilot.js 2 heldout-r2 H2_vega2_vs_voyagerHigh"
  echo "$P/vega-v1.pilot.js $T/variants/voyager_high.pilot.js 2 heldout-r2 H2_vega1_vs_voyagerHigh"
  for a in gull wick shear; do echo "$T/variants/voyager_high.pilot.js $a 2 heldout-r2 H2_high_vs_$a"; echo "examples/challengers/voyager.pilot.js $a 2 heldout-r2 H2_orig_vs_$a"; done
} | xargs -P$JOBS -L1 bash -c 'bench "$@"' _
echo "results in $OUT"
# Halftime pack (48 games, v1 vs 旅者, tapes included):
#   node $T/bout.mjs halftime $OUT/halftime $P/vega-v1.pilot.js
