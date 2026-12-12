
const BLOCK=.3125,G=9.81,RW=1.5*BLOCK,ROAD=15,D2R=Math.PI/180;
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
const S={skill:'auto',pace:1,wear:5};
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
function strip(M,fn,cf){const pos=[],cl=[],ix=[];
 for(let i=0;i<=M;i++){const[a,b]=fn(i),c=cf(i);pos.push(...a,...b);cl.push(c.r,c.g,c.b,c.r,c.g,c.b)}
 for(let i=0;i<M;i++){const a=i*2;ix.push(a,a+1,a+2,a+1,a+3,a+2)}
 const g=new THREE.BufferGeometry();g.setAttribute('position',new THREE.Float32BufferAttribute(pos,3));g.setAttribute('color',new THREE.Float32BufferAttribute(cl,3));g.setIndex(ix);g.computeVertexNormals();
 scene.add(new THREE.Mesh(g,new THREE.MeshLambertMaterial({vertexColors:true,side:THREE.DoubleSide})))}
// side strips are measured outward from each road edge, so they follow the real, varying track width
const side=(s,o0,h0,o1,h1,cf,hide)=>strip(N,i=>{const w=s>0?WL[i%N]:WR[i%N],a=at(i,s*(w+o0),h0),b=at(i,s*(w+o1),typeof h1==='function'?h1(i):h1);return hide&&s<0&&win(i)?[a,a]:[a,b]},cf);
const asph=C(0x3a3d42),aprn=C(0x55585e),grav=C(0xc9b27c),grass=C(0x3f7d3a),red=C(0xd32f2f),wht=C(0xf5f5f5),arm=C(0x8fa3b8),pitc=C(0x4a4d52),wallc=C(0xcfd3d8);
ground.position.y=-.3;
strip(N,i=>[at(i,-WR[i%N],.03),at(i,WL[i%N],.03)],()=>asph);
[1,-1].forEach(s=>{
 side(s,0,.05,1.2,.05,i=>Math.abs(sk[i%N])>.002?(i%2?red:wht):aprn);   // FIA red/white kerbs in corners
 side(s,1.2,.02,5.7,.02,()=>aprn,1);                                    // tarmac apron
 side(s,5.7,.01,12,.01,i=>Math.abs(sk[i%N])>.0015?grav:grass,1);        // gravel trap in corners
 side(s,12,.01,40,i=>-.3-P[i%N].y,()=>grass,1);                         // grass slope down to the fields
 side(s,12,0,12,.9,()=>arm,1)});                                        // Armco
