'use strict';
const $=id=>document.getElementById(id);
const LANES=[-5.25,-1.75,1.75,5.25],TRAFFIC_V=17,MAXP=6,PREFIX='highway-race-v1-';
const CARS=[
 {n:'Sher',col:0xffc31f,price:0,top:46,acc:16,grip:11,nitro:1},
 {n:'Toofan',col:0x2f80ed,price:150,top:50,acc:18,grip:11,nitro:1},
 {n:'Bijli',col:0xe5383b,price:400,top:55,acc:21,grip:12,nitro:1.15},
 {n:'Cheetah',col:0xf4f4f4,price:800,top:60,acc:23,grip:14,nitro:1.2},
 {n:'Baadshah',col:0x9b5de5,price:1500,top:66,acc:26,grip:15,nitro:1.35}];
const LEVELS=[
 {n:'Shehar',len:2000,gap:48,sky:0x9fd8f5,ground:0x4f9d55,tree:0x2f7d3a,side:'city'},
 {n:'Registan',len:2600,gap:44,sky:0xf6d59a,ground:0xd9b36c,tree:0x7a9a3a,side:'cactus'},
 {n:'Barfili ghati',len:3000,gap:40,sky:0xcfe0ee,ground:0xeef4f8,tree:0x31604f,side:'pine'},
 {n:'Raat',len:3400,gap:37,sky:0x0c1530,ground:0x1c3528,tree:0x14402a,side:'city'},
 {n:'Pahadi shaam',len:4000,gap:34,sky:0xf2956b,ground:0x6b7f3f,tree:0x33502a,side:'pine'}];

/* ---------- saved data ---------- */
let save={coins:0,car:0,owned:[0],unlocked:0,level:0,name:'',steer:100,drag:false,gfx:'high',snd:true,best:0};
try{Object.assign(save,JSON.parse(localStorage.getItem('hr-save'))||{});save.best=Math.max(save.best|0,+localStorage.getItem('best')||0)}catch(e){}
const store=()=>{try{localStorage.setItem('hr-save',JSON.stringify(save));localStorage.setItem('best',save.best)}catch(e){}};

/* ---------- track: the same seed gives every player the same traffic and coins ---------- */
function rng(seed){return()=>{seed=(seed+0x6D2B79F5)|0;let t=Math.imul(seed^seed>>>15,1|seed);t^=t+Math.imul(t^t>>>7,61|t);return((t^t>>>14)>>>0)/4294967296}}
let track=null;
function buildTrack(level,seed,endless){const L=LEVELS[level],r=rng(seed),cars=[],coins=[],len=endless?60000:L.len;
 for(let s=90;s<len*.75;s+=L.gap+r()*22){ // at most two of four lanes are ever blocked
  const a=r()*4|0;cars.push({s,x:LANES[a],c:r()*5|0,truck:r()<.18});
  if(r()<(endless?.55:.25+level*.1)){const b=(a+1+(r()*3|0))%4;cars.push({s:s+r()*5,x:LANES[b],c:r()*5|0,truck:false})}}
 for(let s=60;s<len;s+=70+r()*60){const x=LANES[r()*4|0];for(let i=0;i<5;i++)coins.push({s:s+i*5,x,got:false})}
 return{level,endless,len,cars,coins}}

