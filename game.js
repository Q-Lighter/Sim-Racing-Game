
const BLOCK=.3125,G=9.81,RW=.37,ROAD=15,D2R=Math.PI/180;
const COL={body:0xE8ECEF,panel:0xB0B7C0,carbon:0x1C1E22,tire:0x2A2D32,glass:0x121820,light:0xFFF4B8,tail:0xE62222,hub:0x4A4F57};
// Data from your spec. A = frontal area (m2) is my own tuning value to hit the target top speeds.
const CARS={
 hypercar:{name:'Hypercar',L:16,W:8,H:5,wb:10,ww:2,mass:1030,tq:720,red:8800,idle:1800,gears:[3.10,2.38,1.92,1.60,1.36,1.18,1.04],fd:3.45,cd:.36,cl:1.45,A:2.3,latG:2.45,brkG:2.9,steer:24,roll:1.2,fuel:85,burn:.48,hyb:190},
 lmp2:{name:'LMP2',L:15,W:7,H:5,wb:9.5,ww:2,mass:930,tq:555,red:9000,idle:1700,gears:[2.95,2.25,1.80,1.48,1.25,1.08],fd:3.55,cd:.34,cl:1.30,A:2.15,latG:2.25,brkG:2.65,steer:25,roll:1.4,fuel:75,burn:.46},
 gt3:{name:'GT3',L:14,W:8,H:6,wb:8.8,ww:1.5,mass:1335,tq:680,red:7400,idle:1200,gears:[2.85,2.15,1.72,1.42,1.20,1.02],fd:3.30,cd:.41,cl:.85,A:2.4,latG:1.85,brkG:2.10,steer:28,roll:3.4,fuel:100,burn:.52}};
const TIRES={soft:{g:1.04,w:.65},medium:{g:1,w:.42},hard:{g:.96,w:.28},wet:{g:.78,w:1.4}};
const wearF=p=>p>75?1:p>40?1-.08*(75-p)/35:p>15?.92-.14*(40-p)/25:.6;
const LIV=['#E8ECEF','#e53935','#1e88e5','#fdd835','#43a047','#fb8c00'];

// ---------- scene ----------
const R=new THREE.WebGLRenderer({antialias:true});R.setSize(innerWidth,innerHeight);document.body.appendChild(R.domElement);
const scene=new THREE.Scene();scene.background=new THREE.Color(0x8fc4ea);scene.fog=new THREE.Fog(0x8fc4ea,300,1800);
const cam=new THREE.PerspectiveCamera(65,innerWidth/innerHeight,.3,4000);
scene.add(new THREE.HemisphereLight(0xcfe8ff,0x3a5a30,.85));
const sun=new THREE.DirectionalLight(0xffffff,.9);sun.position.set(200,400,100);scene.add(sun);
addEventListener('resize',()=>{R.setSize(innerWidth,innerHeight);cam.aspect=innerWidth/innerHeight;cam.updateProjectionMatrix()});
const ground=new THREE.Mesh(new THREE.PlaneGeometry(9000,9000),new THREE.MeshLambertMaterial({color:0x3f7d3a}));ground.rotation.x=-Math.PI/2;scene.add(ground);

// ---------- track: Silverstone, real centreline from track.js ----------
const S={skill:'auto',pace:1,wear:5,form:true,n:{hypercar:2,lmp2:2,gt3:4}};
let nextComp='medium',pitIn=false,pitSide=null,paused=false,gp={t:0,b:0,s:0};
const N=TRACK.N,WL=TRACK.wl,WR=TRACK.wr,P=[],Tn=[],Nm=[];
for(let i=0;i<N;i++)P.push(new THREE.Vector3(TRACK.x[i],TRACK.y[i],TRACK.z[i]));
for(let i=0;i<N;i++){const t=P[(i+1)%N].clone().sub(P[(i+N-1)%N]).setY(0).normalize();Tn.push(t);Nm.push(new THREE.Vector3(t.z,0,-t.x))}
const SEG=TRACK.len/N,TL=TRACK.len,sk=new Float32Array(N); // signed curvature, + = left
for(let i=0;i<N;i++){const a=Tn[(i+N-3)%N],b=Tn[(i+3)%N];sk[i]=Math.atan2(a.z*b.x-a.x*b.z,a.x*b.x+a.z*b.z)/(6*SEG)}
// Wing pit lane: leaves the circuit on the approach to Vale/Club, runs along the Hamilton Straight at track level, rejoins before Abbey
const PJ0=-85,PJ1=35,PIT_V=60/3.6;
const sm=t=>{t=Math.max(0,Math.min(1,t));return t*t*(3-2*t)},pt=j=>sm(Math.min((j-PJ0)/12,(PJ1-j)/12)),wrAt=j=>WR[(j%N+N)%N];
const pc=j=>-(wrAt(j)+1)-5.5*pt(j),drop=()=>0,pitLat=(j,w)=>pc(j)+(w?-2:2.2);
const win=i=>{const j=i>N/2?i-N:i;return j>=PJ0&&j<=PJ1},C=h=>new THREE.Color(h);
const at=(k,o,h)=>{k=(k%N+N)%N;return[P[k].x+Nm[k].x*o,P[k].y+h,P[k].z+Nm[k].z*o]};
const gY=(x,z,i)=>{const a=((x-P[i].x)*Tn[i].x+(z-P[i].z)*Tn[i].z)/SEG,j=a>=0?(i+1)%N:(i+N-1)%N;return P[i].y+(P[j].y-P[i].y)*Math.min(Math.abs(a),1)}; // smooth ground height
function strip(M,fn,cf){const pos=[],cl=[],ix=[];
 for(let i=0;i<=M;i++){const[a,b]=fn(i),c=cf(i);pos.push(...a,...b);cl.push(c.r,c.g,c.b,c.r,c.g,c.b)}
 for(let i=0;i<M;i++){const a=i*2;ix.push(a,a+1,a+2,a+1,a+3,a+2)}
 const g=new THREE.BufferGeometry();g.setAttribute('position',new THREE.Float32BufferAttribute(pos,3));g.setAttribute('color',new THREE.Float32BufferAttribute(cl,3));g.setIndex(ix);g.computeVertexNormals();
 scene.add(new THREE.Mesh(g,new THREE.MeshLambertMaterial({vertexColors:true,side:THREE.DoubleSide})))}
// run-off: tarmac apron + gravel + barrier. Outside of corners (esp. fast ones) gets much more room than straights/inside edges
const blur=(a,w)=>{const o=new Float32Array(N);for(let i=0;i<N;i++){let t=0;for(let d=-w;d<=w;d++)t+=a[(i+d+N)%N];o[i]=t/(2*w+1)}return o};
const EXP=[1,-1].map(s=>blur(Float32Array.from({length:N},(_,i)=>{let m=0;for(let d=-14;d<=14;d++)m=Math.max(m,-s*sk[(i+d+N)%N]);return Math.min(1,m/.006)}),6));
const AP=EXP.map(e=>e.map(f=>4+9*f)),GV=EXP.map(e=>e.map(f=>6+13*f)),BD=AP.map((a,q)=>a.map((v,i)=>v+GV[q][i])); // barrier distance from track edge: 10 m to 32 m
const ov=(o,k)=>typeof o==='function'?o(k):o;
const side=(s,o0,h0,o1,h1,cf,hide)=>strip(N,i=>{const k=i%N,w=s>0?WL[k]:WR[k],a=at(i,s*(w+ov(o0,k)),ov(h0,k)),b=at(i,s*(w+ov(o1,k)),ov(h1,k));return hide&&s<0&&win(i)?[a,a]:[a,b]},cf);
const asph=C(0x3a3d42),aprn=C(0x55585e),grav=C(0xc9b27c),grass=C(0x3f7d3a),red=C(0xd32f2f),wht=C(0xf5f5f5),arm=C(0x8fa3b8),pitc=C(0x4a4d52),wallc=C(0xcfd3d8);
// terrain follows the track's elevation (inverse-distance blend), with mown stripes as a speed cue
const hAt=(x,z)=>{let sw=0,sy=0;for(let i=0;i<N;i+=2){const dx=x-P[i].x,dz=z-P[i].z,w=1/Math.pow(dx*dx+dz*dz+100,1.5);sw+=w;sy+=w*P[i].y}return sy/(sw+1/Math.pow(270,3))};
ground.visible=false;
{const xs=P.map(q=>q.x),zs=P.map(q=>q.z),x0=Math.min(...xs)-500,z0=Math.min(...zs)-500,cs=14,nx=Math.ceil((Math.max(...xs)+500-x0)/cs),nz=Math.ceil((Math.max(...zs)+500-z0)/cs),pos=[],cl=[],ix=[],ga=C(0x3f7d3a),gb=C(0x498a42);
 for(let j=0;j<=nz;j++)for(let i=0;i<=nx;i++){const x=x0+i*cs,z=z0+j*cs,c=((Math.floor(x/28)+Math.floor(z/28))&1)?ga:gb;pos.push(x,hAt(x,z)-.4,z);cl.push(c.r,c.g,c.b)}
 for(let j=0;j<nz;j++)for(let i=0;i<nx;i++){const a=j*(nx+1)+i,b=a+1,c=a+nx+1,d=c+1;ix.push(a,c,b,b,c,d)}
 const g=new THREE.BufferGeometry();g.setAttribute('position',new THREE.Float32BufferAttribute(pos,3));g.setAttribute('color',new THREE.Float32BufferAttribute(cl,3));g.setIndex(ix);g.computeVertexNormals();
 scene.add(new THREE.Mesh(g,new THREE.MeshLambertMaterial({vertexColors:true})))}
