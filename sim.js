/* OVERKILL: simulation (world, movement, combat, abilities, bots, match). Host-authoritative for damage. */
const clamp=(v,a,b)=>v<a?a:v>b?b:v, lerp=(a,b,t)=>a+(b-a)*t, rnd=(a,b)=>a+Math.random()*(b-a);
const angLerp=(a,b,t)=>{let d=b-a;while(d>Math.PI)d-=2*Math.PI;while(d<-Math.PI)d+=2*Math.PI;return a+d*t};
const hyp=(x,y)=>Math.sqrt(x*x+y*y), dist3=(a,b)=>Math.hypot(a[0]-b[0],a[1]-b[1],a[2]-b[2]);
const DT=1/120, GRAV=24, JUMP=8.4, PR=.38;
/* ---------------- world ---------------- */
const STY=[{c:[.06,.07,.13],g:[.15,.85,1]},{c:[.1,.055,.12],g:[1,.2,.8]},{c:[.075,.055,.15],g:[.6,.3,1]},{c:[.11,.07,.05],g:[1,.6,.2]},{c:[.045,.05,.08],g:[.2,.5,.8]}];
const W={solids:[],decor:[],spawns:[],barriers:[]};
(function buildWorld(){
  const S=W.solids;const box=(x0,y0,z0,x1,y1,z1,st)=>S.push({x0:Math.min(x0,x1),y0,z0:Math.min(z0,z1),x1:Math.max(x0,x1),y1,z1:Math.max(z0,z1),st:st||0});
  const quad=(x0,y0,z0,x1,y1,z1,st)=>{for(const sx of [1,-1])for(const sz of [1,-1])box(x0*sx,y0,z0*sz,x1*sx,y1,z1*sz,st)};
  box(-44,-4,-44,44,0,44,4);
  box(-34,0,-34,34,10,-32,4);box(-34,0,32,34,10,34,4);box(-34,0,-34,-32,10,34,4);box(32,0,-34,34,10,34,4);
  // central tower + stairs on 4 sides
  box(-6,0,-6,6,3.22,6,2);
  const n=7,sh=.46,sd=1.1;
  for(let k=0;k<n;k++){const h=(n-k)*sh,a=6+k*sd,b=6+(k+1)*sd;
    box(-2.5,0,a,2.5,h,b,2);box(-2.5,0,-b,2.5,h,-a,2);box(a,0,-2.5,b,h,2.5,2);box(-b,0,-2.5,-a,h,2.5,2)}
  for(const [x0,z0,x1,z1] of [[-6,-6,-3,-5.4],[3,-6,6,-5.4],[-6,5.4,-3,6],[3,5.4,6,6],[-6,-6,-5.4,-3],[-6,3,-5.4,6],[5.4,-6,6,-3],[5.4,3,6,6]])box(x0,3.22,z0,x1,4.1,z1,2);
  // quadrant set (mirrored 4x)
  quad(14,0,14,24,2.4,24,1);
  for(let k=0;k<5;k++)for(const sx of [1,-1])for(const sz of [1,-1]){const h=(5-k)*.48,a=14-(k+1)*1.1,b=14-k*1.1;box(a*sx,0,17*sz,b*sx,h,21*sz,1);box(17*sx,0,a*sz,21*sx,h,b*sz,1)}
  quad(14,2.4,23.4,24,3.3,24,1);quad(23.4,2.4,14,24,3.3,23.4,1);
  quad(8,0,16,10.5,1.4,18.5,3);quad(18,0,6,20.5,1.4,8.5,3);quad(26,0,6,28,2.3,8.2,3);quad(6,0,26,8.2,2.3,28,3);
  quad(9,0,22,10,4,31,0);quad(22,0,9,31,4,10,0);
  quad(16,0,2,17.5,5,3.5,0);quad(2,0,16,3.5,5,17.5,0);
  quad(4,0,18,7.5,1.2,19.6,4);quad(18,0,4,19.6,1.2,7.5,4);quad(10,0,-1.2,12,1.2,1.2,4);quad(-1.2,0,10,1.2,1.2,12,4);
  quad(12,0,10,13,2.6,12.5,2);quad(10,0,12,12.5,2.6,13,2);
  // decor skyline
  let sd0=7;const R=()=>(sd0=(sd0*16807)%2147483647)/2147483647;
  for(let i=0;i<70;i++){const a=i/70*Math.PI*2,d=48+R()*40,h=10+R()*46,w=3+R()*7,st=STY[Math.floor(R()*4)];
    W.decor.push({x:Math.cos(a)*d,z:Math.sin(a)*d,w,h,st,em:.3+R()*.6})}
  const sp=[[-28,-28],[28,-28],[-28,28],[28,28],[0,-28],[0,28],[-28,0],[28,0]];
  for(const [x,z] of sp)W.spawns.push({x,z,yaw:Math.atan2(x,z)});
})();
const ALLB=()=>W.solids.concat(W.barriers);
function boxHit(b,px,py,pz,r,h){return px-r<b.x1&&px+r>b.x0&&py<b.y1&&py+h>b.y0&&pz-r<b.z1&&pz+r>b.z0}
function collide(px,py,pz,r,h){const S=W.solids;for(let i=0;i<S.length;i++)if(boxHit(S[i],px,py,pz,r,h))return S[i];const B=W.barriers;for(let i=0;i<B.length;i++)if(boxHit(B[i],px,py,pz,r,h))return B[i];return null}
function rayBox(o,d,b,maxT){let t0=0,t1=maxT,nx=0,ny=0,nz=0;
  const lo=[b.x0,b.y0,b.z0],hi=[b.x1,b.y1,b.z1];
  for(let i=0;i<3;i++){const di=d[i],oi=o[i];if(Math.abs(di)<1e-9){if(oi<lo[i]||oi>hi[i])return null;continue}
    let ta=(lo[i]-oi)/di,tb=(hi[i]-oi)/di,s=-1;if(ta>tb){const q=ta;ta=tb;tb=q;s=1}
    if(ta>t0){t0=ta;nx=ny=nz=0;if(i===0)nx=s;else if(i===1)ny=s;else nz=s}
    if(tb<t1)t1=tb;if(t0>t1)return null}
  return {t:t0,n:[nx,ny,nz]}}
