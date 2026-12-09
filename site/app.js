/* Veillée des Loups — écran (tv), meneur (gm), joueur (p). Synchro via MQTT sur WebSocket, messages chiffrés AES-GCM (clé dans le lien). */
'use strict';
const esc=v=>String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const rid=(n=6,abc='ABCDEFGHJKLMNPQRSTUVWXYZ23456789')=>{const a=crypto.getRandomValues(new Uint8Array(n));return [...a].map(x=>abc[x%abc.length]).join('')};
const LS={get(k,d){try{const v=localStorage.getItem('vl_'+k);return v?JSON.parse(v):d}catch(e){return d}},set(k,v){try{localStorage.setItem('vl_'+k,JSON.stringify(v))}catch(e){}},del(k){try{localStorage.removeItem('vl_'+k)}catch(e){}}};
const R=Object.fromEntries(ROLES.map(r=>[r.id,r]));
let toastT;function toast(m){const t=$('#toast');t.textContent=m;t.classList.add('on');clearTimeout(toastT);toastT=setTimeout(()=>t.classList.remove('on'),3000)}
const QS=new URLSearchParams(location.search);
const HP=()=>new URLSearchParams(location.hash.slice(1));
const BASE=location.origin+location.pathname+location.search;
const BROKERS=[...(QS.get('broker')?[QS.get('broker')]:[]),...(location.protocol==='https:'?['wss://'+location.host+'/mqtt']:[]),'wss://broker.hivemq.com:8884/mqtt','wss://broker.emqx.io:8084/mqtt'];
const link=(r,o={})=>BASE+'#'+new URLSearchParams(Object.assign({g:NET.gid,k:NET.key,b:NET.b,r},o)).toString();
function qrSvg(text){try{const q=qrcode(0,'M');q.addData(text);q.make();return q.createSvgTag({cellSize:4,margin:2,scalable:true})}catch(e){return '<p style="color:#000">QR indisponible</p>'}}