strip(N,i=>[at(i,-WR[i%N],.03),at(i,WL[i%N],.03)],()=>asph);
[[1,0],[-1,1]].forEach(([s,si])=>{const ap=k=>AP[si][k],bd=k=>BD[si][k];
 side(s,0,.05,1.2,.05,k=>Math.abs(sk[k])>.002?(k%2?red:wht):aprn);       // FIA red/white kerbs in corners
 side(s,1.2,0,ap,0,()=>aprn,1);                                          // tarmac apron
 side(s,ap,-.02,bd,-.02,k=>EXP[si][k]>.12?grav:grass,1);                  // gravel trap
 side(s,bd,-.35,bd,.9,()=>arm,1)});                                      // Armco
strip(PJ1-PJ0,i=>{const j=i+PJ0;return[at(j,pc(j)-3.75,.04),at(j,pc(j)+3.75,.04)]},()=>pitc);
strip(PJ1-PJ0-8,i=>{const j=i+PJ0+4,o=Math.min(pc(j)+3.9,-(wrAt(j)+1.4));return[at(j,o,-.3),at(j,o,.85)]},()=>wallc);
const inst=(list,geo,color)=>{if(!list.length)return;const m=new THREE.InstancedMesh(geo,new THREE.MeshLambertMaterial({color}),list.length),o=new THREE.Object3D();
 list.forEach((q,k)=>{o.position.set(q[0],q[1],q[2]);o.rotation.y=q[3];o.updateMatrix();m.setMatrixAt(k,o.matrix)});scene.add(m)};
{const posts=[],tyres=[];[[1,0],[-1,1]].forEach(([s,si])=>{for(let i=0;i<N;i+=3){if(s<0&&win(i))continue;const w=s>0?WL[i]:WR[i],q=at(i,s*(w+BD[si][i]),0);posts.push([q[0],q[1]+.1,q[2],0]);
  if(EXP[si][i]>.35&&i%2===0){const r=at(i,s*(w+BD[si][i]-1.3),0);tyres.push([r[0],r[1]+.1,r[2],Math.atan2(Tn[i].x,Tn[i].z)])}}});
 inst(posts,new THREE.BoxGeometry(.12,1.1,.12),0x777f88);inst(tyres,new THREE.BoxGeometry(1.2,1.1,SEG*2),0x1b1b1d)} // barrier posts + tyre walls
// grandstands (outside of the corners where Silverstone has them) with crowds
{const crowd=[],tm=new THREE.MeshLambertMaterial({color:0x8a9099}),rm=new THREE.MeshLambertMaterial({color:0xcfd3d8}),cc=[0xe53935,0x1e88e5,0xfdd835,0xffffff,0x43a047,0xff7043];
 const free=(i,s,len,si,w)=>{const hd=Math.atan2(Tn[i].x,Tn[i].z),q=at(i,s*(w+BD[si][i]+9),0);
  for(const dz of[-len/2,-len/4,0,len/4,len/2])for(const dx of[0,14]){const px=q[0]+Math.cos(hd)*s*dx+Math.sin(hd)*dz,pz=q[2]-Math.sin(hd)*s*dx+Math.cos(hd)*dz;
   for(let j=0;j<N;j++){const dj=Math.min(Math.abs(j-i),N-Math.abs(j-i));if(dj>50&&(px-P[j].x)**2+(pz-P[j].z)**2<1600)return false}}return true};
 const stand=(i,s,len)=>{const si=s>0?0:1,w=s>0?WL[i]:WR[i];if(!free(i,s,len,si,w))return 0;const hd=Math.atan2(Tn[i].x,Tn[i].z),q=at(i,s*(w+BD[si][i]+9),0),by=hAt(q[0],q[2])-.4,g=new THREE.Group();
  for(let k=0;k<8;k++){const hh=1+k*1.05,m=new THREE.Mesh(new THREE.BoxGeometry(1.6,hh,len),tm);m.position.set(s*(1+k*1.6),hh/2,0);g.add(m);
   for(let z=-len/2+.6;z<len/2;z+=1.15)if(Math.random()<.8){const lx=s*(1+k*1.6),lz=z;crowd.push([q[0]+lx*Math.cos(hd)+lz*Math.sin(hd),by+hh+.4,q[2]-lx*Math.sin(hd)+lz*Math.cos(hd),hd,cc[Math.random()*cc.length|0]])}}
  const roof=new THREE.Mesh(new THREE.BoxGeometry(11,.4,len),rm);roof.position.set(s*6.6,10.2,0);g.add(roof);
  const back=new THREE.Mesh(new THREE.BoxGeometry(.4,9.8,len),tm);back.position.set(s*14.2,5,0);g.add(back);
  g.position.set(q[0],by,q[2]);g.rotation.y=hd;scene.add(g);return 1};
 const built=[];[[1,150],[3,110],[4,120],[6,110],[7,130],[8,110],[9,160],[13,130],[15,150],[17,130]].forEach(([t,len])=>{const cn=TRACK.corners.find(c=>c.t===t);if(cn&&stand(cn.i,cn.dir>0?-1:1,len))built.push(t)});
 if(stand(0,1,300))built.push('Hamilton');TRACK.stands=built;
 const cm=new THREE.InstancedMesh(new THREE.BoxGeometry(.45,.8,.45),new THREE.MeshLambertMaterial({color:0xffffff}),crowd.length),o=new THREE.Object3D(),col=new THREE.Color();
 crowd.forEach((q,k)=>{o.position.set(q[0],q[1],q[2]);o.rotation.y=q[3];o.updateMatrix();cm.setMatrixAt(k,o.matrix);cm.setColorAt(k,col.setHex(q[4]))});scene.add(cm)}
// pit boxes: yours (j=0) is the only yellow one; 59 more for the AI field
{const mats=[new THREE.MeshLambertMaterial({color:0x6b7785}),new THREE.MeshBasicMaterial({color:0xffd600})];
 for(let j=-30;j<=30;j++){const me=j===0,q=at(j,pc(j)-2,.07),k=(j+N)%N,hd=Math.atan2(Tn[k].x,Tn[k].z);
  const m=new THREE.Mesh(new THREE.BoxGeometry(me?4:3.2,.05,me?7:5),mats[me?1:0]);m.position.set(q[0],q[1]+(me?.02:0),q[2]);m.rotation.y=hd;scene.add(m);
  if(me){const q2=at(j,pc(j)-6,0),pl=new THREE.Mesh(new THREE.BoxGeometry(.5,9,.5),mats[1]),sg=new THREE.Mesh(new THREE.BoxGeometry(3,1.6,.3),mats[1]);
   pl.position.set(q2[0],q2[1]+4.5,q2[2]);sg.position.set(q2[0],q2[1]+9.2,q2[2]);sg.rotation.y=hd;scene.add(pl,sg)}}}
{const h=Math.atan2(Tn[0].x,Tn[0].z),g=new THREE.Group(),len=2*30*SEG+30,
 bx=(w,hh,d,x,y,c)=>{const m=new THREE.Mesh(new THREE.BoxGeometry(w,hh,d),new THREE.MeshLambertMaterial({color:c}));m.position.set(x,y,0);g.add(m);return m};
 bx(9,5.1,len,0,2.55,0xB0B7C0);bx(.4,3,len-4,4.6,2.5,0x121820);bx(14,.6,len,2,7.5,0xE8ECEF).rotation.z=.12; // Wing pit complex
 const q=at(0,-24,0);g.position.set(q[0],P[0].y-.6,q[2]);g.rotation.y=h;scene.add(g)}