function rayWorld(o,d,maxT){let best=null;const S=W.solids,B=W.barriers;
  for(let i=0;i<S.length;i++){const h=rayBox(o,d,S[i],best?best.t:maxT);if(h&&h.t>=0&&(!best||h.t<best.t))best=h}
  for(let i=0;i<B.length;i++){const h=rayBox(o,d,B[i],best?best.t:maxT);if(h&&h.t>=0&&(!best||h.t<best.t)){best=h;best.bar=B[i]}}
  return best}
function raySphere(o,d,c,r,maxT){const ox=o[0]-c[0],oy=o[1]-c[1],oz=o[2]-c[2],b=ox*d[0]+oy*d[1]+oz*d[2],cc=ox*ox+oy*oy+oz*oz-r*r,disc=b*b-cc;if(disc<0)return null;const t=-b-Math.sqrt(disc);return t>=0&&t<=maxT?t:null}
const pHeight=p=>1.8-.7*(p.crouch||0), eyeH=p=>pHeight(p)-.18;
function rayPlayer(p,o,d,maxT){const h=pHeight(p),px=p.pos[0],py=p.pos[1],pz=p.pos[2];
  const th=raySphere(o,d,[px,py+h-.2,pz],.27,maxT);
  const hb=rayBox(o,d,{x0:px-.4,x1:px+.4,y0:py,y1:py+h-.42,z0:pz-.4,z1:pz+.4},maxT);
  if(th!=null&&(!hb||th<=hb.t+.05))return {t:th,head:true};if(hb)return {t:hb.t,head:false};return null}
function inSmoke(a,b){for(const z of G.zones){if(z.t!=='smoke')continue;const dx=b[0]-a[0],dy=b[1]-a[1],dz=b[2]-a[2],l2=dx*dx+dy*dy+dz*dz||1;let t=((z.x-a[0])*dx+(z.y+1-a[1])*dy+(z.z-a[2])*dz)/l2;t=clamp(t,0,1);
  if(Math.hypot(a[0]+dx*t-z.x,a[1]+dy*t-z.y-1,a[2]+dz*t-z.z)<z.r*.8)return true}return false}
function los(a,b){const dx=b[0]-a[0],dy=b[1]-a[1],dz=b[2]-a[2],l=Math.hypot(dx,dy,dz);if(l<.01)return true;const h=rayWorld(a,[dx/l,dy/l,dz/l],l);return !(h&&h.t<l-.3)&&!inSmoke(a,b)}
/* ---------------- game state ---------------- */
const G={players:new Map(),nextId:1,meId:0,isHost:true,mode:'ffa',limit:25,time:0,state:'menu',matchT:0,winner:null,
  proj:[],zones:[],deploys:[],evq:[],nid:1,botDiff:1,sendQ:null,bots:3,hostId:1,over:false};
const me=()=>G.players.get(G.meId);
function emit(e){G.evq.push(e);if(typeof onGameEvent==='function')onGameEvent(e)}
function newPlayer(id,name,ch,team,bot){const wp=WEAPONS[AGENTS[ch].wep];
  return {id,name,ch,team,bot:!!bot,pos:[0,0,0],prev:[0,0,0],vel:[0,0,0],yaw:0,pitch:0,prevYaw:0,prevPitch:0,crouch:0,slide:0,ground:false,coyote:0,jbuf:0,
    hp:AGENTS[ch].hp,sh:0,alive:false,respawn:1,ammo:wp.mag,reload:0,fcd:0,bloom:0,burst:0,burstT:0,shots:0,rcP:0,rcY:0,ads:0,
    cd:[0,0,0,0],ult:0,st:{slow:0,slowK:1,stun:0,haste:0,hasteK:1,rof:0,rofK:1,cloak:0,blind:0,mark:0},
    kills:0,deaths:0,streak:[],walk:0,spd:0,inp:{mx:0,mz:0,jump:0,crouch:0,sprint:0,fire:0,ads:0},seq:0,buf:[],lastHit:0,ai:null,dmgDealt:0,rs:0}}
function addPlayer(name,ch,bot,team){const id=G.nextId++;const p=newPlayer(id,name,ch,team==null?(id%2):team,bot);G.players.set(id,p);if(bot)p.ai={t:0,tgt:null,seen:0,wp:null,strafe:1,sT:0,lastPos:[0,0,0],stuck:0,react:0,mem:0,cast:0};return p}
function setAgent(p,ch){p.ch=ch;p.hp=AGENTS[ch].hp;const w=WEAPONS[AGENTS[ch].wep];p.ammo=w.mag;p.reload=0;p.cd=[0,0,0,0];p.ult=0;p.sh=0}
function spawnPoint(p){let best=null,bs=-1;for(const s of W.spawns){let md=1e9;for(const q of G.players.values()){if(q===p||!q.alive)continue;md=Math.min(md,Math.hypot(q.pos[0]-s.x,q.pos[2]-s.z))}
  const sc=md+Math.random()*8;if(sc>bs){bs=sc;best=s}}return best}
function respawn(p){const s=spawnPoint(p);p.pos=[s.x,0,s.z];p.prev=p.pos.slice();p.vel=[0,0,0];p.yaw=s.yaw;p.pitch=0;p.prevYaw=p.yaw;p.hp=AGENTS[p.ch].hp;p.sh=0;p.alive=true;
  const w=WEAPONS[AGENTS[p.ch].wep];p.ammo=w.mag;p.reload=0;p.fcd=0;p.bloom=0;p.cd=p.cd.map(c=>Math.min(c,4));p.st={slow:0,slowK:1,stun:0,haste:0,hasteK:1,rof:0,rofK:1,cloak:0,blind:0,mark:0};
  p.crouch=0;p.slide=0;p.rcP=p.rcY=0;p.rs=(p.rs||0)+1;p.invuln=2}
