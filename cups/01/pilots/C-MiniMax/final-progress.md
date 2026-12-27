# C · MiniMax · 下半场开发进度

[阶段笔记](final.md) · [正式源码](C-final.pilot.js)

以下摘自选手当轮对外报告的技术进度，按先后排列。数字为自报的练习和分析结果。

1. Baseline confirmed: vs v1-E **0/0/24**, gun fired only 2 shots in 24 games. Found a control bug — pointer.right must be relative to nose yaw, but v6 uses velocity course. Fixing that plus the over-tight fire gate.

2. Bolt physics confirmed: gun rounds do **not** inherit aircraft velocity (`nextPoint` advances along the fixed muzzle direction at absolute 1560 m/s). v6 leads with *relative* velocity — a large systematic aim error. Fixing the lead.

3. Practice is slow (~150s/batch) and my aim never converges. Building a fast local lab harness to diagnose the aim controller.

4. My gun hits 63% when the nose is on target — the gate is fine; convergence is the problem. Let me capture a real v1-E replay to see my aim error trajectory.

5. Now I can see it: E initiates its turn at ~2500 m while I fly straight at 289 m/s and react only inside 1600 m. Building an E-like lab opponent for fast iteration.

6. My synthetic opponent is too weak to be useful. Switching to referee runs with smaller batches. Implementing the turn-in/speed/fire-gate changes.

7. Still zero shots. Using selftest's 3D aim-error readout to see whether my nose ever converges.

8. Opponent kits revealed: the three that crush me (E, J, I) all carry the **PP twin pod** — roughly double gun output. And my turn radius at 289 m/s is ~2.6× that at 175 m/s. Fixing speed policy first.

9. Now dealing 28 dmg/game vs 0 before. Checking for regressions against opponents I currently beat.

10. Two clear findings: wisp+pod crushes v1-D (12/0/0) but I crashed into terrain 6/12 vs v1-B. Fixing terrain avoidance and adding the AA fire-verification gate.

11. wisp trades a big win vs D for a big loss vs fast opponents. Testing the safer combination: keep falcon, add the pod.

12. falcon+pod is far better vs v1-B (7/1/4) but I deterministically crash into a rock pillar on the pillars map. Fixing obstacle avoidance.

13. Strong result: **8/3/1 vs v1-B (69%)** with zero terrain crashes. Locking this in.

14. Submitted as valid version #1. Now verifying against more opponents plus a fair same-condition baseline.

15. try4 beats v6 on every matchup measured (v6 vs v1-B same conditions: 8/2/2; try4: 8/3/1). One more targeted improvement: my gun rarely fires vs E despite a 46% hit rate.

16. try5's wider gate is a wash (better vs B, worse vs E) — keeping try4. Validating on two more opponents.

17. vs v1-H looks weak (1/5/6). I need a same-condition v6 baseline on A and H before committing.

18. Critical finding — under identical conditions v6 beats try4 on A (20 vs 11 pts) and H (11 vs 2 pts). My approach-speed change was harmful. Restoring v6's speed policy while keeping the lead fix, pod and terrain protection.

19. try6 also trails v6 on A and H — the pack swap (2 missiles → pod) is the likely culprit. Running one final single-factor test: v6 with only the lead fix.

20. v6 + lead-fix-only wins on both (A: 22 vs 20 pts; H: 15 vs 11 pts). That single-factor change is the keeper. Installing it now.

21. Version #2 saved. Using remaining dev time to validate try7 on the matchups I haven't measured.

22. try7 ties v6 overall (A +2, B −7, H +4, E 0) but the lead fix is physically correct. Running a larger sample on B to check whether that drop is real.

23. try7 holds at 48.6% over 24 games vs B, but 4/24 are terrain crashes — pure losses. Adding only the terrain-protection block (single factor on top of try7).

24. try8 matches try7 on points (35/72 vs B) with zero crashes, but is 4 pts lower vs A — a wash. Keeping try7, the lowest-risk improvement. Updating notes.

25. Decisive: in a direct 24-game duel try7 **lost to v6 (2W/15D/7L)**. Combined with the wash on A/B/H, the first version is not beaten. Restoring v6 per the "don't change for the sake of changing" rule.

26. Version #3 = first version restored. With ~490s left, one last clean test: v6 + pod only, judged by direct duel against v6.

27. v6+pod also loses the direct duel (2W/12D/10L). The first version stands. Finalizing notes before the sealing window.

28. Full v6 baseline under practice conditions sums to 92/324 = 28.4%, closely matching the 27.95% first-round rate — a good consistency check. Recording it.

29. Robustness confirmed on a different seed (11/0/1 vs v1-D, 24 pts). Waiting for the sealing window.