strip(PJ1-PJ0,i=>{const j=i+PJ0;return[at(j,pc(j)-3.75,.04),at(j,pc(j)+3.75,.04)]},()=>pitc);
strip(PJ1-PJ0-8,i=>{const j=i+PJ0+4,o=Math.min(pc(j)+3.9,-(wrAt(j)+1.4));return[at(j,o,.04),at(j,o,.85)]},()=>wallc);
strip(PJ1-PJ0,i=>{const j=i+PJ0,o=pc(j)-3.75;return[at(j,o,.04),at(j,o-12,-.3-P[(j+N)%N].y)]},()=>grass);
{const mats=[new THREE.MeshLambertMaterial({color:0x6b7785}),new THREE.MeshBasicMaterial({color:0xffd600})];
 [-8,-6,-4,-2,0,2,4,6,8].forEach(j=>{const me=j===0,q=at(j,pc(j)-2,.07),k=(j+N)%N,hd=Math.atan2(Tn[k].x,Tn[k].z);
  const m=new THREE.Mesh(new THREE.BoxGeometry(me?4:3.2,.05,me?7:5),mats[me?1:0]);m.position.set(q[0],q[1]+(me?.02:0),q[2]);m.rotation.y=hd;scene.add(m);
  if(me){const q2=at(j,pc(j)-6,0),pl=new THREE.Mesh(new THREE.BoxGeometry(.5,9,.5),mats[1]),sg=new THREE.Mesh(new THREE.BoxGeometry(3,1.6,.3),mats[1]); // YOUR box: the only yellow one, with a tall sign
   pl.position.set(q2[0],q2[1]+4.5,q2[2]);sg.position.set(q2[0],q2[1]+9.2,q2[2]);sg.rotation.y=hd;scene.add(pl,sg)}})}
{const h=Math.atan2(Tn[0].x,Tn[0].z),g=new THREE.Group(),py=P[0].y+.3,
 bx=(w,hh,d,x,y,c)=>{const m=new THREE.Mesh(new THREE.BoxGeometry(w,hh,d),new THREE.MeshLambertMaterial({color:c}));m.position.set(x,y,0);g.add(m);return m};
 bx(9,py+4.5,170,0,(py+4.5)/2,0xB0B7C0);bx(.4,3,166,4.6,py+2.2,0x121820);bx(14,.6,170,2,py+7.2,0xE8ECEF).rotation.z=.12; // Wing pit complex
 const q=at(0,-24,0);g.position.set(q[0],-.3,q[2]);g.rotation.y=h;scene.add(g)}
{const hd=Math.atan2(Tn[0].x,Tn[0].z),w0=WL[0]+WR[0],c0=(WL[0]-WR[0])/2,mw=new THREE.MeshLambertMaterial({color:0xffffff}),md=new THREE.MeshLambertMaterial({color:0x222222});
 const put=(geo,m,o,h)=>{const q=at(0,o,h),e=new THREE.Mesh(geo,m);e.position.set(q[0],q[1],q[2]);e.rotation.y=hd;scene.add(e)};
 put(new THREE.BoxGeometry(w0,.06,2),mw,c0,.08);put(new THREE.BoxGeometry(w0+4,1.5,1),md,c0,7);
 put(new THREE.BoxGeometry(1,7,1),md,-WR[0]-2,3.5);put(new THREE.BoxGeometry(1,7,1),md,WL[0]+2,3.5)}
{const tm=new THREE.MeshLambertMaterial({color:0x5d4037}),fm=new THREE.MeshLambertMaterial({color:0x2e6b2e}),xs=P.map(q=>q.x),zs=P.map(q=>q.z),
 x0=Math.min(...xs)-250,x1=Math.max(...xs)+250,z0=Math.min(...zs)-250,z1=Math.max(...zs)+250;
 for(let k=0;k<300;k++){const x=x0+Math.random()*(x1-x0),z=z0+Math.random()*(z1-z0);let ok=true;
  for(let i=0;i<N;i+=3){const dx=x-P[i].x,dz=z-P[i].z;if(dx*dx+dz*dz<4900){ok=false;break}}
  if(!ok)continue;const s=3+Math.random()*4;
  const a=new THREE.Mesh(new THREE.BoxGeometry(s*.3,s,s*.3),tm);a.position.set(x,s/2-.3,z);const b=new THREE.Mesh(new THREE.BoxGeometry(s,s,s),fm);b.position.set(x,s*1.5-.3,z);scene.add(a,b)}}

