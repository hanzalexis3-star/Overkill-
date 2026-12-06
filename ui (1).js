'use strict';
/* OVERKILL: UI, input, audio, rendering glue, main loop. */
const $=id=>document.getElementById(id);
const LS={get(k,d){try{const v=localStorage.getItem(k);return v?JSON.parse(v):d}catch(e){return d}},set(k,v){try{localStorage.setItem(k,JSON.stringify(v))}catch(e){}}};
const DEF={sens:1,ads:1,fov:95,scale:1,fps:1,vol:.7,fx:1,name:'',agent:0,mode:'ffa',bots:3,diff:1,xh:{col:'#37f0ff',th:2,len:8,gap:4,dot:1,op:1,dyn:1},hud:{op:.8,sz:1,swap:0,pos:{}}};
const S=Object.assign({},DEF,LS.get('ok_set',{}));S.xh=Object.assign({},DEF.xh,S.xh||{});S.hud=Object.assign({},DEF.hud,S.hud||{});S.hud.pos=S.hud.pos||{};
const saveS=()=>LS.set('ok_set',S);
const TOUCH=('ontouchstart' in window)||(window.matchMedia&&matchMedia('(pointer:coarse)').matches);
const UI={playing:false,paused:false,edit:false,sb:false,camY:null,deadAt:0,killer:'',shake:0,lastFx:0};
const VM={kick:0,flash:0,sx:0,sy:0,dx:0,dy:0};
const BOTN=['AXEL','NYX','KIRA','ZED','ORION','VEGA','LYNX'];
/* ---------- audio ---------- */
let AC=null,MG=null,NB=null;
function audioInit(){if(AC){if(AC.state==='suspended')AC.resume();return}try{AC=new(window.AudioContext||window.webkitAudioContext)();MG=AC.createGain();MG.gain.value=S.vol;MG.connect(AC.destination);
  NB=AC.createBuffer(1,AC.sampleRate*.5,AC.sampleRate);const d=NB.getChannelData(0);for(let i=0;i<d.length;i++)d[i]=Math.random()*2-1}catch(e){}}
function tone(f0,f1,dur,type,vol,delay){if(!AC)return;const t=AC.currentTime+(delay||0),o=AC.createOscillator(),g=AC.createGain();o.type=type||'sine';o.frequency.setValueAtTime(f0,t);o.frequency.exponentialRampToValueAtTime(Math.max(20,f1),t+dur);
  g.gain.setValueAtTime(vol,t);g.gain.exponentialRampToValueAtTime(.0008,t+dur);o.connect(g);g.connect(MG);o.start(t);o.stop(t+dur+.02)}
function noise(dur,vol,f,delay,q){if(!AC)return;const t=AC.currentTime+(delay||0),s=AC.createBufferSource(),fl=AC.createBiquadFilter(),g=AC.createGain();s.buffer=NB;fl.type='bandpass';fl.frequency.value=f||2000;fl.Q.value=q||.6;
  g.gain.setValueAtTime(vol,t);g.gain.exponentialRampToValueAtTime(.0008,t+dur);s.connect(fl);fl.connect(g);g.connect(MG);s.start(t,Math.random()*.2);s.stop(t+dur+.02)}
function sfx(n,vol,pos){if(!AC||S.vol<=0)return;vol=vol==null?1:vol;
  if(pos){const p=me();if(p){const d=Math.hypot(pos[0]-p.pos[0],pos[1]-p.pos[1],pos[2]-p.pos[2]);vol*=1/(1+d*.09)}}if(vol<.02)return;
  switch(n){
   case'pulse':noise(.07,.5*vol,1800);tone(220,70,.09,'square',.18*vol);break;
   case'rail':noise(.35,.9*vol,500,0,.4);tone(160,30,.4,'sawtooth',.5*vol);tone(2400,300,.12,'sine',.25*vol);break;
   case'viper':noise(.045,.4*vol,2600);tone(300,110,.05,'square',.12*vol);break;
   case'breach':noise(.22,.9*vol,700,0,.4);tone(110,35,.2,'sawtooth',.45*vol);break;
   case'hell':noise(.2,.8*vol,900,0,.5);tone(150,45,.22,'sawtooth',.4*vol);break;
   case'halo':noise(.05,.45*vol,2300);tone(260,90,.07,'square',.15*vol);break;
   case'judge':noise(.12,.6*vol,1300);tone(190,60,.14,'sawtooth',.3*vol);break;
   case'twin':noise(.05,.4*vol,2000);tone(340,120,.06,'square',.14*vol);break;
   case'hit':tone(1700,1100,.05,'triangle',.3*vol);break;
   case'head':tone(2500,1800,.06,'triangle',.35*vol);tone(3200,2400,.08,'triangle',.25*vol,.05);break;
   case'kill':tone(660,990,.14,'triangle',.35*vol);tone(990,1500,.2,'triangle',.3*vol,.09);break;
   case'hurt':tone(140,70,.16,'sawtooth',.3*vol);break;
   case'reload':noise(.05,.3*vol,3000);noise(.05,.3*vol,2200,.35);break;
   case'jump':noise(.08,.12*vol,600);break;
   case'cast':noise(.3,.35*vol,1200,0,.3);tone(300,900,.25,'sine',.2*vol);break;
   case'boom':noise(.7,1*vol,260,0,.3);tone(90,24,.6,'sawtooth',.6*vol);break;
   case'ult':tone(80,40,.8,'sawtooth',.5*vol);tone(400,1200,.6,'square',.15*vol);noise(.6,.4*vol,900);break;
   case'ann':tone(120,50,.4,'square',.4*vol);tone(660,880,.3,'triangle',.25*vol,.08);break}}
/* ---------- crosshair ---------- */
function xhUpdate(el,gap){const x=S.xh;while(el.children.length<5){const i=document.createElement('i');i.style.position='absolute';el.appendChild(i)}
  const g=x.gap+gap,l=x.len,t=x.th,c=el.children,set=(i,a,b,w,h)=>{const s=c[i].style;s.left=a+'px';s.top=b+'px';s.width=w+'px';s.height=h+'px';s.background=x.col;s.opacity=x.op;s.boxShadow='0 0 0 1px rgba(0,0,0,.6)'};
  set(0,-t/2,-g-l,t,l);set(1,-t/2,g,t,l);set(2,-g-l,-t/2,l,t);set(3,g,-t/2,l,t);set(4,-t/2,-t/2,t,t);c[4].style.display=x.dot?'block':'none'}
/* ---------- settings UI ---------- */
function mkRow(parent,label,kind,obj,key,min,max,step,cb){const r=document.createElement('div');r.className='row';const l=document.createElement('label');l.textContent=label;r.appendChild(l);const i=document.createElement('input');
  if(kind==='range'){i.type='range';i.min=min;i.max=max;i.step=step;i.value=obj[key];const v=document.createElement('span');v.style.width='42px';v.textContent=(+obj[key]).toFixed(step<1?2:0);
    i.oninput=()=>{obj[key]=+i.value;v.textContent=(+i.value).toFixed(step<1?2:0);saveS();cb&&cb()};r.appendChild(i);r.appendChild(v)}
  else if(kind==='check'){i.type='checkbox';i.checked=!!obj[key];i.onchange=()=>{obj[key]=i.checked?1:0;saveS();cb&&cb()};r.appendChild(i)}
  else if(kind==='color'){i.type='color';i.value=obj[key];i.style.width='60px';i.oninput=()=>{obj[key]=i.value;saveS();cb&&cb()};r.appendChild(i)}
  parent.appendChild(r)}
