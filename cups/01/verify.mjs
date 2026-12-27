// Verify the published files without running any competitor code or fetching data.
import assert from 'node:assert/strict'
import { createHash } from 'node:crypto'
import { readFileSync } from 'node:fs'
import { resolve, sep } from 'node:path'
import { gunzipSync } from 'node:zlib'
import { register } from '../../src/contest.ts'
import { arenas } from '../../src/catalog.ts'
import { fleet } from '../../src/fleet.ts'

function read(file) {
  const path = resolve(import.meta.dirname, file)
  assert(path.startsWith(import.meta.dirname + sep), '文件不在档案内')
  return readFileSync(path)
}
const json = file => JSON.parse(read(file))
const digest = data => createHash('sha256').update(data).digest('hex')

// The archived CSV dialect contains one record per line. Quoted cells may contain commas.
function csv(file) {
  const fields = line => [...(line + ',').matchAll(/(?:"((?:[^"]|"")*)"|([^",]*)),/g)]
    .map(m => (m[1] ?? m[2]).replaceAll('""', '"'))
  const [columns, ...lines] = read(file).toString().trimEnd().split(/\r?\n/)
  const names = fields(columns)
  return lines.map(line => {
    const row = fields(line)
    assert.equal(row.length, names.length, file)
    return Object.fromEntries(names.map((name, i) => [name, row[i]]))
  })
}

const ids = [...'ABCDEFGHIJ']
const phases = ['first', 'final']
const entries = json('entries.json')
const totals = csv('results/overall.csv')
const paint = csv('art/liveries/index.csv')
assert.equal(entries.length, 20)
assert.equal(new Set(entries.map(e => e.sha256)).size, 19)
assert.equal(paint.length, 13)
assert.deepEqual(totals.map(t => t.席).sort(), ids)
const stats = {}
for (const half of phases) {
  const label = half === 'first' ? '上半' : '下半'
  const dir = 'results/' + half + '/'
  const board = csv(dir + 'standings.csv')
  const rows = csv(dir + 'matches.csv')
  const starts = json(dir + 'openings.json')
  assert.deepEqual(board.map(t => t.席位).sort(), ids)
  assert.equal(rows.length, 8640)
  assert.equal(starts.length, 8640)
  const tally = Object.fromEntries(ids.map(id => [id, { 分: 0, 胜: 0, 平: 0, 负: 0, 击毁: 0 }]))
  stats[half] = tally
  const fixtures = new Map()
  for (const [i, row] of rows.entries()) {
    const [no, map, draw, blue, red, hash] = starts[i]
    assert.equal(no, i + 1)
    assert.equal(no, +row.场号)
    // The program uses the event name for the game's city arena.
    const name = arenas[map].name
    assert.equal(map === 'city' && name === '维港' ? '霓湾新城' : name, row.地图)
    assert.match(draw, /^[0-9a-f]{32}$/)
    assert.match(hash, /^[0-9a-f]{64}$/)
    assert.match(row.裁判回放校验值, /^[0-9a-f]{64}$/)
    assert.equal(blue, row.蓝方席位)
    assert.equal(red, row.红方席位)
    assert.notEqual(blue, red)
    const pairing = [blue, red].sort().join('') + '/' + map
    fixtures.set(pairing, (fixtures.get(pairing) ?? 0) + 1)
    assert([row.蓝方, row.红方, '平局'].includes(row.结果))
    for (const side of ['蓝方', '红方']) {
      const x = tally[row[side + '席位']]
      const outcome = row.结果 === '平局' ? '平' : row.结果 === row[side] ? '胜' : '负'
      x[outcome] += 1
      x.分 += +row[side + '得分']
      if (outcome === '胜' && row.结束原因 === '战机被击毁') x.击毁++
    }
  }
  assert.equal(fixtures.size, 45 * 6)
  for (const n of fixtures.values()) assert.equal(n, 32)
  for (const id of ids) {
    const info = entries.find(t => t.phase === half && t.seat === id)
    const row = board.find(t => t.席位 === id)
    const all = totals.find(t => t.席 === id)
    const x = tally[id]
    assert.equal(x.胜 + x.平 + x.负, 1728)
    assert.deepEqual([x.胜, x.平, x.负, x.击毁, x.分], [+row.胜, +row.平, +row.负, +row.武器击毁胜, +row.积分])
    assert.equal(x.分, +all[label + '分'])
    assert.equal(x.分, info.points)
    assert.equal(row.名次, all[label + '名次'])
    assert.equal(all.模型, info.model)
    const source = read(info.source)
    assert.equal(digest(source), info.sha256, info.source)
    const { card } = await register(source.toString())
    assert.equal(card.sha256, info.sha256)
    assert.equal(card.callsign, all.呼号)
    assert.equal(card.callsign, info.callsign)
    const decals = paint.filter(t => t.席位 === id && [label + '场', '上下半场共用'].includes(t.适用半场))
    assert.equal(decals.length, 1)
    assert.equal(decals[0].机型, fleet[card.kit.jet].code)
    assert.equal(digest(read('art/liveries/' + decals[0].文件)), decals[0]['SHA-256'])
  }
  const events = gunzipSync(read(dir + 'events.csv.gz')).toString().trimEnd().split(/\r?\n/)
  const ended = new Set()
  for (let n = 1; n < events.length; n++) {
    const event = events[n].split(',')
    assert.equal(event.length, 14)
    const no = Number(event[0])
    assert(Number.isInteger(no) && no > 0 && no <= rows.length)
    if (event[3] === '结束') {
      assert(!ended.has(no))
      ended.add(no)
    }
  }
  assert.equal(ended.size, 8640)
  console.log(label + '场 · 10 份交卷，8,640 场，' + (events.length - 1) + ' 条事件')
}

for (const [i, row] of totals.entries()) {
  assert.equal(+row.排名, i + 1)
  const a = stats.first[row.席], b = stats.final[row.席]
  for (const key of ['胜', '平', '负']) assert.equal(a[key] + b[key], +row['总' + key])
  assert.equal(+row.处罚, 0)
  assert.equal(((3 * a.分 + 7 * b.分) * 10 / 5184).toFixed(6), row.加权百分制)
  if (i) assert(+totals[i - 1].加权百分制 > +row.加权百分制)
}
const art = csv('art/index.csv')
assert.equal(new Set(art.map(x => x.相对文件名)).size, 226)
for (const row of art) {
  const data = read('art/' + row.相对文件名)
  assert.equal(data.length, +row.字节数)
  assert.equal(digest(data), row['SHA-256'], row.相对文件名)
}
console.log('通过 · 总榜、两轮成绩、十席整备、13 套涂装及 ' + art.length + ' 张图片一致。')