// ---------- voxel car builder (blocks, X mirrored, +Z forward) ----------
let liv=0,car;
function buildCar(key,colr){
 const c=CARS[key],root=new THREE.Group(),sc=new THREE.Group(),body=new THREE.Group(),mats={};
 for(const k in COL)mats[k]=new THREE.MeshLambertMaterial({color:COL[k]});
 mats.body.color.set(colr||LIV[liv]); // material ID 0: swappable livery
 sc.scale.setScalar(BLOCK);root.add(sc);sc.add(body);
 const add=(a,b,y0,y1,z0,z1,m)=>{const g=new THREE.Mesh(new THREE.BoxGeometry(b-a,y1-y0,z1-z0),mats[m]);g.position.set((a+b)/2,(y0+y1)/2,(z0+z1)/2);body.add(g)};
 const b=(x0,x1,y0,y1,z0,z1,m)=>{if(x0===0)add(-x1,x1,y0,y1,z0,z1,m);else{add(x0,x1,y0,y1,z0,z1,m);add(-x1,-x0,y0,y1,z0,z1,m)}};
 const hw=c.W/2,H=c.H,z0=-c.L/2,z1=c.L/2,ax=c.wb/2;
 if(key==='gt3'){
  b(0,4,.3,.9,-7,7,'carbon');b(0,2.5,.9,2.8,-6.8,6.8,'body');b(2.5,4,.9,2.8,-2.9,2.9,'panel');
  b(2.5,4,.9,2.8,5.9,7,'body');b(2.5,4,.9,2.8,-7,-5.9,'body');
  [ax,-ax].forEach(z=>b(2.5,4,2.8,3.6,z-1.5,z+1.5,'body'));
  b(0,3.4,2.8,3.3,3,6.8,'body');b(0,3.6,2.8,3.4,-6.8,-3.5,'body');
  b(0,3,3.3,5.2,-3.5,2.5,'glass');b(0,2.6,5.2,5.6,-3.2,1.8,'body');
  b(.5,2.5,1.2,2,6.7,6.9,'carbon');b(2,3.4,2,2.6,6.7,6.9,'light');b(1,3.4,2.2,2.7,-6.9,-6.8,'tail');
  b(0,4,5.7,6,-7,-5.5,'carbon');b(1.5,2,3.4,5.7,-6.5,-6,'carbon');
 }else{
  b(0,hw,.2,.8,z0,z1,'carbon');b(0,hw-2,.8,2.2,z0+.5,z1-1.5,'body');b(0,hw-2.3,.8,1.8,z1-1.5,z1,'body');
  b(hw-2,hw,.8,2,-2.5,2.5,'panel');
  [ax,-ax].forEach(z=>{b(hw-2,hw,3,3.5,z-1.5,z+1.5,'body');b(hw-2.2,hw-1.8,2.2,3.5,z-1.5,z+1.5,'body')});
  b(0,1.5,2.2,3.4,-1,3,'glass');b(0,1.5,3.4,3.8,-1,2,'body');b(0,.5,3.8,H,z0+2,-1,'body');
  b(0,hw,H-.5,H,z0,z0+1.5,'carbon');b(1.5,2,2.2,H-.5,z0+.5,z0+1,'carbon');b(hw-.2,hw,H-1,H,z0,z0+1.5,'carbon');
  b(.8,1.8,1.3,1.7,z1,z1+.1,'light');b(1,2,1.5,1.9,z0-.1,z0,'tail');
 }
 const wx=hw-c.ww/2,pivots=[],rolls=[];
 [[1,1],[-1,1],[1,-1],[-1,-1]].forEach(([sx,sz])=>{
  const pv=new THREE.Group(),rl=new THREE.Group();pv.position.set(sx*wx,1.5,sz*ax);
  const cyl=(r,w,m,seg)=>{const g=new THREE.CylinderGeometry(r,r,w,seg);g.rotateZ(Math.PI/2);return new THREE.Mesh(g,mats[m])};
  rl.add(cyl(1.5,c.ww,'tire',10),cyl(.65,c.ww+.05,'hub',8));
  rl.add(new THREE.Mesh(new THREE.BoxGeometry(c.ww+.06,.25,1.8),mats.hub),new THREE.Mesh(new THREE.BoxGeometry(c.ww+.06,1.8,.25),mats.hub));
  pv.add(rl);sc.add(pv);rolls.push(rl);if(sz>0)pivots.push(pv)});
 root.rotation.order='YXZ';scene.add(root);return{root,body,mats,pivots,rolls}}