function buildSettings(){const rx=()=>{xhUpdate($('xhp'),+S.xh.gap>=0?0:0)};
  const A=$('setAim');A.innerHTML='';mkRow(A,'SENSITIVITY','range',S,'sens',.1,3,.05);mkRow(A,'ADS MULTIPLIER','range',S,'ads',.3,2,.05);mkRow(A,'FIELD OF VIEW','range',S,'fov',70,120,1);
  const V=$('setVid');V.innerHTML='';mkRow(V,'RENDER SCALE','range',S,'scale',.5,1.25,.05,()=>resize());mkRow(V,'EFFECTS','range',S,'fx',0,1,.25);mkRow(V,'SHOW FPS','check',S,'fps',0,0,0,()=>{});
  const U=$('setAud');U.innerHTML='';mkRow(U,'VOLUME','range',S,'vol',0,1,.05,()=>{if(MG)MG.gain.value=S.vol});
  const X=$('setXh');X.innerHTML='';mkRow(X,'COLOR','color',S.xh,'col',0,0,0,rx);mkRow(X,'THICKNESS','range',S.xh,'th',1,6,1,rx);mkRow(X,'LENGTH','range',S.xh,'len',0,20,1,rx);mkRow(X,'GAP','range',S.xh,'gap',0,20,1,rx);mkRow(X,'OPACITY','range',S.xh,'op',.2,1,.05,rx);mkRow(X,'CENTER DOT','check',S.xh,'dot',0,0,0,rx);mkRow(X,'DYNAMIC (SPREAD)','check',S.xh,'dyn',0,0,0);
  const H=$('setHud');H.innerHTML='';mkRow(H,'BUTTON OPACITY','range',S.hud,'op',.3,1,.05,layoutTouch);mkRow(H,'BUTTON SIZE','range',S.hud,'sz',.6,1.5,.05,layoutTouch);mkRow(H,'SWAP SIDES','check',S.hud,'swap',0,0,0,layoutTouch);rx()}
/* ---------- touch buttons ---------- */
const BTN=[{id:'fire',t:'FIRE',x:.88,y:.6,s:1.25},{id:'fire2',t:'FIRE',x:.1,y:.5,s:.8},{id:'ads',t:'AIM',x:.76,y:.36,s:.85},{id:'jump',t:'JUMP',x:.94,y:.84,s:.9},{id:'crouch',t:'SLIDE',x:.82,y:.87,s:.85},
 {id:'reload',t:'R',x:.69,y:.7,s:.65},{id:'a0',t:'Q',x:.34,y:.88,s:.72},{id:'a1',t:'E',x:.42,y:.88,s:.72},{id:'a2',t:'C',x:.58,y:.88,s:.72},{id:'a3',t:'ULT',x:.5,y:.74,s:.85},{id:'tab',t:'TAB',x:.06,y:.15,s:.55},{id:'pause',t:'II',x:.94,y:.1,s:.5}];
function bpos(b){const p=S.hud.pos[b.id]||{x:b.x,y:b.y};return {x:S.hud.swap?1-p.x:p.x,y:p.y}}
function layoutTouch(){const T=$('touch');const base=Math.max(50,Math.min(92,innerHeight*.17))*S.hud.sz;
  for(const b of BTN){let el=T.querySelector('[data-id="'+b.id+'"]');if(!el){el=document.createElement('div');el.className='tb';el.dataset.id=b.id;T.appendChild(el)}
    const p=bpos(b),sz=base*b.s;el.style.left=p.x*100+'%';el.style.top=p.y*100+'%';el.style.width=el.style.height=sz+'px';el.style.opacity=S.hud.op;
    const m=b.id.match(/^a(\d)$/);const pl=me();el.textContent=m&&pl?AGENTS[pl.ch].ab[+m[1]].ic+' '+b.t:b.t;el.classList.toggle('edit',UI.edit)}}
/* ---------- input ---------- */
const IN={mx:0,mz:0,fire:0,fire2:0,ads:0,jump:0,crouch:0,sprint:0,k:{},joy:null,adsT:0};
function look(dx,dy,k){const p=me();if(!p||!p.alive||!UI.playing)return;const w=WEAPONS[AGENTS[p.ch].wep],z=(p.adsT||0)>0?lerp(1,w.zoom*S.ads,p.adsT):1;
  p.yaw-=dx*k*S.sens*z;p.pitch=clamp(p.pitch-dy*k*S.sens*z,-1.5,1.5);VM.dx+=dx*.0003;VM.dy+=dy*.0003}
function act(id,down){const p=me();if(!p)return;
  switch(id){
   case'fire':IN.fire=down;break;case'fire2':IN.fire2=down;break;
   case'ads':if(TOUCH&&!IN.kbd){if(down)IN.ads=IN.ads?0:1}else IN.ads=down;break;
   case'jump':IN.jump=down;break;case'crouch':IN.crouch=down;break;
   case'reload':if(down&&startReload(p))sfx('reload');break;
   case'a0':case'a1':case'a2':case'a3':if(down)tryCast(p,+id[1]);break;
   case'tab':UI.sb=!!down;break;
   case'pause':if(down)openPause();break}}
const KM={KeyQ:'a0',KeyE:'a1',KeyC:'a2',KeyX:'a3',KeyR:'reload',Tab:'tab',Space:'jump',ControlLeft:'crouch',KeyZ:'crouch'};
addEventListener('keydown',e=>{if(!UI.playing){return}IN.kbd=1;if(e.code==='Escape'){return}
  if(e.code==='Tab'||e.code==='Space')e.preventDefault();if(e.repeat)return;IN.k[e.code]=1;if(e.code==='ShiftLeft')IN.sprint=1;if(KM[e.code])act(KM[e.code],1);keysToMove()});
addEventListener('keyup',e=>{IN.k[e.code]=0;if(e.code==='ShiftLeft')IN.sprint=0;if(KM[e.code])act(KM[e.code],0);keysToMove()});
function keysToMove(){if(IN.joy)return;const k=IN.k;IN.mx=(k.KeyD?1:0)-(k.KeyA?1:0);IN.mz=(k.KeyW?1:0)-(k.KeyS?1:0)}
addEventListener('mousemove',e=>{if(document.pointerLockElement===$('gl'))look(e.movementX,e.movementY,.0022)});
addEventListener('mousedown',e=>{if(!UI.playing||TOUCH&&!IN.kbd&&!document.pointerLockElement)return;if(document.pointerLockElement!==$('gl')){$('gl').requestPointerLock&&$('gl').requestPointerLock();return}if(e.button===0)act('fire',1);else if(e.button===2){IN.kbd=1;act('ads',1)}});
addEventListener('mouseup',e=>{if(e.button===0)act('fire',0);else if(e.button===2)act('ads',0)});
addEventListener('contextmenu',e=>e.preventDefault());
document.addEventListener('pointerlockchange',()=>{if(!document.pointerLockElement&&UI.playing&&!TOUCH)openPause()});
/* touch */
const TT=new Map();let joyOrg=null;
function tStart(e){if(!UI.playing&&!UI.edit)return;e.preventDefault();audioInit();
  for(const t of e.changedTouches){const el=document.elementFromPoint(t.clientX,t.clientY),b=el&&el.closest?el.closest('.tb'):null;
    if(UI.edit){if(b)TT.set(t.identifier,{k:'drag',id:b.dataset.id});continue}
    if(b){TT.set(t.identifier,{k:'btn',id:b.dataset.id,el:b});act(b.dataset.id,1);b.classList.add('on')}
    else if(t.clientX<innerWidth*.5&&!joyOrg){joyOrg={id:t.identifier,x:t.clientX,y:t.clientY};TT.set(t.identifier,{k:'joy'});const jb=$('joyb');jb.classList.remove('hide');jb.style.left=t.clientX+'px';jb.style.top=t.clientY+'px';$('joys').style.left='60px';$('joys').style.top='60px';IN.joy=1}
    else TT.set(t.identifier,{k:'look',x:t.clientX,y:t.clientY})}}