/* ---------------- movement (runs on the owner's machine / host for bots) ---------------- */
function stepMove(p,inp,dt){
  const ag=AGENTS[p.ch],wp=WEAPONS[ag.wep],st=p.st;
  let mx=inp.mx,mz=inp.mz;if(st.stun>0){mx=mz=0}
  let spd=6.4*ag.spd*wp.speed*(st.slow>0?st.slowK:1)*(st.haste>0?st.hasteK:1);
  const sprint=inp.sprint&&mz>.5&&!p.ads&&st.stun<=0;if(sprint)spd*=1.22;if(p.ads)spd*=.72;
  // crouch / slide
  const wantCrouch=!!inp.crouch&&st.stun<=0;
  if(wantCrouch&&!p.crouchHeld&&p.ground&&p.slide<=0&&hyp(p.vel[0],p.vel[2])>6.5){p.slide=.85;const h=hyp(p.vel[0],p.vel[2])||1,sp=Math.max(h,11.5);p.vel[0]=p.vel[0]/h*sp;p.vel[2]=p.vel[2]/h*sp}
  p.crouchHeld=wantCrouch;
  if(p.slide>0){p.slide-=dt;if(!wantCrouch&&p.slide<.55)p.slide=0}
  const crouching=wantCrouch||p.slide>0;if(crouching&&!p.ground&&p.slide<=0)spd*=.8;
  const tgtC=crouching?1:0;p.crouch+=(tgtC-p.crouch)*Math.min(1,dt*14);
  if(!crouching&&p.crouch>.02&&collide(p.pos[0],p.pos[1],p.pos[2],PR,1.8))p.crouch=Math.max(p.crouch,.5);
  if(wantCrouch&&p.slide<=0)spd*=.55;
  const sy=Math.sin(p.yaw),cy=Math.cos(p.yaw);let wx=-sy*mz+cy*mx,wz=-cy*mz-sy*mx;const wl=Math.hypot(wx,wz);if(wl>1){wx/=wl;wz/=wl}
  const v=p.vel;
  if(p.slide>0&&p.ground){const f=Math.exp(-dt*3.2);v[0]*=f;v[2]*=f;if(hyp(v[0],v[2])<4)p.slide=0}
  else if(p.ground){const tx=wx*spd,tz=wz*spd,a=(wl>.01?58:46)*dt,dx=tx-v[0],dz=tz-v[2],dl=Math.hypot(dx,dz);if(dl<=a){v[0]=tx;v[2]=tz}else{v[0]+=dx/dl*a;v[2]+=dz/dl*a}}
  else{const wl2=Math.hypot(wx,wz);if(wl2>.01){const ux=wx/wl2,uz=wz/wl2,cur=v[0]*ux+v[2]*uz,add=clamp(spd*1.05-cur,0,22*dt*Math.min(1,wl2));v[0]+=ux*add;v[2]+=uz*add}}
  // jump
  if(inp.jump)p.jbuf=.12;else p.jbuf=Math.max(0,p.jbuf-dt);
  p.coyote=p.ground?.1:Math.max(0,p.coyote-dt);
  if(p.jbuf>0&&p.coyote>0&&st.stun<=0){v[1]=JUMP;p.ground=false;p.coyote=0;p.jbuf=0;p.slide=0;p.jumped=true}
  v[1]-=GRAV*dt;
  // integrate + collide (axis separated, with step-up)
  const h=pHeight(p);let px=p.pos[0],py=p.pos[1],pz=p.pos[2];
  px+=v[0]*dt;let b=collide(px,py,pz,PR,h);
  if(b){let ok=false;if(p.ground||v[1]<=0){const top=b.y1;if(top-py<=.62&&top-py>=0&&!collide(px,top+.001,pz,PR,h)){py=top+.001;ok=true}}
    if(!ok){px=v[0]>0?b.x0-PR-.0005:b.x1+PR+.0005;v[0]=0}}
  pz+=v[2]*dt;b=collide(px,py,pz,PR,h);
  if(b){let ok=false;if(p.ground||v[1]<=0){const top=b.y1;if(top-py<=.62&&top-py>=0&&!collide(px,top+.001,pz,PR,h)){py=top+.001;ok=true}}
    if(!ok){pz=v[2]>0?b.z0-PR-.0005:b.z1+PR+.0005;v[2]=0}}
  py+=v[1]*dt;b=collide(px,py,pz,PR,h);p.ground=false;
  if(b){if(v[1]<0){py=b.y1+.0005;p.ground=true}else py=b.y0-h-.0005;v[1]=0}
  else if(v[1]<=0&&py<=.001&&false)p.ground=true;
  // ground snap for stairs descending
  if(!p.ground&&v[1]<=0&&v[1]>-6&&p.coyote>0&&!p.jumped){const bb=collide(px,py-.12,pz,PR,h);if(bb&&bb.y1<=py+.001){py=bb.y1+.0005;p.ground=true;v[1]=0}}
  if(p.ground)p.jumped=false;
  p.pos[0]=px;p.pos[1]=py;p.pos[2]=pz;
  p.spd=hyp(v[0],v[2]);if(p.ground)p.walk+=p.spd*dt*.62;
  if(py<-25){p.pos=[0,6,0];v[0]=v[1]=v[2]=0}
}
/* ---------------- weapons ---------------- */
function fireRate(p){const w=WEAPONS[AGENTS[p.ch].wep];return 60/(w.rpm*(p.st.rof>0?p.st.rofK:1))}
function spreadDeg(p){const w=WEAPONS[AGENTS[p.ch].wep];let s=p.ads?w.ads:w.spread;if(w.scope&&p.ads)s=0;
  s+=Math.min(p.spd,9)/9*(w.scope?(p.ads?3:1.5):.65)*(w.pel>1?.2:1);if(!p.ground)s+=w.scope?3:1.8;if(p.crouch>.5)s*=.6;return s+p.bloom}
