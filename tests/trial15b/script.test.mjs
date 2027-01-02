import test from 'node:test'
import assert from 'node:assert/strict'
import {runScript,verifyScripts} from '../../tools/trial15b/script.mjs'

const files={'score.json':'[1,0.5,0,0.5]','plan.txt':'前后梯次','lab.py':'def twice(x): return x*2'}
const args=['试飞','02']
const run=(language,code,extra={})=>runScript({language,code,args,files,...extra})

test('隔离实验 · JS 与 CPython 可并发读写虚拟文件、统计和批量生成配置',async()=>{
 assert.equal(verifyScripts(),true)
 const [js,py]=await Promise.all([
  run('js',`const v=JSON.parse(read('score.json'))
    console.log(args[0],read('plan.txt'),v.reduce((a,b)=>a+b)/v.length)
    write('score.json',read('score.json'))
    write('plan.txt','新版')
    write('batch.json',JSON.stringify(Array.from({length:600},(_,i)=>i+1)))`),
  run('py',`import sys, os, json, math, statistics, lab
scores=json.load(open('score.json'))
print(sys.argv[1], open('plan.txt').read(),statistics.mean(scores))
assert set(os.listdir()) == {'score.json','plan.txt','lab.py'}
assert lab.twice(math.sqrt(4)) == 4
with open('plan.txt','w') as f: f.write('新版')
with open('batch.json','w') as f: json.dump(list(range(1,601)),f,separators=(',',':'))`)
 ])
 assert.deepEqual(js,py)
 assert.equal(js.stdout,'试飞 前后梯次 0.5\n')
 assert.deepEqual(Object.keys(js.files).sort(),['batch.json','plan.txt'])
 assert.equal(JSON.parse(js.files['batch.json']).at(-1),600)
 assert.equal(files['plan.txt'],'前后梯次')
})

test('隔离实验 · 不向客体暴露主机文件、原生模块、环境或网络',async()=>{
 const js=await run('js','print(typeof process,typeof require,typeof fetch,typeof WebSocket,typeof Buffer);')
 assert.equal(js.stdout,'undefined undefined undefined undefined undefined\n')
 const py=await run('py',`import os
assert 'PATH' not in os.environ and 'USERPROFILE' not in os.environ
assert not hasattr(os,'system')
for name in ['../AGENTS.md','/etc/passwd','package.json','C:/Windows/win.ini']:
    try: open(name).read()
    except OSError: pass
    else: raise AssertionError(name)
try:
    import socket
    handle=socket.socket()
except (ImportError,OSError,AttributeError): pass
else: raise AssertionError("socket")
print("ok")`)
 assert.equal(py.stdout,'ok\n')
 await assert.rejects(run('js','write("../out.txt","x")'),/单层/)
 await assert.rejects(run('js','print(1)',{files:{'nul.txt':'x'}}),/单层/)
 await assert.rejects(run('js','write("PLAN.TXT","a")'),/大小写/)
 await assert.rejects(run('js','print(process.cwd())'),/process/)
 await assert.rejects(run('py','print(1/0)'),/ZeroDivisionError/)
 await assert.rejects(run('py',`f=open("overflow.txt","w")
f.seek(2000000000)
f.write("abc")
f.flush()`),/64 MiB|OSError/)
})

test('隔离实验 · 超时、取消、输出超限和失败时丢弃改动',async()=>{
 for(const [language,code] of [['py','while True: pass'],['js','while(true){}']]){
  await assert.rejects(run(language,code,{timeoutMs:500}),/超时/)
  const ac=new AbortController()
  const task=run(language,code,{signal:ac.signal})
  setTimeout(()=>ac.abort(),150)
  await assert.rejects(task,/取消/)
  await assert.rejects(run(language,code,{signal:ac.signal}),/取消/)
 }
 await assert.rejects(run('js','write("x.txt","x"); throw Error("no-export")'),/no-export/)
 await assert.rejects(run('py','print("y"*2500000)'),/2 MiB/)
 assert.equal((await run('js','print(list().length)')).stdout,'3\n')
})