// ---------- game state ----------
let cur='hypercar',comp='medium',tire=100,fuel=85,T=0,started=false,lapStart=0,lastLap=0,bestLap=Infinity,laps=0,half=false;
const s={x:0,z:0,h:0,v:0,steer:0,gear:0,roll:0,pitch:0},keys={};
let idx=0,first=true,camH=0,rpm=0,thr=0,goAt=0;
const near=()=>{let best=1e18,bi=idx;const n=first?N:41;
 for(let k=0;k<n;k++){const i=first?k:(idx-20+k+N)%N,dx=s.x-P[i].x,dz=s.z-P[i].z,d=dx*dx+dz*dz;if(d<best){best=d;bi=i}}
 first=false;idx=bi;return Math.sqrt(best)};
function place(i){s.x=P[i].x;s.y=P[i].y;s.z=P[i].z;s.h=Math.atan2(Tn[i].x,Tn[i].z);s.v=0;s.steer=0;s.gear=0;idx=i;first=true;camH=s.h}
function setCar(k){if(car)scene.remove(car.root);cur=k;car=buildCar(k);fuel=CARS[k].fuel;tire=100;
 started=false;bestLap=Infinity;lastLap=0;laps=0;half=false;place(N-10);spawnAI();goAt=T+5;
 btns.innerHTML=Object.keys(CARS).map((q,i)=>`<button class="${q===k?'on':''}" onclick="setCar('${q}')">${i+1} ${CARS[q].name}</button>`).join('')}