const LIGHTS=[];
{const hd=Math.atan2(Tn[0].x,Tn[0].z),w0=WL[0]+WR[0],c0=(WL[0]-WR[0])/2,mw=new THREE.MeshLambertMaterial({color:0xffffff}),md=new THREE.MeshLambertMaterial({color:0x222222});
 const put=(geo,m,o,h)=>{const q=at(0,o,h),e=new THREE.Mesh(geo,m);e.position.set(q[0],q[1],q[2]);e.rotation.y=hd;scene.add(e);return e};
 put(new THREE.BoxGeometry(w0,.06,2),mw,c0,.08);put(new THREE.BoxGeometry(w0+4,2.4,1),md,c0,7);
 put(new THREE.BoxGeometry(1,7,1),md,-WR[0]-2,3.5);put(new THREE.BoxGeometry(1,7,1),md,WL[0]+2,3.5);
 for(let k=0;k<5;k++)LIGHTS.push(put(new THREE.BoxGeometry(.9,.9,.3),new THREE.MeshBasicMaterial({color:0x2a0d0d}),c0+(k-2)*1.5,6.9))} // start lights
{const tm=new THREE.MeshLambertMaterial({color:0x5d4037}),fm=new THREE.MeshLambertMaterial({color:0x2e6b2e}),xs=P.map(q=>q.x),zs=P.map(q=>q.z),
 x0=Math.min(...xs)-250,x1=Math.max(...xs)+250,z0=Math.min(...zs)-250,z1=Math.max(...zs)+250;
 for(let k=0;k<400;k++){const x=x0+Math.random()*(x1-x0),z=z0+Math.random()*(z1-z0);let ok=true;
  for(let i=0;i<N;i+=3){const dx=x-P[i].x,dz=z-P[i].z;if(dx*dx+dz*dz<6400){ok=false;break}}
  if(!ok)continue;const s=4+Math.random()*6,y=hAt(x,z)-.4;
  const a=new THREE.Mesh(new THREE.BoxGeometry(s*.3,s,s*.3),tm);a.position.set(x,y+s/2,z);const b=new THREE.Mesh(new THREE.BoxGeometry(s,s,s),fm);b.position.set(x,y+s*1.5,z);scene.add(a,b)}}

// ---------- car models: ~0.15 m voxels (half blocks) at real-world dimensions ----------
const RGB={};for(const k in COL){const v=COL[k];RGB[k]=[(v>>16&255)/255,(v>>8&255)/255,(v&255)/255]}
const DARK=new THREE.Color(0x18181a);
class GB{constructor(){this.p=[];this.n=[];this.c=[]}
 box(a,b,c,d,e,f,col){const V=[[a,c,e],[b,c,e],[b,d,e],[a,d,e],[a,c,f],[b,c,f],[b,d,f],[a,d,f]],F=[[1,2,6,5,1,0,0],[0,4,7,3,-1,0,0],[3,7,6,2,0,1,0],[0,1,5,4,0,-1,0],[4,5,6,7,0,0,1],[0,3,2,1,0,0,-1]];
  for(const q of F)for(const i of[q[0],q[1],q[2],q[0],q[2],q[3]]){this.p.push(...V[i]);this.n.push(q[4],q[5],q[6]);if(col)this.c.push(...col)}}
 geo(){const g=new THREE.BufferGeometry();g.setAttribute('position',new THREE.Float32BufferAttribute(this.p,3));g.setAttribute('normal',new THREE.Float32BufferAttribute(this.n,3));if(this.c.length)g.setAttribute('color',new THREE.Float32BufferAttribute(this.c,3));return g}}
const pl=(a,u)=>{for(let i=1;i<a.length;i++)if(u<=a[i][0])return a[i-1][1]+(a[i][1]-a[i-1][1])*(u-a[i-1][0])/(a[i][0]-a[i-1][0]);return a[a.length-1][1]};
// profiles along the car (u: 0 = tail, 1 = nose): hw half-width, ed shoulder height, top centreline height, bw width of the raised centre/canopy. Metres.
const HYP={L:5,W:2,H:1.06,wb:3.125,r:.36,ww:.34,glass:1,cab:[.36,.64],fin:[.04,.4],
 hw:[[0,.42],[.05,.62],[.13,.86],[.22,.97],[.5,1],[.68,.97],[.8,.86],[.9,.66],[1,.5]],
 ed:[[0,.4],[.2,.6],[.4,.66],[.6,.64],[.8,.46],[1,.3]],
 top:[[0,.46],[.07,.6],[.16,.78],[.28,.84],[.38,1.02],[.52,1.06],[.62,.96],[.7,.72],[.82,.52],[.92,.4],[1,.32]],
 bw:[[0,.15],[.3,.3],[.4,.4],[.6,.38],[.75,.2],[1,.1]]};
const SHP={hypercar:HYP,lmp2:{...HYP,L:4.745,W:1.895,H:1.045,wb:2.97,r:.35,ww:.32,sx:.9475,sy:.986,cab:[.34,.62],fin:[.04,.46]},
 gt3:{L:4.55,W:2.04,H:1.24,wb:2.75,r:.34,ww:.3,glass:0,pw:12,gl:-.1,cab:[.3,.62],fin:null,
  hw:[[0,.86],[.04,.95],[.12,1.02],[.25,1.02],[.75,1.02],[.9,.97],[.97,.88],[1,.78]],
  ed:[[0,.82],[.1,.92],[.26,.94],[.3,.92],[.6,.92],[.64,.84],[.8,.76],[.95,.64],[1,.56]],
  top:[[0,.84],[.12,.96],[.26,.98],[.3,1.1],[.38,1.24],[.52,1.24],[.6,1.1],[.64,.9],[.8,.8],[.95,.66],[1,.58]],
  bw:[[0,.8],[.26,.8],[.3,.72],[.38,.6],[.52,.6],[.6,.7],[.66,.9],[1,1.02]]}};
const VS=.15,Y0=.06,MODEL={};
function buildModel(k){const sh=SHP[k],L=sh.L,hwm=sh.W/2,nz=Math.round(L/VS),nx=Math.ceil(hwm/VS),B=new GB,D=new GB,NS=new GB,WG=new GB,MR=new GB,
 wx=hwm-sh.ww/2,wz=sh.wb/2,r=sh.r,sx=sh.sx||1,sy=sh.sy||1,Lh=L/2,CB=RGB.carbon,
 hw=u=>pl(sh.hw,u)*sx,ed=u=>pl(sh.ed,u)*sy,tp=u=>pl(sh.top,u)*sy,bw=u=>pl(sh.bw,u)*sx,X=(m,a,b)=>m>0?[a,b]:[-b,-a];
 const HT=(ax,u)=>{const e=ed(u),t=tp(u),b=bw(u),h=hw(u);let y=ax<b?e+(t-e)*(1-(ax/b)**(sh.pw||2)):e;y*=1-.35*Math.max(0,(ax-(h-.18))/.18);
  if(sh.fin&&ax<.08&&u>sh.fin[0]&&u<sh.fin[1])y=Math.max(y,.62*sy+(sh.H-.62*sy)*(u-sh.fin[0])/(sh.fin[1]-sh.fin[0]));return y};
 for(let ix=-nx;ix<=nx;ix++)for(let iz=0;iz<nz;iz++){const x=ix*VS,ax=Math.abs(x),z=-Lh+(iz+.5)*L/nz,u=(iz+.5)/nz,h=hw(u);if(ax>h)continue;
  const ht=HT(ax,u),runs=[];if(ht<=Y0+.02)continue;
  for(let y0=Y0;y0<ht-.01;y0+=VS){const y1=Math.min(y0+VS,ht),yc=(y0+y1)/2;let skip=false;
   if(ax>wx-sh.ww/2-.03&&ax<wx+sh.ww/2+.03)for(const zz of[wz,-wz])if((z-zz)**2+(yc-r)**2<(r+.05)**2)skip=true; // wheel arches
   if(skip)continue;
   let c='body';const top=y1>=ht-.001,inCab=u>sh.cab[0]&&u<sh.cab[1]&&ax<bw(u)*.92&&yc>ed(u)+(sh.gl===undefined?.06:sh.gl);
   if(yc<.2)c='carbon';else if(yc<.34&&ax>h-.25)c='panel';
   if(inCab&&(sh.glass||!top))c='glass';
   const q=runs[runs.length-1];if(q&&q[2]===c&&Math.abs(q[1]-y0)<.001)q[1]=y1;else runs.push([y0,y1,c])}
  for(const[a,b,c]of runs)(c==='body'?B:D).box(x-VS/2,x+VS/2,a,b,z-L/nz/2,z+L/nz/2,RGB[c])}
 if(k==='gt3'){NS.box(-.95,.95,.06,.13,Lh-.2,Lh+.12,CB);D.box(-.45,.45,.28,.5,Lh-.05,Lh+.01,CB);
  for(const m of[-1,1]){D.box(...X(m,.5,.95),.5,.62,Lh-.05,Lh+.01,RGB.light);D.box(...X(m,.45,.95),.74,.82,-Lh-.01,-Lh+.04,RGB.tail);
   MR.box(...X(m,.83,1.03),1,1.1,.4,.6,CB);WG.box(...X(m,.95,.98),.95,1.22,-Lh-.02,-Lh+.34,CB);WG.box(...X(m,.34,.4),.9,1.16,-Lh+.1,-Lh+.2,CB)}
  WG.box(-.98,.98,1.16,1.22,-Lh,-Lh+.3,CB)}
 else{const wy=sh.H-.04;NS.box(-.85*sx,.85*sx,.06,.14,Lh-.3,Lh+.12,CB);
  for(const m of[-1,1]){const yh=HT(.6,.9);D.box(...X(m,.5*sx,.8*sx),yh-.03,yh+.05,-Lh+.9*L,-Lh+.955*L,RGB.light);D.box(...X(m,.4*sx,.8*sx),.3,.42,-Lh-.01,-Lh+.04,RGB.tail);
   MR.box(...X(m,.4,.54),.72*sy,.8*sy,.5,.7,CB);WG.box(...X(m,hwm-.04,hwm),wy-.36,wy+.14,-Lh-.02,-Lh+.44,CB);WG.box(...X(m,.18,.24),HT(.2,.05)-.02,wy-.04,-Lh+.1,-Lh+.2,CB)}
  WG.box(-hwm,hwm,wy-.04,wy+.04,-Lh,-Lh+.34,CB);WG.box(-hwm*.9,hwm*.9,wy+.08,wy+.12,-Lh+.02,-Lh+.3,CB)}
 const cyl=(a,b,w,s)=>{const g=new THREE.CylinderGeometry(a,b,w,s);g.rotateZ(Math.PI/2);return g};
 return{body:B.geo(),det:D.geo(),nose:NS.geo(),wing:WG.geo(),mir:MR.geo(),tire:cyl(r,r,sh.ww,10),rim:cyl(r*.62,r*.62,sh.ww+.02,6)}}
