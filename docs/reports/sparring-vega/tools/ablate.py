# Regenerate the 旅者 constant-ablation variants used in README.md (deterministic).
# usage (from repo root): python3 docs/reports/sparring-vega/tools/ablate.py <outDir>
# Writes v0 / p10s1-3 / p25s1-3 / round / g_<group> .pilot.js files.
# Perturbs numeric literals from the `const g = 9.80665` line (110) to the end, skipping:
#   comment lines; lines mentioning select/missile/flare/horizon/twin/nova/eta/incoming/remaining;
#   integers <= 8 (loop counts, small indices); g itself. 183 constants in total.
import re, random, math, os, sys

SRC = os.path.join(os.path.dirname(__file__), '../../../../examples/challengers/voyager.pilot.js')
out = sys.argv[1] if len(sys.argv) > 1 else 'ablate-out'
os.makedirs(out, exist_ok=True)
src = open(SRC, encoding='utf-8').read()
lines = src.split('\n')
start = next(i for i, l in enumerate(lines) if 'const g = 9.80665' in l)
skip = re.compile(r'select|missile|flare|horizon|twin|nova|eta|incoming|remaining')
num = re.compile(r'(?<![\w.])(\d+\.\d*|\.\d+|\d+)(?![\w.])')
# 1-based inclusive line ranges in voyager.pilot.js at 0.35.2 (b39cb39)
GROUPS = {'env': (110, 120), 'aim': (129, 138), 'terrain': (139, 148),
          'maneuver': (149, 193), 'steer': (194, 204), 'predict': (205, 253)}

def sig1(x):
    if x == 0: return 0
    e = math.floor(math.log10(abs(x)))
    return round(x / 10**e) * 10**e

def variant(mode, seed, only=None):
    rnd = random.Random(seed); res = []; n = 0
    for i, l in enumerate(lines):
        if i < start or skip.search(l) or l.strip().startswith('//'):
            res.append(l); continue
        def rep(m):
            nonlocal n
            t = m.group(1); v = float(t)
            if '.' not in t and v <= 8: return t
            if v == 9.80665: return t
            if mode == 'round':
                n += 1; return '%.6g' % sig1(v)
            f = 1 + rnd.uniform(-mode, mode)   # draw for every constant so groups share values
            if only and not (only[0] <= i + 1 <= only[1]): return t
            n += 1; return '%.6g' % (v * f)
        res.append(num.sub(rep, l))
    return '\n'.join(res), n

def write(name, text): open(os.path.join(out, name + '.pilot.js'), 'w', encoding='utf-8').write(text)

write('v0', src)
for k, tag in ((0.10, 'p10'), (0.25, 'p25')):
    for s in (1, 2, 3): write(f'{tag}s{s}', variant(k, s)[0])
write('round', variant('round', 0)[0])
for g, rng in GROUPS.items(): write('g_' + g, variant(0.25, 2, rng)[0])
print('done ->', out)
