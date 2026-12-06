/* OVERKILL: networking. WebRTC data channels, manual (serverless) signaling via QR/text, host-authoritative sync. */
const r2=x=>Math.round(x*100)/100;
const NET={peers:[],role:'solo',acc:0,onStatus:null,lastRoster:0};
/* ---- compact signaling code: v1|ufrag|pwd|fp|ip:port,ip:port ---- */
function sdpToCode(sdp){const g=r=>{const m=sdp.match(r);return m?m[1].trim():''};
  const uf=g(/a=ice-ufrag:(\S+)/),pw=g(/a=ice-pwd:(\S+)/),fp=g(/a=fingerprint:sha-256 (\S+)/).replace(/:/g,'');
  const c=[];for(const m of sdp.matchAll(/a=candidate:\S+ \d+ udp \d+ (\S+) (\d+) typ host/gi)){if(m[1].includes(':'))continue;const s=m[1]+':'+m[2];if(!c.includes(s))c.push(s)}
  if(!uf||!pw||fp.length!==64||!c.length)throw new Error('No network address found. Turn on the hotspot / Wi-Fi first, then try "LAN-address mode".');
  return 'OK1|'+uf+'|'+pw+'|'+fp+'|'+c.join(',')}
function codeToSdp(code,role){const p=code.trim().split('|');if(p[0]!=='OK1'||p.length<5)throw new Error('That code is not valid.');
  const fp=p[3].toUpperCase().match(/.{2}/g).join(':');
  const cs=p[4].split(',').map((a,i)=>{const k=a.lastIndexOf(':');return 'a=candidate:'+(i+1)+' 1 udp '+(2122260223-i)+' '+a.slice(0,k)+' '+a.slice(k+1)+' typ host'});
  return ['v=0','o=- 1 2 IN IP4 127.0.0.1','s=-','t=0 0','a=group:BUNDLE 0','a=msid-semantic: WMS','m=application 9 UDP/DTLS/SCTP webrtc-datachannel','c=IN IP4 0.0.0.0',
    'a=ice-ufrag:'+p[1],'a=ice-pwd:'+p[2],'a=fingerprint:sha-256 '+fp,'a=setup:'+(role==='offer'?'actpass':'active'),'a=mid:0','a=sctp-port:5000','a=max-message-size:262144',...cs,''].join('\r\n')}
async function unlockLan(){try{const s=await navigator.mediaDevices.getUserMedia({audio:true});s.getTracks().forEach(t=>t.stop());return true}catch(e){return false}}
function gatherDone(pc,ms){return new Promise(res=>{if(pc.iceGatheringState==='complete')return res();const t=setTimeout(res,ms||3500);pc.addEventListener('icegatheringstatechange',()=>{if(pc.iceGatheringState==='complete'){clearTimeout(t);res()}})})}
function mkPeer(){const pc=new RTCPeerConnection({iceServers:[]});const pe={pc,rel:null,unr:null,open:false,pid:0};
  pe.rel=pc.createDataChannel('r',{negotiated:true,id:0,ordered:true});pe.unr=pc.createDataChannel('u',{negotiated:true,id:1,ordered:false,maxRetransmits:0});
  pe.rel.onopen=()=>{pe.open=true;NET.status&&NET.status('open',pe)};
  pe.rel.onclose=()=>{if(pe.open){pe.open=false;netPeerClosed(pe)}};
  pc.onconnectionstatechange=()=>{if(pc.connectionState==='failed'||pc.connectionState==='closed'||pc.connectionState==='disconnected'){if(pe.open){pe.open=false;netPeerClosed(pe)}}};
  const h=ev=>{try{netRecv(pe,JSON.parse(ev.data))}catch(e){console.warn(e)}};pe.rel.onmessage=h;pe.unr.onmessage=h;return pe}