const DETM=new THREE.MeshLambertMaterial({vertexColors:true,side:THREE.DoubleSide}),TIREM=new THREE.MeshLambertMaterial({color:COL.tire}),HUBM=new THREE.MeshLambertMaterial({color:COL.hub});
let liv=0,car;
function buildCar(key,colr){const sh=SHP[key],M=MODEL[key]||(MODEL[key]=buildModel(key)),root=new THREE.Group(),body=new THREE.Group(),col=new THREE.Color(colr||LIV[liv]),
 bm=new THREE.MeshLambertMaterial({color:col.clone(),side:THREE.DoubleSide}),parts={nose:new THREE.Mesh(M.nose,DETM),wing:new THREE.Mesh(M.wing,DETM),mir:new THREE.Mesh(M.mir,DETM)};
 body.add(new THREE.Mesh(M.body,bm),new THREE.Mesh(M.det,DETM),parts.nose,parts.wing,parts.mir);root.add(body);
 const pivots=[],rolls=[],wx=sh.W/2-sh.ww/2;
 [[1,1],[-1,1],[1,-1],[-1,-1]].forEach(([sx,sz])=>{const pv=new THREE.Group(),rl=new THREE.Group();pv.position.set(sx*wx,sh.r,sz*sh.wb/2);
  rl.add(new THREE.Mesh(M.tire,TIREM),new THREE.Mesh(M.rim,HUBM));pv.add(rl);root.add(pv);rolls.push(rl);if(sz>0)pivots.push(pv)});
 root.rotation.order='YXZ';scene.add(root);return{root,body,mats:{body:bm},pivots,rolls,parts,col,dm:newDm(),k:key}}

// ---------- game state ----------
let cur='hypercar',comp='medium',tire=100,fuel=85,T=0,started=false,lapStart=0,lastLap=0,bestLap=Infinity,laps=0,half=false;
const s={x:0,z:0,h:0,v:0,steer:0,gear:0,roll:0,pitch:0},keys={};
let idx=0,first=true,camH=0,rpm=0,thr=0,goAt=0,pu=0;
const near=()=>{let best=1e18,bi=idx;const n=first?N:41;
 for(let k=0;k<n;k++){const i=first?k:(idx-20+k+N)%N,dx=s.x-P[i].x,dz=s.z-P[i].z,d=dx*dx+dz*dz;if(d<best){best=d;bi=i}}
 first=false;idx=bi;return Math.sqrt(best)};
function place(i){s.x=P[i].x;s.y=P[i].y;s.z=P[i].z;s.h=Math.atan2(Tn[i].x,Tn[i].z);s.v=0;s.steer=0;s.gear=0;idx=i;first=true;camH=s.h}
function setCar(k){if(car)scene.remove(car.root);cur=k;car=buildCar(k);fuel=CARS[k].fuel;tire=100;
 started=false;bestLap=Infinity;lastLap=0;laps=0;half=false;spawnAI();startRace();
 btns.innerHTML=Object.keys(CARS).map((q,i)=>`<button class="${q===k?'on':''}" onclick="setCar('${q}')">${i+1} ${CARS[q].name}</button>`).join('')}
const fmt=t=>isFinite(t)&&t>0?Math.floor(t/60)+':'+(t%60).toFixed(3).padStart(6,'0'):'--';
const clamp=(v,a,b)=>Math.max(a,Math.min(b,v));
let ac,osc,gn;
function snd(){if(ac)return;ac=new AudioContext();osc=ac.createOscillator();osc.type='sawtooth';gn=ac.createGain();gn.gain.value=0;osc.connect(gn).connect(ac.destination);osc.start()}
addEventListener('keydown',e=>{keys[e.code]=1;snd();if(e.code==='Escape'||e.code==='KeyM')tog();
 if(e.code==='Digit1')setCar('hypercar');if(e.code==='Digit2')setCar('lmp2');if(e.code==='Digit3')setCar('gt3');
 if(e.code==='KeyC'){liv=(liv+1)%LIV.length;paint(car,LIV[liv])}
 if(e.code==='KeyR')recover();
 if(e.code==='KeyT'){const k=Object.keys(TIRES);nextComp=k[(k.indexOf(nextComp)+1)%k.length]}
 if(e.code.startsWith('Arrow'))e.preventDefault()});
addEventListener('keyup',e=>keys[e.code]=0);

// ---------- AI opponents ----------
const RANK={gt3:1,lmp2:2,hypercar:3};
const PRE={amateur:{vr:1.4,early:12,mis:.04,base:.965},pro:{vr:.6,early:5,mis:.015,base:.985},factory:{vr:.2,early:0,mis:.004,base:1}};
const profs={};
const LM=(g,h)=>g+.65*(h-g),CAL={hypercar:1.124,lmp2:1.112,gt3:1.078};
function profile(k){if(profs[k])return profs[k];const c=CARS[k],pr=new Float32Array(N),aB=c.brkG*G*.9,dsh=.15+.25*c.cl;
 for(let i=0;i<N;i++){let m=1e-4;for(let d=-4;d<=4;d++)m=Math.max(m,Math.abs(sk[(i+d+N)%N]));let v=100;
  for(let q=0;q<4;q++)v=Math.min(100,Math.sqrt(c.latG*(1-dsh*(1-Math.min(1,v*v/4900)))*G/m));pr[i]=v}
 TRACK.corners.forEach(cn=>{const va=(k==='gt3'?cn.g:k==='lmp2'?LM(cn.g,cn.h):cn.h)/3.6;let kp=1e-4; // your apex speeds, shaped by local curvature
  for(let i=cn.e;i<=cn.x;i++)kp=Math.max(kp,Math.abs(sk[i%N]));
  for(let i=cn.e;i<=cn.x;i++)pr[i%N]=Math.min(100,va*Math.sqrt(kp/Math.max(Math.abs(sk[i%N]),1e-4)))});
 for(let l=0;l<2;l++)for(let i=N-1;i>=0;i--){const j=(i+1)%N;pr[i]=Math.min(pr[i],Math.sqrt(pr[j]*pr[j]+2*aB*SEG))}
 return profs[k]=pr}