function canFire(p){const w=WEAPONS[AGENTS[p.ch].wep];return p.alive&&p.fcd<=0&&p.reload<=0&&p.ammo>0&&p.st.stun<=0&&(w.type!=='x')}
/* Returns list of ray directions produced; caller sends them to host. Runs on owner's machine. */
function ownerFire(p){const w=WEAPONS[AGENTS[p.ch].wep];
  if(!canFire(p))return null;
  p.ammo--;p.fcd=fireRate(p);p.shots++;
  const sp=spreadDeg(p)*Math.PI/180;
  const eye=[p.pos[0],p.pos[1]+eyeH(p),p.pos[2]];
  const yaw=p.yaw+p.rcY,pit=p.pitch+p.rcP,dirs=[];
  for(let i=0;i<w.pel;i++){let a=Math.random()*Math.PI*2,r=Math.sqrt(Math.random())*sp;
    const y=yaw+Math.cos(a)*r,pt=pit+Math.sin(a)*r,cp=Math.cos(pt);dirs.push([-Math.sin(y)*cp,Math.sin(pt),-Math.cos(y)*cp])}
  // recoil + bloom
  const k=w.kick*Math.PI/180,pat=Math.sin(p.shots*1.9)*w.sway*Math.PI/180*(p.ads?.6:1);
  p.rcP+=k*(p.ads?.7:1);p.rcY+=pat;p.bloom=Math.min(w.bmax,p.bloom+w.bloom);
  if(p.ammo<=0)startReload(p);
  return {o:eye,d:dirs,w:AGENTS[p.ch].wep}}
function startReload(p){const w=WEAPONS[AGENTS[p.ch].wep];if(p.reload>0||p.ammo>=w.mag||!p.alive)return false;p.reload=w.reload;p.ads=0;return true}
function weaponTick(p,dt){const w=WEAPONS[AGENTS[p.ch].wep];p.fcd=Math.max(0,p.fcd-dt);
  p.bloom=Math.max(0,p.bloom-dt*(p.bloom>1.5?5:3));
  const rc=Math.min(1,dt*w.rec);p.rcP-=p.rcP*rc;p.rcY-=p.rcY*rc;
  if(p.reload>0){p.reload-=dt;if(p.reload<=0){p.reload=0;p.ammo=w.mag}}
  for(let i=0;i<4;i++)p.cd[i]=Math.max(0,p.cd[i]-dt);
  const s=p.st;for(const k of ['slow','stun','haste','rof','cloak','blind','mark'])if(s[k]>0)s[k]=Math.max(0,s[k]-dt)}
/* ---------------- host: damage & kills ---------------- */
function friendly(a,b){return G.mode==='tdm'&&a.team===b.team&&a!==b}
function damage(vic,att,amt,head,pos,kind){if(!vic.alive||G.over)return;if(vic.invuln>0)return;if(friendly(att,vic))return;
  let d=amt;if(vic.sh>0){const a=Math.min(vic.sh,d);vic.sh-=a;d-=a}vic.hp-=d;vic.lastHit=G.time;
  if(att&&att!==vic){att.ult=Math.min(ULT_COST,att.ult+amt*.2);att.dmgDealt+=amt}
  emit({e:'hit',a:att?att.id:0,v:vic.id,d:Math.round(amt),h:head?1:0,x:pos?pos[0]:vic.pos[0],y:pos?pos[1]:vic.pos[1]+1.2,z:pos?pos[2]:vic.pos[2],k:kind||0});
  if(vic.hp<=0)killPlayer(vic,att,head,kind)}
function killPlayer(vic,att,head,kind){vic.hp=0;vic.alive=false;vic.deaths++;vic.respawn=3;vic.sh=0;vic.deathT=G.time;
  if(att&&att!==vic&&!friendly(att,vic)){att.kills++;att.ult=Math.min(ULT_COST,att.ult+22);att.streak.push(G.time);att.streak=att.streak.filter(t=>G.time-t<4.5);
    emit({e:'kill',a:att.id,v:vic.id,h:head?1:0,w:att.ch,n:att.streak.length,k:kind||0})}
  else emit({e:'kill',a:vic===att?0:(att?att.id:0),v:vic.id,h:0,w:att?att.ch:0,n:0,k:kind||0,s:1});
  if(vic===att)vic.kills=Math.max(0,vic.kills-1);
  emit({e:'fx',k:'death',x:vic.pos[0],y:vic.pos[1]+1,z:vic.pos[2],c:AGENTS[vic.ch].col});
  checkWin()}
function score(p){return p.kills}
function checkWin(){if(G.over)return;let best=null;
  if(G.mode==='tdm'){const t=[0,0];for(const p of G.players.values())t[p.team]+=p.kills;if(t[0]>=G.limit)best={team:0};else if(t[1]>=G.limit)best={team:1}}
  else for(const p of G.players.values())if(p.kills>=G.limit)best={id:p.id};
  if(best)endMatch(best)}
function endMatch(w){G.over=true;G.winner=w;G.state='over';G.overT=G.time;emit({e:'over',w})}
function resetMatch(){G.over=false;G.winner=null;G.state='play';G.time=0;G.proj=[];G.zones=[];G.deploys=[];W.barriers.length=0;
  for(const p of G.players.values()){p.kills=0;p.deaths=0;p.ult=0;p.streak=[];respawn(p);p.cd=[0,0,0,0]}emit({e:'start'})}
/* host: resolve one set of rays from a shooter */
function hostShoot(p,o,dirs,wk,dm,force){const w=WEAPONS[wk];if(!force&&(!p.alive||p.st.stun>0))return;
  for(const d of dirs){const l=Math.hypot(d[0],d[1],d[2])||1,dd=[d[0]/l,d[1]/l,d[2]/l];let maxT=120,hw=rayWorld(o,dd,maxT);if(hw)maxT=hw.t;
    let bp=null,bh=null;for(const q of G.players.values()){if(q===p||!q.alive||friendly(p,q))continue;const h=rayPlayer(q,o,dd,maxT);if(h&&(!bh||h.t<bh.t)){bh=h;bp=q}}
    let end,kind=0;if(bh){maxT=bh.t;kind=1}end=[o[0]+dd[0]*maxT,o[1]+dd[1]*maxT,o[2]+dd[2]*maxT];
    emit({e:'shot',a:p.id,o:[o[0],o[1]-.1,o[2]],x:end[0],y:end[1],z:end[2],k:kind,n:hw&&!bh?hw.n:null,w:wk});
    if(hw&&hw.bar&&!bh)hw.bar.hp-=w.dmg*(w.pel>1?1:1.2);
    if(bh){const fall=maxT>25?Math.max(.72,1-(maxT-25)/90):1;damage(bp,p,(dm||w.dmg)*(bh.head&&!force?w.head:1)*fall,bh.head&&!force,end,0)}}}
