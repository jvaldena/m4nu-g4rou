/* Moteur audio (synthèse Web Audio) + sons personnalisés. Globals partagés avec app.js. */
const $=s=>document.querySelector(s),$$=s=>[...document.querySelectorAll(s)];
var AUD={music:true,vol:70,lobby:false},annOn=false,windG=null; // windG : souffle du vent de nuit, coupé dans le lobby
// --- audio engine (synthèse Web Audio, aucune dépendance) ---
let A=null;const custom={};
function initAudio(){if(A)return;const C=new (window.AudioContext||window.webkitAudioContext)();
  const master=C.createGain(),music=C.createGain(),sfx=C.createGain();music.connect(master);sfx.connect(master);master.connect(C.destination);
  const len=C.sampleRate*2,nb=C.createBuffer(1,len,C.sampleRate),d=nb.getChannelData(0);for(let i=0;i<len;i++)d[i]=Math.random()*2-1;
  const ir=C.createBuffer(2,C.sampleRate*3,C.sampleRate);for(let c=0;c<2;c++){const x=ir.getChannelData(c);for(let i=0;i<x.length;i++)x[i]=(Math.random()*2-1)*Math.pow(1-i/x.length,3)}
  const verb=C.createConvolver();verb.buffer=ir;const vg=C.createGain();vg.gain.value=.5;verb.connect(vg);vg.connect(master);
  const noise=()=>{const s=C.createBufferSource();s.buffer=nb;s.loop=true;s.start();return s};
  const osc=(type,f)=>{const o=C.createOscillator();o.type=type;o.frequency.value=f;o.start();return o};
  const G={},SG={};for(const p of ['nuit','jour','vote']){G[p]=C.createGain();G[p].gain.value=0;G[p].connect(music);SG[p]=C.createGain();SG[p].connect(G[p])}
  // nuit: vent + bourdon + grillons
  {const n=noise(),bp=C.createBiquadFilter();bp.type='bandpass';bp.frequency.value=420;bp.Q.value=.8;const l=osc('sine',.07),lg=C.createGain();lg.gain.value=260;l.connect(lg);lg.connect(bp.frequency);const g=C.createGain();g.gain.value=.32;n.connect(bp);bp.connect(g);g.connect(SG.nuit);windG=g;
   const dg=C.createGain();dg.gain.value=.05;osc('sine',55).connect(dg);osc('sine',82.4).connect(dg);dg.connect(SG.nuit);}
  // jour: brise + accord doux
  {const n=noise(),lp=C.createBiquadFilter();lp.type='lowpass';lp.frequency.value=700;const g=C.createGain();g.gain.value=.07;n.connect(lp);lp.connect(g);g.connect(SG.jour);
   const pg=C.createGain();pg.gain.value=.018;const pl=C.createBiquadFilter();pl.type='lowpass';pl.frequency.value=1100;[261.6,329.6,392,523.3].forEach(f=>osc('triangle',f).connect(pl));pl.connect(pg);pg.connect(SG.jour);}
  // vote: bourdon tendu + souffle
  {const dg=C.createGain();dg.gain.value=.05;osc('sine',73.4).connect(dg);osc('sawtooth',110).connect((()=>{const f=C.createBiquadFilter();f.type='lowpass';f.frequency.value=240;f.connect(dg);return f})());dg.connect(SG.vote);
   const n=noise(),lp=C.createBiquadFilter();lp.type='lowpass';lp.frequency.value=300;const g=C.createGain();g.gain.value=.06;n.connect(lp);lp.connect(g);g.connect(SG.vote);}
  A={C,nb,master,music,sfx,verb,G,SG,noise,osc};applyVolume();setMusic();
  setInterval(ambientTick,700);loadCustom();}