function tMove(e){if(!UI.playing&&!UI.edit)return;e.preventDefault();
  for(const t of e.changedTouches){const s=TT.get(t.identifier);if(!s)continue;
    if(s.k==='look'){look(t.clientX-s.x,t.clientY-s.y,.0042);s.x=t.clientX;s.y=t.clientY}
    else if(s.k==='joy'){let dx=t.clientX-joyOrg.x,dy=t.clientY-joyOrg.y;const R=55,l=Math.hypot(dx,dy);if(l>R){dx*=R/l;dy*=R/l}$('joys').style.left=60+dx+'px';$('joys').style.top=60+dy+'px';
      const v=Math.min(1,l/R),dz=.12;if(v<dz){IN.mx=IN.mz=0;IN.sprint=0}else{IN.mx=dx/R;IN.mz=-dy/R;IN.sprint=(l>R*.92&&IN.mz>.45)?1:0}}
    else if(s.k==='drag'){const x=t.clientX/innerWidth,y=t.clientY/innerHeight;const px=S.hud.swap?1-x:x;S.hud.pos[s.id]={x:clamp(px,.03,.97),y:clamp(y,.05,.95)};layoutTouch()}}}
function tEnd(e){for(const t of e.changedTouches){const s=TT.get(t.identifier);if(!s)continue;TT.delete(t.identifier);
  if(s.k==='btn'){act(s.id,0);s.el.classList.remove('on')}else if(s.k==='joy'){joyOrg=null;IN.joy=0;IN.mx=IN.mz=0;IN.sprint=0;$('joyb').classList.add('hide')}else if(s.k==='drag')saveS()}}
document.addEventListener('touchstart',tStart,{passive:false});document.addEventListener('touchmove',tMove,{passive:false});document.addEventListener('touchend',tEnd,{passive:false});document.addEventListener('touchcancel',tEnd,{passive:false});
/* ---------- abilities / firing (local player) ---------- */
function tryCast(p,i){const a=AGENTS[p.ch].ab[i];if(!p.alive||G.state!=='play'||p.st.stun>0||p.cd[i]>0)return;if(a.ult&&p.ult<ULT_COST)return;
  p.cd[i]=a.cd||.5;if(a.ult)p.ult=0;const o=[p.pos[0],p.pos[1]+eyeH(p),p.pos[2]],d=lookDir(p);
  if(G.isHost)hostCast(p,i,o,d);else netSendCast(i,o,d);moveAbility(p,a);VM.kick=.6}
function tryFire(p){const r=ownerFire(p);if(!r)return false;if(G.isHost)hostShoot(p,r.o,r.d,r.w);else{netSendFire(r);localShotFx(p,r)}VM.kick=1;VM.flash=.06;return true}
function localShotFx(p,r){const h=rayWorld(r.o,r.d[0],120),t=h?h.t:70;const e=[r.o[0]+r.d[0][0]*t,r.o[1]+r.d[0][1]*t,r.o[2]+r.d[0][2]*t];
  addTracer([r.o[0],r.o[1]-.12,r.o[2]],e,AGENTS[p.ch].glow);if(h)sparks(e,h.n,AGENTS[p.ch].glow);sfx(r.w,.9)}
function localControl(p){
  p.ads=(IN.ads&&p.alive&&p.reload<=0&&p.st.stun<=0)?1:0;p.adsT=clamp((p.adsT||0)+(p.ads?1:-1)*DT*9,0,1);
  const inp={mx:IN.mx,mz:IN.mz,jump:IN.jump,crouch:IN.crouch,sprint:IN.sprint||(TOUCH&&IN.joy&&IN.sprint)};
  if(!G.isHost){p.prev[0]=p.pos[0];p.prev[1]=p.pos[1];p.prev[2]=p.pos[2];p.prevYaw=p.yaw;p.prevPitch=p.pitch;weaponTick(p,DT)}
  stepMove(p,inp,DT);
  if(p.jumped&&!p.jmpSnd){p.jmpSnd=1;sfx('jump',.6)}if(p.ground)p.jmpSnd=0;
  if(G.state!=='play')return;const w=WEAPONS[AGENTS[p.ch].wep],f=IN.fire||IN.fire2;
  if(w.burst){if(f&&!p.latch&&p.burst<=0&&canFire(p))p.burst=w.burst;if(p.burst>0&&p.fcd<=0&&canFire(p)){tryFire(p);p.burst--;if(p.burst<=0)p.fcd=w.gap}else if(p.burst>0&&p.ammo<=0)p.burst=0}
  else if(w.auto){if(f&&canFire(p))tryFire(p)}
  else if(f&&!p.latch&&canFire(p))tryFire(p);
  if(f&&!p.latch&&p.ammo<=0&&p.reload<=0&&startReload(p))sfx('reload');
  p.latch=f;
  if(p.reload>0&&!p.rSnd){p.rSnd=1;sfx('reload')}if(p.reload<=0)p.rSnd=0}
/* ---------- menus ---------- */
const SCR=['scrMain','scrHost','scrJoin','scrSet','scrPause'];
function show(id){for(const s of SCR)$(s).classList.toggle('hide',s!==id)}
function hideScr(){for(const s of SCR)$(s).classList.add('hide')}
function agentCards(){const g=$('agents');g.innerHTML='';AGENTS.forEach((a,i)=>{const d=document.createElement('div');d.className='card'+(S.agent===i?' sel':'');d.innerHTML='<i style="background:rgb('+a.col.map(v=>v*255|0)+')"></i><b>'+a.name+'</b><small>'+a.role+' · '+WEAPONS[a.wep].name+'</small>';d.onclick=()=>{S.agent=i;saveS();agentCards();agentInfo()};g.appendChild(d)})}
function agentInfo(){const a=AGENTS[S.agent],w=WEAPONS[a.wep];const keys=['Q','E','C','X'];
  $('agInfo').innerHTML='<b style="font-size:22px;letter-spacing:3px;color:rgb('+a.glow.map(v=>v*255|0)+')">'+a.name+'</b> <span class=note>'+a.role+' · '+a.hp+' HP</span><div class=note style="margin:4px 0 8px">'+a.desc+'</div><div class=note>WEAPON: <b>'+w.name+'</b> ('+w.type+') · '+w.dmg+(w.pel>1?'×'+w.pel:'')+' dmg · '+w.mag+' rounds</div><div class="ab-list" style="margin-top:6px">'+
   a.ab.map((b,i)=>'<div><b>['+keys[i]+']</b> '+b.ic+' '+b.n+(b.ult?' <span style="color:#ff3fd0">ULT</span>':' · '+b.cd+'s')+'</div>').join('')+'</div>'}
function menuInit(){$('name').value=S.name||'';$('name').oninput=()=>{S.name=$('name').value.slice(0,12);saveS()};agentCards();agentInfo();
  document.querySelectorAll('#modeSeg .btn').forEach(b=>{b.classList.toggle('on',b.dataset.m===S.mode);b.onclick=()=>{S.mode=b.dataset.m;saveS();document.querySelectorAll('#modeSeg .btn').forEach(x=>x.classList.toggle('on',x===b))}});
  const bots=$('bots'),diff=$('diff'),DN=['EASY','NORMAL','HARD'];bots.value=S.bots;diff.value=S.diff;const up=()=>{$('botsV').textContent=bots.value;$('diffV').textContent=DN[diff.value]};up();
  bots.oninput=()=>{S.bots=+bots.value;saveS();up()};diff.oninput=()=>{S.diff=+diff.value;saveS();up()};
  $('mnote').textContent=TOUCH?'Controls: left stick move · right side look · FIRE / AIM / JUMP / SLIDE buttons · Q E C abilities, ULT. Edit button layout in Settings.':'Controls: WASD · mouse · LMB fire · RMB aim · Space jump · Shift sprint · Ctrl slide/crouch · Q E C abilities · X ultimate · R reload · Tab scores.';
  buildSettings();}
