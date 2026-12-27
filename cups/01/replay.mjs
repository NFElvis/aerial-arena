// Recreate a scored game from the two published submissions and the archived opening.
import assert from 'node:assert/strict'
import { createHash } from 'node:crypto'
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmdirSync, unlinkSync, writeFileSync } from 'node:fs'
import { createRequire } from 'node:module'
import { tmpdir } from 'node:os'
import { join, resolve } from 'node:path'
import { register } from '../../src/contest.ts'
import { decodeSortie, encodeSortie, reviewSortie } from '../../src/sortie.ts'
import { buildTool } from '../../tools/duet/pack.mjs'
import { portable } from '../../tools/engine/artifact.mjs'
import { ruleBuild } from '../../tools/rule-build.mjs'

const dir = import.meta.dirname
const json = file => JSON.parse(readFileSync(join(dir, file), 'utf8'))
const sha = bytes => createHash('sha256').update(bytes).digest('hex')
const [half, ...ids] = process.argv.slice(2)
if (!['first', 'final'].includes(half) || !ids.length || !ids.every(x => /^\d{1,5}$/.test(x) && +x >= 1 && +x <= 8640)) {
  console.error('用法：node cups/01/replay.mjs first 7743 或 node cups/01/replay.mjs final 6627 6537\n每半场可选 1 至 8640。')
  process.exit(1)
}
const matches = json('results/' + half + '/openings.json')
const entries = json('entries.json').filter(x => x.phase === half)
const initial = json('results/engine.json')
const build = await ruleBuild()
assert.equal(build.fingerprint, initial.fingerprint, '比赛内核已变动，请使用第一届的代码和锁定依赖。')
const bundle = await buildTool('practice-worker.mjs', null, portable())
assert.equal(sha(bundle), initial.toolHash, '裁判构建不匹配，请核对 Node、依赖及游戏版本。')
const judge = { ...build, runtime: 'Node ' + process.version + ' / ' + process.platform + ' / ' + process.arch, toolHash: initial.toolHash }

async function pilot(seat) {
  const entry = entries.find(e => e.seat === seat)
  assert(entry && /^[A-J]$/.test(seat) && /^pilots\/[A-J]-[A-Za-z]+\/[A-J]-(first|final)\.pilot\.js$/.test(entry.source))
  const source = readFileSync(join(dir, entry.source), 'utf8')
  assert.equal(sha(source), entry.sha256, seat + ' 席文件有变化，请检查换行符和源码。')
  return register(source)
}

// Only load the locally built judge into Node. Competitor code remains text
// until the judge runs it in the game's isolated interpreter.
const work = mkdtempSync(join(tmpdir(), 'cup01-'))
const file = join(work, 'judge.cjs')
try {
  writeFileSync(file, bundle, { flag: 'wx' })
  const { recordContest } = createRequire(import.meta.url)(file)
  for (const id of new Set(ids.map(Number))) {
    const [no, map, draw, blue, red, reference] = matches[id - 1]
    assert.equal(id, no)
    const pair = await Promise.all([pilot(blue), pilot(red)])
    const match = await recordContest(pair, map, draw, judge, () => {})
    // Private tournament identity fields never enter this digest or the public replays.
    const payload = [match.actions, match.checkpoints, match.decision]
    assert.equal(sha(JSON.stringify(payload)), reference, '操作、逐秒状态或裁决与赛场记录不符，未写入。')
    const output = await encodeSortie(match)
    const replay = await decodeSortie(output, build)
    const { corrections } = reviewSortie(replay, build, false)
    const target = resolve(dir, '../../.cache/cup-01')
    mkdirSync(target, { recursive: true })
    const filename = join(target, half + '-' + String(id).padStart(5, '0') + '.sortie.json')
    if (existsSync(filename)) {
      const prev = await decodeSortie(readFileSync(filename, 'utf8'), build)
      assert.equal(sha(JSON.stringify([prev.actions, prev.checkpoints, prev.decision])), reference,
        '目标位置已有其他记录，请先移走。')
      assert.deepEqual(prev.fixture, match.fixture, '现有文件的对阵不同，未覆盖。')
    } else writeFileSync(filename, output, { flag: 'wx' })
    console.log((half === 'first' ? '上' : '下') + '半场 #' + no, blue, '对', red, '· 操作、逐秒状态和裁决一致 · 回放校正', corrections, '次')
    console.log(filename)
  }
} finally {
  if (existsSync(file)) unlinkSync(file)
  rmdirSync(work)
}
