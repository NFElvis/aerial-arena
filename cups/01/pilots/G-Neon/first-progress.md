# G · Neon · 上半场开发进度

[阶段总结](first.md) · [正式源码](G-first.pilot.js)

以下为选手在首轮末段报告的技术进度，保留英文原文。数字为练习结果。

1. Running the 48-game full sparring benchmark for v9 (`try.pilot.js`); waiting for completion.

2. v10 (`try.pilot.js`) passed `check` with 0 field warnings; waiting for the 48-game full sparring benchmark to finish.

3. v11 (`try.pilot.js`) passed `check` with 0 field warnings; waiting for the 48-game full sparring benchmark to finish.

4. v11 (`f06a53dc`, **119/144, 0 crashes, 36/36 rookie, 36/36 pressure, 33/36 intercept, 14/36 circle**) has been promoted to `entrant.pilot.js` and banked as version #6. Running the 60-game stress test against `dodge`, three custom counter-bots, and v8 head-to-head.

5. Running the 48-game unseen-seed (`--seed=31`) generalization benchmark on v11 (`entrant.pilot.js`). Waiting for completion.

6. Inspecting the two seed=31 terrain incidents and running v8 on unseen seed=31 for a 96-game apples-to-apples comparison with v11. Waiting for completion.

7. Testing `RRSSLNFB` + 30-tick `predictFlight` guard (`try.pilot.js`) on unseen `seed=31` (`--vs=all --map=all`); waiting for completion.

8. `v12_B` (`RRSSLNFB` + 30-tick `predictFlight` guard) jumped to **39/0/9 (111/144, 0 crashes, 7-5 vs `circle`, 9-3 vs `pressure`)** on unseen `seed=31` (+6 points and 2→0 crashes vs v11). Now running the 48-game `seed=1` comparison against v11; waiting for completion.

9. `v12_B` (`RRSSLNFB` + 30-tick guard) scored **42/0/6 (116/144, 7-5 vs `circle`)** on `seed=1`, bringing its 96-game (`seed=1 + seed=31`) total to **81W/0D/15L (227/288 = 78.8%, 1 crash, 14-10 vs `circle`)** vs v11's **224/288 (77.8%, 2 crashes)**. Running a third unseen-seed (`--seed=73`) head-to-head tie-breaker between `v12_B` and `v11` before final `selftest` and sealing.
