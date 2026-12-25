import {renderMap} from './atlas.mjs?v=23'
import {organize,replay,policies,risk,coverage,csv} from './queue.mjs?v=4'

const $=id=>document.getElementById(id)
const fmt=n=>n.toLocaleString('en-US')
const pct=n=>n==null?'N/A':(n*100).toFixed(1)+'%'
const signed=n=>(n>0?'+':'')+fmt(n)
const esc=s=>String(s).replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;')
const date=(s,weekday=false)=>new Date(s+'T12:00:00').toLocaleDateString('en-US',{month:'short',day:'numeric',weekday:weekday?'short':undefined})
const method=()=>$('method').value
const capacity=()=>+$('capacity').value
const day=()=>+$('day').value
let data,days,results,rank=0,audit=false
const active=()=>results[method()].daily[day()]
const outcome=r=>r[3]==null?'No recorded closure':(r[4]?'Delayed':'On time')+' · '+r[3].toFixed(1)+' h'

function select(i){
  rank=i
  const item=active().queue[rank],r=item.row
  for(const [j,b] of [...$('tiles').children].entries())b.setAttribute('aria-current',j===rank)
  for(const tr of $('rows').children)tr.classList.toggle('focus',+tr.dataset.rank===rank)
  for(const [j,cell] of [...$('boroughs').children].entries())cell.classList.toggle('match',j===r[2])
  $('case').innerHTML='<div class="row"><span>RANK '+(i+1)+' · #'+item.id+'</span><span>'+
    (method()==='fifo'?'Arrival order':pct(risk(item,method()))+' estimated risk')+'</span></div>'+
    '<h3>'+esc(data.categories[r[1]])+'</h3><p>'+esc(data.boroughs[r[2]])+' · '+r[0].slice(11,16)+' NYC · '+outcome(r)+'</p>'
}

function table(){
  const filter=$('outcome').value
  $('rows').replaceChildren()
  active().queue.forEach((item,i)=>{
    const r=item.row
    if(filter!=='all'&&+filter!==r[4])return
    const tr=document.createElement('tr')
    tr.dataset.rank=i
    tr.classList.toggle('focus',i===rank)
    tr.innerHTML='<td>'+(i+1)+'</td><td><button>'+esc(data.categories[r[1]])+'</button></td><td>'+esc(data.boroughs[r[2]])+
      '</td><td>'+r[0].slice(11,19)+'</td><td>'+pct(risk(item,method()))+'</td><td>'+outcome(r)+'</td>'
    tr.querySelector('button').onclick=()=>select(i)
    $('rows').append(tr)
  })
  $('empty').hidden=!!$('rows').children.length
}

function inspect(index){
  $('day').value=index
  const current=active(),item=days[index]
  $('prev').disabled=index===0
  $('next').disabled=index===days.length-1
  $('date').textContent=date(item.date,true)
  $('dayLabel').textContent=$('queueDate').textContent=date(item.date)
  $('intake').textContent=fmt(item.fifo.length)+' arrivals'
  $('selectedCount').textContent=current.found+' of '+current.queue.length+' selected requests were delayed.'
  $('delta').textContent=date(item.date)+' · '+current.found+' of '+item.late+' delays identified. Oldest first found '+results.fifo.daily[index].found+'.'
  const counts=data.boroughs.map(()=>0)
  for(const {row} of current.queue)counts[row[2]]++
  $('boroughs').innerHTML=counts.map((n,i)=>'<div><span>'+esc(data.boroughs[i])+'</span><b>'+n+
    '</b><div><i style="width:'+100*n/current.queue.length+'%"></i></div></div>').join('')
  for(const [i,b] of [...$('bars').children].entries())b.setAttribute('aria-current',i===index)
  $('tiles').replaceChildren(...current.queue.map(({row:r},i)=>{
    const b=document.createElement('button')
    b.title='Rank '+(i+1)+' · '+data.categories[r[1]]+' · '+outcome(r)
    b.setAttribute('aria-label',b.title)
    b.className=r[4]?'late':''
    b.onclick=()=>select(i)
    return b
  }))
  $('tiles').scrollTop=0
  table()
  const visible=$('rows').firstElementChild
  select(visible?+visible.dataset.rank:0)
}

function chart(){
  const daily=results[method()].daily
  const peak=Math.max(4,Math.ceil(Math.max(...daily.map((d,i)=>Math.max(d.found,results.fifo.daily[i].found)))/4)*4)
  $('scale').innerHTML=[0,1,2,3,4].map(i=>'<span style="bottom:'+i*25+'%">'+peak*i/4+'</span>').join('')
  $('methodLabel').textContent=policies[method()]
  $('methodLabel').nextElementSibling.hidden=method()==='fifo'
  $('dates').innerHTML=''
  $('bars').replaceChildren(...daily.map((d,i)=>{
    const b=document.createElement('button')
    b.title=date(d.date)+' · '+d.found+' delays found'
    b.setAttribute('aria-label',b.title)
    b.tabIndex=-1
    b.style.setProperty('--y',100*d.found/peak+'%')
    if(method()!=='fifo'){
      b.style.setProperty('--old',100*results.fifo.daily[i].found/peak+'%')
      b.innerHTML='<i></i>'
    }
    b.onclick=()=>inspect(i)
    if([0,15,30,45].includes(i))$('dates').insertAdjacentHTML('beforeend','<span style="left:'+100*i/daily.length+'%">'+date(d.date)+'</span>')
    return b
  }))
  inspect(day())
}