let ai=[];
const pProg=()=>pu,newDm=()=>({f:0,r:0,l:0,x:0,nose:0,wing:0,mir:0,pull:0,dead:0,t:-9,tint:0});
const uo=(u,off)=>{const fl=Math.floor(u),i0=((fl%N)+N)%N,i1=(i0+1)%N,f=u-fl,n0=Nm[i0],n1=Nm[i1];
 return[P[i0].x+(P[i1].x-P[i0].x)*f+(n0.x+(n1.x-n0.x)*f)*off,P[i0].z+(P[i1].z-P[i0].z)*f+(n0.z+(n1.z-n0.z)*f)*off,P[i0].y+(P[i1].y-P[i0].y)*f,Math.atan2(Tn[i0].x+(Tn[i1].x-Tn[i0].x)*f,Tn[i0].z+(Tn[i1].z-Tn[i0].z)*f)]};
function placeAI(a,dt){const[x,z,y,th]=uo(a.u,a.off),fl=Math.floor(a.u),i0=((fl%N)+N)%N,i1=(i0+1)%N,f=a.u-fl,vv=Math.max(a.v,.5);
 a.vl+=((dt?clamp((a.off-a.po)/dt,-4,4):0)-a.vl)*Math.min(1,dt*6);a.po=a.off;
 a.h=Math.atan2(Math.sin(th)*vv+Math.cos(th)*a.vl,Math.cos(th)*vv-Math.sin(th)*a.vl);a.yaw=a.v*(sk[i0]+(sk[i1]-sk[i0])*f); // analytic heading: no frame-to-frame jitter
 a.x=x;a.z=z;const r=a.car;r.root.position.set(x,y,z);r.root.rotation.y=a.h;r.root.rotation.x=-Math.atan((P[i1].y-P[i0].y)/SEG);
 a.roll+=((a.yaw*a.v/G)*(a.c.roll/a.c.latG)*D2R*1.5-a.roll)*Math.min(1,dt*8);r.body.rotation.z=a.roll;
 r.pivots.forEach(p=>p.rotation.y=clamp(a.yaw*.15,-.4,.4));r.rolls.forEach(q=>q.rotation.x+=a.v*dt/RW)}
const boxJ=n=>(n%2?1:-1)*(Math.floor(n/2)+1),autoSk=(k,n)=>k==='gt3'?['amateur','pro','pro'][n%3]:['pro','factory','factory'][n%3];
function applySkill(){ai.forEach((a,n)=>{const pr=PRE[S.skill==='auto'?autoSk(a.k,n):S.skill];a.pace=pr.base*S.pace*CAL[a.k]*(1+a.r*pr.vr/45);a.early=Math.round(pr.early/SEG);a.mis=pr.mis})}
function spawnAI(){ai.forEach(a=>scene.remove(a.car.root));ai=[];const pool=[];for(const k in S.n)for(let i=0;i<S.n[k];i++)pool.push(k);pool.sort(()=>Math.random()-.5);
 pool.forEach((k,n)=>{const c=CARS[k],col=new THREE.Color().setHSL((n*.382+.05)%1,.75,.5);
  ai.push({k,c,col,car:buildCar(k,col),u:0,prog:0,off:0,po:0,vl:0,v:0,h:0,x:0,z:0,yaw:0,roll:0,rank:RANK[k],r:Math.random()-.5,hold:0,slotOff:0,slotLat:0,mt:0,ln:-1,lt:0,lastLap:0,tgtOff:0,
   fuel:c.fuel*(.5+Math.random()*.45),tire:100,mode:'race',want:false,jb:boxJ(n),t1:0,t2:0})});applySkill()}
// ---------- damage ----------
const DEB=[],dgeo=new THREE.BoxGeometry(.28,.14,.34),dmA=new THREE.MeshLambertMaterial({color:0x1c1e22}),dmB=new THREE.MeshLambertMaterial({color:0xe8ecef});
function chip(o,n){const p=o.root.position;for(let i=0;i<n;i++){const m=new THREE.Mesh(dgeo,i%2?dmA:dmB);m.position.set(p.x,p.y+.5,p.z);scene.add(m);
 DEB.push({m,vx:(Math.random()-.5)*9,vy:2+Math.random()*4,vz:(Math.random()-.5)*9,t:6,y0:p.y});if(DEB.length>160)scene.remove(DEB.shift().m)}}
function debStep(dt){for(let i=DEB.length-1;i>=0;i--){const d=DEB[i],p=d.m.position;d.t-=dt;d.vy-=9.8*dt;p.x+=d.vx*dt;p.z+=d.vz*dt;p.y=Math.max(d.y0+.07,p.y+d.vy*dt);if(p.y<=d.y0+.08){d.vx*=.9;d.vz*=.9;d.vy=Math.max(0,d.vy)}d.m.rotation.x+=dt*4;if(d.t<0){scene.remove(d.m);DEB.splice(i,1)}}}
function paint(o,c){o.col=new THREE.Color(c);o.mats.body.color.copy(o.col).lerp(DARK,o.dm.tint)}
function repair(o){if(o.dm.dead)return;o.dm=newDm();o.parts.nose.visible=o.parts.wing.visible=o.parts.mir.visible=true;o.body.scale.set(1,1,1);o.mats.body.color.copy(o.col)}
function recover(){car.dm.dead=0;repair(car);place(idx)}
// impact severity in g; thresholds from your damage data: 4 g chip, 7.5 g aero loss, 11 g suspension pull, 18 g terminal
function hit(o,zone,g){const d=o.dm;if(g<4||T-d.t<.4)return;d.t=T;d[zone]=Math.min(1,d[zone]+g/22);d.tint=Math.min(.7,d.tint+.05+g*.012);o.mats.body.color.copy(o.col).lerp(DARK,d.tint);
 const part=(n,k,c)=>{if(!d[n]){d[n]=1;o.parts[k].visible=false;chip(o,c)}};
 if(g>=7.5){if(zone==='f')part('nose','nose',4);else if(zone==='r')part('wing','wing',4);else part('mir','mir',2)}
 if(g>=11)d.pull=(zone==='l'?-1:zone==='x'?1:Math.random()<.5?-1:1)*.05;
 if(g>=18&&!d.dead){d.dead=1;chip(o,8)}
 o.body.scale.set(1-.06*(d.l+d.x),1,1-.08*Math.max(d.f,d.r));
 if(o===car){RACE.note=d.dead?'Terminal damage! Press R to recover':g>=11?'Suspension damaged: the car pulls to one side':g>=7.5?(zone==='f'?'Front wing lost':zone==='r'?'Rear wing lost: less downforce':'Mirror lost'):'Impact';RACE.noteT=T+6}}
// ---------- start procedure: grid, formation lap, rolling start with lights ----------
const VF=36,RACE={ph:'grid',t0:0,pu:0,v:0,l:0,green:0,hold:2,pen:0,pass:0,passPen:0,jump:0,cut:false,big:'',small:'',bigT:0,note:'',noteT:0,pSlot:0,pLat:0,cf:null,gap:0};
const slotOff=n=>4+Math.floor(n/2)*2.14+(n%2)*1.07,slotLat=n=>n%2?3.5:-3.5;
function placeSlot(u,off,v){const[x,z,y,th]=uo(u,off);s.x=x;s.z=z;s.y=y;s.h=th;s.v=v;s.steer=0;s.gear=0;first=true;camH=th;pu=u;RACE.cf=null}
function startRace(){const R=RACE,L=ai.map(a=>({a,r:a.rank,q:Math.random()}));L.push({a:null,r:RANK[cur],q:-1});L.sort((x,y)=>y.r-x.r||x.q-y.q);
 L.forEach((e,n)=>{if(e.a){const a=e.a;a.slotOff=slotOff(n);a.slotLat=slotLat(n);a.u=-a.slotOff;a.off=a.po=a.slotLat;a.v=0;a.hold=0;a.mode='race';placeAI(a,0)}else{R.pSlot=slotOff(n);R.pLat=slotLat(n);placeSlot(-R.pSlot,R.pLat,0)}});
 Object.assign(R,{ph:'grid',t0:T,pu:0,v:0,l:0,green:0,hold:1.5+Math.random()*2,pen:0,pass:0,passPen:0,jump:0,cut:false,big:'',small:'',note:'',gap:0})}