/* ---------- one player's car ---------- */
let me,t=0,countdown=0,state='menu',role='solo';
function newMe(){return{s:0,x:1.75,v:0,vx:0,nitro:1,crash:0,safe:0,coins:0,score:0,done:0}}
const input={left:false,right:false,nitro:false,brake:false,drag:null};
function step(dt){const car=CARS[save.car];
 if(countdown>0){countdown-=dt;return}
 t+=dt;const boost=input.nitro&&me.nitro>0&&!me.done;
 me.nitro=Math.max(0,Math.min(1,me.nitro+(boost?-dt/3:dt/12)));
 const ramp=track.endless?Math.min(14,me.s/400):0;
 const target=me.done?0:input.brake?TRAFFIC_V*.8:(car.top+ramp)*(boost?1+.28*car.nitro:1);
 me.v+=Math.max(-34*dt,Math.min((boost?car.acc*2:car.acc)*dt,target-me.v));
 // smooth steering: sideways speed eases towards what the player asks for
 const k=save.steer/100;let want=((input.right?1:0)-(input.left?1:0))*11*k;
 if(input.drag!==null)want=Math.max(-14,Math.min(14,(input.drag-me.x)*7))*k;
 me.vx+=(want-me.vx)*Math.min(1,dt*car.grip);
 me.x+=me.vx*dt*Math.min(1,me.v/12);
 if(Math.abs(me.x)>6){me.x=Math.sign(me.x)*6;me.vx=0;me.v*=1-dt*.8}
 me.s+=me.v*dt;me.crash-=dt;me.safe-=dt;
 for(const o of track.cars){const d=o.s+TRAFFIC_V*t-me.s;
  if(me.safe<=0&&Math.abs(o.x-me.x)<1.95&&Math.abs(d)<(o.truck?5.2:3.9)){
   if(track.endless){crashSound();return endEndless()}
   me.v*=.3;me.crash=.6;me.safe=1.8;me.vx=(me.x>o.x?1:-1)*7;crashSound()}}
 for(const c of track.coins)if(!c.got&&Math.abs(c.s-me.s)<2.2&&Math.abs(c.x-me.x)<1.5){c.got=true;me.coins++;me.nitro=Math.min(1,me.nitro+.04);beep(900+me.coins%5*60,.08,.05)}
 me.score=Math.floor(me.s/6)+me.coins*5;
 if(!track.endless&&!me.done&&me.s>=track.len){me.done=t;finishRace()}}

/* ---------- sound ---------- */
let ac=null,engine=null,engineGain=null;
function audio(){try{if(!ac){ac=new(window.AudioContext||window.webkitAudioContext)();engine=ac.createOscillator();engineGain=ac.createGain();engine.type='sawtooth';const f=ac.createBiquadFilter();f.type='lowpass';f.frequency.value=500;engineGain.gain.value=0;engine.connect(f).connect(engineGain).connect(ac.destination);engine.start()}ac.resume()}catch(e){}}
function beep(f,d,v,type='square'){if(!save.snd||!ac)return;const o=ac.createOscillator(),g=ac.createGain(),n=ac.currentTime;o.type=type;o.frequency.setValueAtTime(f,n);g.gain.setValueAtTime(v,n);g.gain.exponentialRampToValueAtTime(.001,n+d);o.connect(g).connect(ac.destination);o.start(n);o.stop(n+d)}
const crashSound=()=>{beep(90,.4,.25,'sawtooth');if(navigator.vibrate)navigator.vibrate(80)};
function hum(){if(!ac)return;const on=save.snd&&state==='race'&&!me.done;engineGain.gain.value=on?.035:0;if(on)engine.frequency.value=45+me.v*2.4+(input.nitro&&me.nitro>0?30:0)}

/* ---------- 3D ---------- */
const T=THREE,renderer=new T.WebGLRenderer({canvas:$('c'),antialias:save.gfx==='high',powerPreference:'high-performance'});
const scene=new T.Scene(),camera=new T.PerspectiveCamera(62,1,.5,600);
scene.add(new T.HemisphereLight(0xffffff,0x556655,2));const sun=new T.DirectionalLight(0xfff2dd,1.6);sun.position.set(-3,6,2);scene.add(sun);
function resize(){renderer.setPixelRatio(Math.min(devicePixelRatio||1,save.gfx==='high'?2:.8));renderer.setSize(innerWidth,innerHeight,false);
 camera.aspect=innerWidth/innerHeight;camera.fov=camera.aspect<1?74:58;camera.updateProjectionMatrix()}
addEventListener('resize',resize);
const mats=new Map(),mat=(c,o)=>{const k=c+JSON.stringify(o||{});if(!mats.has(k))mats.set(k,new T.MeshLambertMaterial({color:c,...o}));return mats.get(k)};
const BOX=new T.BoxGeometry(1,1,1),WHEEL=new T.CylinderGeometry(.46,.46,.4,16).rotateZ(Math.PI/2),HUB=new T.CylinderGeometry(.22,.22,.42,10).rotateZ(Math.PI/2);
const box=(g,c,w,h,d,x,y,z,o)=>{const m=new T.Mesh(BOX,mat(c,o));m.scale.set(w,h,d);m.position.set(x,y,z);g.add(m);return m};
// rounded side profile, extruded across the width
function shell(points,width,bevel){const s=new T.Shape();points.forEach(([z,y],i)=>i?s.lineTo(z,y):s.moveTo(z,y));
 const g=new T.ExtrudeGeometry(s,{depth:width-bevel*2,bevelThickness:bevel,bevelSize:bevel,bevelSegments:2});g.translate(0,0,-(width-bevel*2)/2);g.rotateY(Math.PI/2);return g}
