/* g4rou — personnages 3D de l'écran TV (three.js r128, chargé à la demande).
   La ronde montre les CARTES de la partie (un personnage par rôle de la composition), pas les joueurs :
   on voit quels rôles sont en jeu sans savoir qui les a. Quand le meneur appelle un rôle la nuit,
   son personnage joue son action (les loups attaquent, la sorcière lance un sort, la voyante consulte sa boule…).
   Quand un joueur meurt, son rôle est révélé : un personnage de ce rôle tombe et son âme s'envole. */
(function(){
const CH={ok:false,ready:false};window.CHARS=CH;
let T,R,scene,cam,host,cv,hemi,key,clock=0,last=0,phase='lobby',step=null,cast=[],castSig='',parts=[],running=false,winner=null;
let ringR=2.6,fireLight,flames=[],ground;
const INK=0x1b1813,S=Math.sin,WOLVES=['loup','loup_blanc','infect','grand_mechant'];
const roleOf=id=>(window.ROLES||[]).find(r=>r.id===id)||{id,name:id,team:'village'};

/* qui agit à chaque étape du déroulé, et comment */
const ACTS={loups:[WOLVES,'attack'],grand_mechant:[['grand_mechant'],'attack'],loup_blanc:[['loup_blanc'],'attack'],infect:[['infect'],'curse'],
  voyante:[['voyante'],'vision'],sorciere:[['sorciere'],'spell'],salvateur:[['salvateur'],'protect'],cupidon:[['cupidon'],'arrow'],
  chasseur:[['chasseur'],'shoot'],renard:[['renard'],'sniff'],corbeau:[['corbeau'],'curse'],joueur_flute:[['joueur_flute'],'flute'],
  chien_loup:[['chien_loup'],'look'],enfant_sauvage:[['enfant_sauvage'],'look'],soeur:[['soeur'],'look'],frere:[['frere'],'look'],
  montreur:[['montreur'],'look'],servante:[['servante'],'look']};

/* allure de chaque rôle : couleurs, couvre-chef, accessoire */
const LOOK={villageois:{c:[[0x8a5a3c,0x5b3a25,0xd8b45a],[0x6f8a4a,0x45582c,0xe2d7bd],[0x3f6478,0x253c48,0xc9b48a],[0xa3631c,0x6b3e10,0x3f6478],[0x5e3c33,0x3a221c,0xc8432f]],hat:['chapeau','bonnet','foulard','capuche','nu']},
  voyante:{c:[0x4b2d7a,0xe7b24a,0x3a2160],hat:'capuche',prop:'ball',robe:1},sorciere:{c:[0x1f3a2a,0x7a1f2b,0x15151d],hat:'pointu',prop:'staff',robe:1},
  chasseur:{c:[0x4a5a32,0x3b2a1e,0x6b4a2a],hat:'chapeau',prop:'gun'},cupidon:{c:[0xe8a0a8,0xf3ead3,0xc8432f],hat:'nu',prop:'bow',wings:1},
  petite_fille:{c:[0xc8432f,0xf3ead3,0xc8432f],hat:'foulard',scale:.78,robe:1},salvateur:{c:[0x3f6478,0xd8b45a,0x253c48],hat:'nu',prop:'shield'},
  ancien:{c:[0x7a7468,0x4a453d,0xece3cd],hat:'nu',prop:'cane',beard:1},idiot:{c:[0xd8b45a,0xc8432f,0xc8432f],hat:'bouffon'},
  bouc:{c:[0x8a6a4a,0x5b3a25,0xe2d7bd],hat:'cornes'},corbeau:{c:[0x24222a,0x3a3540,0x111111],hat:'capuche',robe:1},
  renard:{c:[0xc0661e,0xf3ead3,0xc0661e],hat:'oreilles'},montreur:{c:[0x6b3e10,0xc8432f,0x3b2a1e],hat:'chapeau'},
  soeur:{c:[0xb0607a,0xf3ead3,0xe2d7bd],hat:'foulard',robe:1},frere:{c:[0x3f5f8a,0x253c48,0x8a5a3c],hat:'bonnet'},
  chevalier:{c:[0x8a8f98,0x5a5f68,0xc8432f],hat:'casque',prop:'sword'},servante:{c:[0x4a4452,0xf3ead3,0xf3ead3],hat:'foulard',robe:1},
  enfant_sauvage:{c:[0x6f8a4a,0x8a5a3c,0x6f8a4a],hat:'nu',scale:.8},chien_loup:{c:[0x6b6f7a,0x4a4d55,0x6b6f7a],hat:'oreilles'},
  joueur_flute:{c:[0xc8432f,0xe7b24a,0x3f6478],hat:'pointu',prop:'flute'},ange:{c:[0xf3ead3,0xe2d7bd,0xe7b24a],hat:'halo',wings:1,robe:1}};

function load(cb){if(window.THREE)return cb();const s=document.createElement('script');s.src='lib/three.min.js';s.onload=cb;document.head.appendChild(s)}
CH.init=function(container){host=container;load(()=>{try{setup()}catch(e){console.warn('3D indisponible',e)}})};

function setup(){T=THREE;cv=document.createElement('canvas');cv.id='chars';host.appendChild(cv);
  R=new T.WebGLRenderer({canvas:cv,antialias:true,alpha:true});R.setPixelRatio(Math.min(2,devicePixelRatio));R.setClearColor(0,0);
  scene=new T.Scene();cam=new T.PerspectiveCamera(26,1,.1,100);
  hemi=new T.HemisphereLight(0x8090c0,0x1b1813,.7);scene.add(hemi);key=new T.DirectionalLight(0xffffff,.8);key.position.set(-5,8,7);scene.add(key);
  const rim=new T.DirectionalLight(0xe7b24a,.35);rim.position.set(6,3,-6);scene.add(rim);
  buildFire();addEventListener('resize',resize);resize();CH.ok=true;CH.ready=true;host.classList.add('has3d');
  if(CH._pending)CH.sync(CH._pending,CH._ph);running=true;last=performance.now();requestAnimationFrame(loop)}
function placeCam(){if(!cam)return;const r=ringR,asp=cam.aspect||1.78;const d=(r*4.3+6)/Math.min(1,asp/1.6);cam.position.set(0,d*.5,d);cam.lookAt(0,1.6+r*.08,-r*.3)}
function resize(){if(!R)return;const w=host.clientWidth,h=host.clientHeight;R.setSize(w,h,false);cam.aspect=w/h;cam.updateProjectionMatrix();placeCam();layout()}

/* ---------- fabrication : primitives en aplats, cernées d'encre ---------- */
const mats={};function M(c){return mats[c]||(mats[c]=new T.MeshStandardMaterial({color:c,flatShading:true,roughness:1,metalness:0}))}
const inkM=()=>mats.ink||(mats.ink=new T.MeshBasicMaterial({color:INK,side:T.BackSide}));
function add(geo,c,parent,x=0,y=0,z=0,outline=true){const m=new T.Mesh(geo,typeof c==='number'?M(c):c);m.position.set(x,y,z);parent.add(m);
  if(outline){const o=new T.Mesh(geo,inkM());o.scale.setScalar(1.045);m.add(o)}return m}
function grp(parent,x=0,y=0,z=0){const g=new T.Group();g.position.set(x,y,z);parent.add(g);return g}
function buildFire(){const fire=new T.Group();scene.add(fire);
  ground=new T.Mesh(new T.CircleGeometry(1,48),new T.MeshBasicMaterial({color:INK,transparent:true,opacity:.35,depthWrite:false}));ground.rotation.x=-Math.PI/2;ground.position.y=.005;scene.add(ground);
  for(let i=0;i<9;i++){const a=i/9*Math.PI*2;add(new T.DodecahedronGeometry(.15),0x6b6452,fire,Math.cos(a)*.55,.08,Math.sin(a)*.55)}
  for(let i=0;i<4;i++){const l=add(new T.CylinderGeometry(.07,.08,.9,6),0x5c3a22,fire,0,.12,0);l.rotation.z=Math.PI/2;l.rotation.y=i*Math.PI/4;l.position.y=.1+i*.03}
  [[0xc8432f,.32,.9],[0xe7b24a,.22,.65],[0xfff1c4,.11,.38]].forEach(([col,r,h],i)=>{const f=new T.Mesh(new T.ConeGeometry(r,h,7),new T.MeshBasicMaterial({color:col}));f.position.y=.2+h/2;fire.add(f);flames.push({m:f,h,i})});
  fireLight=new T.PointLight(0xff9a40,2,9,1.6);fireLight.position.set(0,.9,0);scene.add(fireLight)}

function makeHuman(role,i){const L=LOOK[role]||LOOK.villageois;const vil=role==='villageois'||!LOOK[role];
  const [c1,c2,c3]=vil?L.c[i%L.c.length]:L.c;const hat=vil?L.hat[(i*3+1)%L.hat.length]:L.hat;const skin=[0xe8c2a0,0xc99a74,0x9c6b4a,0xf0d2b6][i%4];
  const root=new T.Group(),P={root};P.legL=grp(root,.13,.5,0);P.legR=grp(root,-.13,.5,0);
  [P.legL,P.legR].forEach(l=>add(new T.CylinderGeometry(.08,.07,.5,6),0x2b2420,l,0,-.25,0));
  P.body=grp(root,0,.5,0);add(new T.CylinderGeometry(.25,L.robe||i%2?.44:.33,.85,8),c1,P.body,0,.42,0);add(new T.CylinderGeometry(.27,.27,.08,8),c2,P.body,0,.62,0,false);
  P.head=grp(P.body,0,.92,0);add(new T.IcosahedronGeometry(.25,1),skin,P.head,0,.22,0);
  P.eyes=[.085,-.085].map(x=>add(new T.SphereGeometry(.032,6,4),new T.MeshBasicMaterial({color:INK}),P.head,x,.25,.22,false));
  const h=P.head;
  if(hat==='bonnet'){const b=add(new T.ConeGeometry(.24,.42,7),c3,h,0,.5,-.04);b.rotation.x=-.35}
  if(hat==='chapeau'){add(new T.CylinderGeometry(.4,.4,.035,12),c3,h,0,.4,0);add(new T.CylinderGeometry(.19,.23,.22,10),c3,h,0,.5,0)}
  if(hat==='capuche'){add(new T.SphereGeometry(.3,8,6,0,Math.PI*2,0,Math.PI*.55),c3,h,0,.2,-.04)}
  if(hat==='foulard'){add(new T.SphereGeometry(.275,8,6,0,Math.PI*2,0,Math.PI*.42),c3,h,0,.22,0)}
  if(hat==='pointu'){add(new T.CylinderGeometry(.42,.42,.03,12),c3,h,0,.4,0);const k=add(new T.ConeGeometry(.22,.7,8),c3,h,.04,.72,-.03);k.rotation.z=-.2}
  if(hat==='bouffon'){[-1,1].forEach((s,j)=>{const k=add(new T.ConeGeometry(.1,.45,6),j?c2:c1,h,s*.15,.5,0);k.rotation.z=-s*.7;add(new T.SphereGeometry(.05,6,4),0xe7b24a,k,0,.24,0,false)})}
  if(hat==='cornes'){[-1,1].forEach(s=>{const k=add(new T.ConeGeometry(.05,.3,5),0xe2d7bd,h,s*.17,.45,0);k.rotation.z=-s*.5})}
  if(hat==='oreilles'){[-1,1].forEach(s=>add(new T.ConeGeometry(.08,.22,4),c1,h,s*.14,.48,0))}
  if(hat==='casque'){add(new T.SphereGeometry(.28,8,6,0,Math.PI*2,0,Math.PI*.5),c1,h,0,.22,0);add(new T.BoxGeometry(.04,.2,.06),c3,h,0,.52,0)}
  if(hat==='halo'){const t=add(new T.TorusGeometry(.2,.03,6,16),new T.MeshBasicMaterial({color:0xe7b24a}),h,0,.62,0,false);t.rotation.x=Math.PI/2}
  if(L.beard){const b=add(new T.ConeGeometry(.16,.3,6),c3,h,0,.04,.16);b.rotation.x=Math.PI}
  if(L.wings){[-1,1].forEach(s=>{const w=add(new T.BoxGeometry(.04,.45,.3),0xf3ead3,P.body,s*.2,.6,-.28);w.rotation.z=s*.5;w.rotation.y=s*.4})}
  P.armL=grp(P.body,.32,.78,0);P.armR=grp(P.body,-.32,.78,0);
  [P.armL,P.armR].forEach(a=>{add(new T.CylinderGeometry(.07,.06,.5,6),c1,a,0,-.25,0);add(new T.SphereGeometry(.07,6,5),skin,a,0,-.53,0,false)});
  const pr=L.prop;
  if(pr==='ball'){P.ball=grp(P.body,0,.62,.48);P.ballM=new T.MeshStandardMaterial({color:0x9fe8ff,emissive:0x3fb8ff,emissiveIntensity:.3,transparent:true,opacity:.9});add(new T.SphereGeometry(.15,14,10),P.ballM,P.ball)}
  if(pr==='staff'){P.staff=grp(P.armR,0,-.5,0);add(new T.CylinderGeometry(.03,.03,1.3,5),0x4a3020,P.staff,0,.15,.05);P.tip=add(new T.OctahedronGeometry(.08),new T.MeshBasicMaterial({color:0x7dff8a}),P.staff,0,.82,.05,false)}
  if(pr==='gun'){const g=grp(P.armR,0,-.5,.05);const b=add(new T.CylinderGeometry(.035,.035,.9,6),0x3b2a1e,g,0,0,.3);b.rotation.x=Math.PI/2;P.muzzle=grp(g,0,0,.78)}
  if(pr==='bow'){const g=grp(P.armL,0,-.5,.05);const b=add(new T.TorusGeometry(.28,.025,5,14,Math.PI),0x8a5a3c,g,0,0,0);b.rotation.z=Math.PI/2}
  if(pr==='shield'){const g=grp(P.armL,.05,-.35,.1);const s=add(new T.CylinderGeometry(.26,.26,.05,10),c2,g);s.rotation.x=Math.PI/2;P.shield=g}
  if(pr==='cane'){const g=grp(P.armR,0,-.5,0);add(new T.CylinderGeometry(.025,.025,.95,5),0x5c3a22,g,0,-.35,.08)}
  if(pr==='sword'){const g=grp(P.armR,0,-.55,.05);add(new T.BoxGeometry(.05,.75,.02),0xb8bcc4,g,0,.35,0);add(new T.BoxGeometry(.22,.04,.04),c3,g,0,0,0)}
  if(pr==='flute'){const g=grp(P.armR,0,-.52,.05);const f=add(new T.CylinderGeometry(.025,.025,.5,5),0xd8b45a,g,0,0,.15);f.rotation.x=Math.PI/2}
  const c=finish({root,P,kind:'humain',role});if(L.scale){c.fixedScale=L.scale}return c}

function makeWolf(role){const root=new T.Group(),P={root};const pal={loup:[0x5b5f6e,0x34363f,0xe7b24a],loup_blanc:[0xe2ded2,0xb8b2a4,0x7fd0ff],infect:[0x2e3a2c,0x1d241c,0x7dff8a],grand_mechant:[0x5a4030,0x3a281e,0xff5a3a]}[role]||[0x5b5f6e,0x34363f,0xe7b24a];
  const [fur,dark,eye]=pal;
  P.body=grp(root,0,.85,0);add(new T.BoxGeometry(.62,.55,1.3),fur,P.body);add(new T.DodecahedronGeometry(.42),dark,P.body,0,.1,.45);
  const leg=(x,z)=>{const g=grp(root,x,.7,z);add(new T.BoxGeometry(.16,.7,.18),dark,g,0,-.35,0);return g};
  P.legFL=leg(.2,.5);P.legFR=leg(-.2,.5);P.legBL=leg(.2,-.5);P.legBR=leg(-.2,-.5);
  P.head=grp(P.body,0,.38,.72);add(new T.BoxGeometry(.48,.42,.46),fur,P.head);add(new T.BoxGeometry(.26,.18,.4),fur,P.head,0,-.06,.4);add(new T.BoxGeometry(.1,.08,.06),INK,P.head,0,0,.62,false);
  P.jaw=grp(P.head,0,-.16,.2);add(new T.BoxGeometry(.22,.07,.38),dark,P.jaw,0,0,.18);
  [.14,-.14].forEach(x=>add(new T.ConeGeometry(.09,.26,4),dark,P.head,x,.3,-.06));
  [.12,-.12].forEach(x=>add(new T.SphereGeometry(.045,6,4),new T.MeshBasicMaterial({color:eye}),P.head,x,.08,.235,false));
  P.tail=grp(P.body,0,.15,-.65);const t=add(new T.ConeGeometry(.12,.8,6),dark,P.tail,0,0,-.38);t.rotation.x=-Math.PI/2-.4;
  const c=finish({root,P,kind:'loup',role});c.fixedScale=role==='grand_mechant'?.92:.78;return c}

function finish(c){c.rest={};for(const n in c.P){const p=c.P[n];if(p&&p.isObject3D)c.rest[n]={r:p.rotation.clone(),p:p.position.clone()}}
  c.anim='idle';c.t0=clock;c.phase=Math.random()*6;c.baseRy=0;c.alive=true;
  const sh=new T.Mesh(new T.CircleGeometry(.45,20),new T.MeshBasicMaterial({color:INK,transparent:true,opacity:.28,depthWrite:false}));sh.rotation.x=-Math.PI/2;sh.position.y=.01;sh.scale.set(1,.55,1);c.root.add(sh);return c}

function label(text,dead){const c=document.createElement('canvas'),x=c.getContext('2d'),W=512,H=100;c.width=W;c.height=H;
  x.font='800 58px Alegreya, Georgia, serif';const tw=Math.min(W-12,x.measureText(text).width+40);const bx=(W-tw)/2;
  x.fillStyle=dead?'#3a352b':'#ece3cd';x.strokeStyle='#1b1813';x.lineWidth=6;x.fillRect(bx,3,tw,H-6);x.strokeRect(bx,3,tw,H-6);
  x.fillStyle=dead?'#b8ae97':'#1b1813';x.textAlign='center';x.textBaseline='middle';x.fillText(text,W/2,H/2+2,W-40);
  if(dead){const w=Math.min(tw-40,x.measureText(text).width);x.strokeStyle='#c8432f';x.lineWidth=7;x.beginPath();x.moveTo(W/2-w/2,H/2);x.lineTo(W/2+w/2,H/2);x.stroke()}
  const tex=new T.CanvasTexture(c);tex.anisotropy=4;const sp=new T.Sprite(new T.SpriteMaterial({map:tex,depthTest:false,transparent:true}));sp.scale.set(1.25,1.25*H/W,1);sp.renderOrder=10;return sp}
function setLabel(c){const want=(c.alive?'':'x')+c.role;if(c.labKey===want)return;if(c.lab){scene.remove(c.lab);c.lab.material.map.dispose()}
  c.lab=label(roleOf(c.role).name,!c.alive);scene.add(c.lab);c.labKey=want}

/* ---------- la distribution (composition publique) ---------- */
function seeded(seed){let r=seed%233280||7;return()=>(r=(r*9301+49297)%233280)/233280}
function buildCast(comp){for(const c of cast){scene.remove(c.root);if(c.lab)scene.remove(c.lab)}cast=[];
  const list=[];Object.entries(comp||{}).forEach(([r,n])=>{for(let k=0;k<n;k++)list.push(r)});
  const rnd=seeded(list.join('').length*131+list.length*17);for(let i=list.length-1;i>0;i--){const j=Math.floor(rnd()*(i+1));[list[i],list[j]]=[list[j],list[i]]}
  list.forEach((r,i)=>{const c=WOLVES.includes(r)?makeWolf(r):makeHuman(r,i);c.appear=clock+i*.08;c.root.scale.setScalar(.001);scene.add(c.root);setLabel(c);cast.push(c)});layout()}
function layout(){const n=cast.length;if(!n||!cam)return;ringR=Math.max(2.1,n*.36);placeCam();ground.scale.setScalar(ringR+1.1);
  cast.forEach((c,i)=>{const a=Math.PI+(i/n)*Math.PI*2;const x=Math.sin(a)*ringR,z=-Math.cos(a)*ringR;c.home=new T.Vector3(x,0,z);c.root.position.copy(c.home);c.baseRy=Math.atan2(-x,-z);c.faceRy=c.baseRy})}

/* ---------- synchronisation avec l'état public ---------- */
CH.sync=function(P,ph){if(!CH.ready){CH._pending=P;CH._ph=ph;return}ph=ph||'lobby';
  const sig=JSON.stringify(P&&P.comp||{});if(sig!==castSig){castSig=sig;buildCast(P&&P.comp)}
  // morts : autant de personnages tombés que de joueurs morts révélés avec ce rôle
  const dead={};(P&&P.players||[]).forEach(p=>{if(!p.alive&&p.role)dead[p.role]=(dead[p.role]||0)+1});
  const byRole={};cast.forEach(c=>(byRole[c.role]=byRole[c.role]||[]).push(c));
  for(const r in byRole){const want=Math.min(byRole[r].length,dead[r]||0);const arr=byRole[r];
    let cur=arr.filter(c=>!c.alive).length;
    for(const c of arr){if(cur>=want)break;if(c.alive){c.alive=false;cur++;die(c,cur*600)}}
    for(const c of [...arr].reverse()){if(cur<=want)break;if(!c.alive){c.alive=true;cur--;c.anim='wake';c.t0=clock;setLabel(c)}}}
  winner=P&&P.winner||null;const st=P&&P.tv&&P.tv.step||null;
  if(ph!==phase||st!==step){const prev=phase;phase=ph;step=st;direct(prev)}};

function direct(prev){const act=ACTS[step];const who=act?act[0]:[],kind=act?act[1]:null;
  for(const c of cast){if(!c.alive)continue;let a='idle';
    if(phase==='nuit')a=kind&&who.includes(c.role)?kind:(step==='loups'&&c.role==='petite_fille'?'peek':'sleep');
    else if(phase==='jour')a=kind&&who.includes(c.role)?kind:(prev==='nuit'?'wake':'idle');
    else if(phase==='vote')a=kind&&who.includes(c.role)?kind:'accuse';
    else if(phase==='fin')a=endAnim(c);
    const acting=kind&&who.includes(c.role)&&a!=='attack';c.faceRy=acting&&c.home?Math.atan2(cam.position.x-c.home.x,cam.position.z-c.home.z):(c.home?Math.atan2(-c.home.x,-c.home.z):c.faceRy);
    if(c.anim!==a){c.next={a,at:clock+(a==='sleep'||a==='wake'?Math.random()*.7:Math.random()*.2)}}}}
function endAnim(c){const w=winner||'',r=roleOf(c.role),wolf=WOLVES.includes(c.role);
  if(w==='village')return r.team==='village'&&!wolf?'cheer':'cower';if(w==='loups')return wolf?'howl':'cower';
  if(w===c.role||(w==='flute'&&c.role==='joueur_flute'))return 'cheer';return 'cower'}

function die(c,delay){setTimeout(()=>{c.anim='dead';c.t0=clock;setLabel(c);soul(c);burst(c.root.position,14,0xc8432f)},delay+1800)}
function soul(c){const g=new T.Group();const gm=new T.MeshBasicMaterial({color:0xece3cd,transparent:true,opacity:0,depthWrite:false});
  const h=new T.Mesh(new T.SphereGeometry(.22,10,8),gm);h.position.y=.28;g.add(h);const b=new T.Mesh(new T.ConeGeometry(.26,.6,10,1,true),gm);b.rotation.x=Math.PI;b.position.y=-.1;g.add(b);
  g.position.copy(c.root.position).add(new T.Vector3(0,.6,0));scene.add(g);parts.push({soul:g,m:gm,life:3.2,max:3.2})}
function spark(pos,color,n=1,spd=.8,up=1,life=1.2,size=.05,grav=0){for(let i=0;i<n;i++){const m=new T.Mesh(new T.TetrahedronGeometry(size),new T.MeshBasicMaterial({color,transparent:true}));m.position.copy(pos);scene.add(m);
  parts.push({m,v:new T.Vector3((Math.random()-.5)*spd,(Math.random()*.6+.4)*up,(Math.random()-.5)*spd),life,max:life,grav})}}
function burst(pos,n,color){spark(pos.clone().add(new T.Vector3(0,.9,0)),color,n,2.4,2,1.1,.07,3)}
function ember(){spark(new T.Vector3((Math.random()-.5)*.3,.5,(Math.random()-.5)*.3),Math.random()<.5?0xe7b24a:0xc8432f,1,.3,1.3,1.6,.035)}
function worldOf(obj){const v=new T.Vector3();obj.getWorldPosition(v);return v}
CH.sfx=function(k){if(!CH.ready)return;if(k==='hurlement'||k==='meute'){cast.forEach(c=>{if(c.alive&&c.kind==='loup'){c.anim='howl';c.t0=clock;c.after=clock+3.6}})}
  if(k==='orage'||k==='glas'||k==='coeur')cast.forEach(c=>{if(c.alive&&c.kind==='humain'&&c.anim!=='sleep'){c.anim='cower';c.t0=clock;c.after=clock+3}})};

/* ---------- poses ---------- */
function pose(c,t,lt){const a=c.anim,o={},q=c.kind==='loup';const set=(n,v)=>o[n]=Object.assign(o[n]||{},v);const b=S(t*2+c.phase);
  if(a==='idle'||a==='wake'||a==='look'){set('body',q?{sy:1+b*.02}:{rx:b*.02});set('head',{ry:S(t*.6+c.phase)*(a==='look'?.9:.4)});if(q)set('tail',{ry:S(t*3)*.4});else{set('armL',{rz:.08+b*.03});set('armR',{rz:-.08-b*.03})}
    if(a==='wake'&&lt<.9){set('root',{py:S(lt/.9*Math.PI)*.35});if(!q){set('armL',{rz:1.2*S(lt/.9*Math.PI)});set('armR',{rz:-1.2*S(lt/.9*Math.PI)})}}}
  if(a==='sleep'){if(q){set('root',{py:-.32});set('legFL',{rx:-1.2});set('legFR',{rx:-1.2});set('legBL',{rx:1.2});set('legBR',{rx:1.2});set('head',{rx:.35});set('body',{sy:1+b*.03})}
    else{set('body',{rx:.32+b*.03});set('head',{rx:.55});set('armL',{rz:.05,rx:.25});set('armR',{rz:-.05,rx:.25});set('legL',{rx:-.15});set('legR',{rx:-.15});set('root',{py:-.08})}}
  if(a==='peek'){set('body',{rx:.28});set('head',{rx:.2,ry:S(t*1.5)*.5});set('armL',{rx:-2.2,rz:.4});set('armR',{rz:-.1})}
  if(a==='accuse'){const k=Math.floor((t+c.phase)/1.6)%2;if(q){set('head',{ry:S(t*.9+c.phase)*.6})}else{set('armR',{rx:-1.5*(k?1:.2),rz:-.1});set('armL',{rz:.1+b*.05});set('body',{rx:-.05});set('head',{ry:S(t*.9+c.phase)*.6})}}
  if(a==='cheer'){const j=Math.abs(S(t*5+c.phase));if(q){set('root',{py:j*.25})}else{set('root',{py:j*.3});set('armL',{rz:2.6});set('armR',{rz:-2.6})}}
  if(a==='cower'){const sh=S(t*40)*.03;if(q){set('body',{rx:.2});set('head',{rx:.4});set('tail',{rx:-.6})}else{set('armL',{rx:-2.5,rz:.35+sh});set('armR',{rx:-2.5,rz:-.35-sh});set('body',{rx:.25});set('head',{rx:.4,rz:sh});set('root',{py:-.1})}}
  if(a==='walk'||(a==='attack'&&c.moving)){const w=t*8;set('legFL',{rx:S(w)*.6});set('legBR',{rx:S(w)*.6});set('legFR',{rx:-S(w)*.6});set('legBL',{rx:-S(w)*.6});set('body',{py:Math.abs(S(w))*.05});set('tail',{ry:S(w)*.3})}
  if(a==='attack'&&!c.moving){const k=(lt*1.4+c.phase)%2,lunge=k<.35?S(k/.35*Math.PI):0;set('root',{py:lunge*.35,rx:-lunge*.3});set('head',{rx:-.15+lunge*.3});set('jaw',{rx:.15+lunge*.6});set('legFL',{rx:-lunge*.9});set('legFR',{rx:-lunge*.9});set('tail',{ry:S(t*6)*.5,rx:.3})}
  if(a==='howl'){const up=Math.min(1,lt/.6);set('root',{rx:-.45*up,py:-.05*up});set('legBL',{rx:.9*up});set('legBR',{rx:.9*up});set('head',{rx:-1*up});set('jaw',{rx:.55*up*(lt>.6&&lt<3.2?1:.2)});set('tail',{rx:.5*up})}
  if(a==='vision'){set('armL',{rx:-1.15,rz:.25+S(t*3)*.05});set('armR',{rx:-1.15,rz:-.25-S(t*3)*.05});set('head',{rx:.25});set('ball',{py:.25+S(t*2)*.05,ry:t*2})}
  if(a==='spell'){const k=(lt%2.4)/2.4;set('armR',{rx:-2.7,rz:-.15});set('armL',{rz:.6,rx:-.3});set('body',{rx:-.08});set('head',{rx:-.3});set('root',{ry:S(t*6)*.04,py:k<.15?S(k/.15*Math.PI)*.12:0})}
  if(a==='protect'){set('armL',{rx:-1.5,rz:-.35});set('armR',{rx:-.4});set('body',{rx:-.05});set('head',{ry:S(t*.8)*.3})}
  if(a==='arrow'){const k=(lt%2)/2;set('armL',{rx:-1.55,rz:-.1});set('armR',{rx:-1.55,rz:.25-(k<.7?k*.6:0)});set('head',{ry:.1})}
  if(a==='shoot'){const k=(lt%2.2)/2.2;set('armR',{rx:-1.55-(k>.5&&k<.6?.4:0),rz:.15});set('armL',{rx:-1.4,rz:-.5});set('head',{rx:.05});set('body',{rx:k>.5&&k<.62?-.12:0})}
  if(a==='sniff'){set('body',{rx:.45});set('head',{rx:.3,ry:S(t*3)*.5});set('armL',{rz:.2,rx:-.4});set('armR',{rz:-.2,rx:-.4})}
  if(a==='curse'){if(q){set('head',{rx:-.4});set('jaw',{rx:.4+S(t*8)*.1})}else{set('armR',{rx:-2.4,rz:-.3+S(t*4)*.1});set('armL',{rx:-2.4,rz:.3-S(t*4)*.1});set('head',{rx:-.2})}}
  if(a==='flute'){set('armR',{rx:-1.7,rz:.5});set('armL',{rx:-1.7,rz:-.3});set('head',{rz:S(t*3)*.15});set('root',{py:Math.abs(S(t*4))*.08,ry:S(t*2)*.2})}
  if(a==='dead'){const f=Math.min(1,lt/.9),e=f*f;if(q){set('root',{rz:Math.PI/2*e,py:-.1*e});set('head',{rx:.2*e});set('tail',{ry:0})}
    else{set('root',{rx:-Math.PI/2*e,py:.12*e});set('armL',{rz:1.2*e});set('armR',{rz:-1.2*e});set('head',{ry:.4*e})}}
  return o}
function apply(c,o,dt){const s=1-Math.exp(-dt*(c.anim==='dead'?12:7));
  for(const n in c.rest){const p=c.P[n],r=c.rest[n],v=o[n]||{};
    p.rotation.x+=(r.r.x+(v.rx||0)-p.rotation.x)*s;p.rotation.y+=((n==='root'?c.baseRy:r.r.y)+(v.ry||0)-p.rotation.y)*s;p.rotation.z+=(r.r.z+(v.rz||0)-p.rotation.z)*s;
    if(n!=='root')p.position.y+=(r.p.y+(v.py||0)-p.position.y)*s;else c.dy=(c.dy||0)+((v.py||0)-(c.dy||0))*s;
    const sy=v.sy||1;p.scale.y+=(sy-p.scale.y)*s}}

/* ---------- effets des actions ---------- */
function fx(c,dt){const a=c.anim,lt=clock-c.t0,P=c.P;
  if(P.ballM)P.ballM.emissiveIntensity+=((a==='vision'?1.6+S(clock*6)*.4:.3)-P.ballM.emissiveIntensity)*dt*4;
  if(a==='vision'&&P.ball&&Math.random()<dt*10)spark(worldOf(P.ball),0x9fe8ff,1,.5,.8,1.2,.04);
  if(a==='spell'&&P.tip&&Math.random()<dt*18)spark(worldOf(P.tip),Math.random()<.5?0x7dff8a:0xb48cff,1,.9,1,1.1,.05);
  if(a==='protect'&&Math.random()<dt*12){const ang=clock*3+Math.random()*6.3,p=c.root.position;spark(new T.Vector3(p.x+Math.cos(ang)*.6,.2+Math.random()*1.4,p.z+Math.sin(ang)*.6),0x7fc8ff,1,.1,.5,1,.05)}
  if(a==='arrow'&&(lt%2)>1.38&&(lt%2)<1.42+dt){const from=c.root.position.clone().add(new T.Vector3(0,1.3,0));for(let i=0;i<4;i++)parts.push(heart(from))}
  if(a==='shoot'&&P.muzzle){const k=(lt%2.2)/2.2;if(k>.5&&k<.5+dt/2.2+.001){spark(worldOf(P.muzzle),0xffe08a,12,1.2,.6,.35,.05);spark(worldOf(P.muzzle),0x8a8478,6,.4,1,1.4,.08)}}
  if(a==='sniff'&&Math.random()<dt*6)spark(c.root.position.clone().add(new T.Vector3(0,.4,0)),0xe2d7bd,1,.6,.3,.9,.04);
  if(a==='curse'&&Math.random()<dt*14)spark(c.root.position.clone().add(new T.Vector3(0,1.7,0)),0x1b1813,1,.9,.9,1.2,.06);
  if(a==='flute'&&Math.random()<dt*5)spark(c.root.position.clone().add(new T.Vector3(0,1.4,0)),0xe7b24a,1,.7,1,1.6,.06);
  if(a==='attack'&&!c.moving&&((lt*1.4+c.phase)%2)<.06)spark(new T.Vector3(c.root.position.x*.3,.6,c.root.position.z*.3),0xc8432f,6,1.2,1,.6,.05,2)}
function heart(from){const m=new T.Mesh(new T.OctahedronGeometry(.07),new T.MeshBasicMaterial({color:0xe86a8a,transparent:true}));m.position.copy(from);scene.add(m);
  const to=new T.Vector3(0,1.2,0).sub(from).multiplyScalar(.6);return {m,v:to.add(new T.Vector3((Math.random()-.5)*.6,Math.random()*.6,(Math.random()-.5)*.6)),life:1.4,max:1.4,grav:0}}

/* ---------- boucle ---------- */
function loop(now){if(!running)return;requestAnimationFrame(loop);const dt=Math.min(.05,(now-last)/1000);last=now;clock+=dt;
  const night=phase==='nuit'||phase==='lobby',vote=phase==='vote';
  ground.material.opacity+=((night?.38:.16)-ground.material.opacity)*dt;
  const tgt=night?[0x8a9ad0,.85,0xb8c6f0,.8]:vote?[0xd58a3a,.6,0xffb070,.75]:[0xfff1d6,.75,0xffffff,.85];
  hemi.color.lerp(new T.Color(tgt[0]),dt*1.5);hemi.intensity+=(tgt[1]-hemi.intensity)*dt*1.5;key.color.lerp(new T.Color(tgt[2]),dt*1.5);key.intensity+=(tgt[3]-key.intensity)*dt*1.5;
  for(const c of cast){
    if(c.next&&clock>=c.next.at){if(c.alive){c.anim=c.next.a;c.t0=clock}c.next=null}
    if(c.after&&clock>c.after){c.after=0;direct(phase)}
    if(c.anim==='wake'&&clock-c.t0>3.2)c.anim='idle';
    const sc=c.appear!=null?Math.max(0,Math.min(1,(clock-c.appear)/.5)):1;const e=sc<1?1-Math.pow(1-sc,3)*(1-S(sc*9)*.3):1;c.root.scale.setScalar(Math.max(.001,e)*(c.fixedScale||1));if(sc>=1)c.appear=null;
    // les loups qui attaquent s'avancent vers le feu, puis reviennent à leur place
    if(c.home){const goal=c.anim==='attack'?c.home.clone().multiplyScalar(.42):c.home;const d=new T.Vector3().subVectors(goal,c.root.position);d.y=0;const dist=d.length();c.moving=dist>.06&&c.kind==='loup';
      if(dist>.01)c.root.position.addScaledVector(d.normalize(),Math.min(dist,dt*(c.kind==='loup'?2.2:1.5)));
      c.baseRy=c.moving?Math.atan2(d.x,d.z):c.faceRy}
    apply(c,pose(c,clock,clock-c.t0),dt);c.root.position.y=c.dy||0;fx(c,dt);
    if(c.P.eyes){const shut=c.anim==='sleep'||c.anim==='dead'||(Math.floor(clock*1.3+c.phase*7)%9===0&&(clock*1.3+c.phase*7)%1<.15);c.P.eyes.forEach(m=>m.scale.y=shut?.15:1)}
    if(c.lab){c.lab.position.set(c.root.position.x,c.alive?2.35*(c.fixedScale&&c.kind==='humain'?c.fixedScale:1)+.05:1.05,c.root.position.z)}}
  flames.forEach(f=>{const k=1+S(clock*(9+f.i*3)+f.i)*.15+S(clock*23+f.i)*.06;f.m.scale.set(1,k,1);f.m.position.y=.2+f.h*k/2;f.m.rotation.y=clock*(1+f.i)});
  fireLight.intensity+=((night?2.6:vote?1.6:.6)+S(clock*13)*.25-fireLight.intensity)*dt*4;if(Math.random()<dt*(night?14:6))ember();
  for(let i=parts.length-1;i>=0;i--){const p=parts[i];p.life-=dt;
    if(p.soul){const k=1-p.life/p.max;p.soul.position.y+=dt*.55;p.soul.position.x+=S(clock*2)*dt*.15;p.m.opacity=Math.min(.75,k*3)*Math.min(1,p.life);if(p.life<=0){scene.remove(p.soul);parts.splice(i,1)}continue}
    p.m.position.addScaledVector(p.v,dt);if(p.grav)p.v.y-=p.grav*dt;p.m.rotation.x+=dt*5;p.m.material.opacity=Math.max(0,p.life/p.max);if(p.life<=0){scene.remove(p.m);p.m.geometry.dispose();p.m.material.dispose();parts.splice(i,1)}}
  R.render(scene,cam)}
})();