function raceStep(dt){const R=RACE;
 if(R.ph==='grid'){const k=Math.ceil(R.t0+8-T);R.big=k>0?(S.form?'Formation lap in ':'Rolling start in ')+k:'';R.small='Hold your grid slot';
  if(k<=0){R.lt=T;R.big='';if(S.form)R.ph='formation';else{R.ph='rolling';R.pu=N-52;R.v=VF;placeSlot(R.pu-R.pSlot,R.pLat,VF)}}}
 else if(R.ph==='formation'){R.v=Math.min(VF,R.v+3*dt);R.pu+=R.v*dt/SEG;R.big=R.pu<25?'FORMATION LAP':'';if(R.pu>=N-52){R.ph='rolling';R.lt=T}}
 else if(R.ph==='rolling'){R.v=VF;R.pu+=VF*dt/SEG;const k=T-R.lt;R.l=Math.min(5,Math.floor(k));R.big='';
  if(R.l>=5&&k>5+R.hold){R.ph='race';R.green=T;R.l=0;R.big='GO!';R.bigT=T+2;R.small='';started=true;lapStart=T-R.pen;laps=0;half=false;if(R.pen){R.note='Penalty: +'+R.pen+' s';R.noteT=T+6}ai.forEach(a=>a.hold=T+.25+Math.random()*.55)}}
 else{R.big=T<R.bigT?'GO!':'';if(T>R.noteT)R.note=''}}
function raceRules(dt,ti){const R=RACE;R.cut=false;R.dt=dt;if(R.ph!=='formation'&&R.ph!=='rolling')return;
 const gap=(pu-(R.pu-R.pSlot))*SEG;R.gap=gap;
 if(gap>10){R.cut=true;R.small='Back in line! Stay behind your slot';R.pass+=dt;if(R.pass>3&&!R.passPen){R.passPen=1;R.pen+=5;R.note='+5 s: overtaking in the formation';R.noteT=T+6}}
 else R.small=R.ph==='rolling'?'Hold '+Math.round(VF*3.6)+' km/h until the lights turn GREEN':gap<-150?'Close up!':'Hold your position ('+Math.round(Math.max(0,-gap))+' m behind your slot)';
 if(R.ph==='rolling'&&ti>.5&&s.v>VF+3&&!R.jump){R.jump=1;R.pen+=5;R.note='JUMP START +5 s';R.noteT=T+6}}
function lightsUI(){const R=RACE,g=R.green&&T<R.green+3,on=R.ph==='rolling'||g;document.getElementById('lights').style.display=on?'flex':'none';
 ltEl.forEach((e,k)=>{e.style.background=g?'#22e05a':k<R.l?'#ff2a2a':'#2a0d0d'});LIGHTS.forEach((m,k)=>m.material.color.set(g?0x22e05a:k<R.l?0xff2a2a:0x2a0d0d))}

function aiStep(dt){
 raceStep(dt);debStep(dt);const racing=RACE.ph==='race',off=(s.x-P[idx].x)*Nm[idx].x+(s.z-P[idx].z)*Nm[idx].z;
 const all=[{prog:pProg(),off,v:s.v,rank:RANK[cur]},...ai.filter(x=>!x.gone)];
 for(const a of ai){
  if(a.gone)continue;if(RACE.ph!=='race'||T<a.hold){if(RACE.ph==='race')a.u+=a.v*dt/SEG;else{a.u=RACE.pu-a.slotOff;a.v=RACE.v}a.prog=a.u;a.off+=clamp(a.slotLat-a.off,-4*dt,4*dt);placeAI(a,dt);continue}
  const c=a.c,i=((Math.floor(a.u)%N)+N)%N,pr=profile(a.k),straight=Math.abs(sk[i])<.003;
  let tgt=Math.min(pr[i],pr[(i+a.early)%N])*a.pace*Math.sqrt(wearF(a.tire))*(1-.25*Math.max(a.car.dm.f,a.car.dm.r,a.car.dm.l,a.car.dm.x))*(a.car.dm.wing?.92:1);if(a.car.dm.dead){tgt=0;a.dt=(a.dt||0)+dt;if(a.dt>25){a.gone=1;a.car.root.visible=false;continue}} // wrecked cars are recovered by marshals after 25 s
  const jf=((a.u%N)+N)%N,j=jf>N/2?jf-N:jf,km=a.v*dt/1000;
  if(racing){a.fuel=Math.max(0,a.fuel-c.burn*km*S.wear);a.tire=Math.max(0,a.tire-.42*km*S.wear*1.3)}
  if(a.fuel<=0)tgt=Math.min(tgt,9);
  a.want=a.want||a.fuel<c.fuel*.22||a.tire<25||(!a.car.dm.dead&&(a.car.dm.nose||a.car.dm.wing)); // needs a stop: fuel or tyres
  if(a.mode==='race'&&a.want){if(j>=PJ0&&j<PJ0+10)a.mode='in';else if(j>PJ0-90&&j<PJ0)tgt=Math.min(tgt,Math.sqrt(PIT_V*PIT_V+2*c.brkG*G*.5*(PJ0-j)*SEG))}
  a.tgtOff=clamp(sk[(i+8)%N]*250,-3,3); // take the inside of the corner ahead
  a.mt-=dt;if(a.mt<=0&&Math.random()<a.mis*a.v*dt/TL)a.mt=2; // random driver mistake
  if(a.mt>0){tgt*=.72;if(a.mt>1)a.tgtOff+=3}
  for(const o of all){if(o===a||a.mode!=='race')continue;
   let d=(o.prog-a.u)*SEG;d=((d+TL/2)%TL+TL)%TL-TL/2;const lat=o.off-a.off;
   if(d>0&&d<45&&Math.abs(lat)<3.4){ // car ahead: pick a side and commit inside 22 m, or when much faster
    const side=[o.off-3.8,o.off+3.8].filter(q=>Math.abs(q)<4.6).sort((p,q)=>Math.abs(p-a.off)-Math.abs(q-a.off))[0];
    if(side!==undefined&&(d<22||o.v<a.v-3))a.tgtOff=side;
    if(d<9&&Math.abs(lat)<2.6)tgt=Math.min(tgt,o.v*.97)}
   if(d<0&&o.rank>a.rank){ // faster class behind (blue flag): hold one side on straights, lift when alongside
    if(d>-(a.rank===1?45:8)&&straight)a.tgtOff=-3.4;
    if(d>-6&&Math.abs(lat)<3)tgt*=.9}}
  if(a.mode!=='race'){const work=a.mode!=='out'&&Math.abs(j-a.jb)<5;a.tgtOff=pitLat(j,work);tgt=Math.min(tgt,PIT_V);
   if(a.mode==='in'){const dd=(a.jb-j)*SEG;tgt=Math.min(tgt,Math.sqrt(Math.max(0,10*dd))+.5);if(dd<.4&&a.v<1.5){a.mode='stop';a.t1=11.5+(a.car.dm.nose?12:0)+(a.car.dm.wing?15:0);a.t2=(c.fuel-a.fuel)/2.4}}
   if(a.mode==='stop'){tgt=0;a.v=0;if(a.t1>0){a.t1-=dt;if(a.t1<=0){a.tire=100;repair(a.car)}}else{a.t2-=dt;a.fuel=Math.min(c.fuel,a.fuel+2.4*dt)}
    if(a.t1<=0&&a.t2<=0){a.mode='out';a.want=false;a.fuel=c.fuel;a.tire=100}}
   if(a.mode==='out'&&j>PJ1)a.mode='race'}
  const aB=c.brkG*G*.9;let acc;
  if(!racing)acc=-a.v*3;
  else if(a.v>tgt)acc=-Math.min(aB,4*(a.v-tgt)+1);
  else{const dr=.5*1.2*c.cd*c.A*a.v*a.v/c.mass+.015*G,
   pw=1.05*c.tq*.7*c.red*2*Math.PI/60*(c.hyb&&a.v>c.hyb/3.6?1.1:1)/(c.mass*Math.max(a.v,8));
   acc=Math.min(pw-dr,c.latG*(1-(.15+.25*c.cl))*G,6*(tgt-a.v))}
  a.v=Math.max(0,a.v+acc*dt);a.u+=a.v*dt/SEG;a.prog=a.u;{const l=Math.floor(a.u/N);if(l>a.ln){a.ln=l;if(l>0&&!a.pitted)a.lastLap=T-a.lt;a.pitted=0;a.lt=T}}if(a.mode!=='race')a.pitted=1;
  a.off+=clamp(clamp(a.tgtOff,a.mode==='race'?-4.4:-17,4.4)-a.off,-4*dt,4*dt);placeAI(a,dt)}}
const svc={on:0,t1:0,t2:0};
function pitService(v,dt,inPit,jj,poff){const c=CARS[cur];
 if(!svc.on&&inPit&&Math.abs(jj)<=1&&poff<pc(jj)-1&&Math.abs(v)<1.2&&(tire<99||fuel<c.fuel-.5||car.dm.nose||car.dm.wing)){svc.on=1;svc.t1=11.5+(car.dm.nose?12:0)+(car.dm.wing?15:0);svc.t2=(c.fuel-fuel)/2.4}
 if(svc.on){v=0;if(svc.t1>0){svc.t1-=dt;if(svc.t1<=0){tire=100;comp=nextComp;repair(car)}}else{svc.t2-=dt;fuel=Math.min(c.fuel,fuel+2.4*dt)}
  if(svc.t1<=0&&svc.t2<=0){svc.on=0;fuel=c.fuel}}
 return v}