// profile z is "forward"; after rotation forward points to -Z
const BODY=shell([[-2.05,.45],[2.05,.45],[2.1,.8],[1.3,1.02],[-1.9,1.1],[-2.1,.9]],1.95,.14),CABIN=shell([[-1.35,1.05],[.85,1.0],[.15,1.6],[-.85,1.62]],1.6,.1);
function makeCar(color,truck){const g=new T.Group();
 if(truck){box(g,color,2.3,2.1,4.6,0,1.75,.9);box(g,color,2.2,1.6,1.9,0,1.4,-2.5);box(g,0x223844,2,.6,.1,0,1.75,-3.46);box(g,0x222222,2,.3,6.6,0,.6,0)}
 else{g.add(new T.Mesh(BODY,mat(color)),new T.Mesh(CABIN,mat(0x1d3440)));box(g,color,1.45,.08,.8,0,1.66,.35);box(g,color,1.9,.1,.45,0,1.35,1.95);box(g,0x222222,.1,.3,.1,-.7,1.18,1.95);box(g,0x222222,.1,.3,.1,.7,1.18,1.95)}
 for(const x of[-.55,.55]){box(g,0xfff6c0,.45,.18,.1,x*1.2,.8,truck?-3.47:-2.2,{emissive:0xaa9955});box(g,0xff2222,.45,.16,.1,x*1.2,.9,truck?3.22:2.22,{emissive:0x991111})}
 for(const x of[-1.02,1.02])for(const z of truck?[-2.4,.9,2.4]:[-1.35,1.35]){const w=new T.Mesh(WHEEL,mat(0x17191b)),h=new T.Mesh(HUB,mat(0xc8ccd0));w.position.set(x,.46,z);h.position.copy(w.position);g.add(w,h)}
 const flame=new T.Group();for(const x of[-.5,.5]){const f=new T.Mesh(new T.ConeGeometry(.17,1.3,8).rotateX(Math.PI/2),mat(0xff8a1a,{emissive:0xff6a00}));f.position.set(x,.65,2.9);flame.add(f)}flame.visible=false;g.add(flame);g.userData.flame=flame;return g}
const TRAFFIC_COL=[0x3aa66a,0xd9702b,0x5873c4,0xbfc3c9,0x8c3b52];

let world=null,traffic=[],coinMesh,player,others=new Map(),scenery=[],dashes,gate;
function tag(text){const c=document.createElement('canvas');c.width=256;c.height=64;const d=c.getContext('2d');d.font='800 38px system-ui';d.textAlign='center';d.textBaseline='middle';d.lineWidth=7;d.strokeText(text,128,34);d.fillStyle='#fff';d.fillText(text,128,34);
 const tex=new T.CanvasTexture(c);tex.colorSpace=T.SRGBColorSpace;const s=new T.Sprite(new T.SpriteMaterial({map:tex,depthTest:false}));s.scale.set(4,1,1);s.position.y=2.9;return s}
