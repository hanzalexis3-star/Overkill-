/* OVERKILL: tiny instanced WebGL2 renderer (no libraries). Neon boxes + fog + grid. */
const M4={
  persp(f,a,n,r){const t=1/Math.tan(f/2),o=new Float32Array(16);o[0]=t/a;o[5]=t;o[10]=(r+n)/(n-r);o[11]=-1;o[14]=2*r*n/(n-r);return o},
  mul(a,b){const o=new Float32Array(16);for(let i=0;i<4;i++)for(let j=0;j<4;j++){let s=0;for(let k=0;k<4;k++)s+=a[k*4+j]*b[i*4+k];o[i*4+j]=s}return o},
  view(x,y,z,yaw,pitch,roll){const cy=Math.cos(yaw),sy=Math.sin(yaw),cp=Math.cos(pitch),sp=Math.sin(pitch),cr=Math.cos(roll||0),sr=Math.sin(roll||0);
    // world->camera: Rz(-roll)*Rx(-pitch)*Ry(-yaw)*T(-pos)
    const ry=[cy,0,-sy,0, 0,1,0,0, sy,0,cy,0, 0,0,0,1];
    const rx=[1,0,0,0, 0,cp,-sp,0, 0,sp,cp,0, 0,0,0,1];
    const rz=[cr,-sr,0,0, sr,cr,0,0, 0,0,1,0, 0,0,0,1];
    const T=[1,0,0,0,0,1,0,0,0,0,1,0,-x,-y,-z,1];
    return M4.mul(M4.mul(M4.mul(new Float32Array(rz),new Float32Array(rx)),new Float32Array(ry)),new Float32Array(T))}
};
const STRIDE=17;
class InstList{
  constructor(cap){this.cap=cap;this.d=new Float32Array(cap*STRIDE);this.n=0}
  clear(){this.n=0}
  add(x,y,z,sx,sy,sz,ry,rx,r,g,b,gr,gg,gb,em){if(this.n>=this.cap)return;const d=this.d,o=this.n++*STRIDE;
    d[o]=x;d[o+1]=y;d[o+2]=z;d[o+3]=sx;d[o+4]=sy;d[o+5]=sz;d[o+6]=Math.cos(ry);d[o+7]=Math.sin(ry);d[o+8]=Math.cos(rx);d[o+9]=Math.sin(rx);
    d[o+10]=r;d[o+11]=g;d[o+12]=b;d[o+13]=gr;d[o+14]=gg;d[o+15]=gb;d[o+16]=em}
}
const VS=`#version 300 es
layout(location=0) in vec3 aP;layout(location=1) in vec3 aN;
layout(location=2) in vec3 iPos;layout(location=3) in vec3 iSize;layout(location=4) in vec4 iRot;
layout(location=5) in vec3 iCol;layout(location=6) in vec3 iGlow;layout(location=7) in float iEm;
uniform mat4 uVP;
out vec3 vW;out vec3 vN;out vec3 vNL;out vec3 vL;out vec3 vS;out vec3 vC;out vec3 vG;out float vE;
void main(){
  vec3 p=aP*iSize;vec3 n=aN;
  float cx=iRot.z,sx=iRot.w;
  p=vec3(p.x,p.y*cx-p.z*sx,p.y*sx+p.z*cx);n=vec3(n.x,n.y*cx-n.z*sx,n.y*sx+n.z*cx);
  float cy=iRot.x,sy=iRot.y;
  p=vec3(p.x*cy+p.z*sy,p.y,-p.x*sy+p.z*cy);n=vec3(n.x*cy+n.z*sy,n.y,-n.x*sy+n.z*cy);
  vW=p+iPos;vN=n;vNL=abs(aN);vL=aP;vS=iSize;vC=iCol;vG=iGlow;vE=iEm;
  gl_Position=uVP*vec4(vW,1.);
}`;
const FS=`#version 300 es
precision mediump float;
in vec3 vW;in vec3 vN;in vec3 vNL;in vec3 vL;in vec3 vS;in vec3 vC;in vec3 vG;in float vE;
uniform vec3 uCam;uniform vec3 uFogCol;uniform float uFog;uniform float uAlpha;uniform float uGrid;uniform float uFlash;uniform float uTime;
out vec4 o;
void main(){
  vec3 n=normalize(vN);
  vec3 L=normalize(vec3(.4,.85,.3));
  float l=.38+.5*max(dot(n,L),0.)+.14*n.y;
  vec3 q=(.5-abs(vL))*vS;
  float e=vNL.x>.5?min(q.y,q.z):(vNL.y>.5?min(q.x,q.z):min(q.x,q.y));
  float edge=smoothstep(.075,.0,e);
  vec3 c=vC*l;
  if(uGrid>0.&&n.y>.9){vec2 g=abs(fract(vW.xz*.5)-.5);float ln=smoothstep(.46,.5,max(g.x,g.y));c+=vG*ln*.38*uGrid;
    float pulse=.5+.5*sin(uTime*1.5+vW.x*.1+vW.z*.1);c+=vG*.03*pulse*uGrid;}
  c+=vG*edge*(.9+.5*vE);
  c=mix(c,vC*1.4+vG*.4,clamp(vE,0.,1.)*.6);
  float d=length(vW-uCam);float f=1.-exp(-d*d*uFog);
  c=mix(c,uFogCol,f);
  c+=vec3(uFlash);
  o=vec4(c,uAlpha);
}`;
class Gfx{
  constructor(canvas){
    this.cv=canvas;const gl=this.gl=canvas.getContext('webgl2',{antialias:false,alpha:false,powerPreference:'high-performance',desynchronized:true,preserveDrawingBuffer:false});
    if(!gl)throw new Error('WebGL2 is not available on this device/browser.');
    const mk=(t,s)=>{const sh=gl.createShader(t);gl.shaderSource(sh,s);gl.compileShader(sh);if(!gl.getShaderParameter(sh,gl.COMPILE_STATUS))throw new Error(gl.getShaderInfoLog(sh));return sh};
    const pr=this.pr=gl.createProgram();gl.attachShader(pr,mk(gl.VERTEX_SHADER,VS));gl.attachShader(pr,mk(gl.FRAGMENT_SHADER,FS));gl.linkProgram(pr);
    if(!gl.getProgramParameter(pr,gl.LINK_STATUS))throw new Error(gl.getProgramInfoLog(pr));
    gl.useProgram(pr);this.u={};for(const k of ['uVP','uCam','uFogCol','uFog','uAlpha','uGrid','uFlash','uTime'])this.u[k]=gl.getUniformLocation(pr,k);
    // cube geometry (24 verts, 36 indices)
    const P=[],N=[],I=[];const faces=[[1,0,0],[-1,0,0],[0,1,0],[0,-1,0],[0,0,1],[0,0,-1]];
    faces.forEach((f,fi)=>{const u=f[0]?[0,1,0]:[1,0,0],v=f[2]?[0,1,0]:(f[1]?[0,0,1]:[0,0,1]);
      const uu=f[1]?[1,0,0]:(f[0]?[0,0,1]:[1,0,0]);let vv=f[1]?[0,0,1]:[0,1,0];const cr=[uu[1]*vv[2]-uu[2]*vv[1],uu[2]*vv[0]-uu[0]*vv[2],uu[0]*vv[1]-uu[1]*vv[0]];if(cr[0]*f[0]+cr[1]*f[1]+cr[2]*f[2]<0)vv=vv.map(q=>-q);const b=fi*4;
      for(const [a,c] of [[-1,-1],[1,-1],[1,1],[-1,1]])P.push(f[0]*.5+uu[0]*a*.5+vv[0]*c*.5,f[1]*.5+uu[1]*a*.5+vv[1]*c*.5,f[2]*.5+uu[2]*a*.5+vv[2]*c*.5),N.push(...f);
      I.push(b,b+1,b+2,b,b+2,b+3)});
    const vao=this.vao=gl.createVertexArray();gl.bindVertexArray(vao);
    const pb=gl.createBuffer();gl.bindBuffer(gl.ARRAY_BUFFER,pb);gl.bufferData(gl.ARRAY_BUFFER,new Float32Array(P),gl.STATIC_DRAW);gl.enableVertexAttribArray(0);gl.vertexAttribPointer(0,3,gl.FLOAT,false,0,0);
    const nb=gl.createBuffer();gl.bindBuffer(gl.ARRAY_BUFFER,nb);gl.bufferData(gl.ARRAY_BUFFER,new Float32Array(N),gl.STATIC_DRAW);gl.enableVertexAttribArray(1);gl.vertexAttribPointer(1,3,gl.FLOAT,false,0,0);
    const ib=gl.createBuffer();gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER,ib);gl.bufferData(gl.ELEMENT_ARRAY_BUFFER,new Uint16Array(I),gl.STATIC_DRAW);
    this.ibuf=gl.createBuffer();gl.bindBuffer(gl.ARRAY_BUFFER,this.ibuf);
    const S=STRIDE*4;[[2,3,0],[3,3,12],[4,4,24],[5,3,40],[6,3,52],[7,1,64]].forEach(([loc,n,off])=>{gl.enableVertexAttribArray(loc);gl.vertexAttribPointer(loc,n,gl.FLOAT,false,S,off);gl.vertexAttribDivisor(loc,1)});
    gl.bindVertexArray(null);
    this.fog=[.04,.02,.09];this.fogK=.0011;this.time=0;this.flash=0;this.scale=1;
    this.staticBuf=gl.createBuffer();this.staticN=0;
    gl.enable(gl.CULL_FACE);gl.cullFace(gl.BACK);
  }
  setStatic(list){const gl=this.gl;gl.bindBuffer(gl.ARRAY_BUFFER,this.staticBuf);gl.bufferData(gl.ARRAY_BUFFER,list.d.subarray(0,list.n*STRIDE),gl.STATIC_DRAW);this.staticN=list.n}
  resize(scale){this.scale=scale;const dpr=Math.min(window.devicePixelRatio||1,2.5)*scale,w=Math.max(2,Math.floor(this.cv.clientWidth*dpr)),h=Math.max(2,Math.floor(this.cv.clientHeight*dpr));
    if(this.cv.width!==w||this.cv.height!==h){this.cv.width=w;this.cv.height=h}this.gl.viewport(0,0,w,h)}
  _draw(buf,n,instanced){if(!n)return;const gl=this.gl;gl.bindBuffer(gl.ARRAY_BUFFER,buf);
    const S=STRIDE*4;[[2,3,0],[3,3,12],[4,4,24],[5,3,40],[6,3,52],[7,1,64]].forEach(([loc,c,off])=>gl.vertexAttribPointer(loc,c,gl.FLOAT,false,S,off));
    gl.drawElementsInstanced(gl.TRIANGLES,36,gl.UNSIGNED_SHORT,0,n)}
  _dyn(list){const gl=this.gl;gl.bindBuffer(gl.ARRAY_BUFFER,this.ibuf);gl.bufferData(gl.ARRAY_BUFFER,list.d.subarray(0,list.n*STRIDE),gl.DYNAMIC_DRAW);this._draw(this.ibuf,list.n)}
  /* frame: {vp, cam:[x,y,z], opaque, trans, add, over(viewmodel list), vmVP} */
  frame(F){const gl=this.gl,u=this.u;
    gl.clearColor(this.fog[0],this.fog[1],this.fog[2],1);gl.clear(gl.COLOR_BUFFER_BIT|gl.DEPTH_BUFFER_BIT);
    gl.bindVertexArray(this.vao);gl.uniform3fv(u.uFogCol,this.fog);gl.uniform1f(u.uFog,this.fogK);gl.uniform1f(u.uTime,this.time);gl.uniform1f(u.uFlash,this.flash);
    gl.uniformMatrix4fv(u.uVP,false,F.vp);gl.uniform3fv(u.uCam,F.cam);
    gl.enable(gl.DEPTH_TEST);gl.depthMask(true);gl.disable(gl.BLEND);gl.uniform1f(u.uAlpha,1);
    gl.uniform1f(u.uGrid,1);this._draw(this.staticBuf,this.staticN);
    gl.uniform1f(u.uGrid,0);this._dyn(F.opaque);
    // x-ray (marked enemies) drawn without depth test
    if(F.xray&&F.xray.n){gl.disable(gl.DEPTH_TEST);gl.enable(gl.BLEND);gl.blendFunc(gl.SRC_ALPHA,gl.ONE_MINUS_SRC_ALPHA);gl.uniform1f(u.uAlpha,.5);this._dyn(F.xray);gl.enable(gl.DEPTH_TEST)}
    gl.enable(gl.BLEND);gl.depthMask(false);gl.blendFunc(gl.SRC_ALPHA,gl.ONE_MINUS_SRC_ALPHA);gl.uniform1f(u.uAlpha,.42);this._dyn(F.trans);
    gl.blendFunc(gl.SRC_ALPHA,gl.ONE);gl.uniform1f(u.uAlpha,.9);this._dyn(F.add);
    // viewmodel on top
    if(F.over&&F.over.n){gl.depthMask(true);gl.clear(gl.DEPTH_BUFFER_BIT);gl.disable(gl.BLEND);gl.uniform1f(u.uAlpha,1);gl.uniform1f(u.uFlash,0);gl.uniform1f(u.uFog,0);
      gl.uniformMatrix4fv(u.uVP,false,F.vmVP);gl.uniform3f(u.uCam,0,0,0);this._dyn(F.over);
      if(F.overAdd&&F.overAdd.n){gl.enable(gl.BLEND);gl.depthMask(false);gl.blendFunc(gl.SRC_ALPHA,gl.ONE);gl.uniform1f(u.uAlpha,.95);this._dyn(F.overAdd)}}
    gl.bindVertexArray(null)}
}
if(typeof module!=='undefined')module.exports={M4,InstList,Gfx};