function collide(v){const sn=Math.sin(s.h),cs=Math.cos(s.h),sh=SHP[cur];
 const jj=idx>N/2?idx-N:idx,po=(s.x-P[idx].x)*Nm[idx].x+(s.z-P[idx].z)*Nm[idx].z;
 if(jj>=PJ0+6&&jj<=PJ1-6){const w=Math.min(pc(jj)+3.9,-(WR[idx]+1.4)),side=po<w; // pit wall
  if(pitSide===null)pitSide=side;else if(side!==pitSide){const d=w+(pitSide?-.5:.5)-po;s.x+=Nm[idx].x*d;s.z+=Nm[idx].z*d;v*=.9}}else pitSide=null;
 const BLL=WL[idx]+BD[0][idx],BLR=WR[idx]+BD[1][idx],out=po>BLL?BLL-po:(po<-BLR&&(jj<PJ0-6||jj>PJ1+6))?-BLR-po:0; // barriers
 if(out){const vn=v*(sn*Nm[idx].x+cs*Nm[idx].z),imp=out<0?Math.max(0,vn):Math.max(0,-vn);s.x+=Nm[idx].x*out;s.z+=Nm[idx].z*out;
  if(imp>.5){const k=RACE.dt||.016,fresh=T-(RACE.bt||-9)>.4,head=imp/Math.max(Math.abs(v),1)>.5;if(fresh)RACE.bt=T;hit(car,head?(v>=0?'f':'r'):(out<0?'l':'x'),imp*1.4);if(fresh)v*=Math.max(.45,1-imp*.02);v*=Math.exp(-(.3+imp*.1)*k);
   const ta=Math.atan2(Tn[idx].x,Tn[idx].z);s.h+=Math.atan2(Math.sin(ta-s.h),Math.cos(ta-s.h))*(1-Math.exp(-8*k));rumble(1,1)}else v*=Math.exp(-.5*(RACE.dt||.016))}
 for(const a of ai){if(a.gone||RACE.ph!=='race')continue;const dx=a.x-s.x,dz=a.z-s.z,lz=dx*sn+dz*cs,lx=dx*cs-dz*sn,A=SHP[a.k],px=(sh.W+A.W)/2-Math.abs(lx),pz=(sh.L+A.L)/2-Math.abs(lz);
  if(px>0&&pz>0){const rx=sn*v-Math.sin(a.h)*a.v,rz=cs*v-Math.cos(a.h)*a.v,lat=px<pz,vc=Math.abs(lat?rx*cs-rz*sn:rx*sn+rz*cs);rumble(.8,.7);
   if(lat){const m=-Math.sign(lx)*px;s.x+=m*cs;s.z-=m*sn;v*=.98;hit(car,lx>0?'l':'x',vc*1.27);hit(a.car,lx>0?'x':'l',vc*1.27)}
   else{const m=-Math.sign(lz)*pz;s.x+=m*sn;s.z+=m*cs;hit(car,lz>0?'f':'r',vc*1.27);hit(a.car,lz>0?'r':'f',vc*1.27);if(lz>0){v=Math.min(v,a.v);a.v+=Math.min(vc,3)*.2}else a.v=Math.max(0,a.v-vc*.2)}}}
 return v}
let hf=0;
function hudAI(){cdEl.textContent=RACE.big;msgEl.textContent=RACE.note||RACE.small;lightsUI();
 pitEl.style.display=svc.on||pitIn?'block':'none';
 pitEl.innerHTML=svc.on?'PIT STOP · tyres '+Math.max(0,svc.t1).toFixed(1)+' s · refuel '+Math.max(0,svc.t2).toFixed(1)+' s':'PIT LANE · 60 km/h limiter · stop on the yellow box';
 if(++hf%8)return;const L=[{n:'YOU ('+CARS[cur].name+')',p:pProg(),me:1,col:'#fff'}];
 ai.forEach(a=>a.gone||L.push({n:CARS[a.k].name+(a.mode!=='race'?' · PIT':''),p:a.u,col:'#'+a.col.getHexString()}));L.sort((x,y)=>y.p-x.p);L.forEach((q,i)=>q.i=i);const me=L.findIndex(q=>q.me),LL=L.length>14?L.filter((q,i)=>i<8||Math.abs(i-me)<=2):L;
 boardEl.innerHTML=LL.map(q=>`<div style="${q.me?'font-weight:700;color:#fbbf24':''}">${q.i+1} <span style="color:${q.col}">■</span> ${q.n}</div>`).join('')}
const msgEl=document.getElementById('msg'),ltEl=[...document.querySelectorAll('#lights i')],cdEl=document.getElementById('cd'),boardEl=document.getElementById('board'),pitEl=document.getElementById('pit'),menuEl=document.getElementById('menu'),skEl=document.getElementById('sk'),wrEl=document.getElementById('wr'),paceEl=document.getElementById('pace'),pvEl=document.getElementById('pv');
function renderSet(){skEl.innerHTML=[['auto','Class mix'],['amateur','Amateur'],['pro','Pro'],['factory','Factory']].map(([k,n])=>`<button class="${S.skill===k?'on':''}" onclick="S.skill='${k}';applySkill();renderSet()">${n}</button>`).join('');
 wrEl.innerHTML=[[2,'Long'],[5,'Normal'],[10,'Short']].map(([v,n])=>`<button class="${S.wear===v?'on':''}" onclick="S.wear=${v};renderSet()">${n}</button>`).join('')}
function tog(){paused=!paused;menuEl.style.display=paused?'block':'none';if(paused)renderSet()}
paceEl.oninput=()=>{S.pace=paceEl.value/100;pvEl.textContent=paceEl.value+'%';applySkill()};
const nEl={hypercar:document.getElementById('nh'),lmp2:document.getElementById('nl'),gt3:document.getElementById('ng')},nvEl={hypercar:document.getElementById('nhv'),lmp2:document.getElementById('nlv'),gt3:document.getElementById('ngv')},ntEl=document.getElementById('nt');
function setN(){let t=0;for(const k in nEl){S.n[k]=+nEl[k].value;t+=S.n[k]}for(const k in nEl){nEl[k].max=Math.min(40,S.n[k]+59-t);nvEl[k].textContent=S.n[k]}ntEl.textContent=t+1}
function restartRace(){if(paused)tog();setCar(cur)}

// ---------- Xbox / gamepad (Gamepad API, standard mapping) ----------
let padOn=false,pb={},rumbleT=0;
addEventListener('gamepadconnected',()=>padOn=true);addEventListener('gamepaddisconnected',()=>padOn=false);
const pads=()=>[...(navigator.getGamepads?navigator.getGamepads():[])].find(q=>q&&q.connected),dz=(v,d=.12)=>Math.abs(v)<d?0:Math.sign(v)*(Math.abs(v)-d)/(1-d);
function rumble(w,st){const q=pads();if(!q||!q.vibrationActuator||T<rumbleT)return;rumbleT=T+.12;q.vibrationActuator.playEffect('dual-rumble',{duration:120,weakMagnitude:w,strongMagnitude:st}).catch(()=>{})}
function pad(){const o={t:0,b:0,s:0},q=pads();if(!q){padOn=false;return o}padOn=true;
 const E={};for(let i=0;i<16;i++){const d=!!(q.buttons[i]&&q.buttons[i].pressed);E[i]=d&&!pb[i];pb[i]=d}
 o.t=q.buttons[7]?q.buttons[7].value:0;o.b=q.buttons[6]?q.buttons[6].value:0;const sx=dz(q.axes[0]);o.s=-Math.sign(sx)*Math.pow(Math.abs(sx),1.3); // LS steer, RT gas, LT brake
 const SK=['auto','amateur','pro','factory'],WR_=[2,5,10],CL=Object.keys(CARS);
 if(E[9]||(paused&&E[0]))tog();
 if(paused){if(E[14]||E[15]){S.skill=SK[(SK.indexOf(S.skill)+(E[15]?1:3))%4];applySkill();renderSet()}
  if(E[12]||E[13]){S.pace=clamp(S.pace+(E[12]?.01:-.01),.9,1.05);paceEl.value=Math.round(S.pace*100);pvEl.textContent=paceEl.value+'%';applySkill()}
  if(E[4]||E[5]){S.wear=WR_[(WR_.indexOf(S.wear)+(E[5]?1:2))%3];renderSet()}}
 else{if(E[1])recover();if(E[2]){const k=Object.keys(TIRES);nextComp=k[(k.indexOf(nextComp)+1)%k.length]}
  if(E[3]){liv=(liv+1)%LIV.length;paint(car,LIV[liv])}
  if(E[14]||E[15])setCar(CL[(CL.indexOf(cur)+(E[15]?1:2))%3])}
 return o}

