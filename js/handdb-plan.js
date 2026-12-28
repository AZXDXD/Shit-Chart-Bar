// Browser port of HandDB's UGC v8 planner. Positions are measured in 16 lanes.
const types={t:'TAP',x:'EX TAP',f:'FLICK',s:'SLIDE',h:'HOLD',H:'AIR HOLD',S:'AIR SLIDE'};
const names=['拇指','食指','中指','無名指','小指'];
const offsets=[1.95,1.03,.1,-.8,-1.55], penalty=[.8,0,.06,.42,.8];
const round=t=>Math.round(t*1e5)/1e5;
function bounds(v){
  const left=parseInt(v[1],36),width=parseInt(v[2],36);
  if(!(width>0 && left+width<=16))throw Error('音符超出 16 欄');
  return {x:left+width/2,width};
}
export function parseUGC(text){
  const headers=new Map(), raw=[];
  for(const line of text.replace(/^\uFEFF/,'').split(/\r?\n/)){
    if(line.startsWith('@')){
      const [k,...v]=line.split('\t');
      if(['@BEAT','@BPM','@VER','@TICKS','@BGMOFS'].includes(k)){
        if(headers.has(k))throw Error('目前不支援變速或變拍譜面');
        headers.set(k,v);
      }
    }
    if(!line.startsWith('#'))continue;
    const node=/^#(\d+)>([sc]\w*)$/.exec(line);
    if(node){
      const prev=raw.at(-1),dt=+node[1];
      if(!prev || dt<(prev.nodes.at(-1)?.dt??0))throw Error('延伸節點順序錯誤');
      const {x,width}=node[2].length>=3?bounds(node[2]):prev.nodes.at(-1)??prev;
      prev.nodes.push({dt,x,width});
      continue;
    }
    const m=/^#(\d+)'(\d+):([txfhsaHS]\w{2,}|C.+)$/.exec(line);
    if(!m)throw Error('目前無法解析這種 UGC 音符');
    const code=m[3],k=code[0];
    if(k==='C'){raw.push({skip:true,nodes:[]});continue}
    const kind=k==='a'?({D:'AIR DOWN',U:'AIR UP'}[code[3]]||'AIR'):types[k];
    raw.push({bar:+m[1],tick:+m[2],kind,ground:'txfhs'.includes(k),...bounds(code),nodes:[]});
  }
  const bpm=Number(headers.get('@BPM')?.[1]),tpq=Number(headers.get('@TICKS')?.[0]),offset=Number(headers.get('@BGMOFS')?.[0]??0);
  if(headers.get('@VER')?.join()!=='8'||headers.get('@BEAT')?.join()!=='0,4,4'||!/^0('0)?$/.test(headers.get('@BPM')?.[0])||![bpm,tpq,offset].every(Number.isFinite)||bpm<=0||tpq<=0)
    throw Error('目前支援 UGC v8、固定 BPM、4/4 拍');
  const scale=60/bpm/tpq;
  const events=raw.filter(e=>!e.skip).map((e,i)=>{
    const time=(e.bar*4*tpq+e.tick)*scale-offset;
    const path=e.nodes.map(n=>[round(time+n.dt*scale),n.x]);
    const end=path.at(-1)?.[0]??round(time);
    if(!Number.isFinite(end)||time< -30||end>1800)throw Error('時間範圍超出支援限制');
    return {id:i+1,time_s:round(time),end_s:end,kind:e.kind,x:e.x,width:e.width,ground:e.ground,path,widths:e.nodes.map(n=>n.width)};
  }).sort((a,b)=>a.time_s-b.time_s);
  if(!events.length||events.length>50000)throw Error('無可用音符或譜面過大');
  return events;
}
function center(e,t){
  let a=e.time_s,x=e.x;
  for(const [b,y] of e.path){
    if(t<b)return x+(y-x)*(t-a)/(b-a);
    a=b;x=y;
  }
  return x;
}
function combinations(list,n){
  if(!n)return [[]];
  return list.flatMap((k,i)=>combinations(list.slice(i+1),n-1).map(rest=>[k,...rest]));
}
function chooseFingers(busy,taps,hand,t,old){
  if(!taps.length)return [[],0];
  const used=busy.filter(r=>r.e.ground&&r.f!=null);
  const free=(hand?[0,1,2,3,4]:[4,3,2,1,0]).filter(v=>!used.some(r=>r.f===v));
  if(taps.length>free.length)return [free,100];
  const sign=1-2*hand;
  let best=[],score=Infinity;
  for(const combo of combinations(free,taps.length)){
    const aims=used.map(r=>center(r.e,t)-sign*offsets[r.f]).concat(taps.map((e,i)=>e.x-sign*offsets[combo[i]]));
    const mean=aims.reduce((a,b)=>a+b,0)/aims.length;
    const cost=.35*aims.reduce((s,a)=>s+(a-mean)**2,0)+.11*Math.abs(mean-old)+combo.reduce((s,k)=>s+penalty[k],0);
    if(cost<score){best=combo;score=cost}
  }
  return [best,.45*score];
}
export function plan(events){
  const groups=new Map();
  for(const e of events){
    if(!groups.has(e.time_s))groups.set(e.time_s,[]);
    groups.get(e.time_s).push(e);
  }
  let beam=[{cost:0,w:[4,12],last:[-1e8,-1e8],locks:[],rows:[]}];
  for(const [t,notes] of groups){
    notes.sort((a,b)=>a.x-b.x);
    if(notes.length>32)throw Error('同時音符數過多');
    const opts=new Map(),n=notes.length;
    const choices=n<=6?Array.from({length:1<<n},(_,mask)=>notes.map((_,i)=>mask>>(n-1-i)&1)):
      [0,...notes.map(e=>e.x),17].flatMap(c=>[0,1,2,3].map(k=>notes.map(e=>+(e.x>=c)^(k&1)^(!e.ground&&(k>>1)))));
    for(const old of beam){
      const live=old.locks.filter(r=>r.e.end_s>t);
      if(live.length>32)throw Error('持續音符過多');
      const prev=old.w.map((x,h)=>{const r=old.locks.find(r=>r.h===h);return r?center(r.e,t):x});
      for(const assign of choices){
        let cost=old.cost;
        const w=[...prev],last=[...old.last],flags=new Set(),rows=notes.map((e,i)=>({e,h:assign[i]}));
        for(const h of [0,1]){
          const busy=live.filter(r=>r.h===h),fresh=rows.filter(r=>r.h===h);
          const active=busy.concat(fresh),floor=active.filter(r=>r.e.ground),air=active.filter(r=>!r.e.ground);
          if(!active.length)continue;
          if(air.length&&floor.length){
            if(busy.length){cost+=250;flags.add('抬手與持續觸控衝突')}
            else if(air.some(r=>floor.every(q=>Math.abs(q.e.x-r.e.x)>2.5))){cost+=18;flags.add('同手空地分離')}
          }
          const xs=(floor.length?floor:air).map(r=>center(r.e,t)),span=Math.max(...xs)-Math.min(...xs);
          if(span>5){cost+=12*(span-5)**2;flags.add('跨度偏大')}
          const p=(Math.max(...xs)+Math.min(...xs))/2,d=Math.abs(p-prev[h]),dt=Math.max(.035,t-last[h]);
          w[h]=p;last[h]=t;cost+=.39*d+.018*d*d/dt+.023*(p-4-8*h)**2+.11*span;
          if(d/dt>49)flags.add('快速位移');
          if(fresh.length&&dt<.105&&!busy.length)cost+=.8;
          for(const {e} of fresh)if(!e.ground){
            for(const r of old.locks)if(r.e.end_s===t&&!r.e.ground&&r.h!==h&&Math.abs(center(r.e,t)-e.x)<1.1)cost+=16;
            if(notes.some(q=>q.ground&&Math.abs(q.x-e.x)<.6)&&!floor.some(q=>Math.abs(q.e.x-e.x)<.6))cost+=3;
          }
          const taps=fresh.filter(r=>r.e.ground);
          const [pick,score]=chooseFingers(busy,taps.map(r=>r.e),h,t,old.w[h]);
          cost+=score;if(pick.length<taps.length)flags.add('指位不足');
          taps.forEach((r,i)=>r.f=pick[i]);
        }
        const cross=w[0]>w[1]+.5;
        if(cross)cost+=.68+(old.w[0]<=old.w[1]+.5?2.6:0);
        for(const {e,h} of rows)if(e.ground){
          const near=old.rows.filter(r=>r.e.ground).map(r=>[Math.abs(center(r.e,t)-e.x),r]).sort((a,b)=>a[0]-b[0])[0];
          if(near&&near[1].h!==h&&near[0]<=.7&&t-near[1].e.time_s>=.14)cost+=.95;
        }
        if([0,1].every(h=>rows.some(r=>r.h===h&&r.e.ground)))cost+=.62*Math.max(0,2.5-Math.abs(w[1]-w[0]))**2;
        const locks=live.concat(rows.filter(r=>r.e.end_s>t)),key=JSON.stringify([w,last,locks.map(r=>[r.e.id,r.h,r.f])]);
        if(!opts.has(key)||opts.get(key).cost>cost)opts.set(key,{cost,w,last,locks,rows,cross,review:[...flags].join('、'),parent:old});
      }
    }
    beam=[...opts.values()].sort((a,b)=>a.cost-b.cost).slice(0,12);
  }
  const result=[];
  for(let it=beam[0];it;it=it.parent)for(const {e,h,f} of it.rows)
    result.push({...e,hand:'LR'[h],finger:e.ground?names[f]??'待查':'整手',cross:it.cross,review:it.review});
  return result.sort((a,b)=>a.time_s-b.time_s||a.id-b.id);
}