function diagnostic(){
  $('ranking').replaceChildren()
  for(const [key,stats] of Object.entries(results)){
    const block=document.createElement('div')
    block.className='rank'
    block.innerHTML='<div class="row"><button>'+policies[key]+'</button><small>'+fmt(stats.hits)+' delays · '+pct(stats.precision)+' precision</small></div>'+
      '<div class="track"><i style="width:'+100*stats.precision+'%"></i></div>'
    block.querySelector('button').onclick=()=>{$('method').value=key;render()}
    $('ranking').append(block)
  }
  const {bins,brier}=data.metrics[method()]
  $('quality').textContent=brier==null?'Arrival order has no probability estimate. Select a model to compare predicted and observed risk.':
    'All arrivals · Brier score '+brier.toFixed(3)+' (lower is better). Orange marks the average prediction. Green shows actual delays.'
  $('bins').innerHTML=bins.map((bin,i)=>bin.n?'<div class="bin" title="'+fmt(bin.n)+' requests · '+pct(bin.predicted)+' predicted"><span>'+
    i*10+'–'+(i+1)*10+'%</span><div><i style="width:'+bin.actual*100+'%"></i><em style="left:'+bin.predicted*100+'%"></em></div><span>'+pct(bin.actual)+'</span></div>':'').join('')
  const categories=coverage(data,results[method()])
  const top=categories[0]
  $('blind').textContent=top.name+' had the most missed delays. The queue selected '+fmt(top.selected)+' of '+fmt(top.total)+' requests and missed '+fmt(top.late-top.hits)+' of '+fmt(top.late)+' delays.'
  $('coverage').innerHTML=categories.map(s=>'<tr><td>'+esc(s.name)+'</td><td>'+fmt(s.total)+'</td><td>'+fmt(s.selected)+'</td><td>'+fmt(s.late)+'</td><td><b>'+fmt(s.late-s.hits)+'</b></td><td>'+signed(Math.round(s.drift*1000)/10)+' pp</td></tr>').join('')
}

function render(){
  results=Object.fromEntries(Object.keys(policies).map(key=>[key,replay(days,key,capacity())]))
  const r=results[method()]
  $('limit').textContent=capacity()
  $('export').setAttribute('aria-description',policies[method()]+' · '+capacity()+' reviews per day · All dates')
  const gain=r.hits-results.fifo.hits
  $('numbers').innerHTML=[['Reviews',fmt(r.selected),days.length+' intake days'],['Delays found',fmt(r.hits),signed(gain)+' vs. oldest first'],
    ['Precision',pct(r.precision),'Delayed among selected'],['Recall',pct(r.recall),fmt(data.test.late-r.hits)+' delays missed']].map(([name,n,detail])=>
      '<div><h3>'+name+'</h3><b>'+n+'</b><small>'+detail+'</small></div>').join('')
  if(audit)diagnostic()
  else {renderMap(data,r,results.fifo);chart()}
}
function view(showAudit){
  audit=showAudit
  $('headline').textContent=audit?'Model audit':'Delay review'
  $('desk').setAttribute('aria-pressed',!audit)
  $('audit').setAttribute('aria-pressed',audit)
  $('atlas').hidden=$('ops').hidden=audit
  $('auditView').hidden=!audit
  render()
}
$('about').onclick=()=>$('notes').showModal()
$('desk').onclick=()=>view(false)
$('audit').onclick=()=>view(true)
$('method').onchange=$('capacity').oninput=render
$('day').oninput=()=>inspect(day())
$('prev').onclick=()=>inspect(day()-1)
$('next').onclick=()=>inspect(day()+1)
$('outcome').onchange=()=>{
  table()
  const visible=$('rows').firstElementChild
  if(visible)select(+visible.dataset.rank)
}
$('export').onclick=()=>{
  const a=document.createElement('a')
  a.download='dispatch-'+method()+'-'+capacity()+'.csv'
  a.href=URL.createObjectURL(new Blob([csv(data,results[method()],method(),capacity())],{type:'text/csv'}))
  a.click()
  setTimeout(()=>URL.revokeObjectURL(a.href),3000)
}
try{
  const response=await fetch('study.json')
  if(!response.ok)throw Error()
  data=await response.json()
  days=organize(data)
  for(const [key,value] of Object.entries(policies))$('method').add(new Option(value,key))
  $('day').max=days.length-1
  $('day').value=0
  $('range').textContent=fmt(data.test.n)+' requests · '+date(data.test.start)+' – '+date(data.test.end)+', 2025 · Historical replay'
  $('sample').textContent='Trained on '+fmt(data.train.n)+' requests through March 24. After a seven-day gap, evaluated on '+fmt(data.test.n)+' requests. '+fmt(data.test.missing)+' have no recorded closure. Extracted '+data.extracted+'.'
  render()
  $('notice').hidden=true
  $('content').hidden=$('export').disabled=false
}catch{
  $('notice').textContent='Unable to read the verified study. Restore the snapshot and reload.'
}