/* ---------------- host: abilities ---------------- */
function lookDir(p){const cp=Math.cos(p.pitch);return [-Math.sin(p.yaw)*cp,Math.sin(p.pitch),-Math.cos(p.yaw)*cp]}
function hostCast(p,i,o,d){const a=AGENTS[p.ch].ab[i],q=a.p;if(!p.alive)return;
  const eye=o||[p.pos[0],p.pos[1]+eyeH(p),p.pos[2]],dir=d||lookDir(p);
  if(a.ult)p.ult=0;
  emit({e:'cast',a:p.id,i,ch:p.ch,x:eye[0],y:eye[1],z:eye[2]});
  switch(a.k){
    case 'grenade':case 'dart':{G.proj.push({id:G.nid++,own:p.id,k:a.k,x:eye[0]+dir[0]*.6,y:eye[1]+dir[1]*.6-.1,z:eye[2]+dir[2]*.6,vx:dir[0]*q.sp+p.vel[0]*.4,vy:dir[1]*q.sp+3,vz:dir[2]*q.sp+p.vel[2]*.4,t:q.fuse||4,q,col:AGENTS[p.ch].col});break}
    case 'dart':break;
    case 'zone':{const h=rayWorld(eye,dir,q.range),t=h?h.t-.2:q.range,pt=[eye[0]+dir[0]*t,eye[1]+dir[1]*t,eye[2]+dir[2]*t];
      let gy=groundAt(pt[0],pt[1],pt[2]);const cnt=q.line||1;
      if(cnt>1){const fl=Math.hypot(dir[0],dir[2])||1,fx=dir[0]/fl,fz=dir[2]/fl;for(let k=0;k<cnt;k++){const off=(k-(cnt-1)/2)*q.z.r*1.5;addZone(p,q.z,eye[0]+fx*Math.min(t,q.range)*.8-fz*0+(-fz)*off,groundAt(eye[0]+fx*Math.min(t,q.range)*.8-fz*off,pt[1],eye[2]+fz*Math.min(t,q.range)*.8+fx*off),eye[2]+fz*Math.min(t,q.range)*.8+fx*off)}}
      else addZone(p,q.z,pt[0],gy,pt[2]);break}
    case 'wall':{const n=q.multi||1,fl=Math.hypot(dir[0],dir[2])||1,fx=dir[0]/fl,fz=dir[2]/fl;const alongX=Math.abs(fz)>Math.abs(fx);
      for(let k=0;k<n;k++){const dd=3.2+k*0+(n>1?1.5:0),off=n>1?(k-1)*q.w*.95:0;let cx=p.pos[0]+fx*dd+(alongX?off:0),cz=p.pos[2]+fz*dd+(alongX?0:off);
        const hw=alongX?q.w/2:.3,hd=alongX?.3:q.w/2,gy=groundAt(cx,p.pos[1]+.5,cz);
        W.barriers.push({id:G.nid++,own:p.id,x0:cx-hw,x1:cx+hw,z0:cz-hd,z1:cz+hd,y0:gy,y1:gy+q.h,hp:q.hp,ttl:q.dur,col:AGENTS[p.ch].col})}
      break}
    case 'buff':{const s=p.st;if(q.haste){s.haste=q.dur;s.hasteK=q.haste}if(q.rof){s.rof=q.dur;s.rofK=q.rof}if(q.cloak)s.cloak=q.dur;if(q.shield)p.sh=Math.max(p.sh,q.shield);break}
    case 'pulse':{const r=q.r;for(const t of G.players.values()){if(!t.alive)continue;const dd=dist3(p.pos,t.pos);if(dd>r)continue;const ally=t===p||(G.mode==='tdm'&&t.team===p.team);
      if(ally){if(q.heal)t.hp=Math.min(AGENTS[t.ch].hp,t.hp+q.heal);if(q.shield)t.sh=Math.max(t.sh,q.shield);if(q.haste){t.st.haste=6;t.st.hasteK=q.haste}}
      else{if(q.dmg)damage(t,p,q.dmg*(1-dd/r*.4),false,null,2);if(q.stun)t.st.stun=Math.max(t.st.stun,q.stun);if(q.reveal)t.st.mark=Math.max(t.st.mark,q.reveal)}}
      emit({e:'fx',k:q.fx,x:p.pos[0],y:p.pos[1]+1,z:p.pos[2],r,c:AGENTS[p.ch].col});break}
    case 'dash':{if(q.stun){const r=q.stun.r;for(const t of G.players.values()){if(t===p||!t.alive||friendly(p,t))continue;if(dist3(p.pos,t.pos)<r+3){t.st.stun=Math.max(t.st.stun,q.stun.dur);damage(t,p,q.stun.dmg,false,null,2)}}}break}
    case 'turret':{G.deploys.push({id:G.nid++,own:p.id,k:'turret',x:p.pos[0]+dir[0]*1.4,y:groundAt(p.pos[0]+dir[0]*1.4,p.pos[1]+.5,p.pos[2]+dir[2]*1.4),z:p.pos[2]+dir[2]*1.4,hp:q.hp,ttl:q.dur,fcd:.5,q,yaw:p.yaw,col:AGENTS[p.ch].col});break}
    case 'mine':{G.deploys.push({id:G.nid++,own:p.id,k:'mine',x:p.pos[0]+dir[0]*1.2,y:groundAt(p.pos[0]+dir[0]*1.2,p.pos[1]+.5,p.pos[2]+dir[2]*1.2),z:p.pos[2]+dir[2]*1.2,hp:1,ttl:q.dur,arm:1,q,col:AGENTS[p.ch].col});break}
    case 'strike':{const h=rayWorld(eye,dir,q.range),t=h?h.t:q.range;const pt=[eye[0]+dir[0]*t,groundAt(eye[0]+dir[0]*t,eye[1]+dir[1]*t,eye[2]+dir[2]*t),eye[2]+dir[2]*t];
      G.zones.push({id:G.nid++,own:p.id,t:'strike',x:pt[0],y:pt[1],z:pt[2],r:q.r,ttl:q.delay+.1,q,fuse:q.delay,col:q.col});break}
  }}
