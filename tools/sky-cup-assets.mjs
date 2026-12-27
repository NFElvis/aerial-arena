// Pack the ten public entries without a tournament workspace or local settings.
import assert from 'node:assert/strict'
import { createHash } from 'node:crypto'
import { readFile } from 'node:fs/promises'
import sharp from 'sharp'
import { register } from '../src/contest.ts'
import { fleet } from '../src/fleet.ts'
import { ravenSheet } from '../src/localPaint.ts'

const phases = ['first', 'final']
const seats = [...'ABCDEFGHIJ']
const root = new URL('../cups/01/', import.meta.url)
const hash = bytes => createHash('sha256').update(bytes).digest('hex')
const file = path => readFile(new URL(path, root))
const json = async path => JSON.parse(await file(path))
const webp = async (image, quality) => 'data:image/webp;base64,' +
  (await image.webp({ quality, effort: 5 }).toBuffer()).toString('base64')

async function table(path) {
  const rows = (await file(path)).toString().trimEnd().split(/\r?\n/)
  const cells = row => Array.from((row + ',').matchAll(/(?:"((?:[^"]|"")*)"|([^",]*)),/g),
    m => (m[1] ?? m[2]).replaceAll('""', '"'))
  const columns = cells(rows.shift())
  return rows.map(row => {
    const values = cells(row)
    assert.equal(values.length, columns.length, path)
    return Object.fromEntries(columns.map((key, i) => [key, values[i]]))
  })
}

export async function loadSkyCup(fingerprint) {
  const engine = await json('results/engine.json')
  assert.equal(engine.fingerprint, fingerprint, '第一届苍穹杯与当前模拟内核不匹配')
  const entries = await json('entries.json')
  const art = await table('art/index.csv')
  const paints = await table('art/liveries/index.csv')
  const boards = {}
  for (const half of phases) boards[half] = await table('results/' + half + '/standings.csv')
  assert.equal(entries.length, 20)
  assert.equal(paints.length, 13)
  const photo = async path => {
    const bytes = await file('art/' + path)
    const row = art.find(a => a.相对文件名 === path)
    assert.equal(hash(bytes), row?.['SHA-256'], path + ' 与公开清单不符')
    return bytes
  }
  const pilots = [], sheets = []
  for (const [index, seat] of seats.entries()) {
    const records = paints.filter(row => row.席位 === seat)
    assert(records.length === 1 || records.length === 2)
    const { 选手: name, 呼号: callsign } = records[0]
    const key = seat + '-' + (seat === 'A' ? 'Doubao' : name)
    assert.match(key, /^[A-J]-[a-zA-Z]+$/)
    const portrait = await webp(sharp(await photo('pilots/' + key + '.png')).resize(800), 89)
    const pilot = { seat, name, callsign, portrait }
    for (const half of phases) {
      const stage = half === 'first' ? '上半场' : '下半场'
      const selected = records.filter(r => r.适用半场 === stage || r.适用半场 === '上下半场共用')
      assert.equal(selected.length, 1)
      const row = selected[0]
      const meta = entries.find(e => e.seat === seat && e.phase === half)
      const path = 'pilots/' + key + '/' + seat + '-' + half + '.pilot.js'
      assert.equal(meta?.source, path)
      const raw = await file(path)
      assert.equal(hash(raw), meta.sha256, path + ' 与封卷不符，请检查换行符')
      const { source, card } = await register(raw.toString('utf8'))
      assert.equal(card.callsign, callsign)
      assert.equal(card.sha256, meta.sha256)
      const jet = card.kit.jet
      assert.equal(fleet[jet].code, row.机型)
      assert.equal(row.文件, key + '-' + fleet[jet].code + '.png')
      // The ids below 256 are reserved for bundled art. Keep the original save keys.
      const id = 64 + 2 * index + Number(row.适用半场 === '下半场')
      if (!sheets.some(sheet => sheet.id === id)) {
        const bytes = await photo('liveries/' + row.文件)
        assert.equal(hash(bytes), row['SHA-256'])
        const image = sharp(bytes)
        const { width, height } = await image.metadata()
        assert.deepEqual([width, height], [1024, 1280])
        const { dominant: { r, g, b } } = await image.stats()
        const ink = '#' + Buffer.from([r, g, b]).toString('hex')
        sheets.push({ id, jet, name: '苍穹杯 · ' + name, ink, ...ravenSheet(bytes, jet, 'sheet'), url: await webp(image, 96) })
      }
      const data = boards[half].find(item => item.席位 === seat)
      assert.equal(data.呼号, callsign)
      assert.equal(+data.积分, meta.points)
      const rank = +data.名次, wins = +data.胜, losses = +data.负, draws = +data.平
      assert.equal(wins + losses + draws, 1728)
      pilot[half] = { source, kit: card.kit, sha256: card.sha256, paint: id, rank, wins, losses, draws }
    }
    pilots.push(pilot)
  }
  assert.equal(sheets.length, paints.length)
  const licensing = (await file('art/ORIGINAL-ART-LICENSE.txt')).toString('utf8')
  assert(licensing.includes('MIT License'))
  const notice = ['第一届苍穹杯 · 飞行员立绘及改绘素材',
    '角色形象设计参考：小叶子XIYZ（B 站）', '美术和制作：喵了个猫了个咪了个猫',
    'https://github.com/chen-006/meow-ai-arena',
    'https://github.com/NFElvis/aerial-arena/tree/main/cups/01/art', licensing].join('\n')
  return { pilots, sheets, notice }
}
