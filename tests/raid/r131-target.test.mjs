import test from 'node:test'
import assert from 'node:assert/strict'
import {bindingFor, defaults, rebind} from '../../src/bindings.ts'
import {TargetGesture, targetHoldMs} from '../../src/targetGesture.ts'

const keys = defaults()
const t = keys.targetView

test('驾驶与观战默认共用 T，观战接管不送进驾驶手势', () => {
  assert.equal(t, 'KeyT')
  assert.equal(bindingFor(keys, t, false), 'targetView')
  assert.equal(bindingFor(keys, t, true), 'take')
})

test('短按只在松开时切敌一次，多次短按不会累计按住时长', () => {
  const g = new TargetGesture()
  assert.equal(g.active, false)
  for (const start of [0, 310, 620]) {
    assert.equal(g.down(t, t, start), true)
    assert.equal(g.active, true)
    assert.equal(g.poll(start + 299.99), undefined)
    assert.equal(g.up(t, start + 299.99), 'next')
    assert.equal(g.active, false)
    assert.equal(g.up(t, start + 300), undefined)
    assert.equal(g.poll(start + 305), undefined)
  }
})

test('按够 300 毫秒立即切换跟随，持续按住和松开都不追加动作', () => {
  assert.equal(targetHoldMs, 300)
  const g = new TargetGesture()
  g.down(t, t, 10.25)
  assert.equal(g.poll(310.24), undefined)
  assert.equal(g.poll(310.25), 'toggle')
  assert.equal(g.active, true)
  assert.equal(g.poll(970), undefined)
  assert.equal(g.down(t, t, 1000, true), false)
  assert.equal(g.up(t, 1050), undefined)
  assert.equal(g.active, false)
})

test('两帧之间按下松开也能判长按，随后短按切敌，再长按可解除跟随', () => {
  const g = new TargetGesture()
  const actions = []
  for (const [start, end] of [[0,300], [340,341], [400,2400]]) {
    g.down(t, t, start)
    actions.push(g.up(t, end))
    assert.equal(g.poll(end + 1), undefined)
  }
  assert.deepEqual(actions, ['toggle', 'next', 'toggle'])
})

test('重复按键、其他键和失配的松键不会覆盖首次按下时刻', () => {
  const g = new TargetGesture()
  assert.equal(g.down(t, t, 0, true), false)
  assert.equal(g.down('KeyC', t, 1), false)
  assert.equal(g.down(t, t, 5), true)
  assert.equal(g.down(t, t, 155, true), false)
  assert.equal(g.down(t, t, 201), false)
  assert.equal(g.down('KeyY', 'KeyY', 270), false)
  assert.equal(g.up('KeyY', 301), undefined)
  assert.equal(g.poll(305), 'toggle')
  assert.equal(g.up(t, 306), undefined)
})

test('失焦或暂停撤销本次手势，恢复后仍按住的系统连发不会误触', () => {
  for (const elapsed of [100, 500]) {
    const g = new TargetGesture()
    g.down(t, t, 0)
    g.poll(elapsed)
    g.reset()
    assert.equal(g.active, false)
    assert.equal(g.down(t, t, 800, true), false)
    assert.equal(g.poll(1300), undefined)
    assert.equal(g.up(t, 1301), undefined)
    assert.equal(g.down(t, t, 1400), true)
    assert.equal(g.up(t, 1400), 'next')
  }
})

test('改键跟随当前配置，鼠标侧键和左右修饰键都能使用', () => {
  for (const code of ['KeyY', 'Mouse3', 'ControlRight', 'ShiftRight']) {
    const rebound = rebind(keys, 'targetView', code).map
    assert.equal(bindingFor(rebound, code, false), 'targetView')
    const g = new TargetGesture()
    assert.equal(g.down(t, rebound.targetView, 0), false)
    assert.equal(g.down(code, rebound.targetView, 50), true)
    if (code !== rebound.targetView) assert.equal(g.up(rebound.targetView, 75), undefined)
    assert.equal(g.up(code, 100), 'next')
    assert.equal(g.down(code, rebound.targetView, 150), true)
    assert.equal(g.up(code, 550), 'toggle')
  }
})

test('独立会话互不影响，空绑定和无效时间不会触发', () => {
  const a = new TargetGesture(), b = new TargetGesture()
  assert.equal(a.down('', '', 0), false)
  assert.equal(a.down(t, t, NaN), false)
  a.down(t, t, 0)
  b.down(t, t, 250)
  assert.equal(a.poll(NaN), undefined)
  assert.equal(a.poll(300), 'toggle')
  assert.equal(b.up(t, 300), 'next')
  a.reset()
  b.down(t, t, 400)
  assert.equal(b.up(t, 399), undefined)
  assert.equal(b.active, false)
})