function groundAt(x,y,z){let best=0;for(const b of W.solids){if(x>b.x0-.2&&x<b.x1+.2&&z>b.z0-.2&&z<b.z1+.2&&b.y1<=y+1.2&&b.y1>best)best=b.y1}return best}
function addZone(p,z,x,y,zz){G.zones.push({id:G.nid++,own:p.id,t:z.t,x,y,z:zz,r:z.r,ttl:z.dur,max:z.dur,dps:z.dps||0,slow:z.slow,haste:z.haste,pull:z.pull,col:z.col,tick:0})}
function detonate(pr){const q=pr.q,own=G.players.get(pr.own),fx=q.fx;
  if(pr.k==='dart'){for(const t of G.players.values())if(t.alive&&t!==own&&dist3([pr.x,pr.y,pr.z],t.pos)<q.r)t.st.mark=Math.max(t.st.mark,q.dur);emit({e:'fx',k:'ping',x:pr.x,y:pr.y,z:pr.z,r:q.r,c:pr.col});return}
  if(!fx)return;
  if(fx.t==='boom'){boom(own,pr.x,pr.y,pr.z,fx.r,fx.dmg,fx.kb,pr.col)}
  else if(fx.t==='zone'){addZone(own,fx.z,pr.x,groundAt(pr.x,pr.y,pr.z),pr.z);emit({e:'fx',k:'zonepop',x:pr.x,y:pr.y,z:pr.z,r:fx.z.r,c:fx.z.col})}
  else if(fx.t==='flash'){emit({e:'fx',k:'flash',x:pr.x,y:pr.y,z:pr.z,r:fx.r,dur:fx.dur,c:[1,1,1]})
    for(const t of G.players.values()){if(!t.alive)continue;const d=dist3([pr.x,pr.y,pr.z],t.pos);if(d>fx.r)continue;if(!los([pr.x,pr.y,pr.z],[t.pos[0],t.pos[1]+1.5,t.pos[2]]))continue;
      const lk=lookDir(t),to=[pr.x-t.pos[0],pr.y-t.pos[1]-1.5,pr.z-t.pos[2]],tl=Math.hypot(...to)||1,dot=(lk[0]*to[0]+lk[1]*to[1]+lk[2]*to[2])/tl;
      t.st.blind=Math.max(t.st.blind,fx.dur*(.35+.65*Math.max(0,dot+.2)))}}
  else if(fx.t==='stun'){emit({e:'fx',k:'emp',x:pr.x,y:pr.y,z:pr.z,r:fx.r,c:pr.col});for(const t of G.players.values())if(t.alive&&t!==own&&!friendly(own,t)&&dist3([pr.x,pr.y,pr.z],t.pos)<fx.r)t.st.stun=Math.max(t.st.stun,fx.dur)}}
function boom(own,x,y,z,r,dmg,kb,col){emit({e:'fx',k:'boom',x,y,z,r,c:col||[1,.6,.2]});
  for(const t of G.players.values()){if(!t.alive)continue;const c=[t.pos[0],t.pos[1]+.9,t.pos[2]],d=dist3([x,y,z],c);if(d>r)continue;
    const f=1-d/r*.65;if(t!==own||true){if(t!==own||dmg>0)damage(t,own,dmg*f*(t===own?.35:1),false,null,1)}
    if(kb){const dx=c[0]-x,dy=c[1]-y+.5,dz=c[2]-z,l=Math.hypot(dx,dy,dz)||1;emit({e:'imp',v:t.id,x:dx/l*kb*f,y:dy/l*kb*f*.8+2,z:dz/l*kb*f})}}
  for(const b of W.barriers)if(Math.hypot((b.x0+b.x1)/2-x,(b.z0+b.z1)/2-z)<r+2)b.hp-=dmg*.5}