function pname(){return (S.name||'').trim()||'PLAYER'}
function resetG(){G.players.clear();G.nextId=1;G.proj=[];G.zones=[];G.deploys=[];W.barriers.length=0;G.evq=[];G.over=false;G.winner=null;G.time=0;G.state='menu';UI.camY=null;PART.length=0;TRC.length=0;RINGS.length=0;$('kf').innerHTML=''}
function hostSession(){netClose();resetG();const p=addPlayer(pname(),S.agent,false,0);p.snaps=[];G.meId=p.id;G.hostId=p.id;G.mode=S.mode;G.limit=MODES[S.mode].limit;G.state='lobby';G.isHost=true;G.botDiff=S.diff;NET.role='solo'}
function assignTeams(){let i=0;const ps=[...G.players.values()].sort((a,b)=>(a.bot?1:0)-(b.bot?1:0));for(const p of ps)p.team=i++%2}
function startMatch(){const humans=[...G.players.values()].filter(p=>!p.bot).length;for(const p of [...G.players.values()])if(p.bot)G.players.delete(p.id);
  const nb=Math.min(S.bots,8-humans);for(let i=0;i<nb;i++)addPlayer(BOTN[i],(Math.random()*8)|0,true).snaps=[];
  G.mode=S.mode;G.limit=MODES[S.mode].limit;G.botDiff=S.diff;if(G.mode==='tdm')assignTeams();resetMatch();hostRoster()}
function enterGame(){hideScr();$('hud').classList.remove('hide');$('touch').classList.toggle('hide',!TOUCH);UI.playing=true;UI.paused=false;UI.sb=false;audioInit();layoutTouch();resize();
  if(!TOUCH){try{const r=$('gl').requestPointerLock();if(r&&r.catch)r.catch(()=>{})}catch(e){}}
  $('abs').innerHTML='';for(let i=0;i<4;i++){const d=document.createElement('div');d.className='ab'+(i===3?' ult':'');d.innerHTML='<small>'+['Q','E','C','X'][i]+'</small><span></span><u></u><em></em>';$('abs').appendChild(d)}
  $('abs').classList.toggle('hide',false);xhUpdate($('xh'),0)}
function openPause(){if(!UI.playing)return;UI.playing=false;UI.paused=true;for(const k in IN.k)IN.k[k]=0;IN.fire=IN.fire2=IN.ads=IN.jump=IN.crouch=IN.sprint=0;IN.mx=IN.mz=0;try{document.exitPointerLock()}catch(e){}show('scrPause')}
function resumeGame(){hideScr();UI.playing=true;UI.paused=false;audioInit();if(!TOUCH){try{const r=$('gl').requestPointerLock();if(r&&r.catch)r.catch(()=>{})}catch(e){}}}
function leaveMatch(){netClose();resetG();UI.playing=false;UI.paused=false;$('hud').classList.add('hide');$('sb').classList.add('hide');try{document.exitPointerLock()}catch(e){}show('scrMain')}
function peersText(){const n=[...G.players.values()].filter(p=>!p.bot).map(p=>p.name+(p.id===G.meId?' (you)':''));$('peers').textContent='Players: '+n.join(', ')}
NET.status=(ev,pe)=>{if(ev==='open'&&NET.role==='client')send(pe,{t:'hello',name:pname(),ch:S.agent},true);if(ev==='joined'){peersText();$('hMsg').textContent='Connected! You can add another friend or press START.';$('hMsg').className='note ok'}};
NET.onWelcome=()=>{enterGame()};
NET.onLost=()=>{if(UI.playing||UI.paused){alert('Lost connection to the host.');leaveMatch()}};
NET.onRoster=()=>{layoutTouch()};
/* QR scanning */
async function scanQR(video,msgEl,cb){try{if(!('BarcodeDetector' in window)){msgEl.textContent='This browser can\'t scan QR codes. Paste the code text instead.';msgEl.className='note err';return}
  const det=new BarcodeDetector({formats:['qr_code']}),st=await navigator.mediaDevices.getUserMedia({video:{facingMode:'environment'}});video.srcObject=st;video.classList.remove('hide');await video.play();let on=true;
  const loop=async()=>{if(!on)return;try{const r=await det.detect(video);if(r.length&&String(r[0].rawValue).startsWith('OK1|')){on=false;st.getTracks().forEach(t=>t.stop());video.classList.add('hide');cb(r[0].rawValue);return}}catch(e){}setTimeout(loop,140)};loop()}
  catch(e){msgEl.textContent='Camera error: '+(e.message||e)+' (paste the code instead)';msgEl.className='note err'}}
let INV=null;
function wireMenus(){
  $('bSolo').onclick=()=>{hostSession();startMatch();enterGame()};
  $('bSet').onclick=()=>{buildSettings();show('scrSet');UI.setFrom='scrMain'};
  $('setBack').onclick=()=>{show(UI.setFrom||'scrMain')};
  $('bHost').onclick=()=>{hostSession();peersText();INV=null;$('hInv').classList.add('hide');show('scrHost');if(!window.RTCPeerConnection)$('hMsg').textContent='WebRTC not supported in this browser.'};
  $('hBack').onclick=()=>{leaveMatch()};
  $('hLan').onclick=async()=>{const ok=await unlockLan();$('hMsg').textContent=ok?'LAN-address mode on. Tap ADD FRIEND again.':'Permission denied.';};
  $('hAdd').onclick=async()=>{$('hInv').classList.remove('hide');$('hMsg').textContent='Creating invite…';$('hMsg').className='note';$('hAns').value='';
    try{INV=await hostInvite();$('hCode').value=INV.code;QR.draw($('qrc'),INV.code,320,'#000','#fff');$('hMsg').textContent='Invite ready. Friend: JOIN LAN GAME → scan this.'}catch(e){$('hMsg').textContent=e.message||String(e);$('hMsg').className='note err'}};
  $('hCopy').onclick=()=>{$('hCode').select();try{navigator.clipboard.writeText($('hCode').value)}catch(e){document.execCommand('copy')}};
  const acc=async()=>{if(!INV)return;try{await INV.accept($('hAns').value);$('hMsg').textContent='Connecting…';$('hMsg').className='note'}catch(e){$('hMsg').textContent=e.message||String(e);$('hMsg').className='note err'}};
  $('hAcc').onclick=acc;$('hScan').onclick=()=>scanQR($('scanH'),$('hMsg'),c=>{$('hAns').value=c;acc()});
  $('hStart').onclick=()=>{startMatch();enterGame()};
  $('bJoin').onclick=()=>{netClose();resetG();$('jRep').classList.add('hide');$('jMsg').textContent='';show('scrJoin')};
  $('jBack').onclick=()=>{netClose();show('scrMain')};
  $('jLan').onclick=async()=>{const ok=await unlockLan();$('jMsg').textContent=ok?'LAN-address mode on. Tap CONNECT again.':'Permission denied.'};
  const go=async code=>{try{$('jMsg').textContent='Preparing reply…';$('jMsg').className='note';const r=await joinInvite(code);$('jOut').value=r.code;QR.draw($('qrc2'),r.code,320,'#000','#fff');$('jRep').classList.remove('hide');$('jMsg').textContent='Now show the reply to the host.'}catch(e){$('jMsg').textContent=e.message||String(e);$('jMsg').className='note err'}};
  $('jGo').onclick=()=>go($('jCode').value);$('jScan').onclick=()=>scanQR($('scanJ'),$('jMsg'),c=>{$('jCode').value=c;go(c)});
  $('jCopy').onclick=()=>{$('jOut').select();try{navigator.clipboard.writeText($('jOut').value)}catch(e){document.execCommand('copy')}};
  $('pRes').onclick=resumeGame;$('pSet').onclick=()=>{buildSettings();show('scrSet');UI.setFrom='scrPause'};$('pQuit').onclick=leaveMatch;
  $('hudEdit').onclick=()=>{hideScr();UI.edit=true;$('hud').classList.remove('hide');$('touch').classList.remove('hide');$('hudBar').classList.remove('hide');layoutTouch()};
  $('hudDone').onclick=()=>{UI.edit=false;$('hudBar').classList.add('hide');layoutTouch();if(!UI.paused&&!UI.playing){$('hud').classList.add('hide')}show(UI.setFrom||'scrMain')};
  $('hudReset').onclick=()=>{S.hud.pos={};saveS();layoutTouch()}}
