import test from 'node:test'
import assert from 'node:assert/strict'
import {readFile, readdir} from 'node:fs/promises'
import {execFile} from 'node:child_process'
import {promisify} from 'node:util'
import {parse} from '../src/pilotFile.ts'
import {compile} from '../src/brain.ts'
import {create, sense, step, BRAIN} from '../src/core.ts'
import {matchSetup} from '../src/catalog.ts'
import {packed} from '../src/payload.ts'

const dir = new URL('../examples/challengers/', import.meta.url)

test('挑战者文件头可解析，开局能在 QuickJS 里正常飞两秒', async () => {
  const files = (await readdir(dir)).filter(f => f.endsWith('.pilot.js'))
  assert.ok(files.includes('yaozi.pilot.js'))
  for (const f of files) {
    const {meta, source, errors} = await parse(await readFile(new URL(f, dir), 'utf8'))
    assert.deepEqual(errors, [], f)
    const setup = matchSetup(new URLSearchParams({physics: 'realistic', map: 'coast'}))
    setup.blue = packed({jet: meta.jet, gun: meta.gun, missile: 'standard'}, meta.pack)
    const s = create(false, 1, setup), brain = await compile(source)
    let action
    try {
      for (let i = 0; i < 120; i++) {
        if (s.tick % BRAIN === 0) action = brain.tick(sense(s, 0))
        step(s, [action, {thrust: .5}])
      }
    } finally { brain.dispose() }
    assert.equal(s.p[0].jet, meta.jet)
    assert.ok(s.p[0].life > 0, f + ' 开局两秒内不应坠毁')
  }
})

test('sweep 工具换座计分并输出每图明细', async () => {
  const {stdout} = await promisify(execFile)(process.execPath,
    ['--experimental-strip-types', 'tools/sweep.mjs', 'examples/challengers/yaozi.pilot.js', 'rookie', '--seeds=1', '--maps=coast'],
    {cwd: new URL('..', import.meta.url)})
  const out = JSON.parse(stdout)
  assert.deepEqual(out.games, [2])
  const r = out.results[0]
  assert.equal(r.w + r.d + r.l, 2)
  assert.deepEqual(Object.keys(r.perMap), ['coast'])
})