function hostWorldStep(dt){
  // projectiles
  for(let i=G.proj.length-1;i>=0;i--){const p=G.proj[i];p.t-=dt;p.vy-=(p.q.g||20)*dt;
    const o=[p.x,p.y,p.z],mv=[p.vx*dt,p.vy*dt,p.vz*dt],l=Math.hypot(...mv)||1e-6,h=rayWorld(o,[mv[0]/l,mv[1]/l,mv[2]/l],l+.1);
    if(h&&h.t<=l+.05){const n=h.n,dp=p.vx*n[0]+p.vy*n[1]+p.vz*n[2],bn=p.q.bnc||.3;p.vx=(p.vx-2*dp*n[0])*bn;p.vy=(p.vy-2*dp*n[1])*bn;p.vz=(p.vz-2*dp*n[2])*bn;
      p.x=o[0]+mv[0]/l*Math.max(0,h.t-.06);p.y=o[1]+mv[1]/l*Math.max(0,h.t-.06);p.z=o[2]+mv[2]/l*Math.max(0,h.t-.06);
      if(p.k==='dart'){detonate(p);G.proj.splice(i,1);continue}
      if(n[1]>.5&&Math.abs(p.vy)<1.5){p.vy=0;p.vx*=.8;p.vz*=.8}}
    else{p.x+=mv[0];p.y+=mv[1];p.z+=mv[2]}
    if(p.k==='dart'){for(const t of G.players.values())if(t.alive&&t.id!==p.own&&Math.hypot(t.pos[0]-p.x,t.pos[2]-p.z)<.7&&p.y>t.pos[1]&&p.y<t.pos[1]+1.9){detonate(p);G.proj.splice(i,1);p.dead=1;break}if(p.dead)continue}
    if(p.t<=0){detonate(p);G.proj.splice(i,1)}}
  // zones
  for(let i=G.zones.length-1;i>=0;i--){const z=G.zones[i];z.ttl-=dt;
    if(z.t==='strike'){z.fuse-=dt;if(z.fuse<=0&&!z.done){z.done=1;boom(G.players.get(z.own),z.x,z.y+.5,z.z,z.r,z.q.dmg,14,z.col);}if(z.ttl<=0)G.zones.splice(i,1);continue}
    z.tick-=dt;if(z.tick<=0){z.tick=.25;const own=G.players.get(z.own);
      for(const t of G.players.values()){if(!t.alive)continue;const dx=t.pos[0]-z.x,dz=t.pos[2]-z.z,dd=Math.hypot(dx,dz);if(dd>z.r||t.pos[1]>z.y+3.2)continue;const ally=t===own||(G.mode==='tdm'&&own&&t.team===own.team);
        if(z.t==='fire'){if(!ally)damage(t,own,z.dps*.25,false,null,3)}
        else if(z.t==='slow'){if(!ally){t.st.slow=.6;t.st.slowK=z.slow}}
        else if(z.t==='haste'){if(ally){t.st.haste=.6;t.st.hasteK=z.haste}}
        else if(z.t==='pull'){if(!ally||t!==own){const l=dd||1;emit({e:'imp',v:t.id,x:-dx/l*z.pull*.3,y:t.ground?1.6:0,z:-dz/l*z.pull*.3});if(!ally)damage(t,own,z.dps*.25,false,null,3)}}}}
    if(z.ttl<=0)G.zones.splice(i,1)}
  // barriers
  for(let i=W.barriers.length-1;i>=0;i--){const b=W.barriers[i];b.ttl-=dt;if(b.ttl<=0||b.hp<=0)W.barriers.splice(i,1)}
  // deployables
  for(let i=G.deploys.length-1;i>=0;i--){const d=G.deploys[i];d.ttl-=dt;const own=G.players.get(d.own);
    if(d.ttl<=0||d.hp<=0||!own){if(d.hp<=0)emit({e:'fx',k:'boom',x:d.x,y:d.y+.5,z:d.z,r:2,c:d.col});G.deploys.splice(i,1);continue}
    if(d.k==='mine'){d.arm-=dt;if(d.arm<=0)for(const t of G.players.values())if(t.alive&&t!==own&&!friendly(own,t)&&Math.hypot(t.pos[0]-d.x,t.pos[2]-d.z)<2&&Math.abs(t.pos[1]-d.y)<2){boom(own,d.x,d.y+.3,d.z,d.q.r,d.q.dmg,10,d.col);G.deploys.splice(i,1);break}}
    else if(d.k==='turret'){d.fcd-=dt;let best=null,bd=1e9;const o=[d.x,d.y+1.3,d.z];
      for(const t of G.players.values()){if(!t.alive||t===own||friendly(own,t))continue;const c=[t.pos[0],t.pos[1]+1.2,t.pos[2]],dd=dist3(o,c);if(dd<d.q.range&&dd<bd&&los(o,c)){bd=dd;best=c}}
      if(best){const l=bd,dir=[(best[0]-o[0])/l,(best[1]-o[1])/l,(best[2]-o[2])/l];d.yaw=Math.atan2(-dir[0],-dir[2]);
        if(d.fcd<=0){d.fcd=60/d.q.rpm;const sp=.03,dd=[dir[0]+rnd(-sp,sp),dir[1]+rnd(-sp,sp),dir[2]+rnd(-sp,sp)];
          hostShoot(own,o,[dd],'pulse',d.q.dmg,true)}}}}
  // regen of statuses handled in weaponTick for all
}
/* turret shots use PULSE tracer but own damage: patch via dmg override */
const _origShoot=hostShoot;
/* ---------------- bots ---------------- */
function aimAt(p,tx,ty,tz,speed,dt){const ex=p.pos[0],ey=p.pos[1]+eyeH(p),ez=p.pos[2],dx=tx-ex,dy=ty-ey,dz=tz-ez;
  const ty2=Math.atan2(-dx,-dz),tp=Math.atan2(dy,Math.hypot(dx,dz));p.yaw=angLerp(p.yaw,ty2,Math.min(1,speed*dt));p.pitch=lerp(p.pitch,clamp(tp,-1.4,1.4),Math.min(1,speed*dt));
  let da=ty2-p.yaw;while(da>Math.PI)da-=2*Math.PI;while(da<-Math.PI)da+=2*Math.PI;return Math.abs(da)+Math.abs(tp-p.pitch)}
function botRandomWp(){for(let i=0;i<20;i++){const x=rnd(-29,29),z=rnd(-29,29);if(!collide(x,0,z,.6,1.8)&&!collide(x,.3,z,.6,1.8))return [x,0,z]}return [0,0,28]}
function botStep(b,dt){const ai=b.ai,diff=G.botDiff,wk=AGENTS[b.ch].wep,w=WEAPONS[wk];ai.t-=dt;ai.sT-=dt;ai.cast-=dt;
  const eye=[b.pos[0],b.pos[1]+eyeH(b),b.pos[2]];
  if(ai.t<=0){ai.t=.12+Math.random()*.08;let best=null,bd=1e9;
    for(const e of G.players.values()){if(e===b||!e.alive||friendly(b,e))continue;const d=dist3(b.pos,e.pos);if(d>55||d>bd)continue;if(e.st.cloak>0&&d>7)continue;
      if(los(eye,[e.pos[0],e.pos[1]+1.2,e.pos[2]])){best=e;bd=d}}
    if(best){if(ai.tgt!==best.id){ai.react=[.45,.3,.18][diff]+Math.random()*.15}ai.tgt=best.id;ai.mem=2.2}else{ai.mem-=ai.t;if(ai.mem<=0)ai.tgt=null}
    if(!ai.tgt&&(!ai.wp||dist3(b.pos,ai.wp)<2.5||ai.stuck>2)){ai.wp=botRandomWp();ai.stuck=0}
    if(ai.sT<=0){ai.strafe=Math.random()<.5?-1:1;ai.sT=rnd(.6,1.6)}
    if(!ai.lp||dist3(ai.lp,b.pos)>=0){if(ai.lpT===undefined)ai.lpT=0;ai.lpT+=.15;if(ai.lpT>.6){ai.lpT=0;if(ai.lp&&dist3(ai.lp,b.pos)<.35&&(ai.tgt||ai.wp))ai.stuck++;else ai.stuck=Math.max(0,ai.stuck-1);ai.lp=b.pos.slice()}}}
  const inp={mx:0,mz:0,jump:0,crouch:0,sprint:0};const tg=ai.tgt?G.players.get(ai.tgt):null;
  if(tg&&tg.alive){const tp=[tg.pos[0],tg.pos[1]+(tg.crouch>.5?.9:1.25),tg.pos[2]],d=dist3(b.pos,tg.pos);
    const sp=[5,8,12][diff]+(ai.react>0?-3:0),err=aimAt(b,tp[0],tp[1],tp[2],sp,dt);ai.react-=dt;
    inp.mx=ai.strafe*.9;inp.mz=d>20?1:d<7?-.7:.1;if(d>14)inp.sprint=1;
    if(ai.stuck>1)inp.jump=1;
    const canShoot=ai.react<=0&&err<[.09,.06,.04][diff]+(d<10?.06:0);
    if(canShoot&&b.fcd<=0&&b.reload<=0&&b.ammo>0){
      if(w.burst){}const r=ownerFireBot(b,diff);if(r)hostShoot(b,r.o,r.d,r.w)}
    if(b.ammo<=0)startReload(b);
    if(ai.cast<=0){ai.cast=rnd(1.5,3.5);botAbility(b,tg,d)}}
  else{const wp=ai.wp||b.pos;const dx=wp[0]-b.pos[0],dz=wp[2]-b.pos[2];aimAt(b,wp[0],b.pos[1]+1.5,wp[2],3.2,dt);inp.mz=1;inp.sprint=1;if(ai.stuck>1){inp.jump=1;inp.mx=ai.strafe}
    if(b.ammo<WEAPONS[wk].mag*.5)startReload(b);
    if(ai.cast<=0){ai.cast=rnd(3,6);botAbility(b,null,0)}}
  b.inp=inp}