/* ---------- effects ---------- */
const PART=[],TRC=[],RINGS=[],SS={};
const gcol=id=>{const p=G.players.get(id);return p?AGENTS[p.ch].glow:[1,1,1]};
function spawnP(x,y,z,vx,vy,vz,life,sz,c,g){if(PART.length>420)return;PART.push({x,y,z,vx,vy,vz,l:life,m:life,s:sz,c,g:g==null?14:g})}
function burst(x,y,z,n,sp,life,sz,c,up){n=Math.ceil(n*S.fx);for(let i=0;i<n;i++){const a=Math.random()*6.283,u=Math.random()*2-1,r=Math.sqrt(1-u*u);spawnP(x,y,z,Math.cos(a)*r*sp*Math.random(),u*sp*Math.random()+(up||0),Math.sin(a)*r*sp*Math.random(),life*(.5+Math.random()*.7),sz,c)}}
function sparks(p,n,c){const k=Math.ceil(5*S.fx);for(let i=0;i<k;i++)spawnP(p[0],p[1],p[2],n[0]*3+(Math.random()-.5)*4,n[1]*3+Math.random()*3,n[2]*3+(Math.random()-.5)*4,.3,.05,c)}
function addTracer(a,b,c){TRC.push({a,b,c,l:.1,m:.1});if(TRC.length>60)TRC.shift()}
function ring(x,y,z,r,life,c){RINGS.push({x,y,z,r,l:life,m:life,c});if(RINGS.length>30)RINGS.shift()}
function announce(t,sub){const a=$('ann');a.innerHTML=t+(sub?'<small>'+sub+'</small>':'');a.classList.remove('s');void a.offsetWidth;a.classList.add('s')}
function feed(txt,mine){const d=document.createElement('div');d.textContent=txt;if(mine)d.className='me';const k=$('kf');k.appendChild(d);while(k.children.length>5)k.removeChild(k.firstChild);setTimeout(()=>d.remove(),5000)}
const STREAK={2:'DOUBLE KILL',3:'TRIPLE KILL',4:'OVERKILL'};
function onGameEvent(e){const p=me(),mid=G.meId;
 try{switch(e.e){
  case'shot':{if(!G.isHost&&e.a===mid)break;const c=gcol(e.a);addTracer(e.o,[e.x,e.y,e.z],c);if(e.n)sparks([e.x,e.y,e.z],e.n,c);else if(e.k===1)burst(e.x,e.y,e.z,4,3,.3,.05,[1,.3,.4]);
    const t=performance.now();if(!SS[e.a]||t-SS[e.a]>45){SS[e.a]=t;sfx(e.w,e.a===mid?.9:1,e.o)}break}
  case'hit':{if(e.a===mid&&e.v!==mid){const h=$('hm');h.className=e.h?'h hs':'h';void h.offsetWidth;setTimeout(()=>{h.className=''},60);sfx(e.h?'head':'hit',.8)}
    if(e.v===mid&&p){sfx('hurt',.8);const o=$('dmgov');o.style.transition='none';o.style.opacity=Math.min(1,.35+e.d/60);setTimeout(()=>{o.style.transition='opacity .6s';o.style.opacity=0},30);UI.shake=Math.min(.12,UI.shake+e.d/900);
      const at=G.players.get(e.a);if(at&&at!==p){const th=Math.atan2(-(at.pos[0]-p.pos[0]),-(at.pos[2]-p.pos[2])),b=document.createElement('b');b.style.transform='rotate('+(-(th-p.yaw))+'rad)';$('dmgdir').appendChild(b);setTimeout(()=>b.remove(),1000)}}break}
  case'kill':{const a=G.players.get(e.a),v=G.players.get(e.v);const wn=a&&!e.s?AGENTS[a.ch].name:'';
    feed((a&&!e.s?a.name+'  ['+WEAPONS[AGENTS[a.ch].wep].name+']  '+(e.h?'⌖ ':''):'')+(v?v.name:'?')+(e.s?'  eliminated':''),e.a===mid||e.v===mid);
    if(e.a===mid&&!e.s){sfx('kill',.9);const n=e.n||1;if(STREAK[n])announce(STREAK[n],n+' KILLS');else if(n>4)announce('OVERKILL ×'+(n-3),n+' KILLS');else announce('+1 KILL',v?v.name:'');if(n>=2)sfx('ann',.8)}
    if(e.v===mid){UI.deadAt=performance.now();UI.killer=a&&!e.s?a.name:'THE VOID'}break}
  case'cast':{const q=G.players.get(e.a);sfx(e.i===3?'ult':'cast',.8,[e.x,e.y,e.z]);if(e.i===3){announce(AGENTS[e.ch].name+' · '+AGENTS[e.ch].ab[3].n,q?q.name:'');ring(e.x,e.y-1.5,e.z,6,.7,AGENTS[e.ch].glow)}else burst(e.x,e.y-.4,e.z,6,3,.4,.06,AGENTS[e.ch].glow);break}
  case'fx':{const c=e.c||[1,.6,.2],x=e.x,y=e.y,z=e.z,dm=p?Math.hypot(x-p.pos[0],z-p.pos[2]):99;
    switch(e.k){
     case'boom':burst(x,y,z,34,9,.7,.14,c,2);ring(x,y,z,e.r,.4,c);ring(x,y,z,e.r*.6,.3,[1,1,1]);sfx('boom',1,[x,y,z]);if(dm<e.r*3)UI.shake=Math.min(.35,UI.shake+.4/(1+dm*.15));break;
     case'death':burst(x,y,z,28,6,.9,.12,c,3);break;
     case'flash':burst(x,y,z,18,7,.5,.12,[1,1,1]);ring(x,y,z,e.r*.4,.25,[1,1,1]);sfx('boom',.5,[x,y,z]);break;
     case'blink':burst(x,y,z,16,4,.5,.08,c);break;
     case'storm':ring(x,y-1,z,e.r,.5,[.7,.5,1]);for(let i=0;i<8;i++){const a=Math.random()*6.283,r=Math.random()*e.r;burst(x+Math.cos(a)*r,y,z+Math.sin(a)*r,8,3,.5,.1,[.7,.6,1],7)}sfx('boom',1,[x,y,z]);UI.shake+=.15;break;
     case'heal':case'shield':ring(x,y-1,z,e.r,.7,c);burst(x,y-1,z,20,2,.9,.07,c,3);break;
     case'emp':ring(x,y-1,z,e.r,.6,[.9,.4,1]);ring(x,y-1,z,e.r*.5,.4,[1,1,1]);break;
     case'ping':ring(x,y,z,e.r,.8,c);break;
     case'zonepop':ring(x,y,z,e.r,.5,c);burst(x,y,z,12,4,.5,.1,c);break}break}
  case'imp':{const q=G.players.get(e.v);if(q&&(q.id===mid||(G.isHost&&q.bot))){q.vel[0]+=e.x;q.vel[1]=Math.max(q.vel[1],0)+e.y;q.vel[2]+=e.z;q.ground=false;q.coyote=0}break}
  case'over':UI.overAt=performance.now();UI.sb=true;sfx('ann',1);break;
  case'start':UI.sb=false;UI.camY=null;PART.length=0;TRC.length=0;announce('FIGHT','FIRST TO '+G.limit);break;
  case'joined':feed(e.n+' joined');break;case'left':feed(e.n+' left');break}}catch(er){console.warn(er)}}