/* HOST: make an invite for one friend; returns {code, accept(answerCode)} */
async function hostInvite(){const pe=mkPeer();const off=await pe.pc.createOffer();await pe.pc.setLocalDescription(off);await gatherDone(pe.pc);
  const code=sdpToCode(pe.pc.localDescription.sdp);NET.role='host';G.isHost=true;NET.peers.push(pe);
  return {code,pe,accept:async ans=>{await pe.pc.setRemoteDescription({type:'answer',sdp:codeToSdp(ans,'answer')})}}}
/* CLIENT: takes host invite, returns answer code; connection opens once host accepts */
async function joinInvite(code){const pe=mkPeer();await pe.pc.setRemoteDescription({type:'offer',sdp:codeToSdp(code,'offer')});const ans=await pe.pc.createAnswer();await pe.pc.setLocalDescription(ans);await gatherDone(pe.pc);
  NET.role='client';G.isHost=false;NET.host=pe;NET.peers=[pe];return {code:sdpToCode(pe.pc.localDescription.sdp),pe}}
function send(pe,obj,rel){const ch=rel?pe.rel:pe.unr;if(pe.open&&ch.readyState==='open'){try{ch.send(JSON.stringify(obj))}catch(e){}}}
function netClose(){for(const p of NET.peers){try{p.pc.close()}catch(e){}}NET.peers=[];NET.host=null;NET.role='solo';G.isHost=true}
function netPeerClosed(pe){
  if(NET.role==='host'){const p=[...G.players.values()].find(q=>q.net===pe);if(p){G.players.delete(p.id);hostRoster();emit({e:'left',n:p.name})}NET.peers=NET.peers.filter(x=>x!==pe)}
  else if(NET.role==='client'){NET.onLost&&NET.onLost()}}
/* ---- roster (names/agents/teams) ---- */
function rosterList(){return [...G.players.values()].map(p=>({id:p.id,n:p.name,c:p.ch,t:p.team,b:p.bot?1:0}))}
function hostRoster(){const m={t:'roster',l:rosterList(),mode:G.mode,lim:G.limit,host:G.hostId};for(const pe of NET.peers)send(pe,m,true)}
/* ---- receive ---- */
function netRecv(pe,m){
  if(NET.role==='host'){const p=pe.pid?G.players.get(pe.pid):null;
    switch(m.t){
      case 'hello':{const q=addPlayer(String(m.name||'Player').slice(0,12),m.ch|0,false,undefined);q.net=pe;pe.pid=q.id;q.snaps=[];
        if(G.mode==='tdm'){let c=[0,0];for(const x of G.players.values())if(x!==q)c[x.team]++;q.team=c[0]<=c[1]?0:1}
        if(G.state==='play')respawn(q);send(pe,{t:'welcome',id:q.id,mode:G.mode,lim:G.limit,host:G.hostId},true);hostRoster();emit({e:'joined',n:q.name});NET.status&&NET.status('joined',pe);break}
      case 'agent':if(p){setAgent(p,m.ch|0);hostRoster()}break;
      case 's':if(p&&p.alive){p.pos[0]=m.x;p.pos[1]=m.y;p.pos[2]=m.z;p.vel[0]=m.vx;p.vel[1]=m.vy;p.vel[2]=m.vz;p.yaw=m.yw;p.pitch=m.pt;p.crouch=m.cr;p.ads=m.ad;p.ground=!!m.g;p.spd=Math.hypot(m.vx,m.vz);
        p.snaps.push({t:performance.now(),x:m.x,y:m.y,z:m.z,yaw:m.yw,pitch:m.pt,cr:m.cr});if(p.snaps.length>12)p.snaps.shift()}break;
      case 'fire':if(p&&p.alive&&G.state==='play'){const rate=fireRate(p);if(p.fcd>rate*.7)break;p.fcd=rate;hostShoot(p,m.o,m.d,AGENTS[p.ch].wep)}break;
      case 'cast':if(p&&p.alive&&G.state==='play'){const a=AGENTS[p.ch].ab[m.i];if(!a||p.cd[m.i]>.8)break;if(a.ult&&p.ult<ULT_COST)break;p.cd[m.i]=a.cd||1;hostCast(p,m.i,m.o,m.d)}break;
    }}
  else{
    switch(m.t){
      case 'welcome':G.meId=m.id;G.mode=m.mode;G.limit=m.lim;G.hostId=m.host;NET.onWelcome&&NET.onWelcome();break;
      case 'roster':{const seen=new Set();for(const r of m.l){seen.add(r.id);let p=G.players.get(r.id);if(!p){p=newPlayer(r.id,r.n,r.c,r.t,!!r.b);p.snaps=[];G.players.set(r.id,p)}
        else{if(p.ch!==r.c&&r.id!==G.meId)setAgent(p,r.c);p.name=r.n;p.team=r.t;if(r.id===G.meId&&p.ch!==r.c)p.ch=r.c}}
        for(const id of [...G.players.keys()])if(!seen.has(id))G.players.delete(id);G.mode=m.mode;G.limit=m.lim;NET.onRoster&&NET.onRoster();break}
      case 'snap':applySnap(m);break;
      case 'ev':for(const e of m.l){if(e.e==='over'){G.over=true;G.winner=e.w;G.state='over'}else if(e.e==='start'){G.over=false;G.winner=null;G.state='play'}onGameEvent(e)}break;
    }}}