function ownerFireBot(b,diff){const w=WEAPONS[AGENTS[b.ch].wep];if(!canFire(b))return null;
  b.ammo--;b.fcd=fireRate(b)*(w.auto?1:1.15);b.shots++;const err=[2.4,1.4,.7][diff]*Math.PI/180+Math.min(b.spd,8)*.0035,dirs=[];
  const eye=[b.pos[0],b.pos[1]+eyeH(b),b.pos[2]];
  for(let i=0;i<w.pel;i++){let a=Math.random()*Math.PI*2,r=Math.sqrt(Math.random())*(err+(w.pel>1?w.spread*Math.PI/180:0));
    const y=b.yaw+Math.cos(a)*r,pt=b.pitch+Math.sin(a)*r,cp=Math.cos(pt);dirs.push([-Math.sin(y)*cp,Math.sin(pt),-Math.cos(y)*cp])}
  if(b.ammo<=0)startReload(b);return {o:eye,d:dirs,w:AGENTS[b.ch].wep}}
function botAbility(b,tg,d){const ready=[];for(let i=0;i<4;i++){const a=AGENTS[b.ch].ab[i];if(b.cd[i]<=0&&(!a.ult||b.ult>=ULT_COST))ready.push(i)}if(!ready.length)return;
  const i=ready[rnd(0,ready.length)|0],a=AGENTS[b.ch].ab[i],k=a.k;
  const mine=['dash','blink','leap'].includes(k);
  if(tg){if((k==='grenade'||k==='zone'||k==='dart'||k==='strike')&&d<32)castBot(b,i,tg);else if(['buff','pulse','wall','turret'].includes(k)&&(k!=='pulse'||d<12||a.p.heal))castBot(b,i,tg);else if(mine&&Math.random()<.35)castBot(b,i,tg)}
  else if(['mine','turret','buff'].includes(k)&&Math.random()<.3&&k!=='buff')castBot(b,i,null);
  else if(mine&&Math.random()<.2)castBot(b,i,null)}
function castBot(b,i,tg){const a=AGENTS[b.ch].ab[i];b.cd[i]=a.cd||1;
  if(tg){const eye=[b.pos[0],b.pos[1]+eyeH(b),b.pos[2]],d=dist3(eye,tg.pos)||1,lead=a.k==='grenade'?.15:0;
    const dx=tg.pos[0]-eye[0],dy=tg.pos[1]+.8-eye[1]+(a.k==='grenade'?d*.12:0),dz=tg.pos[2]-eye[2];b.yaw=Math.atan2(-dx,-dz);b.pitch=Math.atan2(dy,Math.hypot(dx,dz))}
  hostCast(b,i);moveAbility(b,a)}
function moveAbility(p,a){const q=a.p,d=lookDir(p),fl=Math.hypot(d[0],d[2])||1,fx=d[0]/fl,fz=d[2]/fl;
  if(a.k==='dash'){p.vel[0]=fx*q.v;p.vel[2]=fz*q.v;p.vel[1]=Math.max(p.vel[1],q.up||0);if(q.up)p.ground=false;p.slide=0}
  else if(a.k==='leap'){p.vel[0]=fx*q.fwd;p.vel[2]=fz*q.fwd;p.vel[1]=q.up;p.ground=false;p.coyote=0}
  else if(a.k==='blink'){const eye=[p.pos[0],p.pos[1]+1,p.pos[2]],h=rayWorld(eye,[fx,0,fz],q.dist+.8);let t=h?Math.max(0,h.t-.7):q.dist;
    for(;t>0;t-=.4){if(!collide(p.pos[0]+fx*t,p.pos[1],p.pos[2]+fz*t,PR,1.8))break}
    p.pos[0]+=fx*t;p.pos[2]+=fz*t;p.prev[0]=p.pos[0];p.prev[2]=p.pos[2];emit({e:'fx',k:'blink',x:p.pos[0],y:p.pos[1]+1,z:p.pos[2],c:AGENTS[p.ch].col})}}
/* ---------------- host main step ---------------- */
function hostStep(dt){G.time+=dt;
  for(const p of G.players.values()){
    p.prev[0]=p.pos[0];p.prev[1]=p.pos[1];p.prev[2]=p.pos[2];p.prevYaw=p.yaw;p.prevPitch=p.pitch;
    if(p.invuln>0)p.invuln-=dt;
    if(!p.alive){if(!G.over&&G.time-p.deathT>=3&&G.state==='play'){respawn(p)}continue}
    weaponTick(p,dt);
    if(p.sh>0&&false)p.sh=0;
    if(p.bot){botStep(p,dt);stepMove(p,p.inp,dt)}
    else if(p.id===G.meId){/* local movement is driven by UI */}
    // passive: tick abilities buff regen none
  }
  hostWorldStep(dt)}
if(typeof module!=='undefined')module.exports={G,W,AGENTS,WEAPONS};