/* ---------- rendering ---------- */
let gfx=null;const LST={opq:new InstList(3000),trn:new InstList(700),add:new InstList(3500),xr:new InstList(80),ov:new InstList(90),ova:new InstList(40)};
function resize(){if(gfx)gfx.resize(S.scale)}
function buildStatic(){const L=new InstList(1500);
  for(const b of W.solids){const st=STY[b.st];L.add((b.x0+b.x1)/2,(b.y0+b.y1)/2,(b.z0+b.z1)/2,b.x1-b.x0,b.y1-b.y0,b.z1-b.z0,0,0,st.c[0],st.c[1],st.c[2],st.g[0],st.g[1],st.g[2],.5)}
  for(const d of W.decor)L.add(d.x,d.h/2-2,d.z,d.w,d.h,d.w,0,0,d.st.c[0],d.st.c[1],d.st.c[2],d.st.g[0],d.st.g[1],d.st.g[2],d.em);gfx.setStatic(L)}
function drawPlayer(p,po,now,enemy){const ag=AGENTS[p.ch],cl=p.st.cloak>0;if(cl&&enemy&&Math.hypot(po.x-UI.cx,po.z-UI.cz)>13)return;
  const L=cl?LST.trn:LST.opq,h=1.8-.7*po.cr,g=G.mode==='tdm'?(p.team?[1,.25,.8]:[.2,.9,1]):ag.glow,bc=[ag.col[0]*.5,ag.col[1]*.5,ag.col[2]*.5],sy=Math.sin(po.yaw),cy=Math.cos(po.yaw);
  const P=(lx,ly,lz,sx,sy2,sz,rx,c,gl,em)=>L.add(po.x+lx*cy+lz*sy,po.y+ly,po.z-lx*sy+lz*cy,sx,sy2,sz,po.yaw,rx,c[0],c[1],c[2],gl[0],gl[1],gl[2],em);
  const sw=Math.min(1,(p.spd||0)/6)*Math.sin((p.ph||0)*2)*.7;
  P(-.13,h*.25,0,.22,h*.5,.26,sw,bc,g,.35);P(.13,h*.25,0,.22,h*.5,.26,-sw,bc,g,.35);P(0,h*.66,0,.56,h*.34,.34,0,bc,g,.5);
  P(0,h-.17,0,.3,.3,.3,po.pitch,ag.col,g,.8);P(0,h-.16,-.16,.24,.07,.05,po.pitch,[1,1,1],g,1.3);
  P(-.38,h*.62,-.05,.14,.44,.16,0,bc,g,.4);P(.3,h*.64,-.3,.1,.12,.62,po.pitch*.5,[.12,.12,.16],g,1);
  if(p.st.mark>0&&enemy){const X=LST.xr,P2=(lx,ly,lz,sx,sy2,sz)=>X.add(po.x,po.y+ly,po.z,sx,sy2,sz,po.yaw,0,1,.2,.3,1,.3,.4,1);P2(0,h*.5,0,.6,h,.4)}}
function poseOf(p,alpha,now){if(p.snaps&&p.snaps.length&&!(G.isHost&&p.bot))return remotePose(p,now);
  return {x:lerp(p.prev[0],p.pos[0],alpha),y:lerp(p.prev[1],p.pos[1],alpha),z:lerp(p.prev[2],p.pos[2],alpha),yaw:angLerp(p.prevYaw,p.yaw,alpha),pitch:lerp(p.prevPitch||0,p.pitch,alpha),cr:p.crouch}}
function addBoxR(L,x,y,z,sx,sy,sz,ry,rx,c,em){L.add(x,y,z,sx,sy,sz,ry,rx,c[0],c[1],c[2],c[0],c[1],c[2],em)}
function drawWorldFx(now,dt){const t=now/1000,O=LST.opq,T=LST.trn,A=LST.add;
  for(const z of G.zones){const c=z.col||[1,1,1];
    if(z.t==='smoke'){for(let k=0;k<4;k++){const a=t*.2+k*1.57,s=z.r*(1.1-k*.12);O.add(z.x+Math.cos(a)*z.r*.25,z.y+z.r*.55,z.z+Math.sin(a)*z.r*.25,s,s*1.1,s,a,0,c[0]*.55,c[1]*.55,c[2]*.6,c[0]*.5,c[1]*.5,c[2]*.6,.1)}}
    else if(z.t==='strike'){const k=.5+.5*Math.sin(t*14);T.add(z.x,z.y+20,z.z,.6,40,.6,0,0,1,1,1,.5,.9,1,1);A.add(z.x,z.y+.08,z.z,z.r*2,.1,z.r*2,0,0,0,0,0,c[0],c[1],c[2],1+k)}
    else{const fade=Math.min(1,(z.ttl||1)*2);T.add(z.x,z.y+.07,z.z,z.r*2,.12,z.r*2,0,0,c[0]*.5,c[1]*.5,c[2]*.5,c[0],c[1],c[2],.8*fade);
      if(z.t==='fire'){for(let k=0;k<5;k++){const a=k*1.3+t*2,r=z.r*.7*((k*.37)%1),f=(t*1.4+k*.31)%1;A.add(z.x+Math.cos(a)*r,z.y+.2+f*1.6,z.z+Math.sin(a)*r,.3*(1-f),.5*(1-f)+.1,.3*(1-f),a,0,c[0],c[1],c[2],c[0],c[1],c[2],1)}}
      else if(z.t==='pull'){for(let k=0;k<6;k++){const a=t*4+k*1.05,r=z.r*(.9-((t*.8+k*.17)%1)*.8);A.add(z.x+Math.cos(a)*r,z.y+.6+Math.sin(t*3+k)*.4,z.z+Math.sin(a)*r,.25,.25,.25,a,0,c[0],c[1],c[2],c[0],c[1],c[2],1)}A.add(z.x,z.y+1,z.z,.7,.7,.7,t*3,t*2,.8,.2,1,1,.4,1,1.5)}
      else{for(let k=0;k<3;k++){const a=k*2.1+t,r=z.r*.6;A.add(z.x+Math.cos(a)*r,z.y+.3+((t*.5+k*.3)%1)*1.5,z.z+Math.sin(a)*r,.15,.15,.15,0,0,c[0],c[1],c[2],c[0],c[1],c[2],.8)}}}}
  for(const b of W.barriers){const c=b.col||[.5,.8,1];T.add((b.x0+b.x1)/2,(b.y0+b.y1)/2,(b.z0+b.z1)/2,b.x1-b.x0,b.y1-b.y0,b.z1-b.z0,0,0,c[0]*.6,c[1]*.6,c[2]*.6,c[0],c[1],c[2],1)}
  for(const d of G.deploys){const c=d.col||[1,1,1];if(d.k==='mine'){O.add(d.x,d.y+.06,d.z,.55,.12,.55,0,0,.1,.1,.12,c[0],c[1],c[2],1+Math.sin(t*8))}
    else{O.add(d.x,d.y+.3,d.z,.6,.6,.6,0,0,.1,.1,.14,c[0],c[1],c[2],.8);O.add(d.x,d.y+.95,d.z,.3,.26,.8,d.yaw||0,0,.15,.15,.2,c[0],c[1],c[2],1.2)}}
  for(const q of G.proj){const c=q.col||[1,1,1],s=q.k==='dart'?.16:.26;A.add(q.x,q.y,q.z,s,s,s,t*6,t*5,c[0],c[1],c[2],c[0],c[1],c[2],1.5)}
  for(let i=RINGS.length-1;i>=0;i--){const r=RINGS[i];r.l-=dt;if(r.l<=0){RINGS.splice(i,1);continue}const k=1-r.l/r.m,s=r.r*2*(.15+.85*k);A.add(r.x,r.y+.1,r.z,s,.08,s,0,0,0,0,0,r.c[0],r.c[1],r.c[2],2*(1-k))}
  for(let i=TRC.length-1;i>=0;i--){const q=TRC[i];q.l-=dt;if(q.l<=0){TRC.splice(i,1);continue}const dx=q.b[0]-q.a[0],dy=q.b[1]-q.a[1],dz=q.b[2]-q.a[2],l=Math.hypot(dx,dy,dz)||1,k=q.l/q.m;
    A.add(q.a[0]+dx/2,q.a[1]+dy/2,q.a[2]+dz/2,.035*k+.01,.035*k+.01,l,Math.atan2(-dx,-dz),Math.asin(dy/l),q.c[0],q.c[1],q.c[2],q.c[0],q.c[1],q.c[2],1.6)}
  for(let i=PART.length-1;i>=0;i--){const q=PART[i];q.l-=dt;if(q.l<=0){PART.splice(i,1);continue}q.vy-=q.g*dt;q.x+=q.vx*dt;q.y+=q.vy*dt;q.z+=q.vz*dt;if(q.y<.03){q.y=.03;q.vy*=-.3;q.vx*=.6;q.vz*=.6}
    const k=q.l/q.m,s=q.s*(.4+.6*k);A.add(q.x,q.y,q.z,s,s,s,0,0,q.c[0],q.c[1],q.c[2],q.c[0],q.c[1],q.c[2],1.4)}}