function applySnap(m){const now=performance.now();G.time=m.tm;if(m.st)G.state=m.st;
  for(const a of m.p){const p=G.players.get(a[0]);if(!p)continue;const me=a[0]===G.meId;
    p.hp=a[6];p.sh=a[7];const was=p.alive;p.alive=!!a[8];p.kills=a[10];p.deaths=a[11];p.crouch=a[9];
    if(me){p.ult=a[12];const s=p.st;s.stun=a[14];s.slow=a[15];s.slowK=a[16]||1;s.haste=a[17];s.hasteK=a[18]||1;s.blind=a[19];s.mark=a[20];s.cloak=a[21];
      if(a[13]!==p.rs){p.rs=a[13];p.pos=[a[1],a[2],a[3]];p.prev=p.pos.slice();p.vel=[0,0,0];p.yaw=a[4];p.pitch=0;p.prevYaw=p.yaw;const w=WEAPONS[AGENTS[p.ch].wep];p.ammo=w.mag;p.reload=0;p.rcP=p.rcY=0;p.alive=!!a[8];NET.onRespawn&&NET.onRespawn()}}
    else{p.ult=a[12];p.st.stun=a[14];p.st.mark=a[20];p.st.cloak=a[21];p.spd=a[22];p.ground=!!a[23];p.snaps.push({t:now,x:a[1],y:a[2],z:a[3],yaw:a[4],pitch:a[5],cr:a[9]});if(p.snaps.length>12)p.snaps.shift();p.pos=[a[1],a[2],a[3]];p.rs=a[13];p.ammo=a[24]}}
  G.proj=m.pr.map(a=>({id:a[0],x:a[1],y:a[2],z:a[3],k:a[4],col:[a[5],a[6],a[7]]}));
  G.zones=m.z.map(a=>({id:a[0],t:a[1],x:a[2],y:a[3],z:a[4],r:a[5],ttl:a[6],max:a[7],col:a[8]}));
  W.barriers.length=0;for(const a of m.b)W.barriers.push({id:a[0],x0:a[1],x1:a[2],z0:a[3],z1:a[4],y0:a[5],y1:a[6],col:a[7],hp:a[8],ttl:9});
  G.deploys=m.d.map(a=>({id:a[0],k:a[1],x:a[2],y:a[3],z:a[4],yaw:a[5],col:a[6],hp:1}))}
