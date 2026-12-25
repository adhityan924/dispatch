export const policies={logit:'Logistic regression',boost:'Boosted trees',group:'Problem rate',fifo:'Oldest first'}
const columns={group:5,logit:6,boost:7}
export const risk=(item,method)=>method==='fifo'?null:item.row[columns[method]]
const late=items=>items.reduce((sum,item)=>sum+item.row[4],0)

export function organize(data){
  const days=[]
  let last=''
  if(data.rows.length!==data.test.n||!data.rows.length)throw Error('Incomplete data')
  data.rows.forEach((row,i)=>{
    const [time,category,borough,hours,delay]=row
    if(time<last||!data.categories[category]||!data.boroughs[borough]||
      (hours!==null&&(!Number.isFinite(hours)||hours<0))||delay!==Number(hours===null||hours>168)||
      row.length!==8||row.slice(5).some(n=>!Number.isFinite(n)||n<0||n>1))throw Error('Invalid observation')
    const date=time.slice(0,10)
    if(date!==last.slice(0,10))days.push({date,fifo:[]})
    last=time
    days.at(-1).fifo.push({id:i+1,row})
  })
  for(const day of days){
    day.late=late(day.fifo)
    for(const [key,column] of Object.entries(columns)){
      day[key]=[...day.fifo].sort((a,b)=>b.row[column]-a.row[column]||a.id-b.id)
    }
  }
  if(days.reduce((s,d)=>s+d.late,0)!==data.test.late)throw Error('Incomplete outcomes')
  return days
}

export function replay(days,method,capacity){
  if(!Object.hasOwn(policies,method)||!Number.isInteger(capacity)||capacity<=0)throw Error('Invalid settings')
  let selected=0,hits=0,delays=0
  const daily=days.map(day=>{
    const queue=day[method].slice(0,capacity),found=late(queue)
    selected+=queue.length
    hits+=found
    delays+=day.late
    return {date:day.date,queue,found}
  })
  return {daily,selected,hits,precision:hits/selected,recall:delays?hits/delays:null}
}

export function coverage(data,selected){
  const stats=data.categories.map((name,i)=>({name,late:0,hits:0,selected:0,total:0,drift:data.drift[i].test-data.drift[i].train}))
  for(const r of data.rows){
    const s=stats[r[1]]
    s.total++
    s.late+=r[4]
  }
  for(const day of selected.daily)for(const {row} of day.queue){
    const s=stats[row[1]]
    s.selected++
    s.hits+=row[4]
  }
  return stats.filter(s=>s.total).sort((a,b)=>(b.late-b.hits)-(a.late-a.hits))
}

export function csv(data,selected,method,capacity){
  const cell=s=>'"'+String(s).replaceAll('"','""')+'"'
  const lines=['policy,daily_limit,rank,case,created_nyc,problem,borough,risk,hours_to_close,delayed']
  for(const {queue} of selected.daily)queue.forEach((item,i)=>{
    const [when,c,b,hours,delay]=item.row
    lines.push([method,capacity,i+1,item.id,when,cell(data.categories[c]),cell(data.boroughs[b]),risk(item,method),hours,delay].join(','))
  })
  return lines.join('\r\n')+'\r\n'
}

export function allocation(data,study,baseline){
  const areas=data.boroughs.map(name=>({name,intake:0,selected:0,delays:0,found:0,baseline:0}))
  for(const row of data.rows){
    const place=areas[row[2]]
    place.intake++
    place.delays+=row[4]
  }
  for(const day of study.daily)for(const {row} of day.queue){
    areas[row[2]].selected++
    areas[row[2]].found+=row[4]
  }
  for(const day of baseline.daily)for(const {row} of day.queue)areas[row[2]].baseline+=row[4]
  for(const area of areas)area.missed=area.delays-area.found
  return areas
}