function viewmodel(p,now,dt,asp){const w=WEAPONS[AGENTS[p.ch].wep],vm=w.vm,ag=AGENTS[p.ch],ads=p.adsT||0;if(w.scope&&ads>.7)return;
  VM.kick=Math.max(0,VM.kick-dt*9);VM.flash=Math.max(0,VM.flash-dt);VM.sx+=(-VM.dx-VM.sx)*Math.min(1,dt*10);VM.sy+=(VM.dy-VM.sy)*Math.min(1,dt*10);VM.dx*=.8;VM.dy*=.8;
  const sp=p.ground?Math.min(1,(p.spd||0)/7):0,ph=(p.walk||0)*1.1;
  let bx=lerp(.2,0,ads)+Math.sin(ph)*.008*sp*(1-ads*.8)+clamp(VM.sx,-.04,.04),by=lerp(-.2,-.125,ads)+Math.abs(Math.cos(ph))*.008*sp*(1-ads*.8)+clamp(VM.sy,-.04,.04),bz=lerp(-.38,-.3,ads)+VM.kick*.05,rx=VM.kick*.08;
  if(p.reload>0){const t=1-p.reload/w.reload,d=Math.sin(t*Math.PI);by-=d*.22;rx-=d*.7}
  if(p.st.stun>0)by-=.1;const L=LST.ov,A=LST.ova,c=vm.c,g=ag.glow,t=vm.t,l=vm.l*.6;
  const gun=(ox)=>{const x=bx+ox;L.add(x,by,bz-l/2,t,t*1.5,l,0,rx,c[0],c[1],c[2],g[0],g[1],g[2],.7);L.add(x,by-.002,bz-l-.04,t*.45,t*.45,l*.45,0,rx,c[0]*.6,c[1]*.6,c[2]*.6,g[0],g[1],g[2],1);
    L.add(x,by-t*1.4,bz-l*.2,t*.8,t*1.7,t*.9,0,rx+.25,c[0]*.7,c[1]*.7,c[2]*.7,g[0],g[1],g[2],.5);A.add(x,by+t*.76,bz-l*.5,t*.35,t*.2,l*.5,0,rx,g[0],g[1],g[2],g[0],g[1],g[2],1);
    L.add(x+.025,by-.14,bz+.02,.075,.075,.36,0,rx-.2,ag.col[0]*.5,ag.col[1]*.5,ag.col[2]*.5,g[0],g[1],g[2],.4);
    if(VM.flash>0){const s=.08+Math.random()*.06;A.add(x,by,bz-l-.12,s,s,s*1.6,0,0,1,.9,.6,1,.8,.4,2)}};
  gun(0);if(AGENTS[p.ch].wep==='twin')gun(-.36)}
/* ---------- main render ---------- */
function render(alpha,now,dt){if(!gfx)return;const L=LST;for(const k in L)L[k].clear();const p=me(),cv=$('gl'),asp=cv.width/cv.height;let cx,cy,cz,yaw,pitch,roll=0,fovh=S.fov*Math.PI/180,showVM=false;
  const orbit=!(UI.playing||UI.paused)||!p;
  if(orbit){const a=now/9000;cx=Math.cos(a)*40;cz=Math.sin(a)*40;cy=15;yaw=Math.atan2(-cx,-cz);pitch=-.32;fovh=1.2;UI.cx=cx;UI.cz=cz}
  else{cx=lerp(p.prev[0],p.pos[0],alpha);cz=lerp(p.prev[2],p.pos[2],alpha);const ty=lerp(p.prev[1],p.pos[1],alpha)+eyeH(p)-(p.alive?0:1.1*Math.min(1,(now-UI.deadAt)/400));
    if(UI.camY==null||Math.abs(ty-UI.camY)>1)UI.camY=ty;else UI.camY+=(ty-UI.camY)*Math.min(1,dt*(p.ground?22:70));cy=UI.camY;
    const w=WEAPONS[AGENTS[p.ch].wep];fovh*=lerp(1,w.zoom,p.adsT||0);const sp=p.ground?Math.min(1,(p.spd||0)/7):0,ph=(p.walk||0)*1.1;
    if(p.alive){cy+=Math.abs(Math.cos(ph))*.025*sp;roll=Math.sin(ph)*.004*sp;if(p.slide>0)roll+=.05}else roll=Math.min(1.2,(now-UI.deadAt)/350);
    yaw=p.yaw+p.rcY;pitch=p.pitch+p.rcP;UI.cx=cx;UI.cz=cz;
    if(UI.shake>.001){cx+=(Math.random()-.5)*UI.shake;cy+=(Math.random()-.5)*UI.shake;cz+=(Math.random()-.5)*UI.shake;UI.shake*=Math.pow(.02,dt)}
    showVM=p.alive}
  const v=2*Math.atan(Math.tan(fovh/2)/asp);UI.vfov=v;
  const vp=M4.mul(M4.persp(v,asp,.06,260),M4.view(cx,cy,cz,yaw,pitch,roll));
  for(const q of G.players.values()){if(q===p&&!orbit)continue;if(!q.alive)continue;const po=poseOf(q,alpha,now);q.ph=(q.ph||0)+(q.spd||0)*dt*.9;
    const enemy=q!==p&&!(G.mode==='tdm'&&p&&q.team===p.team);drawPlayer(q,po,now,enemy)}
  drawWorldFx(now,dt);
  if(showVM&&p)viewmodel(p,now,dt,asp);
  gfx.time=now/1000;gfx.flash=p&&p.st.blind>0?Math.min(1,p.st.blind*1.3):0;
  gfx.frame({vp,cam:[cx,cy,cz],opaque:L.opq,trans:L.trn,add:L.add,over:L.ov,overAdd:L.ova,vmVP:M4.persp(1.15,asp,.01,5),xray:L.xr})}
