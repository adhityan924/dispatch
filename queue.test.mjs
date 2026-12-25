import {readFileSync} from 'node:fs'
import test from 'node:test'
import assert from 'node:assert/strict'
import {organize,policies,coverage,replay,csv} from './web/queue.mjs'
const data=JSON.parse(readFileSync('web/study.json')),days=organize(data)
for(const key of Object.keys(policies))test(key+' matches Python and conserves cases',()=>{
  const study=replay(days,key,50)
  for(const k of ['selected','hits','precision','recall'])assert.equal(study[k],data.metrics[key][k])
  const stats=coverage(data,study)
  assert.equal(stats.reduce((s,r)=>s+r.hits,0),study.hits)
  assert.equal(stats.reduce((s,r)=>s+r.late,0),data.test.late)
  for(const day of study.daily)assert.equal(new Set(day.queue.map(x=>x.id)).size,day.queue.length)
})
test('zero rejected and unlimited selection counts every intake once',()=>{
  assert.throws(()=>replay(days,'boost',0))
  assert.equal(replay(days,'boost',data.rows.length).hits,data.test.late)
  assert.throws(()=>organize({...data,rows:data.rows.slice(1)}))
})
test('daily export respects ranking, date, and cap',()=>{
  const chosen=replay(days,'fifo',10)
  const rows=csv(data,chosen,'fifo',10).trim().split('\r\n')
  assert.equal(rows.length,1+days.length*10)
  assert.ok(rows[1].startsWith('fifo,10,1,1,'+data.rows[0][0]))
  assert.equal(rows[11].split(',')[4].slice(0,10),days[1].date)
})
test('selected probabilities are descending with stable intake ties',()=>{
  for(const key of ['group','logit','boost']){
    const score={group:5,logit:6,boost:7}[key]
    for(const d of days)for(let i=1;i<d[key].length;i++){
      const a=d[key][i-1],b=d[key][i]
      assert.ok(a.row[score]>b.row[score]||a.row[score]===b.row[score]&&a.id<b.id)
    }
  }
})
test('coverage gap survives grouping and ranking',()=>{
  const stats=coverage(data,replay(days,'logit',50))
  const street=stats.find(s=>s.name==='Street Condition')
  assert.deepEqual([street.total,street.selected,street.late,street.hits],[14108,0,1838,0])
})

test('mapped and unspecified outcomes reconcile at every review capacity',async()=>{
  const {allocation}=await import('./web/queue.mjs')
  const {boundaries}=await import('./web/boroughs.mjs')
  assert.deepEqual(data.boroughs.filter(b=>!boundaries[b]),['Unspecified'])
  for(const limit of [10,50,200]){
    const baseline=replay(days,'fifo',limit)
    for(const method of Object.keys(policies)){
      const r=replay(days,method,limit),areas=allocation(data,r,baseline)
      const sum=k=>areas.reduce((n,b)=>n+b[k],0)
      assert.equal(sum('intake'),data.test.n)
      assert.equal(sum('selected'),r.selected)
      assert.equal(sum('found'),r.hits)
      assert.equal(sum('baseline'),baseline.hits)
      assert.equal(sum('missed'),data.test.late-r.hits)
      assert.ok(areas.every(a=>a.selected<=a.intake&&a.found<=a.selected&&a.missed>=0))
    }
  }
})