function buildScene(){
 if(world)scene.remove(world);world=new T.Group();scene.add(world);others=new Map();scenery=[];
 const L=LEVELS[track.level];scene.background=new T.Color(L.sky);scene.fog=new T.Fog(L.sky,110,save.gfx==='high'?420:260);
 box(world,L.ground,500,1,900,0,-.55,-300);box(world,0x3d4650,14,.1,900,0,0,-300);
 for(const x of[-7.2,7.2])box(world,0xe8e8e8,.35,.14,900,x,.02,-300);
 dashes=new T.Group();for(let z=0;z<46;z++){for(const x of[-3.5,0,3.5])box(dashes,0xffffff,.18,.02,3.2,x,.07,-z*9+18);for(const x of[-7.6,7.6])box(dashes,z%2?0xe5383b:0xffffff,.5,.2,4.5,x,.08,-z*9+18)}world.add(dashes);
 const r=rng(7+track.level);
 for(let i=0;i<64;i++){const g=new T.Group(),side=i%2?1:-1;
  if(L.side==='city'&&i%4<2){const h=6+r()*18;box(g,[0xb8a58f,0x8fa0b5,0xc08670,0x9aa38a][r()*4|0],6,h,8,side*(14+r()*8),h/2,0);
   for(let y=2;y<h-1;y+=2.4)box(g,track.level===3?0xffe08a:0x35505f,6.1,.9,6.5,g.children[0].position.x,y,0,track.level===3?{emissive:0x9a7a20}:undefined)}
  else if(L.side==='cactus'){const x=side*(10+r()*22),h=2+r()*3;box(g,L.tree,.7,h,.7,x,h/2,0);box(g,L.tree,1.9,.45,.45,x,h*.6,0);box(g,L.tree,.45,1.2,.45,x+.8,h*.6+.6,0)}
  else{const x=side*(10+r()*24),h=4+r()*5,c=new T.Mesh(new T.ConeGeometry(1.8,h,8),mat(L.tree));c.position.set(x,h/2+1,0);g.add(c);box(g,0x6b4a2c,.5,2,.5,x,1,0)}
  g.userData.at=i*6.5+(i%2)*3;world.add(g);scenery.push(g)}
 for(let i=0;i<10;i++){const g=new T.Group(),side=i%2?1:-1;box(g,0x555b60,.18,5,.18,side*8.4,2.5,0);box(g,0xfff3b0,.9,.25,.4,side*8,5,0,{emissive:0xbbaa55});g.userData.at=i*41;world.add(g);scenery.push(g)}
 traffic=Array.from({length:18},()=>null);
 coinMesh=new T.InstancedMesh(new T.CylinderGeometry(.6,.6,.14,18).rotateX(Math.PI/2),mat(0xffcf2e,{emissive:0x8a6200}),60);coinMesh.frustumCulled=false;world.add(coinMesh);
 gate=new T.Group();if(!track.endless){for(const x of[-7.6,7.6])box(gate,0x222222,.5,7,.5,x,3.5,0);for(let i=0;i<30;i++)box(gate,(i+(i>14))%2?0x111111:0xffffff,1.02,1,.3,-7.15+(i%15)*1.02,i<15?6:7,0);world.add(gate)}
 player=makeCar(CARS[save.car].col);world.add(player)}
const trafficCache=new Map(),dummy=new T.Object3D();
let visible=[];
function sync(dt,time){
 // traffic near the player
 for(const m of visible)m.visible=false;visible=[];
 for(let i=0;i<track.cars.length;i++){const o=track.cars[i],d=o.s+TRAFFIC_V*t-me.s;if(d<-25||d>230)continue;
  let m=trafficCache.get(i);if(!m){m=makeCar(TRAFFIC_COL[o.c],o.truck);trafficCache.set(i,m)}if(m.parent!==world)world.add(m);m.visible=true;m.position.set(o.x,0,-d);visible.push(m)}
 let n=0;for(const c of track.coins){const d=c.s-me.s;if(c.got||d<-8||d>160||n>=60)continue;dummy.position.set(c.x,1.1,-d);dummy.rotation.y=time*4;dummy.updateMatrix();coinMesh.setMatrixAt(n++,dummy.matrix)}
 coinMesh.count=n;coinMesh.instanceMatrix.needsUpdate=true;
 dashes.position.z=me.s%18;
 for(const g of scenery)g.position.z=20-((g.userData.at-me.s)%416+416)%416;
 gate.position.z=-(track.len-me.s);
 player.position.set(me.x,0,0);player.rotation.set(0,-me.vx*.028+(me.crash>0?Math.sin(me.crash*30)*.25:0),me.vx*.008);
 player.visible=!(me.safe>0&&Math.floor(me.safe*10)%2);player.userData.flame.visible=input.nitro&&me.nitro>0&&countdown<=0&&!me.done;
 for(const[id,p]of peers){let m=others.get(id);if(!m){m=makeCar(CARS[p.car].col);m.add(tag(p.name));others.set(id,m);world.add(m)}
  p.s+=p.v*dt;p.s+=(p.ts+p.v*(performance.now()-p.at)/1000-p.s)*Math.min(1,dt*6);p.x+=(p.tx-p.x)*Math.min(1,dt*10);
  const d=p.s-me.s;m.visible=state!=='menu'&&d>-20&&d<250;m.position.set(p.x,0,-d)}
 for(const[id,m]of others)if(!peers.has(id)){world.remove(m);others.delete(id)}
 const shake=input.nitro&&me.nitro>0&&countdown<=0?.04:0;
 camera.position.set(me.x*.72+(Math.random()-.5)*shake,camera.aspect<1?5.6:4.3,camera.aspect<1?10.5:9);camera.lookAt(me.x*.85,1,-9)}