/* ---------- HUD ---------- */
let hudT=0,lastGap=-1,fpsN=0,fpsT=0,fpsV=0;
function hudFrame(now,dt){const p=me();if(!p||!UI.playing&&!UI.paused)return;const w=WEAPONS[AGENTS[p.ch].wep],ads=(p.adsT||0);
  const sc=w.scope&&ads>.85;$('scope').classList.toggle('hide',!sc||!p.alive);const xh=$('xh');xh.style.display=(sc||!p.alive)?'none':'block';
  if(S.xh.dyn&&p.alive){const gap=Math.tan(spreadDeg(p)*Math.PI/180)*(innerHeight/2)/Math.tan((UI.vfov||1)/2);if(Math.abs(gap-lastGap)>.5){lastGap=gap;xhUpdate(xh,gap)}}else if(lastGap!==0){lastGap=0;xhUpdate(xh,0)}
  $('flashov').style.opacity=p.st.blind>0?Math.min(1,p.st.blind*1.1):0;
  fpsN++;fpsT+=dt;if(fpsT>=.5){fpsV=Math.round(fpsN/fpsT);fpsN=0;fpsT=0}
  hudT+=dt;if(hudT<.08)return;hudT=0;
  $('fps').textContent=S.fps?fpsV+' FPS'+(NET.role!=='solo'?' · '+NET.role.toUpperCase():''):'';
  const ag=AGENTS[p.ch];$('hpn').textContent=Math.max(0,Math.ceil(p.hp))+(p.sh>0?' +'+Math.ceil(p.sh):'');$('hpb').firstChild.style.width=Math.max(0,p.hp/ag.hp*100)+'%';$('shb').firstChild.style.width=Math.min(100,p.sh/100*100)+'%';
  $('am').textContent=p.reload>0?'···':p.ammo;$('wn').textContent=w.name+(p.reload>0?' · RELOADING':'');
  const ab=$('abs').children;for(let i=0;i<4&&i<ab.length;i++){const a=ag.ab[i],c=p.cd[i],el=ab[i],rdy=a.ult?p.ult>=ULT_COST:c<=0;el.classList.toggle('rdy',rdy);el.children[1].textContent=a.ic;
    el.children[2].style.height=a.ult?(100-Math.min(100,p.ult))+'%':(a.cd?Math.min(100,c/a.cd*100):0)+'%';el.children[3].textContent=a.ult?Math.floor(Math.min(100,p.ult))+'%':(c>0?Math.ceil(c):'');
    const tb=document.querySelector('.tb[data-id="a'+i+'"]');if(tb)tb.style.filter=rdy?'':'brightness(.45)'}
  const ps=[...G.players.values()];if(G.mode==='tdm'){const t=[0,0];for(const q of ps)t[q.team]+=q.kills;$('t0').style.color='#37f0ff';$('t1').style.color='#ff3fd0';$('t0').textContent='CYAN '+t[0]+' / '+G.limit;$('t1').textContent='PINK '+t[1]+' / '+G.limit}
  else{let top=0;for(const q of ps)if(q!==p)top=Math.max(top,q.kills);$('t0').style.color='';$('t1').style.color='';$('t0').textContent='YOU '+p.kills+' / '+G.limit;$('t1').textContent='BEST RIVAL '+top}
  $('resp').textContent=!p.alive&&G.state==='play'?'ELIMINATED BY '+UI.killer+' · '+Math.max(0,Math.ceil(3-(now-UI.deadAt)/1000)):'';
  $('wait').classList.toggle('hide',G.state!=='lobby'||G.isHost);
  const sb=$('sb');if(UI.sb||G.over){sb.classList.remove('hide');sb.innerHTML=scoreHTML()}else sb.classList.add('hide')}
function scoreHTML(){const ps=[...G.players.values()].sort((a,b)=>b.kills-a.kills||a.deaths-b.deaths);let h='<div><h2>'+(G.over?(G.winner&&G.winner.id!=null?(G.players.get(G.winner.id)?G.players.get(G.winner.id).name:'?')+' WINS':G.winner&&G.winner.team!=null?(G.winner.team?'PINK':'CYAN')+' TEAM WINS':'MATCH OVER'):'SCOREBOARD')+'</h2><table><tr><th>PLAYER</th><th>AGENT</th><th>K</th><th>D</th>'+(G.mode==='tdm'?'<th>TEAM</th>':'')+'</tr>';
  for(const q of ps)h+='<tr'+(q.id===G.meId?' class=me':'')+'><td>'+String(q.name).replace(/[<>&]/g,'')+(q.bot?' ·bot':'')+'</td><td>'+AGENTS[q.ch].name+'</td><td>'+q.kills+'</td><td>'+q.deaths+'</td>'+(G.mode==='tdm'?'<td>'+(q.team?'PINK':'CYAN')+'</td>':'')+'</tr>';return h+'</table></div>'}
/* ---------- loop ---------- */
let last=performance.now(),acc=0;
function fixed(){const p=me();if(G.isHost&&G.state==='play')hostStep(DT);
  if(p&&G.state==='play'&&p.alive&&UI.playing)localControl(p);else if(p&&!G.isHost)weaponTick(p,DT);
  if(G.isHost)netHostTick(DT);else if(p)netClientTick(DT,p)}
function frame(t){requestAnimationFrame(frame);let dt=(t-last)/1000;last=t;if(dt>.1)dt=.1;if(dt<=0)dt=.001;
  try{const solo=NET.peers.length===0,hold=UI.paused&&solo;
    if(!hold&&(UI.playing||UI.paused||G.state==='lobby')){acc+=dt;let n=0;while(acc>=DT&&n<12){fixed();acc-=DT;n++}if(n>=12)acc=0}
    if(G.isHost&&G.over&&UI.overAt&&t-UI.overAt>10000){UI.overAt=0;resetMatch()}
    netFlushLocal();render(hold?0:acc/DT,t,dt);hudFrame(t,dt)}catch(e){showErr(e)}}
function showErr(e){const d=$('err');d.classList.remove('hide');d.textContent='Error: '+(e&&e.stack?e.stack.split('\n').slice(0,3).join(' | '):e);console.error(e)}
window.addEventListener('error',e=>showErr(e.error||e.message));
addEventListener('resize',()=>{resize();layoutTouch()});
document.addEventListener('visibilitychange',()=>{if(document.hidden&&UI.playing)openPause()});
try{gfx=new Gfx($('gl'));buildStatic()}catch(e){showErr(e)}
menuInit();wireMenus();resize();layoutTouch();requestAnimationFrame(frame);
window.OK={G,S,UI,NET,solo(){hostSession();startMatch();enterGame()},gfx,hostSession,startMatch,enterGame,IN,act,tryFire};
if('serviceWorker' in navigator&&location.protocol.startsWith('http')){let had=!!navigator.serviceWorker.controller;navigator.serviceWorker.addEventListener('controllerchange',()=>{if(had&&!UI.playing)location.reload();had=true});navigator.serviceWorker.register('sw.js').then(r=>r.update()).catch(()=>{})}
