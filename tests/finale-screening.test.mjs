import test from 'node:test'
import assert from 'node:assert/strict'
import {screening} from '../tools/finale-screening.mjs'
test('离线选片页只使用本地地图与五种真实回看入口，不依赖脚本或网络',()=>{
  const card={photo:'data:image/webp;base64,LOCAL'}
  const html=screening({coast:card,city:card,canyon:card})
  const links=Array.from(html.matchAll(/href="([^"]+)"/g),m=>m[1].replaceAll('&amp;','&'))
  assert.equal(links.length,6)
  assert.equal(links[0],'index.html')
  for(const href of links.slice(1)){
    const u=new URL(href,'file:///screen/')
    assert.equal(u.pathname,'/screen/index.html')
    assert.equal(u.searchParams.get('watch'),'duel')
    assert.equal(u.searchParams.get('ending'),'1')
    assert.equal(u.searchParams.get('physics'),'realistic')
  }
  assert.match(links[4],/bump=head/)
  assert.match(links[5],/blue=rookie&red=rookie/)
  assert.doesNotMatch(html,/<script|https?:|\bfetch\(/)
  assert.equal([...html.matchAll(/src="data:image\/webp;base64,LOCAL"/g)].length,3)
})