function hud(){const boost=input.nitro&&me.nitro>0;
 let line='🪙 '+me.coins;
 if(track.endless)line+='<br>Score '+me.score+'<br>Best '+Math.max(save.best,me.score);
 else{const place=1+[...peers.values()].filter(p=>p.done?(!me.done||p.done<me.done):!me.done&&p.s>me.s).length;
  line+='<br>'+Math.max(0,Math.ceil(track.len-me.s))+' m baaki<br>'+(peers.size?'Position '+place+'/'+(peers.size+1):'Time '+t.toFixed(1)+'s')}
 $('info').innerHTML=line;$('speed').innerHTML=Math.round(me.v*3.6)+'<br><small>km/h</small>';
 $('speed').style.color=boost?'#ffb06a':'';$('nbar').style.width=me.nitro*100+'%';
 $('big').textContent=countdown>0?Math.ceil(countdown):(t<.8?'GO!':me.done&&state==='race'?'Finish!':'');
 const bars=$('bars');bars.hidden=track.endless;
 if(!track.endless){const list=[me.s,...[...peers.values()].map(p=>p.s)];while(bars.children.length<list.length)bars.append(document.createElement('i'));
  [...bars.children].forEach((el,i)=>{el.hidden=i>=list.length;if(i<list.length){el.style.left='calc('+Math.min(100,list[i]/track.len*100)+'% - 5px)';el.style.background=i?'#ff6b6b':'#ffc31f'}})}}

/* ---------- menu, shop and levels ---------- */
function paint(){$('coins').textContent=save.coins;$('best').textContent=save.best;
 $('cars').replaceChildren(...CARS.map((c,i)=>{const b=document.createElement('button'),own=save.owned.includes(i);if(save.car===i)b.className='on';
  b.innerHTML='<span class="swatch" style="background:#'+c.col.toString(16).padStart(6,'0')+'"></span>'+c.n+'<small>'+Math.round(c.top*3.6)+' km/h</small><small>'+(own?'Aapki':'🪙 '+c.price)+'</small>';
  b.disabled=!own&&save.coins<c.price;b.onclick=()=>{if(!own){save.coins-=c.price;save.owned.push(i)}save.car=i;store();paint();preview()};return b}));
 $('levels').replaceChildren(...LEVELS.map((l,i)=>{const b=document.createElement('button');if(save.level===i)b.className='on';b.disabled=i>save.unlocked;
  b.innerHTML=(i+1)+'. '+l.n+'<small>'+(i>save.unlocked?'🔒 pichhla jeeto':l.len/1000+' km')+'</small>';b.onclick=()=>{save.level=i;store();paint();preview()};return b}));
 $('drag').textContent='Drag steering: '+(save.drag?'on':'off');$('gfx').textContent='Graphics: '+(save.gfx==='high'?'High':'Low');$('snd').textContent='Sound: '+(save.snd?'on':'off')}