/* ===================== RÉSEAU ===================== */
const NET={gid:null,key:null,b:null,client:null,ck:null,subs:[],up:false,onUp:null};
const b64u={enc:u=>btoa(String.fromCharCode(...u)).replace(/\+/g,'-').replace(/\//g,'_').replace(/=+$/,''),dec:s=>Uint8Array.from(atob(s.replace(/-/g,'+').replace(/_/g,'/')),c=>c.charCodeAt(0))};
async function importKey(){if(!crypto.subtle||!NET.key)return null;try{return await crypto.subtle.importKey('raw',b64u.dec(NET.key),'AES-GCM',false,['encrypt','decrypt'])}catch(e){return null}}
async function enc(o){const s=JSON.stringify(o);if(!NET.ck)return 'P'+s;const iv=crypto.getRandomValues(new Uint8Array(12));const ct=new Uint8Array(await crypto.subtle.encrypt({name:'AES-GCM',iv},NET.ck,new TextEncoder().encode(s)));return 'E'+b64u.enc(iv)+'.'+b64u.enc(ct)}
async function dec(str){if(!str)return null;if(str[0]==='P')return JSON.parse(str.slice(1));if(str[0]==='E'&&NET.ck){const [a,b]=str.slice(1).split('.');const pt=await crypto.subtle.decrypt({name:'AES-GCM',iv:b64u.dec(a)},NET.ck,b64u.dec(b));return JSON.parse(new TextDecoder().decode(pt))}return null}
const topic=s=>'veillee-loups/v1/'+NET.gid+'/'+s;
function tryBroker(url,ms=7000){return new Promise(res=>{let done=false;const c=mqtt.connect(url,{clientId:'vl'+rid(10).toLowerCase(),reconnectPeriod:3000,connectTimeout:ms,clean:true});
  const fin=ok=>{if(done)return;done=true;if(!ok){try{c.end(true)}catch(e){}}res(ok?c:null)};c.once('connect',()=>fin(true));c.once('error',()=>fin(false));setTimeout(()=>fin(false),ms+500)})}
async function netStart(){NET.ck=await importKey();let c=null;
  if(NET.b!=null&&BROKERS[NET.b]){c=await tryBroker(BROKERS[NET.b],10000);if(!c){c=await tryBroker(BROKERS[NET.b],10000)}}
  else{for(let i=0;i<BROKERS.length&&!c;i++){c=await tryBroker(BROKERS[i]);if(c)NET.b=i}}
  if(!c){setNet(false,'Synchro impossible : vérifie internet');return false}
  NET.client=c;c.on('connect',()=>{setNet(true);NET.subs.forEach(s=>c.subscribe(topic(s.pat),{qos:1}))});c.on('close',()=>setNet(false));c.on('offline',()=>setNet(false));
  c.on('message',async(t,payload)=>{const suf=t.slice(topic('').length);let d=null;try{d=await dec(payload.toString())}catch(e){return}if(d==null)return;
    for(const s of NET.subs){if(s.pat===suf)s.fn(d,suf);else if(s.pat.endsWith('/+')&&suf.startsWith(s.pat.slice(0,-1))&&!suf.slice(s.pat.length-1).includes('/'))s.fn(d,suf)}});
  NET.subs.forEach(s=>c.subscribe(topic(s.pat),{qos:1}));setNet(true);return true}
function sub(pat,fn){NET.subs.push({pat,fn});if(NET.client&&NET.up)NET.client.subscribe(topic(pat),{qos:1})}
async function pub(s,o,retain=false){if(!NET.client)return;NET.client.publish(topic(s),await enc(o),{qos:1,retain})}
/* Code de partie à taper (sans QR) : 6 caractères tirés de la clé. L'invitation {g,k,b} est publiée (retenue) sur un sujet
   et chiffrée avec une clé dérivée du code par PBKDF2 : le code n'apparaît jamais en clair sur le broker. */
const CODE_ABC='ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
async function joinCode(){if(!crypto.subtle||!NET.key)return null;const h=new Uint8Array(await crypto.subtle.digest('SHA-256',new TextEncoder().encode('g4rou-code:'+NET.key)));return [...h.slice(0,6)].map(x=>CODE_ABC[x%32]).join('')}
const cleanCode=v=>String(v||'').toUpperCase().replace(/[^A-Z0-9]/g,'');
async function codeKeys(code){const base=await crypto.subtle.importKey('raw',new TextEncoder().encode(code),'PBKDF2',false,['deriveBits']);
  const bits=new Uint8Array(await crypto.subtle.deriveBits({name:'PBKDF2',salt:new TextEncoder().encode('g4rou-invite-v1'),iterations:120000,hash:'SHA-256'},base,384));
  return {topic:'veillee-loups/v1/code/'+[...bits.slice(0,8)].map(x=>x.toString(16).padStart(2,'0')).join(''),key:await crypto.subtle.importKey('raw',bits.slice(16,48),'AES-GCM',false,['encrypt','decrypt'])}}
async function publishInvite(){try{const code=await joinCode();if(!code||!NET.client)return code;const ck=await codeKeys(code);const iv=crypto.getRandomValues(new Uint8Array(12));
  const ct=new Uint8Array(await crypto.subtle.encrypt({name:'AES-GCM',iv},ck.key,new TextEncoder().encode(JSON.stringify({g:NET.gid,k:NET.key,b:NET.b}))));
  NET.client.publish(ck.topic,'E'+b64u.enc(iv)+'.'+b64u.enc(ct),{qos:1,retain:true});return code}catch(e){return null}}
/* côté joueur : cherche l'invitation sur tous les brokers en parallèle, renvoie {g,k,b} ou null */
async function findInvite(code){const ck=await codeKeys(code);
  return new Promise(done=>{let left=BROKERS.length,found=false;const cs=[];
    const fin=(o,i)=>{if(found)return;if(o){found=true;cs.forEach(c=>{try{c.end(true)}catch(e){}});done(Object.assign(o,{b:i}));return}if(--left===0)done(null)};
    BROKERS.forEach(async(url,i)=>{const c=await tryBroker(url,6000);if(!c){fin(null,i);return}cs.push(c);if(found){try{c.end(true)}catch(e){}return}
      const t=setTimeout(()=>{try{c.end(true)}catch(e){}fin(null,i)},3000);
      c.on('message',async(tp,pl)=>{if(tp!==ck.topic)return;try{const [a,b]=pl.toString().slice(1).split('.');
        const o=JSON.parse(new TextDecoder().decode(await crypto.subtle.decrypt({name:'AES-GCM',iv:b64u.dec(a)},ck.key,b64u.dec(b))));if(o&&o.g&&o.k){clearTimeout(t);fin(o,i)}}catch(e){}});
      c.subscribe(ck.topic,{qos:1})})})}
function setNet(up,msg){NET.up=up;const txt=msg||(up?'Synchro active':'Reconnexion…');['#tvSt','#gmSt'].forEach(s=>{const e=$(s);if(e)e.textContent=txt});['#tvDot','#gmDot'].forEach(s=>{const e=$(s);if(e)e.classList.toggle('ok',up)});const pd=$('#plNet');if(pd)pd.textContent=up?'':'Reconnexion…'}

/* ===================== ROUTAGE ===================== */
function show(id){$$('.view').forEach(v=>v.classList.toggle('on',v.id===id))}
function newGame(r){NET.gid=rid(6);NET.key=b64u.enc(crypto.getRandomValues(new Uint8Array(16)));NET.b=null;return r}
async function boot(){const h=HP();
  if(h.get('r')==='roles'&&!h.get('g'))return startRoles();
  if(!h.get('g')){show('v-home');homeArt();const last=LS.get('last',null);if(last)$('#resume').innerHTML=`Partie en cours : <a href="${esc(last)}" style="color:var(--gold)">reprendre</a>`;return}
  NET.gid=h.get('g');NET.key=h.get('k');NET.b=h.get('b')!=null&&h.get('b')!==''?+h.get('b'):null;const r=h.get('r');
  if(r==='tv')return startTV();if(r==='gm')return startGM();if(r==='roles')return startRoles();return startPlayer()}
$('#newTv').onclick=async()=>{newGame();show('v-tv');setNet(false,'Recherche du serveur…');await netStart();location.hash=new URL(link('tv')).hash;LS.set('last',link('tv'));};
$('#newGm').onclick=async()=>{newGame();show('v-gm');setNet(false,'Recherche du serveur…');await netStart();location.hash=new URL(link('gm')).hash;LS.set('last',link('gm'));};
addEventListener('hashchange',()=>location.reload());
$('#joinForm').onsubmit=async e=>{e.preventDefault();const msg=t=>$('#joinMsg').textContent=t,code=cleanCode($('#codeIn').value),btn=$('#codeGo');
  if(code.length!==6){msg('Le code de la partie fait 6 caractères (lettres et chiffres).');$('#codeIn').focus();return}
  if(!crypto.subtle){msg('Ce navigateur ne peut pas rejoindre par code : scanne le QR code.');return}
  btn.disabled=true;msg('Recherche de la partie…');let inv=null;try{inv=await findInvite(code)}catch(e){}
  if(!inv){btn.disabled=false;msg('Aucune partie trouvée avec ce code. Vérifie-le auprès du meneur, ou que l’écran de la veillée est bien ouvert.');return}
  msg('Partie trouvée !');location.hash=new URLSearchParams({g:inv.g,k:inv.k,b:inv.b,r:'p'}).toString()};
/* ouvre le panneau du meneur dans une fenêtre à part (l'écran de la veillée reste affiché sur la télé) */
function openGm(){const w=window.open(link('gm'),'g4rou-meneur','popup=yes,width=560,height=920');if(!w)location.href=link('gm')}

/* publie l'invitation par code (et la republie à chaque reconnexion), puis affiche le code */
async function shareCode(){NET.code=await joinCode();const show=()=>{$$('#gameCode,#gmCode').forEach(e=>e.textContent=NET.code||'indisponible')};show();
  if(NET.client){await publishInvite();NET.client.on('connect',publishInvite)}}

/* ===================== ÉCRAN ===================== */
let P=null,joins={},lastAnn=null,tvEnd=0,annTimer=0;
function buildScene(){let r=7;const rnd=()=>(r=(r*9301+49297)%233280)/233280;
  $('#stars').innerHTML=Array.from({length:90},()=>{const x=(rnd()*1600)|0,y=(rnd()*470)|0,k=(rnd()*4+2)|0;return `<path d="M${x-k} ${y}h${2*k}M${x} ${y-k}v${2*k}" opacity="${(rnd()*.6+.4).toFixed(2)}"/>`}).join('');
  let f='';for(let i=0;i<46;i++){const x=i*36-20+rnd()*18,s=.7+rnd()*.7;f+=`<use href="#pine" x="${x|0}" y="${(560-130*s+rnd()*30)|0}" width="${60*s|0}" height="${140*s|0}"/>`}
  for(let i=0;i<26;i++){const x=rnd()*1600,s=1+rnd()*.8;f+=`<use href="#pine" x="${x|0}" y="${(620-140*s)|0}" width="${60*s|0}" height="${140*s|0}"/>`}$('#forest').innerHTML=f;
  $('#eyes').innerHTML=[[180,520],[610,540],[905,515],[1380,530],[1500,560]].map(([x,y])=>`<g class="eyes"><ellipse cx="${x}" cy="${y}" rx="5" ry="3"/><ellipse cx="${x+16}" cy="${y}" rx="5" ry="3"/></g>`).join('');
  const H=[[360,640,1],[470,660,.85],[700,630,1.1],[860,650,.9],[1010,640,1],[1160,660,.8]];
  let v=H.map(([x,y,s])=>{const w=110*s,h=70*s;return `<g><rect class="hs" x="${x}" y="${y-h}" width="${w}" height="${h}"/><polygon class="rf" points="${x-10},${y-h} ${x+w/2},${y-h-50*s} ${x+w+10},${y-h}"/><rect class="win" x="${x+w*.18}" y="${y-h*.7}" width="${w*.2}" height="${h*.28}"/><rect class="win" x="${x+w*.6}" y="${y-h*.7}" width="${w*.2}" height="${h*.28}"/></g>`}).join('');
  v+=`<g><rect class="hs" x="580" y="470" width="70" height="200"/><polygon class="rf" points="570,470 615,370 660,470"/><rect class="win" x="603" y="500" width="24" height="36" rx="12"/><rect class="rf" x="612" y="340" width="6" height="34"/><rect class="rf" x="602" y="350" width="26" height="6"/></g>`;
  $('#village').innerHTML=v}
function homeArt(){let r=3;const rnd=()=>(r=(r*9301+49297)%233280)/233280,g=$('#homePines');if(!g)return;let f='';for(let i=0;i<34;i++){const s=.35+rnd()*.4,x=i*27-10+rnd()*8;if(x>700&&x<820)continue;f+=`<use href="#pine" x="${x|0}" y="${(118-140*s)|0}" width="${60*s|0}" height="${140*s|0}"/>`}
  f+='<path d="M380 118v-34l22-18 22 18v34zM440 118v-24l16-13 16 13v24z"/><rect x="396" y="92" width="10" height="10" fill="#e7b24a"/>';g.innerHTML=f}
/* voix du conteur : on choisit la voix française la plus naturelle du navigateur (voix « Natural » d'Edge, Google, Thomas sur Mac…),
   plus grave et plus lente, phrase par phrase avec des silences, comme un conteur au coin du feu. Réglable dans « Mes sons ». */
function frVoices(){try{return speechSynthesis.getVoices().filter(v=>/^fr/i.test(v.lang))}catch(e){return []}}
function voiceScore(v){const n=v.name;let s=0;if(/natural|neural|online|premium|enhanced|amélioré/i.test(n))s+=8;if(/google/i.test(n))s+=4;
  if(/henri|thomas|paul|r[ée]my|daniel|jacques|antoine|gilles|nicolas|fabrice|claude|alain/i.test(n))s+=3;if(/fr-FR/i.test(v.lang))s+=1;if(/compact|espeak|robot/i.test(n))s-=6;if(v.localService===false)s+=1;return s}
function bestVoice(){const vs=frVoices(),want=LS.get('voice',null);return vs.find(v=>v.name===want)||vs.sort((a,b)=>voiceScore(b)-voiceScore(a))[0]||null}
function say(text,force,done){if((!AUD.voice&&!force)||!text){done?.();return}try{speechSynthesis.cancel();const v=bestVoice();const natural=v&&/natural|neural|online|premium|enhanced/i.test(v.name);
  const parts=String(text).replace(/\s+/g,' ').split(/(?<=[.!?…:])\s+/).filter(Boolean);
  const tok=sayTok=(sayTok||0)+1;const next=i=>{if(i>=parts.length||tok!==sayTok){done?.();return}const u=new SpeechSynthesisUtterance(parts[i]);u.lang=v?.lang||'fr-FR';if(v)u.voice=v;
    u.rate=natural?.86:.82;u.pitch=natural?.9:.72;u.onend=()=>setTimeout(()=>next(i+1),420);u.onerror=()=>next(parts.length);speechSynthesis.speak(u)};next(0)}catch(e){done?.()}}
let sayTok=0;
function renderVoices(){const sel=$('#voiceSel');if(!sel)return;const vs=frVoices().sort((a,b)=>voiceScore(b)-voiceScore(a)),cur=bestVoice();
  sel.innerHTML=vs.length?vs.map(v=>`<option value="${esc(v.name)}"${cur&&v.name===cur.name?' selected':''}>${esc(v.name)}</option>`).join(''):'<option>Aucune voix française sur cet appareil</option>'}
try{speechSynthesis.onvoiceschanged=renderVoices}catch(e){}
const list=a=>a.length<2?a.join(''):a.slice(0,-1).join(', ')+' et '+a.at(-1);
async function startTV(){show('v-tv');buildScene();window.CHARS?.init($('#v-tv'));LS.set('last',link('tv'));
  $('#qrPlayers').innerHTML=qrSvg(link('p'));$('#tvHost').textContent=location.host||'g4rou.m4nu.fr';
  $$('[data-gmopen]').forEach(b=>b.onclick=openGm);
  $('#btnSounds').onclick=()=>$('#sounds').classList.toggle('on');renderVoices();$('#voiceSel').onchange=e=>{LS.set('voice',e.target.value);say('La nuit tombe sur le village.',true)};$('#voiceTest').onclick=()=>say('Au lever du jour, le village pleure. Cette nuit, les loups ont frappé.',true);$('#closeSounds').onclick=()=>$('#sounds').classList.remove('on');
  const fs=()=>{try{document.fullscreenElement?document.exitFullscreen():$('#v-tv').requestFullscreen?.().catch(()=>{})}catch(e){}};
  $('#btnFs').onclick=fs;$('#start').onclick=()=>{initAudio();A.C.resume();$('#gate').style.display='none';if(!document.fullscreenElement)fs();applyTV();if(!P||P.phase==='lobby')voix(['lobby-accueil'],null,1500)};
  setInterval(()=>{if(A&&(!P||P.phase==='lobby')&&!VX.busy)voix([['lobby-accueil','lobby-attente']])},150000);
  $('#btnQuit').onclick=()=>{location.href=BASE};
  window.onVx=st=>pub('vx',st);let vxrLast='';sub('vxr',d=>{if(d&&d.id&&d.id!==vxrLast){vxrLast=d.id;vxReplay()}});sub('pub',d=>{P=d;applyTV()});sub('sfx',d=>{if(d&&typeof d.k==='string'){playSfx(d.k);window.CHARS?.sfx(d.k)}});sub('j/+',(d,s)=>{if(d&&d.name){joins[s.slice(2)]=String(d.name).slice(0,24);applyTV()}});
  applyTV();await netStart();shareCode();
  setInterval(()=>{const l=tvEnd?Math.max(0,Math.ceil((tvEnd-Date.now())/1000)):0;const t=$('#tvTimer');t.textContent=l?`${Math.floor(l/60)}:${String(l%60).padStart(2,'0')}`:'';t.classList.toggle('low',l>0&&l<=10);if(tvEnd&&!l){tvEnd=0;if(A)bell(A.C.currentTime,196,.4,4);if(tvPrevL>0)voix(['jour-minuteur-fin'],'Le temps est écoulé !')}
    if(tvPrevL>60&&l<=60&&l>30)voix(['jour-minuteur-1min'],'Plus qu’une minute !');if(tvPrevL>30&&l<=30&&l>0)voix(['jour-minuteur-30s'],'Trente secondes !');tvPrevL=l},500)}
let tvPrevL=0;
/* répliques du conteur selon l'étape du déroulé (clés du script des voix ElevenLabs) */
const VX_ROLE={chien_loup:'chienloup',cupidon:'cupidon',amoureux:'amoureux',enfant_sauvage:'enfant',soeur:'soeurs',frere:'freres',salvateur:'salvateur',voyante:'voyante',renard:'renard',loups:'loups',infect:'infect',grand_mechant:'grandmechant',loup_blanc:'loupblanc',sorciere:'sorciere',joueur_flute:'flute',charmes:'charmes',corbeau:'corbeau'};
const VX_WIN={village:'village',loups:'loups',amoureux:'amoureux',flute:'flute',loup_blanc:'loupblanc',ange:'ange',personne:'personne'};
const VX_REVEIL=['sfx-reveil-coq','sfx-reveil-cloches','sfx-reveil-oiseaux','sfx-reveil-ferme'];
function vxStep(k,tv){const r=VX_ROLE[k];if(r)return [k==='sorciere'&&tv.vv?'nuit-sorciere-'+tv.vv:'nuit-'+r+'-reveil'];
  switch(k){case 'intro':return ['debut-intro'];case 'nuit':return ['nuit-tombe',+tv.round>1&&'nuit-tombe-morts'];case 'aube':return [VX_REVEIL,'jour-reveil'];
    case 'montreur':return tv.vv==='grogne'?[]:['jour-ours-calme'];case 'debat':return ['jour-debat',tv.vv==='corbeau'&&'jour-corbeau'];case 'vote':return ['vote-appel'];
    case 'servante':return ['vote-servante'];case 'chasseur':return ['jour-chasseur'];case 'crepuscule':return ['jour-crepuscule']}return []}
let vxLast;
/* à chaque changement d'étape : on rendort le rôle qui finit, puis on appelle le suivant */
function vxStepChange(tv){const cur=tv.step?{si:tv.si,k:tv.step}:null,prev=vxLast;vxLast=cur;
  if(prev===undefined)return null; // écran ouvert en cours de partie : on ne rejoue pas l'étape
  if(!cur||(prev&&prev.si===cur.si&&prev.k===cur.k))return null;
  const out=[];if(prev&&VX_ROLE[prev.k])out.push('nuit-'+VX_ROLE[prev.k]+'-dodo');return out.concat(vxStep(cur.k,tv))}
const WIN={village:'Le village a gagné !',loups:'Les loups-garous ont gagné !',amoureux:'Les amoureux ont gagné !',flute:'Le joueur de flûte a gagné !',loup_blanc:'Le loup blanc a gagné !',ange:"L'ange a gagné !",personne:'Plus personne… le village est vide.'};
function applyTV(){const ph=!P||P.phase==='lobby'?'lobby':P.phase==='end'?'fin':(['nuit','jour','vote'].includes(P.tv?.phase)?P.tv.phase:'nuit');
  const prev=curPhase;$('#v-tv').className='view on ph-'+ph+(window.CHARS?.ok?' has3d':'');window.CHARS?.sync(P,ph);
  const players=P?.players||[];
  $('#phKick').textContent=ph==='lobby'?'g4rou · ce soir au village':ph==='fin'?'g4rou · le récit s’achève':'g4rou · la veillée';
  AUD.lobby=ph==='lobby';if(ph==='lobby'){vxLast=null;$('#phTitle').textContent='La veillée des loups';$('#phSub').textContent='En attente des joueurs';
    const names=players.length?players.map(p=>p.name):Object.values(joins);$('#lobbyCount').textContent=names.length;$('#lobbyList').innerHTML=names.map(n=>`<span class="chip">${esc(n)}</span>`).join('')||'<span class="note">Personne pour l’instant…</span>';hideAnn();curPhase='nuit';setMusic();return}
  const tv=P.tv||{};AUD.music=tv.music!==false;AUD.vol=+tv.vol||70;AUD.voice=tv.voice!==false;
  const mp=ph==='fin'?'jour':ph;if(mp!==prev){curPhase=mp;if(A){const t=A.C.currentTime+.3;if(mp==='nuit')howl(t,380,.8);if(mp==='jour')[523.3,659.3,784].forEach((f,i)=>bell(t+i*.4,f,.15,3));if(mp==='vote')bell(t,130.8,.35,5)}}
  $('#phTitle').textContent=ph==='fin'?'Fin de la partie':(ph==='nuit'?'Nuit ':ph==='jour'?'Jour ':'Vote · jour ')+(+tv.round||1);
  $('#phSub').textContent=ph==='fin'?(WIN[P.winner]||''):ph==='nuit'?"Le village s'endort…":ph==='jour'?'Le village se réveille':(tv.sub||'Le village délibère');
  {const al=players.filter(p=>p.alive),dd=players.filter(p=>!p.alive);$('#chips').innerHTML=`<p class="kick">En jeu · ${al.length}</p>`+al.map(p=>`<span class="chip"><span class="n">${esc(p.name)}</span></span>`).join('')+(dd.length?`<p class="kick">Morts · ${dd.length}</p>`+dd.map(p=>`<span class="chip dead${p.love?' love':''}"><span class="n">${p.love?'<i class="heart" title="Amoureux de Cupidon">♥</i>':''}${esc(p.name)}</span>${p.role?`<small>${esc(R[p.role]?.name||'')}</small>`:''}</span>`).join(''):'')}
  tvEnd=tv.timerLeft>0?Date.now()+tv.timerLeft:0;applyVolume();setMusic();
  const sc=vxStepChange(ph==='fin'?{}:tv);
  if(ph==='fin'){showEnd();return}
  const a=tv.ann;if(!a){hideAnn();if(sc)voix(sc);return}if(a.id===lastAnn){if(sc)voix(sc);return}lastAnn=a.id;
  const names=(a.names||[]).map(String),roles=(a.roles||[]).map(String);let label=a.label||'',big='',small='',speech='';
  if(a.kind==='mort'){label=label||'Au lever du jour, le village pleure';big=list(names);small=roles.length?names.map((n,i)=>`${n} était ${roles[i]}`).join('\n'):'';speech=`${label}. ${list(names)}.`+(roles.length?' '+names.map((n,i)=>`${n} était ${roles[i]}.`).join(' '):'');if(A)for(let i=0;i<3;i++)bell(A.C.currentTime+.1+i*2.4,98,.5,6)}
  else if(a.kind==='vote'){label=label||'Le village a tranché';big=list(names);small=roles.length?names.map((n,i)=>`${n} était ${roles[i]}`).join('\n'):'';speech=`${label} : ${list(names)} quitte la partie.`+(roles.length?' '+names.map((n,i)=>`${n} était ${roles[i]}.`).join(' '):'');if(A)bell(A.C.currentTime+.1,82.4,.6,7)}
  else if(a.kind==='personne'){label='Miracle';big='Personne n’est mort cette nuit';speech='Miracle. Personne n’est mort cette nuit.';if(A)[784,988,1175].forEach((f,i)=>bell(A.C.currentTime+.1+i*.3,f,.12,3))}
  else{big=String(a.text||'');small=String(a.small||'');speech=big}
  $('#annLabel').textContent=label;$('#annNames').textContent=big;$('#annRoles').textContent=small;$('#annNames').style.fontSize=big.length>28?'clamp(36px,5.5vw,88px)':'';
  const el=$('#ann');el.classList.remove('on');void el.offsetWidth;el.classList.add('on');annOn=true;setMusic();
  if(Array.isArray(a.vx))voix(a.vx,speech,a.kind==='msg'?200:2500);else setTimeout(()=>say(speech),a.kind==='msg'?200:2500);if(sc)voix(sc);clearTimeout(annTimer);annTimer=setTimeout(hideAnn,a.kind==='msg'?10000:18000)}
function hideAnn(){$('#ann').classList.remove('on');if(annOn){annOn=false;setMusic()}}
function showEnd(){const el=$('#ann');$('#annLabel').textContent='Fin de la partie';$('#annNames').textContent=WIN[P.winner]||'';$('#annNames').style.fontSize='clamp(40px,6vw,96px)';
  $('#annRoles').innerHTML=`<table class="endTable">${(P.players||[]).map(p=>`<tr><td>${esc(p.name)}</td><td>${esc(R[p.role]?.name||'')}</td><td>${p.alive?'en vie':'mort'}</td></tr>`).join('')}</table>`;
  if(lastAnn!=='end'){lastAnn='end';el.classList.add('on');annOn=true;setMusic();voix(['fin-'+(VX_WIN[P.winner]||P.winner),'fin-cloture'],WIN[P.winner]||'',1500);if(A)[523.3,659.3,784,1046.5].forEach((f,i)=>bell(A.C.currentTime+.2+i*.35,f,.2,4))}}

/* ===================== MENEUR : ÉTAT ===================== */
let G=null,tab='partie',sel=[],tmp={},hist=[];
const byId=id=>G.players.find(p=>p.id===id);
const nm=id=>byId(id)?.name||'?';
const alive=()=>G.players.filter(p=>p.alive);
const isWolf=p=>WOLF_ROLES.includes(p.role)||!!p.wolf;
const holders=r=>G.players.filter(p=>p.role===r);
const aliveR=r=>holders(r).filter(p=>p.alive);
const seated=()=>[...G.players].sort((a,b)=>a.seat-b.seat);
function freshGame(){return {gid:NET.gid,phase:'lobby',players:[],comp:{},night:0,queue:[],qi:0,nd:{},pot:{life:true,death:true},lastProt:null,lovers:null,model:null,infectUsed:false,ancienHit:false,wolfDied:false,renardOn:true,enchanted:[],corbeau:null,rusty:null,idiot:false,firstVote:true,winner:null,log:[],batch:[],hunters:[],tv:{phase:'nuit',round:0,ann:null,timerEnd:0,music:true,vol:70,voice:true}}}
function save(){LS.set('gm_'+NET.gid,G);publishPub()}
function publishPub(){if(!G)return;const t=G.tv;const out={v:Date.now(),phase:G.phase,winner:G.winner,
  players:seated().map(p=>({id:p.id,name:p.name,alive:p.alive,role:(!p.alive||G.phase==='end')?p.role:null,love:(!p.alive||G.phase==='end')&&!!G.lovers?.includes(p.id)})),
  comp:G.phase!=='lobby'?G.comp:null,tv:{step:G.phase==='lobby'||G.phase==='end'?null:(G.queue[G.qi]?.k||null),si:G.qi,vv:vxVariant(),phase:t.phase,round:t.round,ann:t.ann,sub:t.sub,timerLeft:t.timerEnd?Math.max(0,t.timerEnd-Date.now()):0,music:t.music,vol:t.vol,voice:t.voice}};pub('pub',out,true)}
/* variante de réplique pour l'écran : potions restantes de la sorcière, ours, corbeau */
function vxVariant(){const s=G.queue?.[G.qi];if(!s||G.phase!=='game')return null;
  if(s.k==='sorciere'){const l=G.pot.life,d=G.pot.death;return l&&d?null:l?'vieseule':d?'mortseule':'vide'}
  if(s.k==='montreur')return grogne()?'grogne':'calme';if(s.k==='debat')return G.corbeau&&byId(G.corbeau)?.alive?'corbeau':null;return null}
function privOf(p){const ex=[];
  if(isWolf(p)){const o=G.players.filter(q=>q!==p&&isWolf(q)).map(q=>q.name);ex.push(o.length?'Tes complices : '+o.join(', '):'Tu es le seul loup.')}
  if(p.role==='loup_blanc')ex.push('Tu chasses avec la meute, mais tu gagnes seul.');
  if(p.wolf&&!WOLF_ROLES.includes(p.role))ex.push(p.role==='chien_loup'?'Tu as rejoint les loups-garous.':p.role==='enfant_sauvage'?'Ton modèle est mort : tu es devenu loup-garou.':'Tu as été infecté : tu es maintenant un loup-garou.');
  if(G.lovers?.includes(p.id))ex.push('Tu es amoureux de '+nm(G.lovers.find(i=>i!==p.id))+'.');
  if(p.role==='soeur'||p.role==='frere'){const o=holders(p.role).filter(q=>q!==p).map(q=>q.name);if(o.length)ex.push((p.role==='soeur'?'Ta sœur : ':'Tes frères : ')+o.join(', '))}
  if(p.role==='enfant_sauvage'&&G.model&&!p.wolf)ex.push('Ton modèle : '+nm(G.model));
  if(G.enchanted.includes(p.id))ex.push('Tu as été charmé par le joueur de flûte.');
  if(p.role==='idiot'&&G.idiot)ex.push('Tu as été démasqué : tu ne votes plus.');
  return {role:p.role,team:p.wolf?'loups':R[p.role]?.team,extra:ex,alive:p.alive,name:p.name}}
function sendPriv(p){if(p&&!p.manual&&p.role)pub('p/'+p.id,privOf(p),true)}
function sendAllPriv(){G.players.forEach(sendPriv)}
function log(m){G.log.unshift(`${G.night?'N'+G.night+' · ':''}${m}`);G.log=G.log.slice(0,80)}
function sfx(k){pub('sfx',{k,id:rid(4)})}
function announce(kind,o={}){G.tv.ann=Object.assign({id:rid(6),kind},o)}
function announceBatch(kind,label,vx){const ids=G.batch.splice(0);if(!ids.length){if(kind==='mort')announce('personne',{vx:['jour-mort-personne']});return}
  if(!vx)vx=kind==='mort'?[ids.length>1?'jour-mort-plusieurs':'jour-mort-un',ids.some(i=>byId(i).cause==='chagrin d’amour')&&'jour-chagrin','jour-revele'].filter(Boolean)
    :['vote-elimine',ids.some(i=>isWolf(byId(i)))?'vote-revele-loup':'vote-revele-innocent'];
  announce(kind,{label,names:ids.map(nm),roles:ids.map(i=>R[byId(i).role]?.name||''),vx})}

/* ===================== MENEUR : RÈGLES ===================== */
function kill(id,cause){const p=byId(id);if(!p||!p.alive)return;p.alive=false;p.cause=cause;G.batch.push(id);log(`${p.name} meurt (${cause})`);
  if(isWolf(p))G.wolfDied=true;if(p.role==='chasseur')G.hunters.push(id);
  if(G.lovers?.includes(id)){const o=G.lovers.find(i=>i!==id);kill(o,'chagrin d’amour')}
  if(G.model===id){const e=aliveR('enfant_sauvage')[0];if(e&&!e.wolf){e.wolf=true;log(`${e.name} devient loup-garou`);sendPriv(e);G.players.filter(isWolf).forEach(sendPriv)}}
  sendPriv(p)}
function neighbors(p){const s=seated().filter(q=>q.alive||q===p);const i=s.indexOf(p),n=s.length;return n<2?[]:[s[(i-1+n)%n],s[(i+1)%n]].filter(q=>q!==p)}
function checkWin(){const al=alive();if(!al.length)return 'personne';const wolves=al.filter(isWolf);
  if(G.lovers){const [a,b]=G.lovers.map(byId);if(a?.alive&&b?.alive&&al.length===2)return 'amoureux'}
  const fl=al.find(p=>p.role==='joueur_flute');if(fl&&al.length>1&&al.filter(p=>p!==fl).every(p=>G.enchanted.includes(p.id)))return 'flute';
  const lb=al.find(p=>p.role==='loup_blanc');if(lb&&al.length===1)return 'loup_blanc';
  if(!wolves.length)return 'village';
  if(wolves.length>=al.length-wolves.length){if(lb&&wolves.length===1)return al.length<=2?'loup_blanc':null;return 'loups'}
  return null}
function insertAfter(steps){G.queue.splice(G.qi+1,0,...steps)}
function afterDeaths(){const hs=G.hunters.splice(0);if(hs.length){insertAfter(hs.map(id=>({k:'chasseur',id})));return}
  const w=checkWin();if(w){G.winner=w;G.queue=G.queue.slice(0,G.qi+1).concat([{k:'fin'}])}}
function startNight(){G.night++;G.nd={};const n=G.night,ks=['nuit'];
  const has=r=>aliveR(r).length>0;
  if(n===1){['chien_loup','cupidon','enfant_sauvage','soeur','frere'].forEach(r=>{if(has(r))ks.push(r)})}
  ['salvateur','voyante','renard'].forEach(r=>{if(has(r))ks.push(r)});
  ks.push('loups');['infect','grand_mechant','loup_blanc','sorciere','joueur_flute','corbeau'].forEach(r=>{if(has(r))ks.push(r)});
  ks.push('aube');insertAfter(ks.map(k=>({k})))}
function applyDawn(){const nd=G.nd,prot=nd.protect;
  if(G.rusty){const ch=byId(G.rusty);const s=seated().filter(p=>p.alive);const i=s.findIndex(p=>p.seat>ch.seat);const order=[...s.slice(Math.max(0,i)),...s.slice(0,Math.max(0,i))];const w=order.find(isWolf);if(w)kill(w.id,'épée rouillée');G.rusty=null}
  const t=nd.wolf&&byId(nd.wolf);
  if(t&&t.alive&&t.id!==prot&&!nd.saved){
    if(nd.infect){t.wolf=true;G.infectUsed=true;log(`${t.name} est infecté`);G.players.filter(isWolf).forEach(sendPriv)}
    else if(t.role==='ancien'&&!G.ancienHit){G.ancienHit=true;log(`L'ancien ${t.name} résiste aux loups`)}
    else{if(t.role==='chevalier')G.rusty=t.id;kill(t.id,'loups')}}
  if(nd.wolf2&&nd.wolf2!==prot)kill(nd.wolf2,'grand méchant loup');
  if(nd.white)kill(nd.white,'loup blanc');
  if(nd.poison)kill(nd.poison,'poison')}

/* ===================== MENEUR : DÉROULÉ ===================== */
const pick=(n,from,o={})=>Object.assign({n,from},o);
const aliveIds=(ex=[])=>alive().filter(p=>!ex.includes(p.id)).map(p=>p.id);
const roleWho=r=>aliveR(r).map(p=>p.name).join(', ');
const STEPS={
 intro:{title:()=>'Distribution des rôles',read:()=>"Bienvenue au village ! Chacun a reçu un rôle secret sur son téléphone. Regardez-le discrètement et ne le montrez à personne. Cette nuit, des loups-garous vont rôder parmi vous…",
   help:()=>{const m=G.players.filter(p=>p.manual);return 'Vérifie que chacun a vu son rôle.'+(m.length?' Joueurs sans téléphone : montre-leur leur rôle depuis l’onglet Joueurs ('+m.map(p=>p.name).join(', ')+').':'')+' Explique la règle de base : la nuit, on ferme les yeux et seuls les rôles appelés les ouvrent.'}},
 nuit:{enter(){G.tv.phase='nuit';G.tv.round=G.night;G.tv.ann=null;G.tv.sub=null;sfx('hurlement')},title:()=>'La nuit tombe',read:()=>"La nuit tombe sur le village. Tout le monde ferme les yeux et baisse la tête."+(G.night>1?" Les morts restent silencieux et gardent les yeux ouverts s'ils le souhaitent, sans rien révéler.":''),help:()=>"Attends que tout le monde ait les yeux fermés. Parle calmement, et fais un peu de bruit (tapote la table) pour couvrir les mouvements."},
 chien_loup:{title:()=>'Le chien-loup',read:()=>"Chien-loup, réveille-toi. Choisis ton camp : pouce levé pour rester fidèle au village, pouce baissé pour rejoindre les loups-garous. … Chien-loup, rendors-toi.",choice:[['village','Reste au village'],['loups','Rejoint les loups']],done(v){if(v==='loups'){const p=aliveR('chien_loup')[0];p.wolf=true;log(`${p.name} (chien-loup) rejoint les loups`);G.players.filter(isWolf).forEach(sendPriv)}}},
 cupidon:{title:()=>'Cupidon',read:()=>"Cupidon, réveille-toi. Désigne les deux joueurs qui vont tomber éperdument amoureux. … Cupidon, rendors-toi.",pick:()=>pick(2,aliveIds()),done(){G.lovers=[...sel];log(`Amoureux : ${nm(sel[0])} et ${nm(sel[1])}`);sel.forEach(i=>sendPriv(byId(i)));insertAfter([{k:'amoureux'}])}},
 amoureux:{title:()=>'Les amoureux',read:()=>"Je vais toucher la tête des deux amoureux. … Amoureux, réveillez-vous et regardez-vous. Vous gagnez ensemble ; si l'un meurt, l'autre meurt de chagrin. … Amoureux, rendormez-vous.",help:()=>`Touche discrètement la tête de ${G.lovers.map(nm).join(' et ')}. Leur téléphone l'affiche aussi.`},
 enfant_sauvage:{title:()=>"L'enfant sauvage",read:()=>"Enfant sauvage, réveille-toi. Désigne ton modèle. … Enfant sauvage, rendors-toi.",pick:()=>pick(1,aliveIds(aliveR('enfant_sauvage').map(p=>p.id))),done(){G.model=sel[0];sendPriv(aliveR('enfant_sauvage')[0]);log(`Modèle de l'enfant sauvage : ${nm(sel[0])}`)}},
 soeur:{title:()=>'Les deux sœurs',read:()=>"Les deux sœurs, réveillez-vous et reconnaissez-vous. … Les sœurs, rendormez-vous."},
 frere:{title:()=>'Les trois frères',read:()=>"Les trois frères, réveillez-vous et reconnaissez-vous. … Les frères, rendormez-vous."},
 salvateur:{title:()=>'Le salvateur',read:()=>"Salvateur, réveille-toi. Désigne le joueur que tu veux protéger cette nuit. … Salvateur, rendors-toi.",help:()=>G.lastProt?`Il ne peut pas protéger ${nm(G.lastProt)} deux nuits de suite.`:'Il peut se protéger lui-même.',pick:()=>pick(1,aliveIds(G.lastProt?[G.lastProt]:[])),done(){G.nd.protect=sel[0];G.lastProt=sel[0]}},
 voyante:{title:()=>'La voyante',read:()=>"Voyante, réveille-toi. Désigne le joueur dont tu veux connaître le rôle. … Voyante, rendors-toi.",pick:()=>pick(1,aliveIds(aliveR('voyante').map(p=>p.id))),answer:()=>{const p=byId(sel[0]);return `Montre-lui : ${p.name} est ${R[p.role].name}${p.wolf&&!WOLF_ROLES.includes(p.role)?' (passé du côté des loups)':''}`},reveal:()=>{const p=byId(sel[0]);return {name:p.name,role:p.role,team:isWolf(p)?'loups':R[p.role].team,extra:p.wolf&&!WOLF_ROLES.includes(p.role)?'Passé du côté des loups':''}},help:()=>'Touche « Montrer à la voyante » : seul le rôle choisi s’affiche en plein écran, rien d’autre. Ou mime le rôle.',done(){log(`La voyante sonde ${nm(sel[0])}`)}},
 renard:{skip:()=>!G.renardOn,title:()=>'Le renard',read:()=>"Renard, réveille-toi. Désigne un joueur : je te dirai s'il y a un loup parmi lui et ses deux voisins. … Renard, rendors-toi.",pick:()=>pick(1,aliveIds()),
   answer:()=>{const p=byId(sel[0]);const grp=[p,...neighbors(p)];const w=grp.some(isWolf);tmp.renard=w;return `${grp.map(q=>q.name).join(', ')} : ${w?'OUI, il y a au moins un loup (hoche la tête)':'NON, aucun loup (secoue la tête). Le renard perd son flair.'}`},done(){if(!tmp.renard){G.renardOn=false;log('Le renard perd son flair')}}},
 loups:{title:()=>'Les loups-garous',read:()=>"Loups-garous, réveillez-vous. Mettez-vous d'accord en silence et désignez votre victime. … Loups-garous, rendormez-vous.",who:()=>alive().filter(isWolf).map(p=>p.name).join(', '),
   help:()=>(aliveR('petite_fille').length?'La petite fille peut espionner : si tu la vois, rien n’est automatique, à toi de juger. ':'')+'Attends un accord clair (ils pointent tous la même personne).',pick:()=>pick(1,aliveIds(alive().filter(isWolf).map(p=>p.id))),done(){G.nd.wolf=sel[0];log(`Les loups visent ${nm(sel[0])}`);sfx('meute')}},
 infect:{skip:()=>G.infectUsed||!G.nd.wolf,title:()=>'Infect père des loups',read:()=>"Infect père des loups, veux-tu transformer la victime en loup-garou ? Pouce levé pour oui, baissé pour non.",help:()=>`Victime : ${nm(G.nd.wolf)}. Pouvoir utilisable une seule fois.`,choice:[['non','Non, elle sera dévorée'],['oui','Oui, infecter']],done(v){G.nd.infect=v==='oui'}},
 grand_mechant:{skip:()=>G.wolfDied,title:()=>'Le grand méchant loup',read:()=>"Grand méchant loup, reste éveillé. Désigne une seconde victime. … Rendors-toi.",pick:()=>pick(1,aliveIds([...alive().filter(isWolf).map(p=>p.id),G.nd.wolf].filter(Boolean))),done(){G.nd.wolf2=sel[0]}},
 loup_blanc:{skip:()=>G.night%2===1,title:()=>'Le loup blanc',read:()=>"Loup blanc, réveille-toi. Veux-tu dévorer un autre loup ? Désigne-le, ou fais non de la tête. … Rendors-toi.",pick:()=>pick(1,alive().filter(p=>isWolf(p)&&p.role!=='loup_blanc').map(p=>p.id),{opt:'Ne dévore personne'}),done(){G.nd.white=sel[0]||null}},
 sorciere:{title:()=>'La sorcière',read:()=>"Sorcière, réveille-toi. Voici la victime de cette nuit (montre-la du doigt). Veux-tu utiliser ta potion de vie pour la sauver ? … Veux-tu utiliser ta potion de mort ? … Sorcière, rendors-toi.",
   help:()=>{const v=G.nd.wolf&&!G.nd.infect?nm(G.nd.wolf):null;return (v?`Victime des loups : ${v}. `:'Pas de victime à montrer cette nuit. ')+(G.pot.life?'Potion de vie disponible. ':'Potion de vie déjà utilisée. ')+(G.pot.death?'Potion de mort disponible.':'Potion de mort déjà utilisée.')+(!G.pot.life&&!G.pot.death?' Elle n’a plus rien : appelle-la quand même pour ne rien trahir.':'')},
   toggle:()=>G.pot.life&&G.nd.wolf&&!G.nd.infect?`Sauver ${nm(G.nd.wolf)} (potion de vie)`:null,
   pick:()=>G.pot.death?pick(1,aliveIds(aliveR('sorciere').map(p=>p.id)),{opt:'Pas de poison',label:'Potion de mort (facultatif) :',free:true}):null,
   done(){if(tmp.toggle){G.nd.saved=true;G.pot.life=false;log(`La sorcière sauve ${nm(G.nd.wolf)}`)}if(sel[0]){G.nd.poison=sel[0];G.pot.death=false;log(`La sorcière empoisonne ${nm(sel[0])}`)}}},
 joueur_flute:{title:()=>'Le joueur de flûte',read:()=>"Joueur de flûte, réveille-toi. Désigne deux joueurs que tu veux charmer. … Rendors-toi.",pick:()=>{const ex=[...G.enchanted,...aliveR('joueur_flute').map(p=>p.id)];const f=aliveIds(ex);return f.length?pick(Math.min(2,f.length),f):null},
   done(){if(!sel.length)return;G.enchanted.push(...sel);sel.forEach(i=>sendPriv(byId(i)));insertAfter([{k:'charmes'}])}},
 charmes:{title:()=>'Les charmés',read:()=>"Je vais toucher la tête des joueurs charmés. … Charmés, réveillez-vous et reconnaissez-vous. … Rendormez-vous.",help:()=>`Charmés en tout : ${G.enchanted.filter(i=>byId(i).alive).map(nm).join(', ')}.`},
 corbeau:{title:()=>'Le corbeau',read:()=>"Corbeau, réveille-toi. Veux-tu désigner un joueur qui aura deux voix contre lui demain ? … Rendors-toi.",pick:()=>pick(1,aliveIds(),{opt:'Personne'}),done(){G.corbeau=sel[0]||null}},
 aube:{title:()=>'Le village se réveille',read:()=>{const d=previewDawn();return "Le soleil se lève sur le village. Tout le monde ouvre les yeux… "+(d.length?`Hélas, cette nuit, ${list(d)} ${d.length>1?'ont été retrouvés morts':'a été retrouvé mort'}.`:'Miracle : personne n’est mort cette nuit !')},
   help:()=>'Appuie sur « Suivant » : l’écran annonce les morts et révèle leur rôle.'+(G.ancienHit&&G.nd.wolf&&byId(G.nd.wolf)?.role==='ancien'?' (L’ancien a résisté.)':''),
   done(){applyDawn();G.tv.phase='jour';announceBatch('mort');const steps=[];if(aliveR('montreur').length)steps.push({k:'montreur'});steps.push({k:'debat'},{k:'vote'});insertAfter(steps);afterDeaths()}},
 montreur:{title:()=>"Le montreur d'ours",read:()=>{const g=grogne();return g?"Le montreur d'ours se promène avec son ours… et l'ours grogne ! Un loup est assis à côté de lui.":"Le montreur d'ours se promène avec son ours… L'ours reste calme."},enter(){if(grogne()){sfx('ours');announce('msg',{text:"L'ours grogne !",small:"Un loup est voisin du montreur d'ours",vx:['jour-ours-grogne']})}}},
 debat:{enter(){G.tv.phase='jour';G.tv.sub=null},title:()=>'Le débat',read:()=>"Villageois, vous avez quelques minutes pour débattre. Qui vous semble suspect ? Défendez-vous, accusez, convainquez !",help:()=>'Lance un minuteur ci-dessous. Les morts ne parlent plus.'+(G.corbeau&&byId(G.corbeau)?.alive?` Rappelle que ${nm(G.corbeau)} a 2 voix contre lui (corbeau).`:''),timer:true},
 vote:{enter(){G.tv.phase='vote';G.tv.round=G.night;G.tv.sub=G.corbeau&&byId(G.corbeau)?.alive?`${nm(G.corbeau)} part avec 2 voix (corbeau)`:null;G.tv.ann=null},title:()=>'Le vote',read:()=>"L'heure du vote est venue. À trois, chacun pointe du doigt le joueur qu'il veut éliminer. Un, deux, trois !",
   help:()=>'Compte les voix et désigne l’éliminé.'+(G.corbeau&&byId(G.corbeau)?.alive?` +2 voix contre ${nm(G.corbeau)}.`:'')+(G.idiot?' L’idiot démasqué ne vote plus.':'')+(aliveR('bouc').length?' Égalité : le bouc émissaire meurt.':' Égalité : personne ne meurt (ou revote, à toi de voir).'),
   pick:()=>pick(1,aliveIds(),{opt:'Égalité / personne'}),done(){const id=sel[0];G.corbeau=null;let next=[];
     if(!id){const b=aliveR('bouc')[0];if(b){kill(b.id,'bouc émissaire');announceBatch('vote','Égalité : le bouc émissaire est sacrifié',['vote-bouc'])}else announce('msg',{text:'Égalité',small:'Personne n’est éliminé aujourd’hui',vx:['vote-egalite']})}
     else{const p=byId(id);
       if(p.role==='idiot'&&!G.idiot){G.idiot=true;sendPriv(p);announce('msg',{text:`${p.name} est l'idiot du village`,small:'Il est épargné, mais ne votera plus',vx:['vote-idiot']});log(`${p.name} (idiot) épargné`)}
       else if(p.role==='ange'&&G.firstVote){kill(id,'vote');announceBatch('vote');G.winner='ange';G.queue=G.queue.slice(0,G.qi+1).concat([{k:'fin'}]);G.firstVote=false;return}
       else{kill(id,'vote');announceBatch('vote');if(aliveR('servante').length&&p.role!=='servante')next.push({k:'servante',id})}}
     G.firstVote=false;next.push({k:'crepuscule'});insertAfter(next);afterDeaths()}},
 servante:{title:()=>'La servante dévouée',read:s=>`Servante dévouée, veux-tu révéler ta carte et prendre le rôle de ${nm(s.id)} ?`,help:s=>`Rôle de ${nm(s.id)} : ${R[byId(s.id).role].name}. Si oui, elle le reçoit sur son téléphone.`,choice:[['non','Non'],['oui','Oui, elle prend le rôle']],
   done(v,s){if(v==='oui'){const sv=aliveR('servante')[0];sv.role=byId(s.id).role;sv.wolf=byId(s.id).wolf;sendPriv(sv);announce('msg',{text:`${sv.name} était la servante dévouée`,small:'Elle reprend le rôle du disparu',vx:['vote-servante-oui']});log(`${sv.name} devient ${R[sv.role].name}`)}}},
 chasseur:{title:s=>`Le chasseur : ${nm(s.id)}`,read:s=>`${nm(s.id)}, tu étais chasseur. Avant de rendre l'âme, tu tires une dernière balle. Désigne ta cible !`,pick:()=>pick(1,aliveIds()),done(){kill(sel[0],'balle du chasseur');announceBatch('mort','Le chasseur a tiré',['jour-chasseur-tir']);afterDeaths()}},
 crepuscule:{title:()=>'Le soir tombe',read:()=>"Le soleil se couche sur le village. Chacun rentre chez soi…",help:()=>'Appuie sur « Suivant » pour commencer la nuit.',done(){startNight()}},
 fin:{enter(){G.phase='end';sendAllPriv()},title:()=>'Fin de la partie',read:()=>WIN[G.winner]||'',help:()=>'L’écran révèle tous les rôles. Tu peux relancer une partie avec les mêmes joueurs.',last:true}
};
function grogne(){const m=aliveR('montreur')[0];return !!m&&neighbors(m).some(isWolf)}
function previewDawn(){const snap=JSON.stringify(G);const sp=sendPriv;sendPriv=()=>{};try{applyDawn();return G.batch.map(nm)}finally{G=JSON.parse(snap);sendPriv=sp}}
function cur(){return G.queue[G.qi]}
function enterStep(){let s=cur();while(s&&STEPS[s.k]?.skip?.(s)){G.qi++;s=cur()}if(s&&STEPS[s.k].enter)STEPS[s.k].enter(s);sel=[];tmp={};save();renderGM()}
/* voix du conteur sur l'écran TV : « Suivant » attend la fin de la réplique de l'étape en cours (barre de progression) */
let VXS=null,vxHold=0,vxSkip=-1,gmCanNext=true,gmSpoken={si:-1,seq:0,lines:[]};
/* texte du meneur = réplique exacte que dit le conteur sur la TV, affichée quand la voix démarre (sinon texte de l'étape) */
function vxLine(d){if(!d.seq||d.seq===gmSpoken.seq)return;gmSpoken.seq=d.seq;const l=d.f?(typeof VX_TXT!=='undefined'&&VX_TXT[d.f]):d.txt;if(!l)return;
  if(d.si!==gmSpoken.si)gmSpoken={si:d.si,seq:d.seq,lines:[]};if(gmSpoken.lines[gmSpoken.lines.length-1]!==l)gmSpoken.lines.push(l);
  const r=$('#readTxt');if(r&&G&&d.si===G.qi)r.outerHTML=readBlock()}
function readBlock(def){const live=G&&gmSpoken.si===G.qi&&gmSpoken.lines.length;if(!live)return `<div class="read" id="readTxt">${esc(def||'')}</div>`;
  const ls=gmSpoken.lines,n=ls.length;return `<div class="read live" id="readTxt">${ls.map((l,i)=>`<p class="${i<n-1?'past':''}">${esc(l)}</p>`).join('')}</div>`}
function vxBlock(){if(!G||G.phase!=='game'||vxSkip===G.qi)return false;const n=Date.now();if(n<vxHold)return true;return !!(VXS&&VXS.busy&&VXS.si===G.qi&&n-VXS.at<4000)}
function updVx(){const b=$('#vxBar');if(!b)return;const on=vxBlock(),nx=$('#next');if(nx)nx.disabled=!(gmCanNext&&!on);
  if(!on){b.innerHTML='';return}const st=VXS||{},d=+st.d||0,t=Math.min(d,+st.t||0),pc=d?Math.round(t/d*100):0;
  b.innerHTML=`<div class="vxl"><span>${d?`Le conteur parle… ${Math.ceil(d-t)} s`:'Le conteur va parler…'}</span><button data-vxskip="1">Ne pas attendre</button></div><div class="vxp${d?'':' wait'}"><i style="width:${pc}%"></i></div>`}
function nextStep(){if(VXS&&Date.now()-VXS.at<600000)vxHold=Date.now()+1500;const s=cur(),d=STEPS[s.k];hist.push(JSON.stringify(G));if(hist.length>40)hist.shift();
  if(d.done)d.done(tmp.choice,s);if(G.queue[G.qi]===s||true)G.qi++;sendAllPriv();enterStep()}
function prevStep(){if(!hist.length)return;G=JSON.parse(hist.pop());sel=[];tmp={};sendAllPriv();save();renderGM()}

/* ===================== MENEUR : COMPOSITION ===================== */
function recommend(n){const c={};const w=n<=5?1:n<=8?2:n<=12?3:n<=16?4:5;c.loup=w;let left=n-w;
  for(const [r,min] of [['voyante',4],['sorciere',6],['chasseur',7],['cupidon',8],['salvateur',9],['petite_fille',10],['ancien',11],['idiot',12],['renard',13],['corbeau',14],['montreur',15],['bouc',16]]){if(n>=min&&left>0){c[r]=1;left--}}
  if(left>0)c.villageois=left;return c}
const compTotal=()=>Object.values(G.comp).reduce((a,b)=>a+b,0);
function launch(){const cards=[];for(const [r,k] of Object.entries(G.comp))for(let i=0;i<k;i++)cards.push(r);
  for(let i=cards.length-1;i>0;i--){const j=crypto.getRandomValues(new Uint32Array(1))[0]%(i+1);[cards[i],cards[j]]=[cards[j],cards[i]]}
  G.players.forEach((p,i)=>{p.role=cards[i];p.alive=true;p.wolf=false});G.phase='game';G.queue=[{k:'intro'}];G.qi=0;log('Rôles distribués');sendAllPriv();hist=[];
  G.tv.ann={id:rid(6),kind:'msg',text:'Regardez votre rôle',small:'En secret, sur votre téléphone',vx:['debut-roles']};G.tv.phase='nuit';G.tv.round=1;enterStep()}
STEPS.intro.done=()=>{startNight()};
function resetGame(){const keep=G.players.map((p,i)=>({id:p.id,name:p.name,seat:i,alive:true,role:null,manual:p.manual}));const comp=G.comp,tv=G.tv;G=freshGame();G.players=keep;G.comp=comp;G.tv=Object.assign(tv,{ann:null,phase:'nuit',round:0,timerEnd:0});hist=[];
  keep.forEach(p=>{if(!p.manual)pub('p/'+p.id,{role:null,waiting:true,name:p.name},true)});save();renderGM()}

/* ===================== MENEUR : INTERFACE ===================== */
async function startGM(){show('v-gm');LS.set('last',link('gm'));G=LS.get('gm_'+NET.gid,null)||freshGame();AUD.voice=true;
  sub('vx',d=>{if(d&&typeof d==='object'){VXS=Object.assign(d,{at:Date.now()});vxLine(d);updVx()}});setInterval(updVx,400);
  sub('j/+',(d,s)=>{const pid=s.slice(2);if(!d||!d.name)return;const name=String(d.name).trim().slice(0,24);let p=byId(pid);
    if(p){if(p.name!==name){p.name=name;save();renderGM()}return}
    if(G.phase!=='lobby'){return}
    G.players.push({id:pid,name,seat:G.players.length?Math.max(...G.players.map(q=>q.seat))+1:0,alive:true,role:null});toast(name+' a rejoint la partie');save();renderGM()});
  $('#gmTabs').onclick=e=>{const b=e.target.closest('[data-tab]');if(!b)return;tab=b.dataset.tab;$$('#gmTabs button').forEach(x=>x.classList.toggle('on',x===b));renderGM();scrollTo(0,0)};
  renderGM();await netStart();save();shareCode();if(G.phase!=='lobby')sendAllPriv();
  setInterval(()=>{if(G.tv.timerEnd){if(Date.now()>G.tv.timerEnd){G.tv.timerEnd=0;save()}else publishPub();const t=$('#gmTimer');if(t)t.textContent=timerTxt()}},1000)}
function timerTxt(){const l=G.tv.timerEnd?Math.max(0,Math.ceil((G.tv.timerEnd-Date.now())/1000)):0;return l?`Il reste ${Math.floor(l/60)}:${String(l%60).padStart(2,'0')}`:'Aucun minuteur'}
function timerBtns(){return `<div class="row">${[1,2,3,5].map(m=>`<button data-timer="${m*60}">${m} min</button>`).join('')}<button data-timer="0">Stop</button></div><p class="note" id="gmTimer">${timerTxt()}</p>`}
function renderGM(){const m=$('#gmMain');if(!G)return;
  if(tab==='joueurs')m.innerHTML=renderPlayers();else if(tab==='ambiance')m.innerHTML=renderAmbiance();else m.innerHTML=G.phase==='lobby'?renderSetup():renderStep()}
function renderSetup(){const n=G.players.length,t=compTotal(),wolves=Object.entries(G.comp).filter(([r])=>WOLF_ROLES.includes(r)).reduce((a,[,k])=>a+k,0);
  const ok=n>=4&&t===n&&wolves>0;const camp=(team,label,color)=>`<p class="camp"><i style="background:${color}"></i>${label}</p>`+ROLES.filter(r=>r.team===team).map(r=>{const c=G.comp[r.id]||0;return `<div class="rl"><div><b>${esc(r.name)}</b><span>${esc(r.gm)}</span></div><div class="cnt"><button data-cm="${r.id}" aria-label="Retirer ${esc(r.name)}" ${c?'':'disabled'}>−</button><output>${c}</output><button data-cp="${r.id}" aria-label="Ajouter ${esc(r.name)}" ${c>=r.max?'disabled':''}>+</button></div></div>`}).join('');
  return `<div class="sec"><h2>Joueurs <small>${n} inscrit${n>1?'s':''}</small></h2>
    <p class="help">Les joueurs scannent le QR code affiché sur l'écran, ou vont sur ${esc(location.host||'g4rou.m4nu.fr')} et tapent le code de la partie. Aucune inscription.</p>
    <p class="gmCodeLine">Code de la partie : <b id="gmCode">${esc(NET.code||'…')}</b></p>
    <div>${seated().map(p=>`<div class="plr"><span class="seat">${p.seat+1}</span><span class="nm">${esc(p.name)}${p.manual?' <span class="tag t-village">sans tél.</span>':''}</span><div class="acts"><button data-rm="${esc(p.id)}" aria-label="Retirer ${esc(p.name)}">Retirer</button></div></div>`).join('')||'<p class="note">En attente des joueurs…</p>'}</div>
    <div class="row" style="margin-top:8px"><input type="text" id="manName" placeholder="Joueur sans téléphone" maxlength="24" aria-label="Nom du joueur sans téléphone"><button id="manAdd">Ajouter</button></div></div>
   <div class="sec"><h2>Composition</h2><div class="total"><div class="bar ${ok?'ok':t!==n?'bad':''}"><span>${t} carte${t>1?'s':''} pour ${n} joueur${n>1?'s':''}</span><span>${ok?'Prêt':t<n?`Ajoute ${n-t}`:t>n?`Retire ${t-n}`:n<4?'4 joueurs minimum':'Il faut un loup'}</span></div></div>
    <div class="row" style="margin-top:8px"><button class="gold" id="reco" ${n<4?'disabled':''}>Composition conseillée pour ${n}</button><button id="clearComp">Tout retirer</button></div>
    ${camp('loups','Camp des loups','var(--wolf)')}${camp('village','Camp du village','var(--vil)')}${camp('solo','Rôles solitaires','var(--solo)')}</div>
   <button class="red wide" style="min-height:60px;font-size:18px" id="launch" ${ok?'':'disabled'}>Distribuer les rôles et commencer</button>
   <p class="note">Une fois lancée, plus personne ne peut rejoindre. Chaque joueur reçoit son rôle en secret sur son téléphone.</p>`}
function renderStep(){const s=cur();if(!s)return '<p>…</p>';const d=STEPS[s.k];const pk=d.pick?.(s);const tg=d.toggle?.(s);const ans=d.answer&&sel.length===(pk?.n||1)?d.answer(s):'';
  const isNight=!['debat','vote','montreur','aube','crepuscule','intro','fin','servante','chasseur'].includes(s.k)||s.k==='aube';
  const remain=G.queue.slice(G.qi).filter(x=>!STEPS[x.k].skip?.(x));const doneN=G.queue.slice(0,G.qi).length;
  const kicker=G.phase==='end'?'Partie terminée':s.k==='intro'?'Avant la première nuit':isNight?`Nuit ${G.night}`:`Jour ${G.night}`;
  const who=d.who?d.who(s):(holders(s.k).length&&s.k!=='chasseur'?roleWho(s.k):'');
  const canNext=d.choice?!!tmp.choice:pk?(pk.free||sel.length===pk.n||(!!pk.opt&&!!tmp.none)):true;gmCanNext=canNext;
  let input='';
  if(tg)input+=`<label class="ck"><input type="checkbox" id="tgl" ${tmp.toggle?'checked':''}> ${esc(tg)}</label>`;
  if(pk)input+=`${pk.label?`<p class="help">${esc(pk.label)}</p>`:''}<div class="picks">${pk.from.map(id=>{const p=byId(id);return `<button data-pk="${esc(id)}" class="${sel.includes(id)?'sel':''}">${esc(p.name)}<small>${esc(R[p.role]?.name||'')}</small></button>`}).join('')}${pk.opt?`<button data-pk="" class="${tmp.none||(pk.free&&!sel.length)?'sel':''}">${esc(pk.opt)}</button>`:''}</div>`;
  if(d.choice)input+=`<div class="grid2">${d.choice.map(([v,l])=>`<button data-ch="${v}" class="${tmp.choice===v?'on gold':''}">${esc(l)}</button>`).join('')}</div>`;
  if(d.timer)input+=timerBtns();
  return `<div class="sec step"><p class="kicker">${esc(kicker)}</p><div class="prog">${G.queue.slice(Math.max(0,G.qi-6),G.qi+8).map((x,i)=>`<i class="${i+Math.max(0,G.qi-6)<=G.qi?'done':''}"></i>`).join('')}</div>
    <h2>${esc(d.title(s))}</h2>${who?`<p class="who">Joué par : <b>${esc(who)}</b></p>`:''}
    ${readBlock(d.read(s))}${d.help?`<p class="help">${esc(d.help(s))}</p>`:''}${input}${ans?`<div class="answer">${esc(ans)}</div>`:''}${ans&&d.reveal?`<button class="red wide" data-rv="step" style="min-height:56px;font-size:18px">Montrer à la voyante</button>`:''}
    ${G.phase==='game'?`<button class="wide" id="vxReplay">Rejouer la voix du conteur</button>`:''}<div id="vxBar" class="vxbar"></div><div class="navBtns"><button id="prev" ${hist.length?'':'disabled'} aria-label="Étape précédente">Retour</button>${d.last?`<button class="gold" id="again">Nouvelle partie, mêmes joueurs</button>`:`<button class="gold" id="next" ${canNext&&!vxBlock()?'':'disabled'}>Suivant</button>`}</div></div>
    ${linksBox()}${G.phase!=='end'?`<p class="note">Étape ${doneN+1} de la partie. « Retour » annule la dernière étape si tu t'es trompé.</p>`:''}`}
/* liens secrets de la partie, rappelés au meneur : amoureux de Cupidon, modèle de l'enfant sauvage, joueurs charmés */
function linksBox(){if(!G||G.phase==='lobby')return '';const who=id=>{const p=byId(id);return p?`<span class="${p.alive?'':'gone'}">${esc(p.name)}</span>`:'?'};const rows=[];
  if(G.lovers?.length===2)rows.push(`<p class="lk love"><b>Amoureux (Cupidon)</b>${who(G.lovers[0])}<i aria-hidden="true">♥</i>${who(G.lovers[1])}</p>`);
  if(G.model){const e=G.players.find(p=>p.role==='enfant_sauvage');rows.push(`<p class="lk"><b>Modèle de l'enfant sauvage</b>${e?who(e.id)+' → ':''}${who(G.model)}</p>`)}
  if(G.enchanted?.length)rows.push(`<p class="lk"><b>Charmés (flûte)</b>${G.enchanted.map(who).join(', ')}</p>`);
  return rows.length?`<div class="sec links"><h2>Liens secrets</h2>${rows.join('')}</div>`:''}
function renderPlayers(){const g=G.phase!=='lobby';return `${linksBox()}<div class="sec"><h2>Joueurs <small>${alive().length} en vie / ${G.players.length}</small></h2>
  <p class="help">L'ordre correspond à la place autour de la table (utile pour le renard, le montreur d'ours, le chevalier). Ajuste-le avec les flèches.</p>
  ${seated().map(p=>{const r=R[p.role];const team=p.wolf?'loups':r?.team;const flags=[G.lovers?.includes(p.id)?'♥ amoureux de '+nm(G.lovers.find(i=>i!==p.id)):'',G.enchanted.includes(p.id)?'charmé':'',p.wolf&&!WOLF_ROLES.includes(p.role)?'loup':''].filter(Boolean);
    return `<div class="plr ${p.alive?'':'dead'}"><span class="seat">${p.seat+1}</span><span class="nm">${esc(p.name)}${g&&r?` <span class="tag t-${team}">${esc(r.name)}</span>`:''}<span class="rn">${p.alive?'':'Mort · '+esc(p.cause||'')} ${flags.map(esc).join(' · ')}</span></span>
    <div class="acts"><button data-up="${esc(p.id)}" aria-label="Monter">↑</button><button data-dn="${esc(p.id)}" aria-label="Descendre">↓</button>${g?`<button data-tk="${esc(p.id)}">${p.alive?'Tuer':'Ranimer'}</button>`:''}</div></div>
    ${g&&p.manual?`<button data-rv="${esc(p.id)}" style="font-size:14px;color:var(--gold);min-height:40px;margin:4px 0 8px">Montrer son rôle à ${esc(p.name)}</button>`:''}`}).join('')}</div>
  ${g?`<div class="sec"><h2>Journal</h2><ul class="log">${G.log.map(l=>`<li>${esc(l)}</li>`).join('')}</ul></div>`:''}`}
function renderAmbiance(){const t=G.tv;return `<div class="sec"><h2>Écran</h2><div class="grid3">${['nuit','jour','vote'].map(p=>`<button data-ph="${p}" class="${t.phase===p?'on':''}">${p==='nuit'?'Nuit':p==='jour'?'Jour':'Vote'}</button>`).join('')}</div><p class="note">Le déroulé change la phase tout seul ; ces boutons servent à corriger.</p></div>
  <div class="sec"><h2>Sons</h2><div class="pad">${[['hurlement','Hurlement'],['meute','Meute'],['glas','Glas'],['coeur','Cœur battant'],['orage','Orage'],['carillon','Carillon']].map(([k,l])=>`<button data-sfx="${k}">${l}</button>`).join('')}</div>
   <div class="row" style="margin-top:10px"><label class="ck"><input type="checkbox" id="mus" ${t.music?'checked':''}> Musique</label><input type="range" id="vol" min="0" max="100" value="${t.vol}" aria-label="Volume"><label class="ck"><input type="checkbox" id="voi" ${t.voice?'checked':''}> Voix</label></div></div>
  <div class="sec"><h2>Minuteur</h2>${timerBtns()}</div>
  <div class="sec"><h2>Message à l'écran</h2><div class="row"><input type="text" id="msg" maxlength="80" placeholder="Ex. : Silence dans le village !" aria-label="Message"><button class="gold" id="msgGo">Afficher</button></div><div class="row" style="margin-top:8px"><button id="annHide">Masquer l'annonce</button></div></div>
  <div class="sec"><h2>Partie</h2><p class="gmCodeLine">Code de la partie : <b id="gmCode">${esc(NET.code||'…')}</b></p><p class="help">Lien meneur (pour reprendre sur un autre appareil) et lien de l'écran :</p><div class="row"><button id="cpGm">Copier le lien meneur</button><button id="cpTv">Copier le lien écran</button></div>
   <div class="row" style="margin-top:8px"><button id="openTv">Ouvrir l'écran de la veillée</button><button id="openRoles">Voir les rôles de la partie</button></div>
   <details><summary style="cursor:pointer;color:var(--gold);min-height:44px;display:flex;align-items:center">Continuer sur un autre appareil (QR code du meneur)</summary><div class="qrInline">${qrSvg(link('gm'))}</div><p class="note" style="text-align:center">Ce QR code donne le contrôle de la partie : ne le montre pas aux joueurs.</p></details>
   ${G.phase!=='lobby'?`<button class="wide" id="restart" style="margin-top:8px">Arrêter et revenir à la composition</button>`:''}</div>`}
function showReveal(o){const r=R[o.role]||{name:o.role,desc:''};const el=document.createElement('div');el.id='reveal';el.setAttribute('role','dialog');el.setAttribute('aria-label','Rôle à montrer');
  el.innerHTML=`<div class="roleCard shown ${esc(o.team||r.team)}">${EMB[o.team||r.team]||''}<p class="rplayer">${esc(o.name)}</p><p class="rname">${esc(r.name)}</p>${o.desc?`<p class="rdesc">${esc(r.desc)}</p>`:''}${o.extra?`<p class="extra">${esc(o.extra)}</p>`:''}</div><p class="note">Touche l’écran pour fermer</p>`;
  el.onclick=()=>el.remove();document.body.appendChild(el)}
document.addEventListener('click',e=>{const rv=e.target.closest('[data-rv]');if(rv&&G){e.stopImmediatePropagation();if(rv.dataset.rv==='step'){const d=STEPS[cur().k];if(d.reveal)showReveal(d.reveal(cur()))}else{const p=byId(rv.dataset.rv);if(p)showReveal({name:p.name,role:p.role,team:isWolf(p)?'loups':R[p.role]?.team,desc:true})}}},true);
document.addEventListener('click',e=>{if(!G||!$('#v-gm').classList.contains('on'))return;const b=e.target.closest('button');if(!b)return;const ds=b.dataset;
  if(ds.cp){const r=R[ds.cp];G.comp[ds.cp]=Math.min(r.max,(G.comp[ds.cp]||0)+(r.pack&&!G.comp[ds.cp]?r.pack:1));save();renderGM();return}
  if(ds.cm){const r=R[ds.cm];G.comp[ds.cm]=Math.max(0,(G.comp[ds.cm]||0)-(r.pack&&G.comp[ds.cm]<=r.pack?r.pack:1));if(!G.comp[ds.cm])delete G.comp[ds.cm];save();renderGM();return}
  if(b.id==='reco'){G.comp=recommend(G.players.length);save();renderGM();return}
  if(b.id==='clearComp'){G.comp={};save();renderGM();return}
  if(ds.rm!=null){G.players=G.players.filter(p=>p.id!==ds.rm);seated().forEach((p,i)=>p.seat=i);NET.client?.publish(topic('j/'+ds.rm),'',{retain:true,qos:1});save();renderGM();return}
  if(b.id==='manAdd'){const v=$('#manName').value.trim().slice(0,24);if(!v)return;G.players.push({id:'m'+rid(8),name:v,seat:G.players.length,alive:true,role:null,manual:true});save();renderGM();return}
  if(b.id==='launch'){launch();return}
  if(ds.up||ds.dn){const s=seated(),i=s.findIndex(p=>p.id===(ds.up||ds.dn)),j=ds.up?i-1:i+1;if(j<0||j>=s.length)return;[s[i].seat,s[j].seat]=[s[j].seat,s[i].seat];save();renderGM();return}
  if(ds.tk){const p=byId(ds.tk);if(p.alive){kill(p.id,'meneur');G.batch=[];G.hunters=[]}else{p.alive=true;sendPriv(p)}save();renderGM();return}
  if(ds.pk!=null){const s=cur(),pk=STEPS[s.k].pick(s);if(ds.pk===''){sel=[];tmp.none=true}else{tmp.none=false;if(sel.includes(ds.pk))sel=sel.filter(x=>x!==ds.pk);else{sel.push(ds.pk);if(sel.length>pk.n)sel.shift()}}renderGM();return}
  if(ds.ch){tmp.choice=ds.ch;renderGM();return}
  if(b.id==='vxReplay'){pub('vxr',{id:rid(6)});toast('Le conteur répète sur l’écran');return}
  if(b.dataset.vxskip){vxSkip=G.qi;vxHold=0;updVx();return}
  if(b.id==='next'){nextStep();scrollTo(0,0);return}
  if(b.id==='prev'){prevStep();return}
  if(b.id==='again'){resetGame();return}
  if(ds.timer!=null){const s=+ds.timer;G.tv.timerEnd=s?Date.now()+s*1000:0;save();renderGM();return}
  if(ds.ph){G.tv.phase=ds.ph;save();renderGM();return}
  if(ds.sfx){sfx(ds.sfx);return}
  if(b.id==='msgGo'){const v=$('#msg').value.trim();if(v){announce('msg',{text:v});save();$('#msg').value=''}return}
  if(b.id==='annHide'){G.tv.ann=null;save();return}
  if(b.id==='openTv'||b.id==='openRoles'){window.open(link(b.id==='openTv'?'tv':'roles'),'_blank');return}
  if(b.id==='cpGm'||b.id==='cpTv'){const l=link(b.id==='cpGm'?'gm':'tv');navigator.clipboard?.writeText(l).then(()=>toast('Lien copié'),()=>toast(l));return}
  if(b.id==='restart'){if(b.dataset.arm){resetGame();return}b.dataset.arm=1;b.textContent='Touche encore pour confirmer';setTimeout(()=>{b.textContent='Arrêter et revenir à la composition';delete b.dataset.arm},4000);return}
});
document.addEventListener('change',e=>{if(!G)return;const t=e.target;if(t.id==='tgl'){tmp.toggle=t.checked;renderGM()}if(t.id==='mus'){G.tv.music=t.checked;save()}if(t.id==='voi'){G.tv.voice=t.checked;save()}if(t.id==='vol'){G.tv.vol=+t.value;save()}});
document.addEventListener('keydown',e=>{if(e.key==='Enter'&&e.target.id==='manName')$('#manAdd').click();if(e.key==='Enter'&&e.target.id==='msg')$('#msgGo').click()});

/* ===================== JOUEUR ===================== */
let ME=null,PRIV=null,shown=false,hideT;
const EMB={loups:'<svg class="emb" viewBox="0 0 100 100" style="color:var(--wolf)"><path fill="currentColor" d="M18 12 L38 34 L50 30 L62 34 L82 12 L80 50 L70 70 L58 88 L50 92 L42 88 L30 70 L20 50Z"/><path d="M33 52 L44 56 L33 58Z M67 52 L56 56 L67 58Z" fill="#e7b24a" stroke="#1b1813" stroke-width="1.5"/><path d="M44 78 L50 84 L56 78" fill="none" stroke="#1b1813" stroke-width="3"/><path d="M26 24 L34 38 L30 40Z M74 24 L66 38 L70 40Z" fill="#1b1813" opacity=".55"/></svg>',
 village:'<svg class="emb" viewBox="0 0 100 100" style="color:var(--vil)"><path fill="currentColor" d="M12 52 L50 18 L88 52 L80 52 L80 88 L20 88 L20 52Z"/><path d="M30 44 L50 26 L70 44" fill="none" stroke="#1b1813" stroke-width="2" stroke-dasharray="4 4"/><rect x="43" y="62" width="14" height="26" fill="#1b1813"/><rect x="27" y="58" width="10" height="10" fill="#e7b24a" stroke="#1b1813" stroke-width="2"/><rect x="63" y="58" width="10" height="10" fill="#e7b24a" stroke="#1b1813" stroke-width="2"/><rect x="66" y="22" width="7" height="16" fill="currentColor"/></svg>',
 solo:'<svg class="emb" viewBox="0 0 100 100" style="color:var(--solo)"><path fill="currentColor" d="M60 12 A38 38 0 1 0 88 66 A30 30 0 1 1 60 12Z"/><path d="M70 30 l3 8 8 0 -6 5 2 8 -7 -5 -7 5 2 -8 -6 -5 8 0z" fill="#e7b24a" stroke="#1b1813" stroke-width="1.5"/></svg>'};
const BACK='<svg class="back" viewBox="0 0 100 100" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="3"><circle cx="50" cy="50" r="40"/><circle cx="50" cy="50" r="30" stroke-dasharray="3 5"/><path d="M50 22 A28 28 0 1 0 74 64 A22 22 0 1 1 50 22Z" fill="currentColor"/></svg>';
async function startPlayer(){show('v-pl');ME=LS.get('me_'+NET.gid,null);renderPl();
  await netStart();if(ME){sub('p/'+ME.pid,d=>{PRIV=d;renderPl()});pub('j/'+ME.pid,{pid:ME.pid,name:ME.name},true)}
  sub('pub',d=>{P=d;renderPl()})}
function renderPl(){const m=$('#plMain');
  if(!ME){m.innerHTML=`<p class="kick" style="color:var(--gold)">La veillée des loups</p><h1 class="lockup"><img class="logo" src="brand/m4nu-g4rou-symbole.png" alt="m4nu" width="198" height="152"><span class="wordmark">g<i>4</i>rou</span></h1><p class="sub">Partie ${esc(NET.gid)}. Entre ton prénom pour rejoindre le village.</p>
    <input type="text" id="plName" maxlength="24" placeholder="Ton prénom" autocomplete="given-name" aria-label="Ton prénom"><button class="gold" id="plJoin" style="min-height:56px;font-size:18px">Rejoindre</button><p class="note" id="plNet"></p>`;
    $('#plJoin').onclick=joinGame;$('#plName').onkeydown=e=>{if(e.key==='Enter')joinGame()};return}
  const inGame=P&&P.players?.some(p=>p.id===ME.pid);const meP=P?.players?.find(p=>p.id===ME.pid);
  let body=`<div><h1>${esc(ME.name)}</h1><p class="sub" id="plNet"></p></div>`;
  if(!P||P.phase==='lobby'||!PRIV?.role){body+=`<div class="status">${P&&P.phase!=='lobby'&&!inGame?'La partie a déjà commencé sans toi. Demande au meneur de relancer une partie.':'Tu es dans le village. Attends que le meneur distribue les rôles…'}</div>
    ${P?.players?.length?`<p class="note">${P.players.length} joueur${P.players.length>1?'s':''} : ${P.players.map(p=>esc(p.name)).join(', ')}</p>`:''}<button id="plRename">Changer de prénom</button>`}
  else{const r=R[PRIV.role]||{name:PRIV.role,desc:''},team=PRIV.team||r.team;const dead=meP&&!meP.alive;
    body+=`<div class="status ${dead?'dead':''}">${P.phase==='end'?esc(WIN[P.winner]||'Partie terminée'):dead?'Tu es mort. Reste silencieux et profite du spectacle.':'Tu es en vie. Garde ton rôle secret !'}</div>
    <div class="roleCard ${shown?'shown '+team:''}" id="card" role="button" tabindex="0" aria-label="Afficher ou masquer mon rôle">${shown?`${EMB[team]||''}<p class="rname">${esc(r.name)}</p><p class="rdesc">${esc(r.desc)}</p>${(PRIV.extra||[]).map(x=>`<p class="extra">${esc(x)}</p>`).join('')}<p class="note">Touche pour cacher</p>`:`${BACK}<p class="rname">Ton rôle</p><p class="rdesc">Touche la carte pour la retourner, à l’abri des regards.</p>`}</div>`}
  body+=`<a class="plRoles" href="${esc(link('roles'))}">${P&&P.comp?'Les rôles de cette partie':'Tous les rôles du jeu'}</a>`;
  m.innerHTML=body;const c=$('#card');if(c){c.onclick=()=>{shown=!shown;clearTimeout(hideT);if(shown)hideT=setTimeout(()=>{shown=false;renderPl()},12000);renderPl()}}
  const rn=$('#plRename');if(rn)rn.onclick=()=>{ME=null;LS.del('me_'+NET.gid);renderPl()};setNet(NET.up)}
/* ===================== PAGE DES RÔLES ===================== */
const TEAMS=[['loups','Camp des loups'],['village','Camp du village'],['solo','Rôles solitaires']];
const TEAM_LBL=Object.fromEntries(TEAMS);
function startRoles(){show('v-roles');document.title='Les 25 rôles du Loup-Garou · g4rou';scrollTo(0,0);
  $('#rolesBack').onclick=()=>{if(history.length>1)history.back();else location.href=BASE};renderRoles();
  if(NET.gid&&NET.key){sub('pub',d=>{P=d;renderRoles()});netStart()}}
function renderRoles(){const comp=P&&P.comp?P.comp:null,inGame=id=>comp&&comp[id]>0;
  const card=(r,n)=>`<article class="roleItem t-${r.team}${n?' inGame':''}"><h3>${esc(r.name)}${n?`<span class="nb">${n>1?'×'+n:'dans la partie'}</span>`:''}</h3><p class="team">${esc(TEAM_LBL[r.team])}</p><p>${esc(r.desc)}</p></article>`;
  let g='';if(NET.gid){if(!P)g=`<p class="note">Connexion à la partie…</p>`;
    else if(!comp)g=`<div class="rolesBox"><h2>Dans cette partie</h2><p>La composition sera dévoilée ici dès que le meneur aura distribué les rôles.</p></div>`;
    else{const list=ROLES.filter(r=>inGame(r.id)),tot=list.reduce((a,r)=>a+comp[r.id],0);
      g=`<div class="rolesBox"><h2>Dans cette partie <small>${tot} carte${tot>1?'s':''}</small></h2><div class="roleGrid">${list.map(r=>card(r,comp[r.id])).join('')}</div></div>`}}
  $('#rolesGame').innerHTML=g;
  $('#rolesAll').innerHTML=`<p class="intro">${comp?'Tous les rôles du jeu. Ceux de la partie sont marqués.':'Le meneur choisit la composition parmi ces 25 rôles. Chaque joueur reçoit sa carte en secret sur son téléphone.'}</p>`+
    TEAMS.map(([t,l])=>`<h2 class="campTitle t-${t}">${l}</h2><div class="roleGrid">${ROLES.filter(r=>r.team===t).map(r=>card(r,inGame(r.id)?comp[r.id]:0)).join('')}</div>`).join('')}

function joinGame(){const v=$('#plName').value.trim().slice(0,24);if(!v){$('#plName').focus();return}const old=LS.get('me_'+NET.gid,null);ME={pid:old?.pid||('p'+rid(10).toLowerCase()),name:v};LS.set('me_'+NET.gid,ME);
  sub('p/'+ME.pid,d=>{PRIV=d;renderPl()});pub('j/'+ME.pid,{pid:ME.pid,name:ME.name},true);renderPl()}

boot();