function env(g,t,a,peak,hold,rel){g.gain.setValueAtTime(0,t);g.gain.linearRampToValueAtTime(peak,t+a);g.gain.setValueAtTime(peak,t+a+hold);g.gain.exponentialRampToValueAtTime(.0001,t+a+hold+rel)}
function chirp(dest,f1,f2,t,dur,vol){const{C}=A;const o=C.createOscillator(),g=C.createGain();o.frequency.setValueAtTime(f1,t);o.frequency.exponentialRampToValueAtTime(f2,t+dur);env(g,t,.01,vol,dur*.5,dur*.5);o.connect(g);g.connect(dest);o.start(t);o.stop(t+dur+.1)}
let lastHowl=Date.now();
/* bruitages forts en cours : le conteur attend qu'ils soient finis avant de parler (sfxUntil = horodatage de fin) */
var sfxUntil=0;function sfxHold(t,sec){if(!A)return;sfxUntil=Math.max(sfxUntil,Date.now()+Math.max(0,t-A.C.currentTime+sec)*1000)}
function ambientTick(){if(!A||!AUD.music)return;const t=A.C.currentTime;
  if(curPhase==='nuit'&&!custom.nuit){if(Math.random()<.5)for(let i=0;i<3;i++)chirp(A.SG.nuit,4300,4500,t+i*.06,.035,.03);
    if(!VX.busy&&Date.now()-lastHowl>45000&&Math.random()<.08){lastHowl=Date.now();howl(t,330+Math.random()*60,.25)}}
  if(curPhase==='jour'&&!custom.jour&&Math.random()<.35){const n=2+(Math.random()*3|0),b=2200+Math.random()*1400;for(let i=0;i<n;i++)chirp(A.SG.jour,b,b*1.4,t+i*.13,.09,.05)}
  if(curPhase==='vote'&&!custom.vote&&Math.random()<.6)thump(A.SG.vote,t,.25);}
function howl(t,b,vol=1){const{C,sfx,verb}=A;const o=C.createOscillator(),o2=C.createOscillator(),g=C.createGain(),g2=C.createGain(),lp=C.createBiquadFilter();lp.type='lowpass';lp.frequency.value=1400;
  const l=C.createOscillator(),lg=C.createGain();l.frequency.value=5.2;lg.gain.value=7;l.connect(lg);lg.connect(o.frequency);
  [o,o2].forEach((x,i)=>{const m=i?2:1;x.frequency.setValueAtTime(b*.72*m,t);x.frequency.linearRampToValueAtTime(b*m,t+.6);x.frequency.linearRampToValueAtTime(b*1.04*m,t+2.2);x.frequency.linearRampToValueAtTime(b*.68*m,t+3.4)});
  o2.connect(g2);g2.gain.value=.25;g2.connect(lp);o.connect(lp);lp.connect(g);env(g,t,.5,.22*vol,1.9,1.1);g.connect(sfx);g.connect(verb);[o,o2,l].forEach(x=>{x.start(t);x.stop(t+4)});if(vol>=.5)sfxHold(t,3.4)}
function bell(t,f,vol=.4,dec=5){const{C,sfx,verb}=A;[[1,1],[2,.45],[2.76,.5],[5.4,.2],[8.9,.08]].forEach(([m,a])=>{const o=C.createOscillator(),g=C.createGain();o.frequency.value=f*m;g.gain.setValueAtTime(vol*a,t);g.gain.exponentialRampToValueAtTime(.0001,t+dec/m**.3);o.connect(g);g.connect(sfx);g.connect(verb);o.start(t);o.stop(t+dec)});if(vol>=.3)sfxHold(t,1.2)}
function thump(dest,t,vol=.8){const{C}=A;[0,.22].forEach(d=>{const o=C.createOscillator(),g=C.createGain();o.frequency.setValueAtTime(70,t+d);o.frequency.exponentialRampToValueAtTime(38,t+d+.15);env(g,t+d,.01,vol*(d?.7:1),.03,.15);o.connect(g);g.connect(dest);o.start(t+d);o.stop(t+d+.3)});if(dest===A.sfx)sfxHold(t,.5)}
function thunder(t){const{C,sfx,verb}=A;const n=C.createBufferSource();n.buffer=A.nb;const lp=C.createBiquadFilter();lp.type='lowpass';lp.frequency.setValueAtTime(2500,t);lp.frequency.exponentialRampToValueAtTime(120,t+3);const g=C.createGain();env(g,t,.02,.9,.2,3.5);n.connect(lp);lp.connect(g);g.connect(sfx);g.connect(verb);n.start(t);n.stop(t+5);sfxHold(t,3)}
function playSfx(k){if(!A)return;const t=A.C.currentTime+.05;
  if(k==='hurlement'){if(custom.hurlement){const a=new Audio(custom.hurlement);a.volume=AUD.vol/100;sfxHold(A.C.currentTime,4);a.onloadedmetadata=()=>{if(isFinite(a.duration))sfxHold(A.C.currentTime,a.duration)};a.play().catch(()=>{});return}howl(t,380)}
  if(k==='meute'){howl(t,400);howl(t+.7,340,.8);howl(t+1.5,450,.7);howl(t+2.1,310,.6)}
  if(k==='glas'){for(let i=0;i<3;i++)bell(t+i*2.4,98,.5,6)}
  if(k==='coeur'){for(let i=0;i<8;i++)thump(A.sfx,t+i*.85,1)}
  if(k==='orage'){thunder(t);$('#flash').classList.remove('go');void $('#flash').offsetWidth;$('#flash').classList.add('go')}
  if(k==='carillon'){[1046.5,1318.5,1568,2093].forEach((f,i)=>bell(t+i*.32,f,.12,3))}}