function preview(){if(state!=='menu'&&state!=='lobby')return;track=buildTrack(save.level,1,false);me=newMe();t=0;countdown=0;trafficCache.clear();buildScene()}
function release(){input.left=input.right=input.nitro=input.brake=false;input.drag=null;for(const b of document.querySelectorAll('.pad'))b.classList.remove('down')}
function race(level,seed,endless){audio();release();track=buildTrack(level,seed,endless);trafficCache.clear();me=newMe();t=0;countdown=3;state='race';paid=false;results=[];buildScene();$('menu').hidden=true;$('hud').hidden=false;beep(500,.15,.06)}
let paid=false,results=[];
function pay(extra){if(paid)return 0;paid=true;const n=me.coins+extra;save.coins+=n;store();return n}
function showMenu(text){state=role==='solo'?'menu':'lobby';release();$('menu').hidden=false;$('hud').hidden=true;$('home').hidden=role!=='solo';$('lobby').hidden=role==='solo';if(text)$('msg').textContent=text;paint()}
function endEndless(){const s=me.score,record=s>save.best;if(record)save.best=s;const got=pay(0);showMenu('Takkar ho gayi! Score '+s+(record?' (naya record!)':'')+' · +'+got+' coins');preview()}
function finishRace(){const level=track.level;
 if(role==='solo'){const bonus=40+level*30,got=pay(bonus);if(level===save.unlocked&&save.unlocked<LEVELS.length-1){save.unlocked++;save.level=save.unlocked;store()}
  setTimeout(()=>{if(state!=='race')return;showMenu('Finish! Time '+me.done.toFixed(1)+' s · +'+got+' coins');preview()},1800)}
 else{report()}}

/* ---------- online race: the room creator passes messages around ---------- */
let peer=null,hostConn=null,guests=[],room='',myId='',lastSent=0,hostSeen=0,racing=false;
const peers=new Map(); // other racers
const myName=()=>(save.name||'Racer').slice(0,12);
const num=(v,a,b)=>Number.isFinite(v)?Math.max(a,Math.min(b,v)):0;
function setPeer(id,d){let p=peers.get(id);const car=num(d.car|0,0,CARS.length-1);
 if(!p){p={s:num(d.s,0,1e6),x:num(d.x,-6,6),car,name:String(d.name||'Racer').slice(0,12),done:0};peers.set(id,p)}
 Object.assign(p,{ts:num(d.s,0,1e6),tx:num(d.x,-6,6),v:num(d.v,0,120),at:performance.now(),done:num(d.done,0,1e5)})}
const mine=()=>({s:me.s,x:me.x,v:me.v,car:save.car,name:myName(),done:me.done});
function quitRoom(){const p=peer;peer=null;hostConn=null;guests=[];peers.clear();racing=false;role='solo';if(p)p.destroy();$('create').disabled=$('join').disabled=false}
function leave(text){quitRoom();showMenu(text);preview()}
function lobbyText(names){$('room').textContent=room;$('who').textContent='Players ('+names.length+'/'+MAXP+'): '+names.join(', ')+'\nSadak: '+LEVELS[save.level].n+(role==='host'?'':'\nHost ke start karne ka intezaar…')}
function sendLobby(){const names=[myName(),...guests.map(g=>g.name)];lobbyText(names);for(const g of guests)if(g.conn.open)g.conn.send({t:'lobby',names,level:save.level})}
function report(){if(role==='host'){results.push({name:myName(),time:me.done});checkResults()}else if(hostConn&&hostConn.open)hostConn.send({t:'finish',time:me.done})}
function checkResults(){if(!racing)return;const waiting=(me.done?0:1)+guests.filter(g=>g.racing&&!g.finished).length;if(waiting&&!(results.length&&t-Math.min(...results.map(r=>r.time))>40))return;
 racing=false;const list=[...results].sort((a,b)=>a.time-b.time);for(const g of guests)if(g.conn.open)g.conn.send({t:'results',list});showResults(list)}
function showResults(list){const place=list.findIndex(r=>r.name===myName()&&Math.abs(r.time-me.done)<.01),got=pay(place===0?120:place>0?50:0);
 peers.clear();showMenu((place===0?'Aap jeet gaye! 🏆 ':'Race khatam. ')+list.map((r,i)=>(i+1)+'. '+r.name+' '+r.time.toFixed(1)+'s').join('  ')+' · +'+got+' coins');preview()}