/* ---- host: broadcast at ~30Hz ---- */
function netHostTick(dt){if(NET.role!=='host'||!NET.peers.length)return;NET.acc+=dt;if(NET.acc<1/30)return;NET.acc=0;
  const ps=[];for(const p of G.players.values()){const s=p.st;ps.push([p.id,r2(p.pos[0]),r2(p.pos[1]),r2(p.pos[2]),r2(p.yaw),r2(p.pitch),Math.ceil(p.hp),Math.ceil(p.sh),p.alive?1:0,r2(p.crouch),p.kills,p.deaths,Math.floor(p.ult),p.rs|0,r2(s.stun),r2(s.slow),s.slowK,r2(s.haste),s.hasteK,r2(s.blind),r2(s.mark),r2(s.cloak),r2(p.spd),p.ground?1:0,p.ammo|0])}
  const m={t:'snap',tm:r2(G.time),st:G.state,p:ps,
    pr:G.proj.map(q=>[q.id,r2(q.x),r2(q.y),r2(q.z),q.k==='dart'?1:0,q.col[0],q.col[1],q.col[2]]),
    z:G.zones.map(z=>[z.id,z.t,r2(z.x),r2(z.y),r2(z.z),z.r,r2(z.ttl),z.max||z.ttl,z.col||[1,1,1]]),
    b:W.barriers.map(b=>[b.id,r2(b.x0),r2(b.x1),r2(b.z0),r2(b.z1),r2(b.y0),r2(b.y1),b.col,Math.ceil(b.hp)]),
    d:G.deploys.map(d=>[d.id,d.k,r2(d.x),r2(d.y),r2(d.z),r2(d.yaw||0),d.col])};
  for(const pe of NET.peers)send(pe,m,false);
  if(G.evq.length){const ev={t:'ev',l:G.evq};for(const pe of NET.peers)send(pe,ev,true)}G.evq=[]}
/* host: when not networked, drop queued events so memory doesn't grow */
function netFlushLocal(){if(NET.role!=='host'||!NET.peers.length)G.evq.length=0}
/* ---- client: send my state ~30Hz ---- */
function netClientTick(dt,p){if(NET.role!=='client'||!NET.host)return;NET.acc+=dt;if(NET.acc<1/30)return;NET.acc=0;
  send(NET.host,{t:'s',x:r2(p.pos[0]),y:r2(p.pos[1]),z:r2(p.pos[2]),vx:r2(p.vel[0]),vy:r2(p.vel[1]),vz:r2(p.vel[2]),yw:r2(p.yaw),pt:r2(p.pitch),cr:r2(p.crouch),ad:p.ads?1:0,g:p.ground?1:0},false)}
function netSendFire(f){if(NET.role==='client')send(NET.host,{t:'fire',o:f.o.map(r2),d:f.d.map(v=>v.map(r2)),w:f.w},true)}
function netSendCast(i,o,d){if(NET.role==='client')send(NET.host,{t:'cast',i,o:o.map(r2),d:d.map(r2)},true)}
/* interpolation for remote players (100ms behind) */
function remotePose(p,now){const s=p.snaps;if(!s||!s.length)return {x:p.pos[0],y:p.pos[1],z:p.pos[2],yaw:p.yaw,pitch:p.pitch,cr:p.crouch};
  const t=now-100;let a=null,b=null;for(let i=s.length-1;i>=0;i--){if(s[i].t<=t){a=s[i];b=s[i+1]||null;break}}
  if(!a)return s[0];if(!b)return a;const k=Math.min(1,(t-a.t)/Math.max(1,b.t-a.t));
  return {x:lerp(a.x,b.x,k),y:lerp(a.y,b.y,k),z:lerp(a.z,b.z,k),yaw:angLerp(a.yaw,b.yaw,k),pitch:lerp(a.pitch,b.pitch,k),cr:lerp(a.cr,b.cr,k)}}
if(typeof module!=='undefined')module.exports={sdpToCode,codeToSdp};
