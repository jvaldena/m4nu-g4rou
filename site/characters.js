/* g4rou — personnages 3D de l'écran TV (three.js r128, chargé à la demande).
   Un villageois par joueur, en rang au premier plan, et un loup qui rôde la nuit.
   Les rôles restent secrets : tout le monde a l'air d'un villageois tant qu'il est en vie.
   Événements : nuit (le village dort, le loup arrive et hurle), jour (réveil), mort (chute + âme qui s'envole,
   un loup démasqué reprend sa forme), vote (le village accuse), fin (les gagnants fêtent). */
(function(){
const CH={ok:false,ready:false};window.CHARS=CH;
let ringR=2.6,fire,fireLight,flames=[],ground,T,R,scene,cam,host,cv,hemi,key,rim,clock=0,last=0,phase='lobby',players=new Map(),wolfNpc=null,parts=[],running=false,winner=null;
const INK=0x1b1813;
const PAL=[[0x8a5a3c,0x5b3a25,0xd8b45a],[0x3f6478,0x253c48,0xc9b48a],[0x6f8a4a,0x45582c,0xe2d7bd],[0x7b5a86,0x4b3556,0xd8b45a],[0xa3631c,0x6b3e10,0x3f6478],[0x5e3c33,0x3a221c,0xc8432f],[0x4a5560,0x2d343b,0xe7b24a],[0x9a4a3a,0x5c2a20,0xe2d7bd]];
const HAT=['bonnet','chapeau','capuche','foulard','nu','chapeau','bonnet','capuche'];
const S=Math.sin;

function load(cb){if(window.THREE)return cb();const s=document.createElement('script');s.src='lib/three.min.js';s.onload=cb;s.onerror=()=>{};document.head.appendChild(s)}

CH.init=function(container){host=container;load(()=>{try{setup()}catch(e){console.warn('3D indisponible',e)}})};

function setup(){T=THREE;cv=document.createElement('canvas');cv.id='chars';host.appendChild(cv);
  R=new T.WebGLRenderer({canvas:cv,antialias:true,alpha:true});R.setPixelRatio(Math.min(2,devicePixelRatio));R.setClearColor(0x000000,0);
  scene=new T.Scene();cam=new T.PerspectiveCamera(26,1,.1,100);ringR=2.6;placeCam();
  hemi=new T.HemisphereLight(0x8090c0,0x1b1813,.7);scene.add(hemi);
  key=new T.DirectionalLight(0xffffff,.8);key.position.set(-5,8,7);scene.add(key);
  rim=new T.DirectionalLight(0xe7b24a,.35);rim.position.set(6,3,-6);scene.add(rim);
  buildFire();addEventListener('resize',resize);resize();CH.ok=true;CH.ready=true;host.classList.add('has3d');
  wolfNpc=makeWolf();wolfNpc.root.visible=false;wolfNpc.pos=new T.Vector3(0,0,-20);wolfNpc.tgt=wolfNpc.pos.clone();scene.add(wolfNpc.root);
  if(CH._pending)CH.sync(CH._pending);running=true;last=performance.now();requestAnimationFrame(loop)}

function placeCam(){if(!cam)return;const r=ringR,asp=cam.aspect||1.78;const d=(r*4.3+6)/Math.min(1,asp/1.6);cam.position.set(0,d*.5,d);cam.lookAt(0,1.6+r*.08,-r*.3)}
function buildFire(){fire=new T.Group();scene.add(fire);
  ground=new T.Mesh(new T.CircleGeometry(1,48),new T.MeshBasicMaterial({color:0x1b1813,transparent:true,opacity:.35,depthWrite:false}));ground.rotation.x=-Math.PI/2;ground.position.y=.005;scene.add(ground);
  for(let i=0;i<9;i++){const a=i/9*Math.PI*2;add(new T.DodecahedronGeometry(.15),0x6b6452,fire,Math.cos(a)*.55,.08,Math.sin(a)*.55)}
  for(let i=0;i<4;i++){const l=add(new T.CylinderGeometry(.07,.08,.9,6),0x5c3a22,fire,0,.12,0);l.rotation.z=Math.PI/2;l.rotation.y=i*Math.PI/4;l.position.y=.1+i*.03}
  [[0xc8432f,.32,.9],[0xe7b24a,.22,.65],[0xfff1c4,.11,.38]].forEach(([col,r,h],i)=>{const f=new T.Mesh(new T.ConeGeometry(r,h,7),new T.MeshBasicMaterial({color:col}));f.position.y=.2+h/2;fire.add(f);flames.push({m:f,h,i})});
  fireLight=new T.PointLight(0xff9a40,2,9,1.6);fireLight.position.set(0,.9,0);scene.add(fireLight)}
function resize(){if(!R)return;const w=host.clientWidth,h=host.clientHeight;R.setSize(w,h,false);cam.aspect=w/h;cam.updateProjectionMatrix();placeCam();layout()}

/* ---------- fabrication : primitives en aplats, cernées d'encre comme une gravure ---------- */
const mats={};function M(c){return mats[c]||(mats[c]=new T.MeshStandardMaterial({color:c,flatShading:true,roughness:1,metalness:0}))}
const inkM=()=>mats.ink||(mats.ink=new T.MeshBasicMaterial({color:INK,side:T.BackSide}));
function add(geo,c,parent,x=0,y=0,z=0,outline=true){const m=new T.Mesh(geo,typeof c==='number'?M(c):c);m.position.set(x,y,z);parent.add(m);
  if(outline){const o=new T.Mesh(geo,inkM());o.scale.setScalar(1.045);m.add(o)}return m}
function grp(parent,x=0,y=0,z=0){const g=new T.Group();g.position.set(x,y,z);parent.add(g);return g}

function makeHuman(i){const [c1,c2,c3]=PAL[i%PAL.length],skin=[0xe8c2a0,0xc99a74,0x9c6b4a,0xf0d2b6][i%4],hat=HAT[(i*3+1)%HAT.length];
  const root=new T.Group(),P={root};P.legL=grp(root,.13,.5,0);P.legR=grp(root,-.13,.5,0);
  [P.legL,P.legR].forEach(l=>add(new T.CylinderGeometry(.08,.07,.5,6),0x2b2420,l,0,-.25,0));
  P.body=grp(root,0,.5,0);add(new T.CylinderGeometry(.25,i%2?.44:.33,.85,8),c1,P.body,0,.42,0);add(new T.CylinderGeometry(.27,.27,.08,8),c2,P.body,0,.62,0,false);
  P.head=grp(P.body,0,.92,0);add(new T.IcosahedronGeometry(.25,1),skin,P.head,0,.22,0);
  P.eyes=[.085,-.085].map(x=>add(new T.SphereGeometry(.032,6,4),new T.MeshBasicMaterial({color:INK}),P.head,x,.25,.22,false));
  if(hat==='bonnet'){const b=add(new T.ConeGeometry(.24,.42,7),c3,P.head,0,.5,-.04);b.rotation.x=-.35}
  if(hat==='chapeau'){add(new T.CylinderGeometry(.4,.4,.035,12),c3,P.head,0,.4,0);add(new T.CylinderGeometry(.19,.23,.22,10),c3,P.head,0,.5,0)}
  if(hat==='capuche'){add(new T.SphereGeometry(.3,8,6,0,Math.PI*2,0,Math.PI*.55),c2,P.head,0,.2,-.04)}
  if(hat==='foulard'){add(new T.SphereGeometry(.275,8,6,0,Math.PI*2,0,Math.PI*.42),c3,P.head,0,.22,0)}
  P.armL=grp(P.body,.32,.78,0);P.armR=grp(P.body,-.32,.78,0);
  [P.armL,P.armR].forEach(a=>{add(new T.CylinderGeometry(.07,.06,.5,6),c1,a,0,-.25,0);add(new T.SphereGeometry(.07,6,5),skin,a,0,-.53,0,false)});
  return finish({root,P,kind:'humain'})}

function makeWolf(){const root=new T.Group(),P={root};const fur=0x5b5f6e,dark=0x34363f;
  P.body=grp(root,0,.85,0);add(new T.BoxGeometry(.62,.55,1.3),fur,P.body);add(new T.DodecahedronGeometry(.42),dark,P.body,0,.1,.45);
  const leg=(x,z)=>{const g=grp(root,x,.7,z);add(new T.BoxGeometry(.16,.7,.18),dark,g,0,-.35,0);return g};
  P.legFL=leg(.2,.5);P.legFR=leg(-.2,.5);P.legBL=leg(.2,-.5);P.legBR=leg(-.2,-.5);
  P.head=grp(P.body,0,.38,.72);add(new T.BoxGeometry(.48,.42,.46),fur,P.head);add(new T.BoxGeometry(.26,.18,.4),fur,P.head,0,-.06,.4);add(new T.BoxGeometry(.1,.08,.06),INK,P.head,0,0,.62,false);
  P.jaw=grp(P.head,0,-.16,.2);add(new T.BoxGeometry(.22,.07,.38),dark,P.jaw,0,0,.18);
  [.14,-.14].forEach(x=>add(new T.ConeGeometry(.09,.26,4),dark,P.head,x,.3,-.06));
  P.eyesW=[.12,-.12].map(x=>add(new T.SphereGeometry(.045,6,4),new T.MeshBasicMaterial({color:0xe7b24a}),P.head,x,.08,.235,false));
  P.tail=grp(P.body,0,.15,-.65);const t=add(new T.ConeGeometry(.12,.8,6),dark,P.tail,0,0,-.38);t.rotation.x=-Math.PI/2-.4;
  return finish({root,P,kind:'loup'})}

function finish(c){c.rest={};for(const n in c.P){const p=c.P[n];if(p&&p.isObject3D)c.rest[n]={r:p.rotation.clone(),p:p.position.clone()}}
  c.anim='idle';c.t0=clock;c.phase=Math.random()*6;c.baseRy=0;
  const sh=new T.Mesh(new T.CircleGeometry(.45,20),new T.MeshBasicMaterial({color:INK,transparent:true,opacity:.28,depthWrite:false}));sh.rotation.x=-Math.PI/2;sh.position.y=.01;sh.scale.set(1,.55,1);c.root.add(sh);return c}

function label(text,sub,dead){const c=document.createElement('canvas'),x=c.getContext('2d'),W=512,H=sub?150:100;c.width=W;c.height=H;
  x.font='800 64px Alegreya, Georgia, serif';const tw=Math.min(W-20,Math.max(x.measureText(text).width,sub?(x.font='italic 600 40px Alegreya, Georgia, serif',x.measureText(sub).width):0)+40);
  const bx=(W-tw)/2;x.fillStyle=dead?'#3a352b':'#ece3cd';x.strokeStyle='#1b1813';x.lineWidth=6;x.fillRect(bx,3,tw,H-6);x.strokeRect(bx,3,tw,H-6);
  x.fillStyle=dead?'#b8ae97':'#1b1813';x.textAlign='center';x.textBaseline='middle';x.font='800 64px Alegreya, Georgia, serif';x.fillText(text,W/2,sub?52:H/2+2,W-50);
  if(dead){const w=Math.min(tw-40,x.measureText(text).width);x.strokeStyle='#c8432f';x.lineWidth=7;x.beginPath();x.moveTo(W/2-w/2,52);x.lineTo(W/2+w/2,52);x.stroke()}
  if(sub){x.font='italic 600 40px Alegreya, Georgia, serif';x.fillStyle=dead?'#e7b24a':'#5d5546';x.fillText(sub,W/2,112,W-50)}
  const tex=new T.CanvasTexture(c);tex.anisotropy=4;const sp=new T.Sprite(new T.SpriteMaterial({map:tex,depthTest:false,transparent:true}));sp.scale.set(1.15,1.15*H/W,1);sp.renderOrder=10;return sp}

/* ---------- joueurs ---------- */
function ensure(p,i){let c=players.get(p.id);
  if(!c){c=makeHuman(i);c.id=p.id;c.root.scale.setScalar(.001);c.appear=clock;scene.add(c.root);players.set(p.id,c);c.alive=true;c.name='';c.anim=phase==='nuit'?'sleep':'idle'}
  if(c.name!==p.name||c.labDead!==!p.alive||c.labRole!==(p.role||'')){if(c.lab){scene.remove(c.lab);c.lab.material.map.dispose()}
    const rn=p.role&&!p.alive?((window.ROLES||[]).find(r=>r.id===p.role)?.name||''):'';c.lab=label(p.name,rn,!p.alive);c.lab.visible=!!p.alive;c.lab.position.set(c.root.position.x,2.45,c.root.position.z);scene.add(c.lab);c.name=p.name;c.labDead=!p.alive;c.labRole=p.role||''}
  return c}

function layout(){const list=[...players.values()];const n=list.length;if(!n||!cam)return;
  ringR=Math.max(2.1,n*.36);placeCam();ground.scale.setScalar(ringR+1.1);
  list.forEach((c,i)=>{const a=Math.PI+(i/n)*Math.PI*2;const x=Math.sin(a)*ringR,z=-Math.cos(a)*ringR;
    c.home=new T.Vector3(x,0,z);if(!c.placed){c.root.position.copy(c.home);c.placed=true}c.baseRy=Math.atan2(-x,-z)})}

/* ---------- synchronisation avec l'état public ---------- */
CH.sync=function(P,ph){if(!CH.ready){CH._pending=P;CH._ph=ph;return}ph=ph||CH._ph||'lobby';
  const list=(P&&P.players&&P.players.length)?P.players:Object.entries((typeof joins!=='undefined'&&joins)||{}).map(([id,name])=>({id,name,alive:true}));
  const seen=new Set();list.forEach((p,i)=>{const c=ensure(p,i);seen.add(p.id);
    if(c.alive&&p.alive===false){c.alive=false;die(c,p,players.size>1?2200:200)}
    if(!c.alive&&p.alive){c.alive=true;revive(c)}});
  for(const [id,c] of players)if(!seen.has(id)){scene.remove(c.root);if(c.lab)scene.remove(c.lab);players.delete(id)}
  layout();winner=P?.winner||null;setPhase(ph)};

function setPhase(ph){if(ph===phase)return;const prev=phase;phase=ph;
  for(const c of players.values()){if(!c.alive)continue;
    if(ph==='nuit')play(c,'sleep',Math.random()*.8);
    else if(ph==='jour')play(c,prev==='nuit'?'wake':'idle',Math.random()*.6);
    else if(ph==='vote')play(c,'accuse',Math.random()*.6);
    else if(ph==='fin')play(c,endAnimFor(c),Math.random()*.4);
    else play(c,'idle')}
  if(ph==='nuit'){wolfEnter()}else if(ph==='fin'&&/loup/.test(winner||'')){wolfEnter(true)}else wolfLeave()}
function endAnimFor(c){const w=winner||'';const r=c.role||'';const wolfish=/^(loup|loup_blanc|infect|grand_mechant)$/.test(r);
  if(w==='village')return wolfish?'cower':'cheer';if(/loup/.test(w))return wolfish?'cheer':'cower';return 'idle'}
function play(c,a,delay=0){c.next={a,at:clock+delay}}

function die(c,p,delay){c.role=p.role;setTimeout(()=>{const wolfish=/^(loup|loup_blanc|infect|grand_mechant)$/.test(p.role||'');
    if(wolfish&&c.kind!=='loup'){burst(c.root.position,24,0x7b7f8e);const w=makeWolf();w.id=c.id;w.lab=c.lab;w.name=c.name;w.labDead=c.labDead;w.labRole=c.labRole;w.alive=false;w.role=p.role;w.home=c.home;w.placed=true;w.baseRy=0;w.root.position.copy(c.root.position);w.baseRy=c.baseRy;w.root.scale.setScalar(.8);w.fixedScale=.8;scene.remove(c.root);scene.add(w.root);players.set(c.id,w);c=w;
      c.anim='howl';c.t0=clock;setTimeout(()=>{c.anim='dead';c.t0=clock;soul(c)},1600);return}
    c.anim='dead';c.t0=clock;soul(c)},delay)}
function revive(c){c.anim='wake';c.t0=clock}
function soul(c){const g=new T.Group();const gm=new T.MeshBasicMaterial({color:0xece3cd,transparent:true,opacity:.0,depthWrite:false});
  const h=new T.Mesh(new T.SphereGeometry(.22,10,8),gm);h.position.y=.28;g.add(h);const b=new T.Mesh(new T.ConeGeometry(.26,.6,10,1,true),gm);b.rotation.x=Math.PI;b.position.y=-.1;g.add(b);
  g.position.copy(c.root.position).add(new T.Vector3(0,.6,0));scene.add(g);parts.push({soul:g,m:gm,life:3.2,max:3.2})}
function ember(){const m=new T.Mesh(new T.TetrahedronGeometry(.035),new T.MeshBasicMaterial({color:Math.random()<.5?0xe7b24a:0xc8432f,transparent:true}));m.position.set((Math.random()-.5)*.3,.5,(Math.random()-.5)*.3);scene.add(m);parts.push({m,v:new T.Vector3((Math.random()-.5)*.3,.9+Math.random()*.6,(Math.random()-.5)*.3),life:1.6,max:1.6,ember:true})}
function burst(pos,n,color){for(let i=0;i<n;i++){const m=new T.Mesh(new T.TetrahedronGeometry(.07),new T.MeshBasicMaterial({color,transparent:true}));m.position.copy(pos).add(new T.Vector3(0,.9,0));scene.add(m);
  parts.push({m,v:new T.Vector3((Math.random()-.5)*2.4,Math.random()*2+.4,(Math.random()-.5)*2),life:1.1,max:1.1})}}

/* ---------- le loup qui rôde ---------- */
function arcPoint(){const s=Math.random()<.5?-1:1,a=s*(.5+Math.random()*.7);const r=ringR+1.5;return new T.Vector3(Math.sin(a)*r,0,-Math.cos(a)*r)}
function wolfEnter(win){const w=wolfNpc;if(!w)return;if(!w.root.visible){w.pos.set((Math.random()-.5)*6,0,-(ringR+10));w.root.position.copy(w.pos)}w.root.visible=true;w.leaving=false;
  w.tgt=win?new T.Vector3(0,0,-ringR*.2):arcPoint();w.howlAt=clock+(win?.5:3);w.prowl=!win;w.anim='walk'}
function wolfLeave(){const w=wolfNpc;if(!w||!w.root.visible)return;w.leaving=true;w.tgt=new T.Vector3(w.pos.x*1.6,0,-(ringR+12));w.anim='walk';w.prowl=false}
CH.sfx=function(k){if(!CH.ready)return;if((k==='hurlement'||k==='meute')){if(!wolfNpc.root.visible)wolfEnter();else{wolfNpc.howlAt=clock+.1}}
  if(k==='orage'||k==='glas'||k==='coeur')for(const c of players.values())if(c.alive&&c.kind==='humain'&&phase!=='nuit')play(c,'cower',Math.random()*.3)};

/* ---------- poses ---------- */
function pose(c,t,lt){const a=c.anim,o={},q=c.kind==='loup';const set=(n,v)=>o[n]=Object.assign(o[n]||{},v);const b=S(t*2+c.phase);
  if(a==='idle'||a==='wake'){set('body',q?{sy:1+b*.02}:{rx:b*.02});set('head',{ry:S(t*.6+c.phase)*.4});if(q)set('tail',{ry:S(t*3)*.4});else{set('armL',{rz:.08+b*.03});set('armR',{rz:-.08-b*.03})}
    if(a==='wake'&&lt<.9){set('root',{py:S(lt/.9*Math.PI)*.35});set('armL',{rz:1.2*S(lt/.9*Math.PI)});set('armR',{rz:-1.2*S(lt/.9*Math.PI)})}
    if(a==='wake'&&lt>.9&&lt<3)set('head',{ry:S(lt*3)*.7})}
  if(a==='sleep'){set('body',{rx:.32+b*.03});set('head',{rx:.55});set('armL',{rz:.05,rx:.25});set('armR',{rz:-.05,rx:.25});set('legL',{rx:-.15});set('legR',{rx:-.15});set('root',{py:-.08})}
  if(a==='accuse'){const k=Math.floor((t+c.phase)/1.6)%2;set('armR',{rx:-1.5*(k?1:.2),rz:-.1});set('armL',{rz:.1+b*.05});set('body',{rx:-.05});set('head',{ry:S(t*.9+c.phase)*.6})}
  if(a==='cheer'){const j=Math.abs(S(t*5+c.phase));if(q){set('root',{rx:-.45});set('head',{rx:-1});set('jaw',{rx:.5});set('legBL',{rx:.9});set('legBR',{rx:.9})}else{set('root',{py:j*.3});set('armL',{rz:2.6});set('armR',{rz:-2.6})}}
  if(a==='cower'){const sh=S(t*40)*.03;if(q){set('body',{rx:.2});set('head',{rx:.4});set('tail',{rx:-.6})}else{set('armL',{rx:-2.5,rz:.35+sh});set('armR',{rx:-2.5,rz:-.35-sh});set('body',{rx:.25});set('head',{rx:.4,rz:sh});set('root',{py:-.1})}}
  if(a==='walk'){const w=t*7;if(q){set('legFL',{rx:S(w)*.6});set('legBR',{rx:S(w)*.6});set('legFR',{rx:-S(w)*.6});set('legBL',{rx:-S(w)*.6});set('body',{py:Math.abs(S(w))*.05});set('tail',{ry:S(w)*.3})}}
  if(a==='howl'){const up=Math.min(1,lt/.6);set('root',{rx:-.45*up,py:-.05*up});set('legBL',{rx:.9*up});set('legBR',{rx:.9*up});set('head',{rx:-1*up});set('jaw',{rx:.55*up*(lt>.6&&lt<3.2?1:.2)});set('tail',{rx:.5*up})}
  if(a==='dead'){const f=Math.min(1,lt/.9),e=f*f;if(q){set('root',{rz:Math.PI/2*e,py:-.1*e});set('head',{rx:.2*e});set('tail',{ry:0})}
    else{set('root',{rx:-Math.PI/2*e,py:.12*e});set('armL',{rz:1.2*e});set('armR',{rz:-1.2*e});set('head',{ry:.4*e})}}
  return o}
function apply(c,o,dt){const s=1-Math.exp(-dt*(c.anim==='dead'?12:7));
  for(const n in c.rest){const p=c.P[n],r=c.rest[n],v=o[n]||{};
    p.rotation.x+=(r.r.x+(v.rx||0)-p.rotation.x)*s;p.rotation.y+=((n==='root'?c.baseRy:r.r.y)+(v.ry||0)-p.rotation.y)*s;p.rotation.z+=(r.r.z+(v.rz||0)-p.rotation.z)*s;
    if(n!=='root')p.position.y+=(r.p.y+(v.py||0)-p.position.y)*s;else c.dy=(c.dy||0)+((v.py||0)-(c.dy||0))*s;
    const sy=v.sy||1;p.scale.y+=(sy-p.scale.y)*s}}

/* ---------- boucle ---------- */
function loop(now){if(!running)return;requestAnimationFrame(loop);const dt=Math.min(.05,(now-last)/1000);last=now;clock+=dt;
  const night=phase==='nuit'||phase==='lobby',vote=phase==='vote';
  ground.material.opacity+=((night?.38:.16)-ground.material.opacity)*dt;const tgt=night?[0x8a9ad0,.85,0xb8c6f0,.8]:vote?[0xd58a3a,.6,0xffb070,.75]:[0xfff1d6,.75,0xffffff,.85];
  hemi.color.lerp(new T.Color(tgt[0]),dt*1.5);hemi.intensity+=(tgt[1]-hemi.intensity)*dt*1.5;key.color.lerp(new T.Color(tgt[2]),dt*1.5);key.intensity+=(tgt[3]-key.intensity)*dt*1.5;
  for(const c of players.values()){
    if(c.next&&clock>=c.next.at){if(c.alive){c.anim=c.kind==='loup'&&c.next.a==='sleep'?'idle':c.next.a;c.t0=clock}c.next=null}
    if(c.anim==='wake'&&clock-c.t0>3.2){c.anim='idle'}
    const sc=c.appear!=null?Math.min(1,(clock-c.appear)/.5):1;const e=sc<1?1-Math.pow(1-sc,3)*(1-S(sc*9)*.3):1;c.root.scale.setScalar(Math.max(.001,e)*(c.fixedScale||1));if(sc>=1)c.appear=null;
    if(c.home){c.root.position.x+=(c.home.x-c.root.position.x)*Math.min(1,dt*3);c.root.position.z+=(c.home.z-c.root.position.z)*Math.min(1,dt*3)}
    const o=pose(c,clock,clock-c.t0);apply(c,o,dt);c.root.position.y=c.dy||0;if(c.lab){c.lab.position.x=c.root.position.x;c.lab.position.z=c.root.position.z;c.lab.position.y=2.45;c.lab.visible=c.alive!==false}
    if(c.P.eyes){const shut=c.anim==='sleep'||c.anim==='dead'||(Math.floor(clock*1.3+c.phase*7)%9===0&&(clock*1.3+c.phase*7)%1<.15);c.P.eyes.forEach(m=>m.scale.y=shut?.15:1)}}
  const w=wolfNpc;if(w&&w.root.visible){
    const d=new T.Vector3().subVectors(w.tgt,w.pos);d.y=0;const dist=d.length(),moving=dist>.08;
    if(w.prowl&&!moving&&w.anim!=='howl'&&clock>(w.nextMove||0)){w.tgt=arcPoint();w.nextMove=clock+6+Math.random()*4}
    if(moving){w.pos.addScaledVector(d.normalize(),Math.min(dist,dt*(w.leaving?4.5:1.5)));w.baseRy=Math.atan2(d.x,d.z)}
    else w.baseRy=Math.atan2(cam.position.x-w.pos.x,cam.position.z-w.pos.z);
    w.root.position.x=w.pos.x;w.root.position.z=w.pos.z;
    if(w.howlAt&&clock>=w.howlAt&&!moving){w.anim='howl';w.t0=clock;w.howlAt=0;w.howlEnd=clock+3.6}
    else if(w.anim==='howl'&&clock>w.howlEnd){w.anim='idle';w.howlAt=clock+10+Math.random()*6;w.nextMove=clock+1}
    else if(w.anim!=='howl')w.anim=moving?'walk':'idle';
    apply(w,pose(w,clock,clock-w.t0),dt);w.root.position.y=w.dy||0;
    if(w.leaving&&!moving){w.root.visible=false;w.leaving=false}}
  if(flames.length){const night=phase==='nuit'||phase==='lobby';flames.forEach(f=>{const k=1+S(clock*(9+f.i*3)+f.i)*.15+S(clock*23+f.i)*.06;f.m.scale.set(1,k,1);f.m.position.y=.2+f.h*k/2;f.m.rotation.y=clock*(1+f.i)});
    fireLight.intensity+=((night?2.6:vote?1.6:.6)+S(clock*13)*.25-fireLight.intensity)*dt*4;if(Math.random()<dt*(night?14:6))ember()}
  for(let i=parts.length-1;i>=0;i--){const p=parts[i];p.life-=dt;
    if(p.soul){const k=1-p.life/p.max;p.soul.position.y+=dt*.55;p.soul.position.x+=S(clock*2)*dt*.15;p.m.opacity=Math.min(.75,k*3)*Math.min(1,p.life);if(p.life<=0){scene.remove(p.soul);parts.splice(i,1)}continue}
    p.m.position.addScaledVector(p.v,dt);if(!p.ember)p.v.y-=3*dt;p.m.rotation.x+=dt*5;p.m.material.opacity=Math.max(0,p.life/p.max);if(p.life<=0){scene.remove(p.m);parts.splice(i,1)}}
  R.render(scene,cam)}
})();