function create(){quitRoom();role='host';audio();$('create').disabled=$('join').disabled=true;$('msg').textContent='Room ban raha hai…';
 room=Array.from({length:5},()=>'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'[Math.random()*32|0]).join('');
 const p=peer=new Peer(PREFIX+room,window.PEER_OPTS||{});
 p.on('open',()=>{showMenu('Ye code dosto ko bhejo.');sendLobby()});
 p.on('error',()=>{if(peer===p&&!p.open)leave('Room nahi bana. Internet check karke dobara try karein.')});
 p.on('connection',conn=>{let g=null;
  conn.on('data',d=>{if(peer!==p||!d)return;if(g)g.seen=Date.now();
   if(d.t==='hello'&&!g){if(racing||guests.length>=MAXP-1){conn.send({t:'no',why:racing?'Race chal rahi hai, thodi der me aao.':'Room full hai.'});return}
    g={conn,name:String(d.name||'Racer').slice(0,12),seen:Date.now(),racing:false,finished:false};guests.push(g);sendLobby()}
   else if(g&&d.t==='pos'&&racing&&g.racing){setPeer(conn.peer,{...d,name:g.name});for(const o of guests)if(o!==g&&o.conn.open)o.conn.send({...d,name:g.name,t:'pos',id:conn.peer})}
   else if(g&&d.t==='finish'&&racing&&g.racing&&!g.finished){g.finished=true;results.push({name:g.name,time:num(d.time,1,1e5)});checkResults()}});
  conn.on('close',()=>{if(peer===p&&g)drop(g)})})}
function drop(g){if(!guests.includes(g))return;guests=guests.filter(x=>x!==g);peers.delete(g.conn.peer);g.conn.close();for(const o of guests)if(o.conn.open)o.conn.send({t:'gone',id:g.conn.peer});if(racing)checkResults();else sendLobby()}
function join(){const code=$('code').value.trim().toUpperCase();if(code.length!==5){$('msg').textContent='5 akshar ka room code likho.';return}
 quitRoom();role='guest';room=code;audio();$('create').disabled=$('join').disabled=true;$('msg').textContent='Join ho rahe hain…';
 const p=peer=new Peer(window.PEER_OPTS||{}),timer=setTimeout(()=>{if(peer===p&&state==='menu')leave('Connect nahi hua. Code check karein ya same Wi-Fi par try karein.')},15000);
 p.on('error',e=>{if(peer!==p)return;clearTimeout(timer);leave(e.type==='peer-unavailable'?'Is code ka koi room nahi mila.':'Connection me dikkat. Dobara try karein.')});
 p.on('open',id=>{myId=id;hostSeen=Date.now();const c=hostConn=p.connect(PREFIX+code,{reliable:true});
  c.on('open',()=>c.send({t:'hello',name:myName()}));
  c.on('close',()=>{if(peer===p)leave('Host chala gaya.')});
  c.on('data',d=>{if(peer!==p||!d)return;hostSeen=Date.now();clearTimeout(timer);
   if(d.t==='no')leave(d.why);
   else if(d.t==='lobby'){save.level=num(d.level,0,LEVELS.length-1);if(state!=='race'){if(state==='menu')showMenu('Room me aa gaye.');lobbyText(d.names);$('start').hidden=true;preview()}}
   else if(d.t==='start'){peers.clear();racing=true;race(num(d.level,0,LEVELS.length-1),d.seed|0,false);me.x=LANES[num(d.lane,0,3)]}
   else if(d.t==='pos'&&racing)setPeer(d.id,d)
   else if(d.t==='gone')peers.delete(d.id);
   else if(d.t==='results'&&racing){racing=false;showResults(d.list)}})})}
function startOnline(){if(role!=='host'||racing)return;const seed=Math.random()*1e9|0,level=save.level;racing=true;peers.clear();
 guests.forEach((g,i)=>{g.racing=true;g.finished=false;g.conn.send({t:'start',seed,level,lane:(i+1)%4})});race(level,seed,false);me.x=LANES[0]}
setInterval(()=>{if(!peer)return;const now=Date.now();
 if(role==='host'){for(const g of[...guests])if(now-g.seen>12000)drop(g);else if(g.conn.open)g.conn.send({t:'ping'});if(racing)checkResults()}
 else if(hostConn&&hostConn.open){hostConn.send({t:'ping'});if(now-hostSeen>20000)leave('Host se connection toot gaya.')}},2000);

/* ---------- controls ---------- */
for(const[id,k]of[['bL','left'],['bR','right'],['bN','nitro'],['bB','brake']]){const b=$(id);
 b.addEventListener('pointerdown',e=>{e.preventDefault();try{b.setPointerCapture(e.pointerId)}catch(x){}input[k]=true;b.classList.add('down')});
 for(const ev of['pointerup','pointercancel','lostpointercapture'])b.addEventListener(ev,()=>{input[k]=false;b.classList.remove('down')})}
