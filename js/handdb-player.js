export function startSimulation(events,title,videoID,sound,chartKey,authorMs,confirmSync){


"use strict";
const $=s=>document.querySelector(s),canvas=$('#hands canvas'),g=canvas.getContext('2d'),bytes=s=>Uint8Array.from(atob(s),x=>x.charCodeAt(0)),colors=['#304459','#70f3d1','#ffac73','#eda0ff'],slider=$('[type=range]');
let room=true,roomReady=false;
const backdrop=new Image();
backdrop.onload=()=>{roomReady=true;draw();placeVideo()};
backdrop.onerror=()=>{room=false;placeVideo();msg('房間載入失敗，已切換至一般視角');draw()};
backdrop.src=new URL('../assets/handdb-desk.svg',import.meta.url).href;
// V11.1 Player camera, 30 mm lens, 36 mm sensor. Relative to slider centre.
const norm112=Math.hypot(.78,.42),co=.78/norm112,si=.42/norm112;
function project(x,y,z){
 const dy=.665+(1.5-y)*.033,dz=.458-z*.033,d=dy*co+dz*si;
 return [600+37*(x-8)/d,337.5+1000*(dz*co-dy*si)/d,z];
}
function falloff(c,x,y,r,col,a){
 const q=c.createRadialGradient(x,y,0,x,y,r);
 q.addColorStop(0,col);q.addColorStop(.48,col+'96');q.addColorStop(1,col+'00');
 c.save();c.globalAlpha=a;c.fillStyle=q;c.fillRect(x-r,y-r,2*r,2*r);c.restore()
}
function deskShadows(){
 g.save();g.beginPath();g.rect(0,389,1200,174);g.clip();
 for(let h=0;h<2;h++){
  const base=f*126+h*63;
  for(let n of [0,5,9,13,17,4,8,12,16,20]){
   let j=base+3*n,z=P[j+2]/100,x=P[j]/100,y=P[j+1]/100;
   let [u,v]=project(x-.13*z,y+.08*z,0);
   let r=(n===0?77:n%4?43:19)+z*9;
   falloff(g,u,v,r,'#201323',.42/(1+z*1.6))
  }
 }
 g.restore()
}
function forearm113(h,w,arm){
 let dx=arm[0]-w[0],dy=arm[1]-w[1],len=Math.hypot(dx,dy);
 g.save();g.translate(w[0],w[1]);g.rotate(-Math.atan2(dx,dy));
 let r=room&&roomReady?46:47;
 let c=g.createLinearGradient(-r,0,r,0);
 for(let [p,k] of [[0,'#ab6252'],[.16,'#cf876d'],[.52,'#edac8e'],[.78,'#f3b79b'],[1,'#cc826a']])c.addColorStop(p,k);
 g.fillStyle=c;g.beginPath();g.moveTo(-r*.86,-23);g.quadraticCurveTo(-r,len*.55,-r*1.28,len);
 g.lineTo(r*1.28,len);g.quadraticCurveTo(r,len*.55,r*.86,-23);g.closePath();g.fill();
 g.restore()
}
function bounce113(ctx,pts,led,s){
 ctx.save();ctx.scale(s,s);ctx.globalCompositeOperation='source-atop';
 for(let h=0;h<2;h++)for(let n=4;n<=20;n+=4){
  let [x,y,z]=pts[h][n],lane=Math.floor(P[f*126+h*63+n*3]/100);
  if(z>1.4)continue;
  let hit=led[lane]||led[lane-1]||led[lane+1];
  if(hit)falloff(ctx,x,y+9,35,colors[hit],.53/(1+z*2))
 }
 ctx.restore()
}


function scene112(led){
 g.drawImage(backdrop,0,0,1200,675);
 if(!eco){
 g.save();g.shadowBlur=32;g.shadowColor='#80cfffaa';g.fillStyle='#86d2ff';g.globalAlpha=.42;g.fillRect(437,65,326,182);g.restore();
 falloff(g,600,258,171,'#8bceff',.18)
 }
 const source=src==='file'&&video.readyState>=2?video:roll;
 if(src!=='youtube' && (src==='notes'||source===video)){
  const w=source.videoWidth||source.width,h=source.videoHeight||source.height;
  if(w&&h)for(let i=0;i<32;i++){
   let y=61+i*5.88,x=429+i*.36;
   g.drawImage(source,0,h*i/32,w,h/32,x,y,1200-2*x,6.4)
  }
 }else{
  g.save();g.textAlign='center';g.font='bold 25px system-ui';g.fillStyle='#e5faff';g.fillText('HANDDB   /   LIVE',600,144);
  g.font='22px monospace';g.fillStyle='#70f3d1';g.fillText(stamp(f),600,186);g.restore()
 }
 function panel(i,back,front,col,z){
  g.fillStyle=col;g.beginPath();
  for(const [x,y] of [[i+.025,back],[i+.975,back],[i+.975,front],[i+.025,front]]){
   let p=project(x,y,z);g.lineTo(p[0],p[1])
  }g.closePath();g.fill()
 }
 g.save();
 led.forEach((v,i)=>{
  let c=colors[v&3];
  if(v){g.globalAlpha=.86;panel(i,-.54,3.54,c,0);g.globalAlpha=1}
  g.shadowColor=c;g.shadowBlur=v&&!eco?12:0;panel(i,3.62,3.95,v?c:'#526573',.03);g.shadowBlur=0;
 });
 g.restore()
}
$('#room').onclick=()=>{room=!room;expanded=false;draw();placeVideo()};
$('#focus').onclick=()=>{let a=$('#stage').classList.toggle('focus');$('#focus').textContent=a?'顯示譜面':'放大手元';$('#focus').setAttribute('aria-pressed',a);$('#layout').disabled=a};

let f=0,N=480,P=new Int16Array(N*126),M=new Uint8Array(N*10),L=new Uint8Array(N*16),mode=0,bone=false,playing=false,start=0;
function line(a,b,w,c){g.beginPath();g.moveTo(a[0],a[1]);g.lineTo(b[0],b[1]);g.lineWidth=w;g.strokeStyle=c;g.lineCap='round';g.stroke()}
function segment(a,b,w){line(a,b,w,'#cb8b71');line(a,b,w*.92,'#e6a98a')}
let eco=false,mesh101=null;
$('.skin101').hidden=true;
$('.diag101').textContent='標準手型';
function tryHands101(){return false}
const fingerNames=['拇指','食指','中指','無名指','小指'],rest=[[0,0,0],[32,25,-5],[54,45,-5],[72,65,-4],[86,85,-4],[27,78,0],[37,118,0],[43,143,0],[48,162,0],[0,80,0],[0,123,0],[0,150,0],[0,171,0],[-21,75,0],[-31,112,0],[-38,137,0],[-44,158,0],[-36,65,0],[-54,89,0],[-65,105,0],[-75,118,0]];
const clamp=(x,a,b)=>Math.min(b,Math.max(a,x)),smooth=x=>x*x*(3-2*x),fr=s=>Math.round(60*s),mix=(x,y,t)=>x+(y-x)*t;
function curve(keys,n,home,lead=24){
 const out=new Float32Array(n);out.fill(home);
 if(!keys.length)return out;
 let [a,x]=keys[0];out.fill(x,0,a+1);
 for(let i=1;i<keys.length;i++){
 let [b,y]=keys[i],start=Math.max(a,b-lead);
 out.fill(x,a,start+1);
 for(let k=start+1;k<=b;k++)out[k]=mix(x,y,b-start<5?(k-start)/(b-start):smooth((k-start)/(b-start)));
 a=b;x=y}
 out.fill(x,a);return out
}
function blur(a,r){return a.map((_,i)=>{let v=0,w=0;for(let j=-r;j<=r;j++){let k=r+1-Math.abs(j);v+=k*a[clamp(i+j,0,a.length-1)];w+=k}return v/w})}
function motion(events){
 if(!Array.isArray(events)||!events.length||events.length>50000)throw Error('缺少有效的 V10.2 events');
 let n=0,work=0;
 for(const e of events){
 if(!['L','R'].includes(e.hand)||!['TAP','EX TAP','HOLD','FLICK','SLIDE','AIR','AIR UP','AIR HOLD','AIR DOWN','AIR SLIDE'].includes(e.kind)||![e.x,e.time_s,e.end_s].every(Number.isFinite)||e.x<0||e.x>16||e.time_s< -30||e.end_s<e.time_s||e.end_s>1800||!Array.isArray(e.path))throw Error('事件格式錯誤');
 let t=e.time_s;for(const [a,b] of e.path){if(!Number.isFinite(a)||!Number.isFinite(b)||a<t||a>e.end_s+.001||b<0||b>16)throw Error('節點格式錯誤');t=a}
 work+=fr(e.end_s-e.time_s)+e.path.length+6;n=Math.max(n,fr(e.end_s)+55)}
 if(n<55||work>1500000)throw Error('時間或事件總長超出範圍');
 const p=new Int16Array(n*126),m=new Uint8Array(n*10),l=new Uint8Array(n*16),info=Array.from({length:n},()=>[[],[]]),review=new Set(),crosses=[],airDown=[],jumps=[],warnings=new Set();
 let hand=[];
 for(let h=0;h<2;h++){
 let sign=h?-1:1,off=[1.95,1.03,.1,-.8,-1.55].map(x=>x*sign);
 let floor=Array.from({length:n},()=>[]),air=Array.from({length:n},()=>[]),z=new Float32Array(n);
 const landings=new Set(events.filter(e=>e.hand==='LR'[h]&&e.kind==='AIR DOWN').map(e=>fr(e.time_s)));
 for(let e of events){
 if(e.hand!=='LR'[h]||e.end_s<0)continue;
 let a=Math.max(0,fr(e.time_s)),b=Math.max(a,fr(e.end_s)),up=e.kind.startsWith('AIR'),down=e.kind==='AIR DOWN';
 jumps.push(a);
 if(e.review)review.add(a);if(down)airDown.push(a);
 if(up){
 let from=down?a-19:a,to=down?a:b>a?b:a+11;
 let land=null;
 for(let d of landings)if(d>=a&&d<=to&&(land===null||d<land))land=d;
 for(let k=Math.max(0,from);k<=Math.min(n-1,to+12);k++){
 let r=down?clamp((a-k)/10,0,1)*clamp((k-from)/9,0,1):Math.min(clamp((k-a)/8,0,1),clamp((to+12-k)/12,0,1));
 if(!down){
 if(land!==null)r*=smooth(clamp((land-k)/9,0,1))
 }
 z[k]=Math.max(z[k],smooth(r)*2.75);if((k<a||k>b)&&r>.05)info[k][h].push(e.kind)}
 }
 let path=[[e.time_s,e.x],...e.path],j=0;
 let stop=b>a?b:up?a:a+3;
 for(let k=a;k<=stop;k++){
 let t=clamp(k/60,e.time_s,e.end_s);if(k===b&&b>a)t=e.end_s;
 while(j+1<path.length&&path[j+1][0]<=t)j++;
 let [tt,x]=path[j],next=path[j+1];if(next)x=mix(x,next[1],(t-tt)/(next[0]-tt));
 if(e.kind==='FLICK')x=clamp(x+sign*(k-a)*.18,.01,15.99);
 if(up){air[k].push(x);info[k][h].push(e.kind);continue}
 let i=fingerNames.indexOf(e.finger);
 if(i<0||floor[k].some(q=>q.i===i)){
 let free=[1,2,3,0,4].find(v=>!floor[k].some(q=>q.i===v));
 warnings.add(k);if(free===undefined)continue;i=free}
 let w=e.width;
 if(e.kind==='SLIDE'){
 let wa=j?e.widths?.[j-1]:w,wb=e.widths?.[j];
 w=Number.isFinite(wa)&&(!next||Number.isFinite(wb))?(next?mix(wa,wb,(t-tt)/(next[0]-tt)):wa):1
 }
 floor[k].push({x,i,width:Number.isFinite(w)?clamp(w,1,16):1});info[k][h].push(fingerNames[i]+' '+e.kind);
 m[k*10+h*5+i]=1;
 }}
 let wristKeys=[],fkeys=off.map(()=>[]),lift=blur(z,1);
 const dist=new Float32Array(n).fill(100);
 for(let k=0;k<n;k++){
 let q=floor[k],xs=q.length?q.map(o=>o.x-off[o.i]):air[k];
 if(xs.length){
 let aim=(Math.min(...xs)+Math.max(...xs))/2;
 if(!q.length)aim=mix(aim,h?12:4,.39);
 wristKeys.push([k,aim])}
 if(q.length){dist[k]=0;if(lift[k]>.65)warnings.add(k)}
 else if(k)dist[k]=dist[k-1]+1;
 for(let o of q)fkeys[o.i].push([k,o])
 }
 for(let k=n-2;k>=0;k--)dist[k]=Math.min(dist[k],dist[k+1]+1);
 for(let k=0;k<n;k++)lift[k]*=smooth(clamp(dist[k]/7,0,1));
 // Preserve exact contact frames while anticipating the next change of direction.
 let wx=blur(blur(curve(wristKeys,n,h?12:4,29),3),2);
 for(let pass=0;pass<2;pass++){
 for(let k=1;k<n;k++)wx[k]=clamp(wx[k],wx[k-1]-.73,wx[k-1]+.73);
 for(let k=n-2;k>=0;k--)wx[k]=clamp(wx[k],wx[k+1]-.73,wx[k+1]+.73)}
 wx=blur(wx,2);
 hand.push({wx,lift,floor,sign,off,fkeys,dist,over:new Float32Array(n)})
 }
 // Decide which hand goes over for an entire encounter, including the entry and exit.
 const [left,right]=hand;
 for(let k=0;k<n;){
 if(Math.abs(left.wx[k]-right.wx[k])>=3.6){k++;continue}
 let a=k,vote=0;
 while(k<n&&Math.abs(left.wx[k]-right.wx[k])<3.6){
 vote+=clamp(left.dist[k],0,8)-clamp(right.dist[k],0,8)+3*(left.lift[k]-right.lift[k]);k++}
 let top=vote>0?left:right;
 for(let t=a;t<k;t++){
 let gap=right.wx[t]-left.wx[t],tight=smooth(clamp((3.6-Math.abs(gap))/2,0,1));
 top.over[t]=tight;
 // Move idle palms out of the way without changing an assigned contact.
 if(gap>=0){
 let push=Math.max(0,2.85-gap)*.57*smooth(clamp(gap/1.5,0,1));
 left.wx[t]-=push*clamp(left.dist[t]/7,0,1);
 right.wx[t]+=push*clamp(right.dist[t]/7,0,1)
 }}
 }
 for(let H of hand){
 H.over=blur(H.over,3);H.wx=blur(H.wx,1);
 for(let t=1;t<n;t++)H.wx[t]=clamp(H.wx[t],H.wx[t-1]-.76,H.wx[t-1]+.76);
 H.wx=blur(H.wx,1);
 H.fingers=H.fkeys.map((keys,i)=>{
 const goal=new Float32Array(n),weight=new Float32Array(n),rise=new Float32Array(n),before=new Int32Array(n).fill(-1),after=new Int32Array(n).fill(n);
 for(let [t,o] of keys){
 let margin=o.width/2-.14,home=H.wx[t]+H.off[i];
 goal[t]=clamp(mix(o.x,home,.92),Math.max(.08,o.x-margin),Math.min(15.92,o.x+margin));
 before[t]=after[t]=t
 }
 for(let k=1;k<n;k++)if(before[k]<0)before[k]=before[k-1];
 for(let k=n-2;k>=0;k--)if(after[k]===n)after[k]=after[k+1];
 for(let k=0;k<n;k++){
 if(before[k]===k){weight[k]=1;continue}
 let a=before[k],b=after[k],d=a<0?99:k-a,e=b===n?99:b-k;
 let release=1-smooth(clamp(d/9,0,1)),prep=1-smooth(clamp(e/11,0,1));
 weight[k]=Math.max(release,prep);
 let home=H.wx[k]+H.off[i];
 if(d<=12&&e<=12)goal[k]=mix(goal[a],goal[b],smooth(d/(d+e)));
 else goal[k]=d<e&&a>=0?goal[a]:b<n?goal[b]:home;
 rise[k]=.32*Math.sin(Math.PI*clamp(d/8,0,1))+.22*Math.sin(Math.PI*clamp(e/10,0,1))
 }
 // Smooth only in-flight positions, keeping all contact keyframes exact.
 for(let k=0;k<n;k++)goal[k]=mix(H.wx[k]+H.off[i],goal[k],weight[k]);
 for(let pass=0;pass<3;pass++){
 let temp=goal.slice();
 for(let k=1;k<n-1;k++)if(before[k]!==k)goal[k]=(temp[k-1]+temp[k]*2+temp[k+1])*.25
 }
 return {goal,weight,rise}
 })
 }
 let crossed=false;
 for(let k=0;k<n;k++){
 let diff=left.wx[k]-right.wx[k],cross=diff>.45;
 if(cross&&!crossed)crosses.push(k);crossed=cross;
 for(let h=0;h<2;h++){
 let {wx,lift,floor,sign,off,fingers,over,dist}=hand[h],a=k*126+h*63;
 let speed=(wx[Math.min(n-1,k+2)]-wx[Math.max(0,k-2)])*.25;
 let raise=lift[k],clearance=over[k],idle=smooth(clamp(dist[k]/8,0,1));
 let wz=1.02+raise+clearance*(.89+.38*idle)+.15*idle+Math.abs(speed)*.23,wy=5.10+.31*clearance+.12*idle;
 let put=(j,x,y,z)=>{let v=a+j*3;p[v]=Math.round(100*x);p[v+1]=Math.round(100*y);p[v+2]=Math.round(100*z)};
 put(0,wx[k]-.31*speed,wy,wz);
 let lastTip=null;
 for(let i=0;i<5;i++){
 let j=1+i*4,base=rest[j],bx=wx[k]+sign*base[0]*.031,by=wy-base[1]*.030,bz=wz+base[2]*.03-.05;
 put(j,bx,by,bz);
 let finger=fingers[i],weight=finger.weight[k],touch=!!m[k*10+h*5+i];
 let tx=finger.goal[k]+(1-weight)*speed*.12;
 if(!touch&&lastTip!==null&&sign*(lastTip-tx)<.49)tx+=sign*clamp(lastTip-sign*.49-tx,-.24,.24)*sign*(1-weight);
 lastTip=tx;
 let ty=mix(wy-[2.65,4.55,4.8,4.3,3.5][i],i===0?2.48:1.28+.15*Math.abs(i-2),weight);
 let spanX=Math.abs(tx-bx);
 if(spanX>[1.98,2.03,2.13,1.97,1.6][i]&&touch)warnings.add(k);
 let coupling=.075*((fingers[i-1]?.weight[k]||0)+(fingers[i+1]?.weight[k]||0));
 let tz=touch?.16:Math.max(.23,mix(wz-.32+.055*Math.abs(i-2),.16,weight)+finger.rise[k]-coupling*(1-weight));
 let reach=[2.64,2.78,2.86,2.66,2.05][i];
 let maxY=Math.sqrt(Math.max(.15,reach**2-(tx-bx)**2-(tz-bz)**2));
 ty=clamp(Math.max(ty,by-maxY),.12,2.86);
 let extent=Math.hypot(tx-bx,ty-by,tz-bz);
 if(extent>reach*1.25&&touch)warnings.add(k);
 let arch=clamp(.16+.34*Math.sqrt(Math.max(0,reach*reach-extent*extent))+.12*weight,.18,.79);
 for(let r=1;r<=3;r++){
 let t=(i===0?[.38,.74,1]:[.46,.76,1])[r-1],bend=arch*Math.sin(Math.PI*t);
 put(j+r,mix(bx,tx,t),mix(by,ty,t)-bend*.22,mix(bz,tz,t)+bend)}
 }
 }}

 // Compare opposite fingers and ease the idle one away from a close approach.
 const avoid=Array.from({length:10},()=>new Float32Array(n));
 for(let k=0;k<n;k++){
 for(let i=0;i<5;i++)for(let j=5;j<10;j++){
 let a=k*126+(i+1)*12,b=k*126+63+(j-4)*12;
 let dx=p[a]-p[b],dy=p[a+1]-p[b+1],dz=p[a+2]-p[b+2];
 if(Math.abs(dx)>68||Math.abs(dy)>68||Math.abs(dz)>65)continue;
 let d=Math.hypot(dx,dy,dz);if(d>=67)continue;
 let u=m[k*10+i],v=m[k*10+j];
 if(u&&v)continue;
 let id=u?j:v?i:dz>0?i:j;
 avoid[id][k]=Math.max(avoid[id][k],(.68-d/100)*1.4)
 }}
 for(let i=0;i<10;i++){
 let shift=blur(avoid[i],2);
 for(let k=0;k<n;k++){
 if(m[k*10+i]||!shift[k])continue;
 let a=k*126+(i<5?0:63)+(i%5+1)*12;
 for(let j=0;j<3;j++)p[a+2-j*3]+=Math.round(shift[k]*[100,72,33][j])
 }}
 for(let k=0;k<n;k++)for(let h=0;h<2;h++)for(let i=0;i<5;i++)if(m[k*10+h*5+i])l[k*16+clamp(Math.floor(p[k*126+h*63+12*(i+1)]/100),0,15)]|=h+1; return {p,m,l,n,info,crosses,airDown,jumps:[...new Set(jumps)].sort((a,b)=>a-b),review:[...review].sort((a,b)=>a-b),warnings:[...warnings].sort((a,b)=>a-b)}
}

let data,rate=1,raf=0,audio=new Audio(),url='';
const stamp=i=>Math.floor(i/3600)+':'+(i%3600/60).toFixed(2).padStart(5,'0');
function draw(){chart();
 const inRoom=room&&roomReady,targetHeight=inRoom?675:546;
 if(canvas.height!==targetHeight){canvas.height=targetHeight;mesh101=null}
 $('#room').setAttribute('aria-pressed',room);$('.view').textContent=inRoom?'切換角度':['斜視','俯視','低角度'][mode];

 let angle=[.69,0,1.04][mode],cy=55*Math.cos(angle),cz=55*Math.sin(angle),Y=mode==1?150:mode==2?253:206,led=L.subarray(f*16,f*16+16),pts=[0,1].map(h=>Array.from({length:21},(_,i)=>{let j=f*126+h*63+i*3;return [120+.6*P[j],Y+cy*P[j+1]/100-cz*P[j+2]/100,P[j+2]/100]}));
 const lights=$('#lights').children;
 if(lights)for(let i=0;i<16;i++)lights[i].style.backgroundColor=colors[led[i]&3];

 if(inRoom){
 scene112(led);if(!eco)deskShadows();
 for(let h=0;h<2;h++)for(let i=0;i<21;i++){
  let j=f*126+h*63+i*3;pts[h][i]=project(P[j]/100,P[j+1]/100,P[j+2]/100)
 }
 }else{
 g.fillStyle='#0b1420';g.fillRect(0,0,1200,546);
 for(let x=0;x<1200;x+=30)for(let y=0;y<546;y+=30){g.fillStyle='#9cbbdf17';g.fillRect(x,y,2,2)}
 g.fillStyle='#24354b';g.beginPath();g.roundRect(78,Y-43,1044,cy*3+68,21);g.fill();
 for(let i=0;i<16;i++){let x=120+i*60;g.fillStyle=colors[led[i]&3];g.fillRect(x+1,Y,58,3*cy);g.fillRect(x+1,Y-9,58,5);g.fillStyle=led[i]?colors[led[i]&3]:'#b2c2d4';g.font='16px monospace';g.fillText(String(i+1).padStart(2,'0'),x+20,Y-18)}}
 if(!tryHands101(pts,led,Y,cy,cz)){
 for(let h of [0,1]){let p=pts[h];line([h?910:290,canvas.height+30],p[0],87,'#33465c');for(let i=1;i<21;i+=4){line(p[0],p[i],45,'#dfaa86');for(let j=i;j<i+3;j++)line(p[j],p[j+1],bone?7:22,bone?colors[h+1]:'#ebba97');if(M[f*10+h*5+(i-1)/4])line(p[i+3],p[i+3],17,colors[h+1])}
 $(h?'.right':'.left').textContent=(h?'右手 R':'左手 L')}}
 for(let h=0;h<2;h++)$(h?'#rh':'#lh').textContent=[...new Set(data.info[f][h])].join(' · ')||'待機';
 $('#status').textContent='#'+f+(pts[0][0][0]>pts[1][0][0]+27?'　交叉':'')+(data.warnings.includes(f)?'　動作待查':'');
 slider.value=f;$('time').textContent=stamp(f)+' / '+stamp(N-1)
}
const video=$('#local'),roll=$('#roll'),pen=roll.getContext('2d'),vid=videoID,defaultOffset=0;
let src='notes',offset=defaultOffset,player=null,ready=false,clipURL='',track=[],waiting=false,job=0,guard=0,timeout=0;
const msg=s=>$('#err').textContent=s;
function chart(){
 $('#pos').textContent=src==='notes'?stamp(f):'影片 '+stamp(Math.round(Math.max(0,f/60+offset)*60));
 if(src!=='notes')return;
 let c=pen,now=f/60,y=t=>455-325*(t-now),x=v=>48+v*54;
 c.fillStyle='#091423';c.fillRect(0,0,960,540);
 for(let i=0;i<16;i++){c.fillStyle=i%2?'#142237':'#101d30';c.fillRect(x(i),0,53,455);
 c.fillStyle=colors[L[f*16+i]&3];c.fillRect(x(i),461,53,15);c.fillStyle='#adc2d7';c.textAlign='center';c.font='20px monospace';c.fillText(i+1,x(i)+27,512)}
 for(let e of track){
 if(e.time_s>now+1.45)break;if(e.end_s<now-.11)continue;
 let air=e.kind.startsWith('AIR'),a=x(e.x),b=y(e.time_s),w=clamp(+e.width||1,1,16)*54-6;
 let color=air?'#c5a5ff':e.kind==='FLICK'?'#f5cf68':colors[e.hand==='L'?1:2];
 if(e.path.length){c.strokeStyle=color;c.globalAlpha=.44;c.lineWidth=air?12:Math.min(80,w);c.beginPath();c.moveTo(a,b);for(let q of e.path)c.lineTo(x(q[1]),y(q[0]));c.stroke();c.globalAlpha=1}
 c.fillStyle=color;
 if(air){c.font='bold 32px system-ui';c.fillText(e.kind==='AIR DOWN'?'↓':e.kind==='AIR UP'?'↑':'◇',a,b-16)}
 else{c.fillRect(a-w/2,b-8,w,16);c.fillStyle='#ffffffbb';c.fillRect(a-w/2,b-8,w,3)}
 }
 c.fillStyle='#ecf7ff';c.fillRect(48,454,864,3)
}
function clock(){
 if(src==='youtube')return ready?player.getCurrentTime():null;
 if(src==='file')return video.readyState?video.currentTime:null;
 return url&&audio.readyState?audio.currentTime:null
}
function active(){return src==='youtube'?ready&&player.getPlayerState()===1:src==='file'?!video.paused:playing}
let mediaKey='',localKey='',lastLabel='',requestedTime=0;
const memory=new Map();
function displayTime(t){
 const first=data.jumps[0]/60+offset;
 const label=(t<offset?'片頭待機 · ':'')+'影片 '+t.toFixed(2)+' 秒';
 if(lastLabel!==label){$('#videoTime').textContent=label;lastLabel=label}
 const firstLabel='首音 '+first.toFixed(3)+' 秒';
 if($('#firstTime').textContent!==firstLabel)$('#firstTime').textContent=firstLabel;
}
const apply=$('#confirmSync');
let checked=false;
apply.onclick=()=>{
 if(!confirmSync||!checked||src!=='youtube'||!ready)return;
 pause();confirmSync(Math.round(offset*1000));
};
function restoreOffset(next){
 apply.hidden=!confirmSync||next!=='youtube';
 checked=Number.isInteger(authorMs);
 apply.disabled=true;
 if(next==='youtube'){
   offset=checked?authorMs/1000:0;
   $('#delta').value=Math.round(offset*1000);
   $('#saved').textContent=checked?'已套用譜師校正':'請對齊首音或輸入偏移值';
   displayTime(0);
   return;
 }
 mediaKey='handdb:116:'+JSON.stringify([chartKey,next,next==='youtube'?vid:localKey]);
 let saved=memory.get(mediaKey);
 try{saved=saved??localStorage.getItem(mediaKey)}catch{}
 const valid=saved!=null&&Number.isFinite(+saved)&&Math.abs(+saved)<=1800;
 offset=next==='notes'?0:valid?+saved:0;
 $('#saved').textContent=valid?'已套用校正':'尚未校正';
 $('#delta').value=Math.round(offset*1000);
 displayTime(0);
}
function sync(){
 if(src==='notes')return;
 let t=clock();if(t==null||!Number.isFinite(t))return;
 if(performance.now()<guard&&Math.abs(t-requestedTime)>.35)return;
 guard=0;displayTime(t);
 let k=Math.round(60*(t-offset));
 if(k>=N&&playing){pause();k=N-1}
 k=clamp(k,0,N-1);
 if(k!==f){f=k;draw()}
 $('#pos').textContent='影片 '+stamp(Math.round(t*60))
}
function mark(on){playing=on;$('.play').textContent=on?'Ⅱ 暫停':'▶ 播放';cancelAnimationFrame(raf);if(on)raf=requestAnimationFrame(step)}
function pause(){
 mark(false);audio.pause();video.pause();if(ready&&src==='youtube')player.pauseVideo()
}
function setMedia(t){
 t=Math.max(0,t);requestedTime=t;if(src!=='notes')displayTime(t);
 if(src==='youtube'&&ready){guard=performance.now()+900;player.seekTo(t,true)}
 if(src==='file'&&video.readyState)video.currentTime=t;
 if(src==='notes'&&url&&audio.readyState)audio.currentTime=t
}
function seek(i){
 f=clamp(Math.round(i),0,N-1);start=performance.now()-f*1000/(60*rate);
 setMedia(f/60+(src==='notes'?0:offset));draw()
}
function step(){
 if(!playing)return;
 if(src!=='notes')sync();
 else{
 let t=url&&!audio.ended&&!audio.paused?audio.currentTime:(performance.now()-start)*rate/1000;
 let k=Math.floor(t*60);if(k>=N){pause();seek(N-1);return}
 if(k!==f){f=k;draw()}}
 if(playing)raf=requestAnimationFrame(step)
}
function play(){
 if(playing||active())return pause();
 if(f>=N-1)seek(0);
 if(src==='youtube'){if(!ready)return msg('YouTube 仍在載入，請稍候。');player.playVideo();return}
 if(src==='file'){video.playbackRate=rate;video.play().catch(()=>msg('請直接按影片上的播放鍵。'));return}
 seek(f);mark(true);
 if(url){audio.playbackRate=rate;audio.play().catch(()=>msg('音源讀取失敗，使用無聲播放。'))}
}

// Keep the iframe attached to one parent. Moving it between containers would reload it.
const stage=$('#stage'),box=$('#ytbox'),dock=$('#dock'),screenEl=$('#screen');
let expanded=false;
function placeVideo(){
 const yt=src==='youtube',inside=yt&&room&&roomReady&&!expanded;
 stage.classList.toggle('docked',inside);
 dock.hidden=!yt;
 dock.textContent=inside?'放大影片':'回到筆電';
 $('#focus').hidden=yt;
 $('#layout').disabled=inside||stage.classList.contains('focus');
 if(!yt)return;
 const dest=(inside?canvas:screenEl).getBoundingClientRect(),base=stage.getBoundingClientRect();
 if(!dest.width||!dest.height)return;
 let x=dest.left-base.left,y=dest.top-base.top;
 if(inside){
  // Screen corners in the 1200 x 675 reference frame. Project the video to the tilted lid.
  const k=dest.width/1200,top=342*k,bottom=319*k,h=188*k,q=top/bottom;
  x+=429*k;y+=61*k;
  Object.assign(box.style,{width:'480px',height:'270px',
    transform:'matrix3d('+[top/480,0,0,0,top*(q-1)/540,h*q/270,0,(q-1)/270,0,0,1,0,0,0,0,1].join(',')+')'});
 }else{
  Object.assign(box.style,{width:dest.width+'px',height:dest.height+'px',transform:'none'});
 }
 box.style.left=x+'px';box.style.top=y+'px';
}
const observer=new ResizeObserver(placeVideo);
for(const el of [stage,canvas,screenEl,$('#hands nav')])observer.observe(el);
window.addEventListener('resize',placeVideo);
dock.onclick=()=>{
 expanded=stage.classList.contains('docked');
 if(!expanded){room=true;draw()}
 placeVideo();
};
function mode104(next){
 pause();job++;clearTimeout(timeout);ready=false;
 if(player){try{player.destroy()}catch{}player=null}
 $('#ytbox').replaceChildren();
 if(clipURL){video.removeAttribute('src');video.load();URL.revokeObjectURL(clipURL);clipURL=''}
 src=next;msg('');guard=0;
 $('#ytbox').hidden=next!=='youtube';video.hidden=next!=='file';roll.hidden=next!=='notes';$('#syncbox').hidden=next==='notes';
 $('#yt').setAttribute('aria-pressed',next==='youtube');$('#notes').setAttribute('aria-pressed',next==='notes');
 $('#source').textContent={notes:'譜面預覽　·　左右手分色',youtube:'示範影片　·　YouTube',file:'譜面確認　·　本機影片'}[next];
 restoreOffset(next);
 if(data)seek(f);placeVideo()
}
function fallback(reason){mode104('notes');msg(reason+' 已切換成內建譜面，可改選本機影片。')}
function youtube(){if(stage.classList.contains('focus'))$('#focus').onclick();
 room=true;expanded=false;
 if(src==='youtube'){draw();placeVideo();return}
 if(!/^https?:$/.test(location.protocol)){msg('直接開啟 HTML 時請使用本機影片，或用附帶的 Python 啟動器開啟 YouTube 版。');return}
 mode104('youtube');let id=job;
 let target=document.createElement('div');$('#ytbox').appendChild(target);
 timeout=setTimeout(()=>{if(job===id&&!ready)fallback('YouTube 連線逾時。')},18000);
 function init(){
 if(id!==job)return;
 try{player=new YT.Player(target,{width:'100%',height:'100%',videoId:vid,playerVars:{playsinline:1,origin:location.origin,controls:1,start:Math.max(0,Math.floor(f/60+offset))},events:{
 onReady:e=>{if(id!==job)return;ready=true;apply.disabled=!checked;placeVideo();clearTimeout(timeout);e.target.setPlaybackRate(rate);seek(f);msg(confirmSync?'首音碰到判定線時按「此刻對齊首音」，試播後套用。若無偏移可按「歸零」確認。':'已套用譜師的同步設定。')},
 onError:e=>{if(id===job)fallback('YouTube 無法播放（'+e.data+'）。')},
 onPlaybackRateChange:e=>{if(id!==job)return;rate=e.data;if([.25,.5,1].includes(rate))$('#rate').value=String(rate).replace(/^0\./,'.')},
 onStateChange:e=>{if(id!==job||!ready)return;if(e.data===1){mark(true);msg('')}else if([0,2,3,5].includes(e.data)){mark(false);sync()}},
 onAutoplayBlocked:()=>{if(id===job)msg('請直接點選 YouTube 畫面的播放鍵。')}
 }})}catch{fallback('無法建立示範影片播放器。')}}
 if(window.YT?.Player)init();else{
 window.onYouTubeIframeAPIReady=init;
 let script=document.createElement('script');script.src='https://www.youtube.com/iframe_api';script.onerror=()=>{if(id===job)fallback('無法載入 YouTube 播放器。')};document.head.appendChild(script)
 }}
setInterval(()=>{if(src==='youtube'&&ready&&!playing&&performance.now()>=guard)sync()},250);
video.onloadedmetadata=()=>{if(src==='file'){video.playbackRate=rate;seek(f)}};
video.onplay=()=>{if(src==='file')mark(true)};
video.onpause=()=>{if(src==='file'&&video.paused){mark(false);sync()}};
video.onseeked=()=>{if(src==='file')sync()};
video.onerror=()=>{if(src==='file')fallback('影片無法解碼。')};
$('#movie').onchange=e=>{let file=e.target.files[0];if(!file)return;localKey=[file.name,file.size,file.lastModified];mode104('file');clipURL=URL.createObjectURL(file);video.src=clipURL;e.target.value=''};
$('#notes').onclick=()=>mode104('notes');$('#yt').onclick=youtube;
$('#layout').onclick=()=>{$('#layout').textContent=$('#stage').classList.toggle('stack')?'左右排列':'上下排列'};
function adjust(s,keepTime=false){
 if(!Number.isFinite(s)||src==='notes')return;
 offset=clamp(s,-1800,1800);
 $('#delta').value=Math.round(offset*1000);
 if(src==='youtube'){
   checked=true;apply.disabled=!ready;
   $('#saved').textContent=confirmSync?'待套用，返回後請儲存譜面':'本次微調，不影響譜師設定';
 }else{
 memory.set(mediaKey,offset);
 try{localStorage.setItem(mediaKey,String(offset));$('#saved').textContent='已儲存校正'}
 catch{$('#saved').textContent='僅本次有效'}
 }
 if(keepTime){guard=0;sync();draw()}else seek(f)
}
function preview(at){
 if(clock()==null)return msg('請先等待影片載入。');
 pause();f=clamp(Math.round(60*(at-offset)),0,N-1);
 setMedia(at);draw();
 if(src==='youtube')player.playVideo();
 else video.play().catch(()=>msg('請按影片播放鍵。'))
}
$('#intro').onclick=()=>preview(0);
$('#preview').onclick=()=>preview(Math.max(0,data.jumps[0]/60+offset-3));
$('#delta').onchange=e=>adjust(Number(e.target.value)/1000);
$('#minus').onclick=()=>adjust(offset-1/60);$('#plus').onclick=()=>adjust(offset+1/60);
$('#reset').onclick=()=>adjust(defaultOffset);
$('#align').onclick=()=>{let t=clock();if(t==null)return msg('請先等待影片載入。');pause();f=data.jumps[0];adjust(t-f/60,true);msg('已對齊判定線。按「首音前 3 秒試播」確認落指時間。')};

function loadPlan(events,title){
 let next=motion(events);if(!next.jumps.length)throw Error('譜面沒有可播放的事件');pause();if(url){URL.revokeObjectURL(url);url='';audio=new Audio()}
 track=events.slice().sort((a,b)=>a.time_s-b.time_s);data=next;P=data.p;M=data.m;L=data.l;N=data.n;slider.max=N-1;
 $('#song').textContent=title;$('#err').textContent='';
 $('#summary').textContent=events.length+' 筆規劃事件　·　'+N+' 幀　·　'+data.crosses.length+' 段交叉手　·　'+data.airDown.length+' 筆 AIR DOWN　·　'+data.review.length+' 個分手複查時間點　·　'+data.warnings.length+' 幀動作複查';
 for(let [id,list] of Object.entries({prev:data.jumps,next:data.jumps,cross:data.crosses,down:data.airDown,review:data.review,warn:data.warnings})){
 let btn=$('#'+id),q=[...new Set(list)].sort((a,b)=>a-b);btn.disabled=!q.length;btn.onclick=()=>{pause();seek(id==='prev'?(q.filter(i=>i<f).pop()??q.at(-1)):(q.find(i=>i>f)??q[0]))}}
 seek(data.jumps[0]||0)
}
$('.play').onclick=play;
$('.view').onclick=()=>{if(room){room=false;mode=0}else mode=(mode+1)%3;$('.view').textContent=['斜視','俯視','低角度'][mode];draw();placeVideo()};
$('.bone').onclick=()=>{bone=!bone;$('.bone').setAttribute('aria-pressed',bone);draw()};
slider.oninput=()=>seek(+slider.value);
$('#rate').onchange=e=>{rate=+e.target.value;audio.playbackRate=video.playbackRate=rate;if(ready)player.setPlaybackRate(rate);if(src==="notes")seek(f)};
window.onkeydown=e=>{if(['SELECT','VIDEO'].includes(e.target.tagName)||e.target.type==='number')return;if(e.key.startsWith('Arrow')&&['ArrowLeft','ArrowRight'].includes(e.key)){e.preventDefault();pause();seek(f+(e.key==='ArrowRight'?1:-1))}if(e.code==='Space'&&e.target.tagName!=='BUTTON'){e.preventDefault();play()}};
$('#music').onchange=e=>{let file=e.target.files[0];if(!file)return;mode104('notes');if(url)URL.revokeObjectURL(url);url=URL.createObjectURL(file);audio.src=url;audio.onloadedmetadata=()=>{audio.currentTime=f/60;$('#err').textContent='本機音源 · '+file.name};audio.onerror=()=>{$('#err').textContent='無法解碼音源'}};
$('#eco').onclick=()=>{eco=!eco;mesh101=null;$('#eco').setAttribute('aria-pressed',eco);draw()};

$('#original').href='https://youtu.be/'+videoID;
loadPlan(events,title+' ／ 手法模擬');
mode104('notes');
if(sound){
  url=URL.createObjectURL(sound);
  audio.onloadedmetadata=()=>{if(src==='notes'&&!playing)seek(f)};
  audio.onerror=()=>{URL.revokeObjectURL(url);url='';if(src==='notes')msg('音源解碼失敗，改用無聲播放。')};
  audio.src=url;
}
if(videoID){
 msg('正在載入示範影片，載入後按播放。');
 youtube();
}else msg('無示範影片，使用譜面預覽。');
}