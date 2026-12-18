// 六图换座扫描：一份飞行员对若干对手，每图若干开局、两边各坐一次。
// 用法：node tools/sweep.mjs <飞行员文件> <对手…> [--seeds=10] [--base=700000] [--maps=coast,canyon]
// 对手可以是 rookie / hunter / ace，或另一份 .pilot.js。文件头的机体、主炮、八格随程序换座。
// 开局编号 = base + 轮次 × 7919 + 地图序号 × 131。换 base 即得到一批未见过的开局。
import {readFile} from 'node:fs/promises'
import {basename} from 'node:path'
import {sense, step, create, bot, BRAIN} from '../src/core.ts'
import {compile} from '../src/brain.ts'
import {matchSetup, arenaIds} from '../src/catalog.ts'
import {packed} from '../src/payload.ts'
import {parse} from '../src/pilotFile.ts'

const args = process.argv.slice(2)
const flags = Object.fromEntries(args.filter(a => a.startsWith('--')).map(a => a.slice(2).split('=')))
const [mine, ...rivals] = args.filter(a => !a.startsWith('--'))
const seeds = Number(flags.seeds ?? 10), base = Number(flags.base ?? 700000)
const maps = flags.maps ? flags.maps.split(',') : arenaIds
if (!mine || !rivals.length) throw Error('用法：node tools/sweep.mjs <飞行员文件> <对手…> [--seeds=10] [--base=700000] [--maps=…]')
if (!Number.isInteger(seeds) || seeds < 1 || !Number.isSafeInteger(base) || base < 0) throw Error('--seeds 应为正整数，--base 应为非负整数')
for (const m of maps) if (!arenaIds.includes(m)) throw Error('未知地图 ' + m)

async function load(name) {
  if (['rookie', 'hunter', 'ace'].includes(name)) return {name, kit: null, make: () => ({tick: v => bot(v, name), dispose() {}})}
  const {meta, source, errors} = await parse(await readFile(name, 'utf8'))
  if (errors.length) throw Error(name + ' ' + errors.join('，'))
  // 与 tools/duel.mjs 相同：文件头不含首选导弹，开局按标准顺序取第一组。
  const kit = meta ? packed({jet: meta.jet, gun: meta.gun, missile: 'standard'}, meta.pack) : null
  return {name: basename(name), kit, make: () => compile(source)}
}

const me = await load(mine)
const rows = []
for (const rival of rivals) {
  const them = await load(rival)
  const tally = {w: 0, d: 0, l: 0}, perMap = {}
  for (const [mi, map] of maps.entries()) {
    const local = perMap[map] = {w: 0, d: 0, l: 0}
    for (let k = 0; k < seeds; k++) for (const swap of [false, true]) {
      const seed = base + k * 7919 + arenaIds.indexOf(map) * 131
      const setup = matchSetup(new URLSearchParams({physics: 'realistic', map}))
      const seats = swap ? [them, me] : [me, them]
      if (seats[0].kit) setup.blue = seats[0].kit
      if (seats[1].kit) setup.red = seats[1].kit
      const s = create(false, seed, setup)
      const brains = [await seats[0].make(), await seats[1].make()]
      let actions
      try {
        while (s.winner === null) {
          if (s.tick % BRAIN === 0) actions = brains.map((b, i) => b.tick(sense(s, i)))
          step(s, actions)
        }
      } finally { brains.forEach(b => b.dispose()) }
      const key = s.winner === 2 ? 'd' : s.winner === (swap ? 1 : 0) ? 'w' : 'l'
      tally[key]++; local[key]++
    }
  }
  const n = tally.w + tally.d + tally.l
  rows.push({rival: them.name, ...tally, score: +(100 * (tally.w + tally.d / 2) / n).toFixed(1), perMap})
}
console.log(JSON.stringify({pilot: me.name, seeds, base, maps, games: rows.map(r => r.w + r.d + r.l), results: rows}, null, 2))