let dragId=null,dragFrom=0,carFrom=0;
$('c').addEventListener('pointerdown',e=>{if(state!=='race'||!save.drag)return;dragId=e.pointerId;dragFrom=e.clientX;carFrom=me.x;input.drag=me.x});
addEventListener('pointermove',e=>{if(e.pointerId===dragId)input.drag=Math.max(-6,Math.min(6,carFrom+(e.clientX-dragFrom)/innerWidth*18))});
for(const ev of['pointerup','pointercancel'])addEventListener(ev,e=>{if(e.pointerId===dragId){dragId=null;input.drag=null}});
const KEYS={ArrowLeft:'left',KeyA:'left',ArrowRight:'right',KeyD:'right',ArrowUp:'nitro',KeyW:'nitro',Space:'nitro',ArrowDown:'brake',KeyS:'brake'};
addEventListener('keydown',e=>{if(e.target.tagName==='INPUT')return;const k=KEYS[e.code];if(k&&state==='race'){input[k]=true;e.preventDefault()}});
addEventListener('keyup',e=>{const k=KEYS[e.code];if(k)input[k]=false});
addEventListener('blur',release);addEventListener('contextmenu',e=>e.preventDefault());
$('play').onclick=()=>{quitRoom();race(save.level,Math.random()*1e9|0,false)};
$('endless').onclick=()=>{quitRoom();race(save.level,Math.random()*1e9|0,true)};
$('quit').onclick=()=>{if(role!=='solo')leave('Aapne room chhod diya.');else{const got=pay(0);showMenu(got?'+'+got+' coins mile.':'Race chhodi.');preview()}};
$('create').onclick=create;$('join').onclick=join;$('start').onclick=startOnline;$('leave').onclick=()=>leave('Aapne room chhod diya.');
$('name').value=save.name;$('name').oninput=()=>{save.name=$('name').value;store()};
$('steer').value=save.steer;$('steer').oninput=()=>{save.steer=+$('steer').value;store()};
$('drag').onclick=()=>{save.drag=!save.drag;store();paint()};
$('gfx').onclick=()=>{save.gfx=save.gfx==='high'?'low':'high';store();paint();resize();preview()};
$('snd').onclick=()=>{save.snd=!save.snd;store();paint()};
let installPrompt=null;
addEventListener('beforeinstallprompt',e=>{e.preventDefault();installPrompt=e});
addEventListener('appinstalled',()=>$('install').hidden=true);
$('install').onclick=()=>{if(installPrompt){installPrompt.prompt();installPrompt=null;return}
 $('howto').hidden=false;$('howto').textContent=/iphone|ipad/i.test(navigator.userAgent)?'iPhone: Safari me kholo, Share dabao, phir Add to Home Screen.':'Chrome ya Edge ke menu me Install app ya Add to Home screen chuno.'};

/* ---------- loop ---------- */
let last=performance.now(),hudIn=0;
function loop(now){let dt=Math.min(.25,(now-last)/1000);last=now;
 if(state==='race'){
  for(let left=dt;left>0&&state==='race';left-=1/60){const before=Math.ceil(countdown);step(Math.min(left,1/60));if(countdown>0&&Math.ceil(countdown)<before)beep(500,.15,.06);if(before>0&&countdown<=0)beep(1000,.3,.07)}
  if(racing&&now-lastSent>66){lastSent=now;if(role==='host')for(const g of guests){if(g.racing&&g.conn.open)g.conn.send({t:'pos',id:'host',...mine()})}else if(hostConn&&hostConn.open)hostConn.send({t:'pos',...mine()})}
  if(state==='race'&&(hudIn-=dt)<=0){hudIn=.1;hud()}}
 hum();sync(Math.min(dt,.05),now/1000);renderer.render(scene,camera);requestAnimationFrame(loop)}
resize();paint();preview();requestAnimationFrame(loop);
if('serviceWorker'in navigator&&location.protocol.startsWith('http'))navigator.serviceWorker.register('sw.js').catch(()=>{});