function step(dt){
 const c=CARS[cur],tc=TIRES[comp],old=idx,dist=near(),jj=idx>N/2?idx-N:idx,poff=(s.x-P[idx].x)*Nm[idx].x+(s.z-P[idx].z)*Nm[idx].z,inPit=jj>=PJ0&&jj<=PJ1&&poff<-(WR[idx]+2.1)&&Math.abs(poff-pc(jj))<4.5,grad=(P[(idx+1)%N].y-P[(idx+N-1)%N].y)/(2*SEG),on=(poff>-(WR[idx]+1.2)&&poff<WL[idx]+1.2)||inPit;pitIn=inPit;if(!on&&s.v>5)rumble(.2,.1);{const cf=idx+((s.x-P[idx].x)*Tn[idx].x+(s.z-P[idx].z)*Tn[idx].z)/SEG;if(RACE.cf==null)RACE.cf=cf;let dd=cf-RACE.cf;dd-=Math.round(dd/N)*N;pu+=dd;RACE.cf=cf}
 if(RACE.ph==='race'&&old>N*.85&&idx<N*.15){if(!started){started=true;lapStart=T}else if(half){lastLap=T-lapStart;bestLap=Math.min(bestLap,lastLap);lapStart=T;laps++}half=false}
 if(idx>N*.4&&idx<N*.6)half=true;
 const up=keys.ArrowUp||keys.KeyW||gp.t>.05,dn=keys.ArrowDown||keys.KeyS||gp.b>.05,lt=keys.ArrowLeft||keys.KeyA,rt=keys.ArrowRight||keys.KeyD,thrIn=(keys.ArrowUp||keys.KeyW)?1:gp.t,brkIn=(keys.ArrowDown||keys.KeyS)?1:gp.b;
 raceRules(dt,thrIn);const racing=RACE.ph==='race',cut=RACE.cut||car.dm.dead||RACE.ph==='grid';thr=up&&fuel>0&&!cut?thrIn:0;let v=s.v;const av=Math.abs(v);
 // grip: lateral-G figure from your data, downforce (CL) shifts grip toward high speed
 const mu=tc.g*wearF(tire)*(on?1:.5),dfShare=(.15+.25*c.cl)*(car.dm.wing?.55:1),dfk=1-dfShare*(1-Math.min(1,v*v/4900)),gripG=c.latG*dfk*mu;
 // gearbox
 let ratio=c.gears[s.gear]*c.fd;rpm=Math.max(0,v)/RW*60/(2*Math.PI)*ratio;
 if(rpm>c.red*.97&&s.gear<c.gears.length-1)s.gear++;else if(rpm<c.red*.5&&s.gear>0)s.gear--;
 ratio=c.gears[s.gear]*c.fd;rpm=Math.max(0,v)/RW*60/(2*Math.PI)*ratio;
 const x=Math.max(rpm,c.red*.45)/c.red,tf=x<.7?.8+.2*(x-.4)/.3:1-.25*(x-.7)/.3;
 let F=rpm>c.red?0:thr*c.tq*Math.max(.5,tf)*ratio*.9/RW*(c.hyb&&v>c.hyb/3.6?1.1:1);
 F=Math.min(F*(1-.5*car.dm.f),gripG*c.mass*G*.95);
 const resist=.5*1.2*c.cd*c.A*v*v+(v>0?.015*c.mass*G:0)+(!on&&v>2?.25*c.mass*G:0);
 const brk=dn&&v>.5?c.brkG*G*mu*dfk:0;let a;
 if(dn&&v<=.5)a=v<-9?0:-6;else if(v<0)a=12;else a=(F-resist)/c.mass-brk*brkIn-G*grad;
 v+=a*dt;if(!up&&!dn&&Math.abs(v)<.3)v=0;if(inPit)v=Math.min(v,PIT_V);v=pitService(v,dt,inPit,jj,poff);if(RACE.ph==='grid')v=0;s.v=v;s.pitch+=((-a/G*.02)-s.pitch)*Math.min(1,dt*6);
 // steering (bicycle model, capped by grip)
 const tgt=gp.s!==0?gp.s:(lt?1:0)-(rt?1:0),rate=(tgt?(gp.s!==0?6:3.2):5)/(1+av/60);s.steer+=clamp(tgt-s.steer,-rate*dt,rate*dt);
 const delta=s.steer*c.steer*D2R/(1+(av/22)**2);let yaw=v/(c.wb*BLOCK)*Math.tan(delta);
 yaw+=car.dm.pull*Math.min(1,av/25);const lim=gripG*G/Math.max(av,1);yaw=clamp(yaw,-lim,lim);
 s.h+=yaw*dt;s.x+=Math.sin(s.h)*v*dt;s.z+=Math.cos(s.h)*v*dt;aiStep(dt);v=collide(v);s.v=v;
 const latA=yaw*v;s.roll+=((latA/G)*(c.roll/c.latG)*D2R*1.5-s.roll)*Math.min(1,dt*8); // roll from body-roll data
 const km=racing?Math.abs(v)*dt/1000:0;tire=Math.max(0,tire-tc.w*km*S.wear*(1+Math.abs(latA)/G));fuel=Math.max(0,fuel-c.burn*km*S.wear);
 // visuals
 s.y=gY(s.x,s.z,idx);car.root.position.set(s.x,s.y,s.z);car.root.rotation.y=s.h;car.root.rotation.x+=(-Math.atan(grad)-car.root.rotation.x)*Math.min(1,dt*6);car.body.rotation.z=s.roll;car.body.rotation.x=s.pitch;
 car.pivots.forEach(p=>p.rotation.y=s.steer*.4);car.rolls.forEach(r=>r.rotation.x+=v*dt/RW);
 camH+=Math.atan2(Math.sin(s.h-camH),Math.cos(s.h-camH))*(1-Math.exp(-5*dt));
 const d=9.5+Math.min(av,90)*.04,hh=3.1+Math.min(av,90)*.008;cam.position.set(s.x-Math.sin(camH)*d,s.y+hh,s.z-Math.cos(camH)*d);
 cam.lookAt(s.x+Math.sin(camH)*8,s.y+1,s.z+Math.cos(camH)*8);
 cam.fov+=(68+Math.min(av,95)*.07-cam.fov)*(1-Math.exp(-4*dt));cam.updateProjectionMatrix();
 if(osc){osc.frequency.value=Math.max(rpm,c.idle)/30;gn.gain.value=.025+.04*thr}
 // HUD
 spd.innerHTML=Math.round(av*3.6)+'<small> km/h</small>';
 gear.textContent=(v<-.5?'R':s.gear+1)+'  ·  '+Math.round(Math.max(rpm,c.idle))+' rpm'+(on?'':'  ·  off track')+(padOn?'  ·  🎮':'');
 rpmEl.style.width=clamp(rpm/c.red*100,0,100)+'%';
 tyreEl.textContent='Tyres: '+comp+' '+tire.toFixed(0)+'%  (grip x'+(tc.g*wearF(tire)).toFixed(2)+')';
 tb.style.width=tire+'%';tb.style.background=tire>40?'#4ade80':tire>15?'#fbbf24':'#ef4444';
 fuelEl.textContent='Fuel: '+fuel.toFixed(1)+' L'+(fuel<c.fuel*.2||tire<30?'  ⚠ PIT':'')+'  ·  next tyres: '+nextComp+(car.dm.nose?'  ✖ front wing':'')+(car.dm.wing?'  ✖ rear wing':'')+(car.dm.dead?'  ✖ TERMINAL — press R':'');
 laps_.innerHTML='Lap '+(laps+1)+' &nbsp; Now '+fmt(started?T-lapStart:0)+'<br>Last '+fmt(lastLap)+' &nbsp; Best '+fmt(bestLap);hudAI()}
const rpmEl=document.getElementById('rpm'),tyreEl=document.getElementById('tyre'),fuelEl=document.getElementById('fuel'),laps_=document.getElementById('laps');
setCar('hypercar');
let tp=performance.now();
(function loop(){requestAnimationFrame(loop);const n=performance.now(),dt=Math.min(.033,(n-tp)/1000);tp=n;gp=pad();if(!paused){T+=dt;step(dt)}R.render(scene,cam)})();