function applyVolume(){if(!A)return;A.master.gain.setTargetAtTime(AUD.vol/100,A.C.currentTime,.2);Object.values(custom.el||{}).forEach(a=>a.volume=1)}
var curPhase='nuit';
function setMusic(){if(!A)return;const t=A.C.currentTime;A.sfx.gain.setTargetAtTime(voixOn?.3:1,t,.15);if(windG)windG.gain.setTargetAtTime(AUD.lobby?0:.32,t,1.5);for(const p in A.G){const target=AUD.music&&p===curPhase?(annOn||voixOn?.35:1):0;A.G[p].gain.setTargetAtTime(target,t,1.5);
  const el=custom.el?.[p];if(el){if(target>0)el.play().catch(()=>{});else setTimeout(()=>{if(curPhase!==p||!AUD.music)el.pause()},4000)}}}

// --- sons personnalisés (IndexedDB) ---
const SLOTS=[['nuit','Musique nuit'],['jour','Musique jour'],['vote','Musique vote'],['hurlement','Hurlement']];
function idb(){return new Promise((res,rej)=>{const r=indexedDB.open('veillee',1);r.onupgradeneeded=()=>r.result.createObjectStore('sons');r.onsuccess=()=>res(r.result);r.onerror=()=>rej(r.error)})}
async function dbOp(mode,fn){const db=await idb();return new Promise((res,rej)=>{const tx=db.transaction('sons',mode),q=fn(tx.objectStore('sons'));tx.oncomplete=()=>res(q?.result);tx.onerror=()=>rej(tx.error)})}
function useCustom(k,blob){if(custom[k])URL.revokeObjectURL(custom[k]);custom[k]=blob?URL.createObjectURL(blob):null;
  if(A&&k!=='hurlement'){custom.el=custom.el||{};if(custom.el[k]){custom.el[k].pause();custom.el[k].src=''}
    if(blob){const el=new Audio(custom[k]);el.loop=true;el.crossOrigin='anonymous';try{A.C.createMediaElementSource(el).connect(A.G[k])}catch(e){}custom.el[k]=el;A.SG[k].gain.value=0}else{delete custom.el[k];A.SG[k].gain.value=1}setMusic()}
  renderSlots()}
async function loadCustom(){try{for(const[k]of SLOTS){const b=await dbOp('readonly',s=>s.get(k));if(b)useCustom(k,b)}}catch(e){}}
function renderSlots(){$('#slots').innerHTML=SLOTS.map(([k,l])=>`<div class="slot"><b>${l}</b><input type="file" accept="audio/*" data-slot="${k}" aria-label="${l}"><button data-clear="${k}"${custom[k]?'':' disabled'}>${custom[k]?'Retirer':'Par défaut'}</button></div>`).join('')}
$('#slots').addEventListener('change',async e=>{const k=e.target.dataset.slot,f=e.target.files[0];if(!k||!f)return;try{await dbOp('readwrite',s=>s.put(f,k))}catch(x){}useCustom(k,f)});
$('#slots').addEventListener('click',async e=>{const k=e.target.dataset.clear;if(!k)return;try{await dbOp('readwrite',s=>s.delete(k))}catch(x){}useCustom(k,null)});
renderSlots();
function growl(t){const{C,sfx,verb}=A;const o=C.createOscillator(),g=C.createGain(),lp=C.createBiquadFilter(),l=C.createOscillator(),lg=C.createGain();o.type='sawtooth';o.frequency.setValueAtTime(70,t);o.frequency.linearRampToValueAtTime(55,t+1.6);lp.type='lowpass';lp.frequency.value=380;l.frequency.value=22;lg.gain.value=.5;l.connect(lg);lg.connect(g.gain);env(g,t,.15,.5,1,.6);o.connect(lp);lp.connect(g);g.connect(sfx);g.connect(verb);[o,l].forEach(x=>{x.start(t);x.stop(t+2)});sfxHold(t,1.8)}
const _playSfx=playSfx;playSfx=function(k){if(k==='ours'){if(A)growl(A.C.currentTime+.05);return}_playSfx(k)};

