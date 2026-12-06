/* Tiny QR code encoder (byte mode, error-correction level L, versions 1-14). No libraries, works offline. */
const QR=(()=>{
  const EXP=new Uint8Array(512),LOG=new Uint8Array(256);let x=1;
  for(let i=0;i<255;i++){EXP[i]=x;LOG[x]=i;x<<=1;if(x&256)x^=285}for(let i=255;i<512;i++)EXP[i]=EXP[i-255];
  const mul=(a,b)=>a&&b?EXP[LOG[a]+LOG[b]]:0;
  function gen(n){let g=[1];for(let i=0;i<n;i++){const h=new Array(g.length+1).fill(0);for(let j=0;j<g.length;j++){h[j]^=g[j];h[j+1]^=mul(g[j],EXP[i])}g=h}return g}
  function rs(data,n){const g=gen(n),r=new Array(n).fill(0);for(const d of data){const f=d^r.shift();r.push(0);if(f)for(let i=0;i<n;i++)r[i]^=mul(g[i+1],f)}return r}
  // [totalCodewords, ecPerBlock, g1Blocks, g1Data, g2Blocks, g2Data]
  const V=[null,[26,7,1,19,0,0],[44,10,1,34,0,0],[70,15,1,55,0,0],[100,20,1,80,0,0],[134,26,1,108,0,0],[172,18,2,68,0,0],[196,20,2,78,0,0],[242,24,2,97,0,0],[292,30,2,116,0,0],[346,18,2,68,2,69],[404,20,4,81,0,0],[466,24,2,92,2,93],[532,26,4,107,0,0],[581,30,3,115,1,116]];
  const AL=[null,[],[6,18],[6,22],[6,26],[6,30],[6,34],[6,22,38],[6,24,42],[6,26,46],[6,28,50],[6,30,54],[6,32,58],[6,34,62],[6,26,46,66]];
  const dataCap=v=>{const b=V[v];return b[2]*b[3]+b[4]*b[5]};
  function bch(v,poly,hb){let d=v<<(hb-1===14?10:12);const top=x=>31-Math.clz32(x);while(top(d)>=top(poly))d^=poly<<(top(d)-top(poly));return d}
  function encode(text){
    const bytes=Array.from(new TextEncoder().encode(text));let v=1;
    while(v<=14&&dataCap(v)<bytes.length+3)v++;if(v>14)throw new Error('too long');
    const cap=dataCap(v),bits=[];const put=(val,n)=>{for(let i=n-1;i>=0;i--)bits.push((val>>i)&1)};
    put(4,4);put(bytes.length,v<=9?8:16);bytes.forEach(b=>put(b,8));put(0,Math.min(4,cap*8-bits.length));
    while(bits.length%8)bits.push(0);const cw=[];for(let i=0;i<bits.length;i+=8){let b=0;for(let j=0;j<8;j++)b=b<<1|bits[i+j];cw.push(b)}
    for(let p=0;cw.length<cap;p^=1)cw.push(p?17:236);
    const B=V[v],blocks=[];let o=0;
    for(let i=0;i<B[2];i++){blocks.push(cw.slice(o,o+B[3]));o+=B[3]}for(let i=0;i<B[4];i++){blocks.push(cw.slice(o,o+B[5]));o+=B[5]}
    const ecs=blocks.map(b=>rs(b,B[1])),fin=[],maxd=Math.max(B[3],B[5]);
    for(let i=0;i<maxd;i++)for(const b of blocks)if(i<b.length)fin.push(b[i]);
    for(let i=0;i<B[1];i++)for(const e of ecs)fin.push(e[i]);
    const n=17+4*v,M=Array.from({length:n},()=>new Int8Array(n).fill(-1)),F=Array.from({length:n},()=>new Uint8Array(n));
    const set=(r,c,val)=>{M[r][c]=val?1:0;F[r][c]=1};
    const finder=(r,c)=>{for(let i=-1;i<=7;i++)for(let j=-1;j<=7;j++){const y=r+i,x=c+j;if(y<0||x<0||y>=n||x>=n)continue;
      set(y,x,(i>=0&&i<=6&&(j===0||j===6))||(j>=0&&j<=6&&(i===0||i===6))||(i>=2&&i<=4&&j>=2&&j<=4))}};
    finder(0,0);finder(0,n-7);finder(n-7,0);
    for(let i=8;i<n-8;i++){set(6,i,i%2===0);set(i,6,i%2===0)}
    const al=AL[v];for(const r of al)for(const c of al){if((r===6&&c===6)||(r===6&&c===al[al.length-1])||(c===6&&r===al[al.length-1]))continue;
      for(let i=-2;i<=2;i++)for(let j=-2;j<=2;j++)set(r+i,c+j,Math.max(Math.abs(i),Math.abs(j))!==1)}
    set(n-8,8,1);
    for(let i=0;i<9;i++){if(!F[8][i]){M[8][i]=0;F[8][i]=1}if(!F[i][8]){M[i][8]=0;F[i][8]=1}}
    for(let i=0;i<8;i++){if(!F[8][n-1-i]){M[8][n-1-i]=0;F[8][n-1-i]=1}if(!F[n-1-i][8]){M[n-1-i][8]=0;F[n-1-i][8]=1}}
    if(v>=7){const info=(v<<12)|bch(v,0x1F25,18);for(let i=0;i<18;i++){const b=(info>>i)&1,a=n-11+i%3,c=Math.floor(i/3);set(c,a,b);set(a,c,b)}}
    const data=[];for(const c of fin)for(let i=7;i>=0;i--)data.push((c>>i)&1);
    const masks=[(r,c)=>(r+c)%2===0,(r)=>r%2===0,(r,c)=>c%3===0,(r,c)=>(r+c)%3===0,(r,c)=>(Math.floor(r/2)+Math.floor(c/3))%2===0,(r,c)=>(r*c)%2+(r*c)%3===0,(r,c)=>((r*c)%2+(r*c)%3)%2===0,(r,c)=>((r+c)%2+(r*c)%3)%2===0];
    function build(mask){const G=M.map(r=>Int8Array.from(r));let k=0,up=true;
      for(let c=n-1;c>0;c-=2){if(c===6)c--;for(let i=0;i<n;i++){const r=up?n-1-i:i;for(let j=0;j<2;j++){const x=c-j;if(F[r][x])continue;let bit=k<data.length?data[k]:0;k++;if(masks[mask](r,x))bit^=1;G[r][x]=bit}}up=!up}
      const fi=bch(((1<<3)|mask),0x537,15)|(((1<<3)|mask)<<10),fm=fi^0x5412;
      for(let i=0;i<15;i++){const b=(fm>>i)&1;
        if(i<6)G[i][8]=b;else if(i<8)G[i+1][8]=b;else G[n-15+i][8]=b;
        if(i<8)G[8][n-1-i]=b;else if(i<9)G[8][15-i]=b;else G[8][14-i]=b}
      G[n-8][8]=1;return G}
    function pen(G){let s=0;for(let r=0;r<n;r++){let run=1;for(let c=1;c<n;c++){if(G[r][c]===G[r][c-1]){run++;if(run===5)s+=3;else if(run>5)s++}else run=1}}
      for(let c=0;c<n;c++){let run=1;for(let r=1;r<n;r++){if(G[r][c]===G[r-1][c]){run++;if(run===5)s+=3;else if(run>5)s++}else run=1}}
      for(let r=0;r<n-1;r++)for(let c=0;c<n-1;c++){const a=G[r][c];if(a===G[r][c+1]&&a===G[r+1][c]&&a===G[r+1][c+1])s+=3}
      let dark=0;for(let r=0;r<n;r++)for(let c=0;c<n;c++)dark+=G[r][c];s+=Math.floor(Math.abs(dark*20/(n*n)-10))*10;return s}
    let best=null,bs=1e9;for(let m=0;m<8;m++){const G=build(m),p=pen(G);if(p<bs){bs=p;best=G}}return best}
  function draw(canvas,text,px,fg,bg){const G=encode(text),n=G.length,q=4,s=Math.max(2,Math.floor((px||300)/(n+q*2)));
    canvas.width=canvas.height=s*(n+q*2);const c=canvas.getContext('2d');c.fillStyle=bg||'#fff';c.fillRect(0,0,canvas.width,canvas.height);c.fillStyle=fg||'#000';
    for(let r=0;r<n;r++)for(let k=0;k<n;k++)if(G[r][k])c.fillRect((k+q)*s,(r+q)*s,s,s);return n}
  return {encode,draw}})();
if(typeof module!=='undefined')module.exports=QR;