const fmt=t=>isFinite(t)&&t>0?Math.floor(t/60)+':'+(t%60).toFixed(3).padStart(6,'0'):'--';
const clamp=(v,a,b)=>Math.max(a,Math.min(b,v));
let ac,osc,gn;
function snd(){if(ac)return;ac=new AudioContext();osc=ac.createOscillator();osc.type='sawtooth';gn=ac.createGain();gn.gain.value=0;osc.connect(gn).connect(ac.destination);osc.start()}
addEventListener('keydown',e=>{keys[e.code]=1;snd();if(e.code==='Escape'||e.code==='KeyM')tog();
 if(e.code==='Digit1')setCar('hypercar');if(e.code==='Digit2')setCar('lmp2');if(e.code==='Digit3')setCar('gt3');
 if(e.code==='KeyC'){liv=(liv+1)%LIV.length;car.mats.body.color.set(LIV[liv])}
 if(e.code==='KeyR'){place(idx)}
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
const pProg=()=>started?laps*N+idx:idx-N;
function placeAI(a,dt){
 const fl=Math.floor(a.u),i0=((fl%N)+N)%N,i1=(i0+1)%N,f=a.u-fl,n0=Nm[i0],n1=Nm[i1];
 const x=P[i0].x+(P[i1].x-P[i0].x)*f+(n0.x+(n1.x-n0.x)*f)*a.off,z=P[i0].z+(P[i1].z-P[i0].z)*f+(n0.z+(n1.z-n0.z)*f)*a.off;
 if(!dt)a.h=Math.atan2(Tn[i0].x,Tn[i0].z);
 else if(a.v>.5){const nh=Math.atan2(x-a.x,z-a.z),dh=Math.atan2(Math.sin(nh-a.h),Math.cos(nh-a.h));a.yaw=dh/dt;a.h+=dh*Math.min(1,dt*10)}
 a.x=x;a.z=z;const r=a.car;const jf=((a.u%N)+N)%N,jq=jf>N/2?jf-N:jf;r.root.position.set(x,P[i0].y+(P[i1].y-P[i0].y)*f+(a.mode!=='race'?drop(jq):0),z);r.root.rotation.y=a.h;r.root.rotation.x=-Math.atan((P[i1].y-P[i0].y)/SEG);
 a.roll+=((a.yaw*a.v/G)*(a.c.roll/a.c.latG)*D2R*1.5-a.roll)*Math.min(1,dt*8);r.body.rotation.z=a.roll;
 r.pivots.forEach(p=>p.rotation.y=clamp(a.yaw*.15,-.4,.4));r.rolls.forEach(q=>q.rotation.x+=a.v*dt/RW)}
const JB=[-8,-6,-4,-2,2,4,6,8],autoSk=(k,n)=>k==='gt3'?['amateur','pro','pro'][n%3]:['pro','factory','factory'][n%3];
function applySkill(){ai.forEach((a,n)=>{const pr=PRE[S.skill==='auto'?autoSk(a.k,n):S.skill];a.pace=pr.base*S.pace*CAL[a.k]*(1+a.r*pr.vr/45);a.early=Math.round(pr.early/SEG);a.mis=pr.mis})}
function spawnAI(){ai.forEach(a=>scene.remove(a.car.root));ai=[];
 const pool=['hypercar','hypercar','lmp2','lmp2','gt3','gt3','gt3','gt3'].sort(()=>Math.random()-.5);
 pool.forEach((k,n)=>{const c=CARS[k],col=new THREE.Color().setHSL((n*.382+.05)%1,.75,.5);
  const a={k,c,col,car:buildCar(k,col),u:-4-1.8*n,prog:-4-1.8*n,off:n%2?3.5:-3.5,v:0,h:0,x:0,z:0,yaw:0,roll:0,rank:RANK[k],r:Math.random()-.5,
   mt:0,ln:-1,lt:0,lastLap:0,tgtOff:0,fuel:c.fuel*(.5+Math.random()*.45),tire:100,mode:'race',want:false,jb:JB[n],t1:0,t2:0};
  ai.push(a);placeAI(a,0)});applySkill()}
function aiStep(dt){
 const racing=T>=goAt,off=(s.x-P[idx].x)*Nm[idx].x+(s.z-P[idx].z)*Nm[idx].z;
 const all=[{prog:pProg(),off,v:s.v,rank:RANK[cur]},...ai];
 for(const a of ai){
  const c=a.c,i=((Math.floor(a.u)%N)+N)%N,pr=profile(a.k),straight=Math.abs(sk[i])<.003;
  let tgt=Math.min(pr[i],pr[(i+a.early)%N])*a.pace*Math.sqrt(wearF(a.tire));
  const jf=((a.u%N)+N)%N,j=jf>N/2?jf-N:jf,km=a.v*dt/1000;
  if(racing){a.fuel=Math.max(0,a.fuel-c.burn*km*S.wear);a.tire=Math.max(0,a.tire-.42*km*S.wear*1.3)}
  if(a.fuel<=0)tgt=Math.min(tgt,9);
  a.want=a.want||a.fuel<c.fuel*.22||a.tire<25; // needs a stop: fuel or tyres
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
   if(a.mode==='in'){const dd=(a.jb-j)*SEG;tgt=Math.min(tgt,Math.sqrt(Math.max(0,10*dd))+.5);if(dd<.4&&a.v<1.5){a.mode='stop';a.t1=11.5;a.t2=(c.fuel-a.fuel)/2.4}}
   if(a.mode==='stop'){tgt=0;a.v=0;if(a.t1>0){a.t1-=dt;if(a.t1<=0)a.tire=100}else{a.t2-=dt;a.fuel=Math.min(c.fuel,a.fuel+2.4*dt)}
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
 if(!svc.on&&inPit&&Math.abs(jj)<=1&&poff<pc(jj)-1&&Math.abs(v)<1.2&&(tire<99||fuel<c.fuel-.5)){svc.on=1;svc.t1=11.5;svc.t2=(c.fuel-fuel)/2.4}
 if(svc.on){v=0;if(svc.t1>0){svc.t1-=dt;if(svc.t1<=0){tire=100;comp=nextComp}}else{svc.t2-=dt;fuel=Math.min(c.fuel,fuel+2.4*dt)}
  if(svc.t1<=0&&svc.t2<=0){svc.on=0;fuel=c.fuel}}
 return v}
function collide(v){const sn=Math.sin(s.h),cs=Math.cos(s.h);
 const jj=idx>N/2?idx-N:idx,po=(s.x-P[idx].x)*Nm[idx].x+(s.z-P[idx].z)*Nm[idx].z;
 if(jj>=PJ0+6&&jj<=PJ1-6){const w=Math.min(pc(jj)+3.9,-(WR[idx]+1.4)),side=po<w; // pit wall
  if(pitSide===null)pitSide=side;else if(side!==pitSide){const d=w+(pitSide?-.5:.5)-po;s.x+=Nm[idx].x*d;s.z+=Nm[idx].z*d;v*=.9}}else pitSide=null;
 const BLL=WL[idx]+12,BLR=WR[idx]+12,out=po>BLL?BLL-po:(po<-BLR&&(jj<PJ0-6||jj>PJ1+6))?-BLR-po:0; // Armco
 if(out){s.x+=Nm[idx].x*out;s.z+=Nm[idx].z*out;v*=.7}
 for(const a of ai){const dx=a.x-s.x,dz=a.z-s.z,lz=dx*sn+dz*cs,lx=dx*cs-dz*sn,px=2.3-Math.abs(lx),pz=4.6-Math.abs(lz);
  if(px>0&&pz>0){rumble(.8,.7);if(px<pz){const m=-Math.sign(lx)*px;s.x+=m*cs;s.z-=m*sn;v*=.98}
   else{const m=-Math.sign(lz)*pz;s.x+=m*sn;s.z+=m*cs;if(lz>0)v=Math.min(v,a.v)}}}
 return v}
let hf=0;
function hudAI(){const rem=goAt-T;cdEl.textContent=rem>3?'Get ready':rem>0?Math.ceil(rem):rem>-1?'GO':'';
 pitEl.style.display=svc.on||pitIn?'block':'none';
 pitEl.innerHTML=svc.on?'PIT STOP · tyres '+Math.max(0,svc.t1).toFixed(1)+' s · refuel '+Math.max(0,svc.t2).toFixed(1)+' s':'PIT LANE · 60 km/h limiter · stop on the yellow box';
 if(++hf%8)return;const L=[{n:'YOU ('+CARS[cur].name+')',p:pProg(),me:1,col:'#fff'}];
 ai.forEach(a=>L.push({n:CARS[a.k].name+(a.mode!=='race'?' · PIT':''),p:a.u,col:'#'+a.col.getHexString()}));L.sort((x,y)=>y.p-x.p);
 boardEl.innerHTML=L.map((q,i)=>`<div style="${q.me?'font-weight:700;color:#fbbf24':''}">${i+1} <span style="color:${q.col}">■</span> ${q.n}</div>`).join('')}
const cdEl=document.getElementById('cd'),boardEl=document.getElementById('board'),pitEl=document.getElementById('pit'),menuEl=document.getElementById('menu'),skEl=document.getElementById('sk'),wrEl=document.getElementById('wr'),paceEl=document.getElementById('pace'),pvEl=document.getElementById('pv');
function renderSet(){skEl.innerHTML=[['auto','Class mix'],['amateur','Amateur'],['pro','Pro'],['factory','Factory']].map(([k,n])=>`<button class="${S.skill===k?'on':''}" onclick="S.skill='${k}';applySkill();renderSet()">${n}</button>`).join('');
 wrEl.innerHTML=[[2,'Long'],[5,'Normal'],[10,'Short']].map(([v,n])=>`<button class="${S.wear===v?'on':''}" onclick="S.wear=${v};renderSet()">${n}</button>`).join('')}
function tog(){paused=!paused;menuEl.style.display=paused?'block':'none';if(paused)renderSet()}
paceEl.oninput=()=>{S.pace=paceEl.value/100;pvEl.textContent=paceEl.value+'%';applySkill()};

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
 else{if(E[1])place(idx);if(E[2]){const k=Object.keys(TIRES);nextComp=k[(k.indexOf(nextComp)+1)%k.length]}
  if(E[3]){liv=(liv+1)%LIV.length;car.mats.body.color.set(LIV[liv])}
  if(E[14]||E[15])setCar(CL[(CL.indexOf(cur)+(E[15]?1:2))%3])}
 return o}

function step(dt){
 const c=CARS[cur],tc=TIRES[comp],old=idx,dist=near(),jj=idx>N/2?idx-N:idx,poff=(s.x-P[idx].x)*Nm[idx].x+(s.z-P[idx].z)*Nm[idx].z,inPit=jj>=PJ0&&jj<=PJ1&&poff<-(WR[idx]+2.1)&&Math.abs(poff-pc(jj))<4.5,grad=(P[(idx+2)%N].y-P[(idx+N-2)%N].y)/(4*SEG),on=(poff>-(WR[idx]+1.2)&&poff<WL[idx]+1.2)||inPit;pitIn=inPit;if(!on&&s.v>5)rumble(.2,.1);
 if(old>N*.85&&idx<N*.15){if(!started){started=true;lapStart=T}else if(half){lastLap=T-lapStart;bestLap=Math.min(bestLap,lastLap);lapStart=T;laps++}half=false}
 if(idx>N*.4&&idx<N*.6)half=true;
 const up=keys.ArrowUp||keys.KeyW||gp.t>.05,dn=keys.ArrowDown||keys.KeyS||gp.b>.05,lt=keys.ArrowLeft||keys.KeyA,rt=keys.ArrowRight||keys.KeyD,thrIn=(keys.ArrowUp||keys.KeyW)?1:gp.t,brkIn=(keys.ArrowDown||keys.KeyS)?1:gp.b;
 const racing=T>=goAt;thr=up&&fuel>0&&racing?thrIn:0;let v=s.v;const av=Math.abs(v);
 // grip: lateral-G figure from your data, downforce (CL) shifts grip toward high speed
 const mu=tc.g*wearF(tire)*(on?1:.5),dfShare=.15+.25*c.cl,dfk=1-dfShare*(1-Math.min(1,v*v/4900)),gripG=c.latG*dfk*mu;
 // gearbox
 let ratio=c.gears[s.gear]*c.fd;rpm=Math.max(0,v)/RW*60/(2*Math.PI)*ratio;
 if(rpm>c.red*.97&&s.gear<c.gears.length-1)s.gear++;else if(rpm<c.red*.5&&s.gear>0)s.gear--;
 ratio=c.gears[s.gear]*c.fd;rpm=Math.max(0,v)/RW*60/(2*Math.PI)*ratio;
 const x=Math.max(rpm,c.red*.45)/c.red,tf=x<.7?.8+.2*(x-.4)/.3:1-.25*(x-.7)/.3;
 let F=rpm>c.red?0:thr*c.tq*Math.max(.5,tf)*ratio*.9/RW*(c.hyb&&v>c.hyb/3.6?1.1:1);
 F=Math.min(F,gripG*c.mass*G*.95);
 const resist=.5*1.2*c.cd*c.A*v*v+(v>0?.015*c.mass*G:0)+(!on&&v>2?.25*c.mass*G:0);
 const brk=dn&&v>.5?c.brkG*G*mu*dfk:0;let a;
 if(dn&&v<=.5)a=v<-9?0:-6;else if(v<0)a=12;else a=(F-resist)/c.mass-brk*brkIn-G*grad;
 v+=a*dt;if(!up&&!dn&&Math.abs(v)<.3)v=0;if(inPit)v=Math.min(v,PIT_V);v=pitService(v,dt,inPit,jj,poff);s.v=v;s.pitch+=((-a/G*.02)-s.pitch)*Math.min(1,dt*6);
 // steering (bicycle model, capped by grip)
 const tgt=gp.s!==0?gp.s:(lt?1:0)-(rt?1:0),rate=tgt?(gp.s!==0?6:3.2):5;s.steer+=clamp(tgt-s.steer,-rate*dt,rate*dt);
 const delta=s.steer*c.steer*D2R/(1+(av/22)**2);let yaw=v/(c.wb*BLOCK)*Math.tan(delta);
 const lim=gripG*G/Math.max(av,1);yaw=clamp(yaw,-lim,lim);
 s.h+=yaw*dt;s.x+=Math.sin(s.h)*v*dt;s.z+=Math.cos(s.h)*v*dt;aiStep(dt);v=collide(v);s.v=v;
 const latA=yaw*v;s.roll+=((latA/G)*(c.roll/c.latG)*D2R*1.5-s.roll)*Math.min(1,dt*8); // roll from body-roll data
 const km=Math.abs(v)*dt/1000;tire=Math.max(0,tire-tc.w*km*S.wear*(1+Math.abs(latA)/G));fuel=Math.max(0,fuel-c.burn*km*S.wear);
 // visuals
 s.y+=(P[idx].y+(inPit?drop(jj):0)-s.y)*Math.min(1,dt*12);car.root.position.set(s.x,s.y,s.z);car.root.rotation.y=s.h;car.root.rotation.x+=(-Math.atan(grad)-car.root.rotation.x)*Math.min(1,dt*6);car.body.rotation.z=s.roll;car.body.rotation.x=s.pitch;
 car.pivots.forEach(p=>p.rotation.y=s.steer*.4);car.rolls.forEach(r=>r.rotation.x+=v*dt/RW);
 camH+=Math.atan2(Math.sin(s.h-camH),Math.cos(s.h-camH))*Math.min(1,dt*4);
 const d=7+av*.02;cam.position.lerp(new THREE.Vector3(s.x-Math.sin(camH)*d,s.y+2.8+av*.004,s.z-Math.cos(camH)*d),Math.min(1,dt*8));
 cam.lookAt(s.x+Math.sin(camH)*6,s.y+1.2,s.z+Math.cos(camH)*6);
 cam.fov=65+Math.min(av,100)*.12;cam.updateProjectionMatrix();
 if(osc){osc.frequency.value=Math.max(rpm,c.idle)/30;gn.gain.value=.025+.04*thr}
 // HUD
 spd.innerHTML=Math.round(av*3.6)+'<small> km/h</small>';
 gear.textContent=(v<-.5?'R':s.gear+1)+'  ·  '+Math.round(Math.max(rpm,c.idle))+' rpm'+(on?'':'  ·  off track')+(padOn?'  ·  🎮':'');
 rpmEl.style.width=clamp(rpm/c.red*100,0,100)+'%';
 tyreEl.textContent='Tyres: '+comp+' '+tire.toFixed(0)+'%  (grip x'+(tc.g*wearF(tire)).toFixed(2)+')';
 tb.style.width=tire+'%';tb.style.background=tire>40?'#4ade80':tire>15?'#fbbf24':'#ef4444';
 fuelEl.textContent='Fuel: '+fuel.toFixed(1)+' L'+(fuel<c.fuel*.2||tire<30?'  ⚠ PIT':'')+'  ·  next tyres: '+nextComp;
 laps_.innerHTML='Lap '+(laps+1)+' &nbsp; Now '+fmt(started?T-lapStart:0)+'<br>Last '+fmt(lastLap)+' &nbsp; Best '+fmt(bestLap);hudAI()}
const rpmEl=document.getElementById('rpm'),tyreEl=document.getElementById('tyre'),fuelEl=document.getElementById('fuel'),laps_=document.getElementById('laps');
setCar('hypercar');
let tp=performance.now();
(function loop(){requestAnimationFrame(loop);const n=performance.now(),dt=Math.min(.033,(n-tp)/1000);tp=n;gp=pad();if(!paused){T+=dt;step(dt)}R.render(scene,cam)})();