/* ===== Voix du conteur : MP3 ElevenLabs dans voix/<clé>-<n>.mp3 =====
   voix(items, repli, délai) met en file une suite de répliques. Chaque élément est un préfixe de clé
   (ex. 'nuit-voyante-reveil') ou un tableau de préfixes (tirage au hasard entre eux). Une variante est tirée
   au hasard parmi les fichiers présents, sans rejouer la dernière. Si aucun fichier n'existe, on lit le texte
   de repli avec la synthèse du navigateur. La musique baisse pendant que le conteur parle,
   les bruitages aussi ; et le conteur attend la fin d'un hurlement, du glas ou du tonnerre avant de parler. */
var voixOn=false;
const VX={cache:{},last:{},q:[],busy:false,cur:null};
function vxHas(url){if(!(url in VX.cache))VX.cache[url]=fetch(url,{method:'HEAD'}).then(r=>r.ok&&!/text\/html/.test(r.headers.get('content-type')||'')).catch(()=>false);return VX.cache[url]}
async function vxFiles(p){const c=[p,1,2,3,4,5,6].map(i=>'voix/'+(i===p?p:p+'-'+i)+'.mp3');const ok=await Promise.all(c.map(vxHas));return c.filter((_,i)=>ok[i])}
async function vxPick(item){const ps=[].concat(item);let all=[];for(const p of ps)all=all.concat(await vxFiles(p));if(!all.length)return null;
  const key=ps.join('|'),pool=all.length>1?all.filter(f=>f!==VX.last[key]):all,f=pool[Math.random()*pool.length|0];VX.last[key]=f;return f}
/* avancement de la voix, envoyé à la télécommande (window.onVx) pour bloquer « Suivant » tant que le conteur parle */
let vxRepT=0;function vxReport(o,force){VX.st=Object.assign(VX.st||{},o);const n=Date.now();if(!force&&n-vxRepT<700)return;vxRepT=n;window.onVx?.(Object.assign({},VX.st))}
setInterval(()=>{if(VX.busy)vxReport({},true)},1500);
function vxPlay(f){return new Promise(res=>{const a=new Audio(f);VX.cur=a;a.volume=Math.min(1,(AUD.vol||70)/100);
  a.onloadedmetadata=()=>vxReport({busy:true,t:0,d:isFinite(a.duration)?a.duration:0},true);a.ontimeupdate=()=>vxReport({busy:true,t:a.currentTime,d:isFinite(a.duration)?a.duration:0});
  const end=()=>{VX.cur=null;res()};a.onended=end;a.onerror=end;a.onpause=end;a.play().catch(end)})}
function voix(items,repli,delai){if(AUD.voice===false)return;VX.q.push({items:[].concat(items||[]).filter(Boolean),repli,delai:delai||0,si:typeof P!=='undefined'?P?.tv?.si:undefined});if(VX.q.length>4)VX.q.splice(0,VX.q.length-4);if(!VX.busy)vxRun()}
async function vxRun(){VX.busy=true;
  while(VX.q.length){const j=VX.q.shift();vxReport({busy:true,si:j.si,t:0,d:0},true);await vxSleep(Math.max(j.delai,350));let n=0;
    for(const it of j.items){const f=await vxPick(it);if(f&&AUD.voice!==false){if(n)await vxSleep(1200);await vxWaitSfx();voixOn=true;setMusic();vxReport({t:0,d:0},true);window.VX_LOG?.push(f);await vxPlay(f);n++}}
    if(!n&&j.repli&&AUD.voice!==false){await vxWaitSfx();voixOn=true;setMusic();vxReport({t:0,d:0},true);await new Promise(r=>say(j.repli,false,r))}}
  VX.busy=false;voixOn=false;setMusic();vxReport({busy:false,t:0,d:0},true)}
const vxSleep=ms=>new Promise(r=>setTimeout(r,ms));
/* le conteur laisse finir hurlements, glas, tonnerre… (350 ms de marge : le bruitage arrive parfois juste après l'étape) */
async function vxWaitSfx(){if(Date.now()<sfxUntil&&voixOn){voixOn=false;setMusic()}for(let i=0;i<40&&Date.now()<sfxUntil;i++)await vxSleep(Math.min(1000,sfxUntil-Date.now()+250))}
function vxStop(){VX.q=[];VX.cur?.pause()}
