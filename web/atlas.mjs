import {boundaries} from './boroughs.mjs?v=4'
import {allocation} from './queue.mjs?v=4'

const pins={
  Manhattan:[390,179,183,113],Bronx:[530,100,675,55],
  Brooklyn:[423,317,391,409],Queens:[613,230,704,326],
  'Staten Island':[184,397,134,297]
}
const fmt=n=>n.toLocaleString('en-US')
const map=document.getElementById('districts')
const legend=document.getElementById('areaList')
const metric=document.getElementById('measure')
const labels={selected:'Reviews',missed:'Missed delays',intake:'Requests'}
let areas,selected='Brooklyn'

function show(name){
  selected=name
  const a=areas.find(place=>place.name===name)
  const gap=a.found-a.baseline
  document.getElementById('areaName').textContent=name
  document.getElementById('areaStat').innerHTML=`<span>${fmt(a.selected)} reviewed from ${fmt(a.intake)} requests</span>
    <div class="holdout"><b>${fmt(a.found)}</b> of ${fmt(a.delays)} delays found</div>
    <div class="fraction"><i style="width:${a.delays?100*a.found/a.delays:0}%"></i></div>
    <p>${gap>0?'+':''}${fmt(gap)} vs. oldest first in this group. ${fmt(a.missed)} delays missed.</p>`
  for(const el of map.querySelectorAll('[data-area]'))el.classList.toggle('chosen',el.dataset.area===name)
  for(const b of legend.children)b.setAttribute('aria-pressed',b.dataset.area===name)
}

function paint(){
  const key=metric.value
  const total=areas.reduce((sum,a)=>sum+a[key],0)
  document.getElementById('mapKey').textContent=labels[key]+' by borough'
  const high=Math.max(1,...areas.map(a=>a[key]))
  for(const [i,a] of areas.entries()){
    const amount=a[key]
    const path=document.getElementById('area'+i)
    if(path){
      path.style.setProperty('--strength',amount/high)
      path.querySelector('title').textContent=a.name+' · '+labels[key]+' '+fmt(amount)
      document.getElementById('tag'+i).querySelector('.count').textContent=fmt(amount)
    }
  }
  legend.innerHTML=areas.map(a=>{
    const share=total?100*a[key]/total:0
    const value=total?(share>0&&share<.05?'&lt;0.1':share.toFixed(1))+'%':'N/A'
    const count=a.name+' · '+fmt(a[key])+' '+labels[key].toLowerCase()
    return `<button data-area="${a.name}" title="${count}" aria-label="${count}, ${value}"><span>${a.name}</span><i><em style="width:${share}%"></em></i><b>${value}</b></button>`
  }).join('')
  show(selected)
}

export function renderMap(data,result,baseline){
  if(data.boroughs.some(b=>b!=='Unspecified'&&!Object.hasOwn(pins,b)))throw Error('Unknown borough')
  areas=allocation(data,result,baseline)
  if(!map.childElementCount){
    const shapes=[],tags=[],bases=[]
    areas.forEach(({name},i)=>{
      if(!boundaries[name])return
      const [x,y,lx,ly]=pins[name]
      bases.push(`<use href="#land${i}" data-area="${name}" class="baseplate"/>`)
      shapes.push(`<g data-area="${name}" id="area${i}" class="district"><title></title>
        <path id="land${i}" d="${boundaries[name]}" fill-rule="evenodd"/>
        <use href="#land${i}" fill="url(#hatch)" stroke="#ffffe3" stroke-width="1.25"/></g>`)
      tags.push(`<g data-area="${name}" class="tag" id="tag${i}">
        <path d="M${x} ${y}L${(lx+x)/2} ${ly}H${lx}" stroke="#193f37" stroke-width="1.8" fill="none"/>
        <circle cx="${x}" cy="${y}" r="7" stroke="#fff" stroke-width="3"/>
        <g transform="translate(${lx} ${ly})"><rect x="-78" y="-30" width="156" height="62" rx="8"/>
        <text y="-7">${name}</text><text y="21" class="count"></text></g></g>`)
    })
    map.innerHTML='<g class="landforms">'+bases.join('')+shapes.join('')+'</g>'+tags.join('')
    map.onclick=e=>{const el=e.target.closest('[data-area]');if(el)show(el.dataset.area)}
    legend.onclick=e=>{const el=e.target.closest('button');if(el)show(el.dataset.area)}
    metric.onchange=paint
  }
  paint()
}
