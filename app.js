(()=>{
// Очки: чем крепче тварь, тем больше награда. Паук держит три касания — за него больше всех (решение автора).
const TYPES={spider:{hp:3,points:30,speed:.046},sphere:{hp:1,points:15,speed:.11},octopus:{hp:2,points:20,speed:.067},eye:{hp:1,points:25,speed:.13}};
function waveAt(elapsed,duration){return Math.min(4,Math.max(0,Math.floor(elapsed/(duration/5))));}
function chooseType(wave,r=Math.random()){
const list=wave===0?[['spider',.8],['sphere',1]]:wave===1?[['sphere',.5],['octopus',.8],['eye',1]]:wave===2?[['spider',.6],['octopus',.9],['sphere',1]]:[['spider',.25],['sphere',.5],['octopus',.75],['eye',1]];
return list.find(([,limit])=>r<limit)?.[0]||'eye';
}
function timeLabel(seconds){const n=Math.max(0,Math.ceil(seconds));return String(Math.floor(n/60)).padStart(2,'0')+':'+String(n%60).padStart(2,'0');}
function bossCanHit(elapsed,stunnedUntil){return elapsed>=stunnedUntil&&elapsed%10>=6;}
function applyHit(monster){if(monster.dead)return{points:0,killed:false};monster.hp--;if(monster.hp<=0){monster.dead=true;return{points:TYPES[monster.type].points,killed:true};}return{points:0,killed:false};}
const $=id=>document.getElementById(id),asset=name=>'assets/'+encodeURIComponent(name);
let current='home',player='Игрок',muted=false,game=null,videos={},mediaConfig=null,playing=[];
// Твари рисуются покадровой анимацией с настоящей прозрачностью (атласы WebP).
// Видео для тварей больше не используется: Safari на iPhone играет WebM, но выбрасывает
// альфа-канал, и тварь становится чёрным прямоугольником. Атласы собирает
// tools/sprites/build_sprites.py из тех же клипов; сетка кадров описана ниже.
const SPRITES={
spider:{file:'sprites/spider.webp',cols:8,rows:8,frames:60,cellW:256,cellH:220,fps:15},
sphere:{file:'sprites/sphere.webp',cols:8,rows:8,frames:60,cellW:256,cellH:142,fps:15},
octopus:{file:'sprites/octopus.webp',cols:8,rows:8,frames:60,cellW:256,cellH:142,fps:15},
eye:{file:'sprites/eye.webp',cols:8,rows:8,frames:62,cellW:256,cellH:324,fps:15},
mother:{file:'sprites/mother.webp',cols:8,rows:8,frames:62,cellW:256,cellH:310,fps:15}
};
const files=Object.fromEntries(Object.entries(SPRITES).map(([k,v])=>[k,v.file]));
let sprites={},spritePending={};
const fx={impulse:'sfx_impulse.mp3',spider:'sfx_spider_death.mp3',sphere:'sfx_sphere_death.mp3',octopus:'sfx_octopus_death.mp3',eye:'sfx_eye_death.mp3',mother:'sfx_mother_stun.mp3'};
function store(k,v){try{localStorage.setItem(k,v);}catch{}}
function read(k){try{return localStorage.getItem(k);}catch{return null;}}
$('name').value=read('anomaly-name')||'';
// Код доступа на экране входа. Пока проверяется только формат; настоящая проверка кода
// появится вместе с автоматической выдачей доступа (см. ТЗ, раздел 24) — там же сервер.
const CODE_MIN=6;
let accessOk=false;   // код покупки проверен: можно создавать комнату
function normCode(v){return String(v||'').toUpperCase().replace(/[^0-9A-ZА-ЯЁ-]/g,'');}
$('access-code').value=read('anomaly-code')||'';
window.__accessCode=()=>normCode(($('access-code')&&$('access-code').value)||read('anomaly-code')||'');
// ===== КОДЫ ДОСТУПА (28.11.2026) =====
// Проверка по базе: код должен существовать и не быть использованным.
// Одноразовый сгорает только когда команда дошла до финального экрана (решение автора):
// техническая неполадка код не сжигает.
// Анонимный вход в базу готовим сразу после открытия страницы: иначе первая же
// проверка кода ждёт установления соединения и вход «висит».
setTimeout(function(){
  try{if(window.firebase&&firebase.auth&&!firebase.auth().currentUser)firebase.auth().signInAnonymously().catch(function(){});}catch(e){}
},800);
function verifyAccess(code,cb){
try{
const ready=(firebase.auth().currentUser)?Promise.resolve():firebase.auth().signInAnonymously();
const check=function(){return Promise.race([
firebase.database().ref('accessCodes/'+code).get(),
new Promise(function(_,rej){setTimeout(function(){rej(new Error('timeout'));},12000);})
]);};
ready.then(check)
.then(function(s){
const v=s&&s.val();
if(!v){cb(false,'Код доступа не найден. Проверьте, нет ли опечатки.');return;}
if(v.used===true){cb(false,'Этот код уже использован. Попросите у организатора новый.');return;}
cb(true,'');
})
.catch(function(){cb(false,'Не удалось проверить код: проверьте интернет и попробуйте снова.');});
}catch(e){cb(false,'Проверка кода недоступна. Обновите страницу.');}
}
// Сжигаем одноразовый код только на финальном экране; многоразовый не трогаем.
window.__burnAccess=function(){
const code=normCode(read('anomaly-code')||'');
if(!code)return;
try{
const ref=firebase.database().ref('accessCodes/'+code);
ref.once('value').then(function(s){
const v=s.val();
if(!v||v.type!=='single'||v.used===true)return null;
return ref.update({used:true,usedAt:Date.now(),roomCode:(window.NET&&NET.room&&NET.room.code)||''});
}).catch(function(){});
}catch(e){}
};
function toast(s){$('toast').textContent=s;$('toast').style.display='block';clearTimeout(toast.timer);toast.timer=setTimeout(()=>{$('toast').style.display='none';},6000);}
function screen(id){if(current==='cinema')$('movie').pause();document.querySelectorAll('.screen').forEach(el=>el.classList.toggle('active',el.id===id));current=id;document.body.dataset.screen=id;}
// Глушим и те звуки, что уже успели отзвучать: инструкция обороны оставалась в пуле и могла
// снова зазвучать поверх задания 2, пока команда ждала загрузку видео.
function stopAudio(){playing.forEach(a=>a.pause());playing=[];try{Object.values(pools).forEach(p=>p.forEach(a=>{try{a.pause();}catch(e){}}));}catch(e){}music.pause();}
// Задания 2–4 могут попросить остановить музыку боя: иначе она продолжает играть поверх видео.
window.__stopQuestAudio=stopAudio;
// Полноэкранный режим просим ОДИН раз за запуск: каждый повторный запрос Android показывает
// свою подсказку «проведите сверху вниз, чтобы выйти» — автор видит её постоянно.
let fsAsked=false;
function goFullscreen(){if(fsAsked)return;fsAsked=true;try{const el=$('app');if(!document.fullscreenElement&&el&&el.requestFullscreen){el.requestFullscreen().catch(()=>{fsAsked=false;});}}catch(e){}}
window.__goFullscreen=goFullscreen;
// Полный экран включаем уже после экрана с именем — на первом касании в следующем окне.
// Так подсказка браузера про выход из полного экрана не накрывает экран входа.
function armFullscreen(){document.addEventListener('pointerdown',function fs(){goFullscreen();document.removeEventListener('pointerdown',fs);},{capture:true});}
(function injectLobbyCSS(){
const css=`
#role,#lobby{align-items:flex-start;overflow-y:auto;overflow-x:hidden}
#role>.brief-card,#lobby>.lobby-card{flex-shrink:0;max-width:100%;min-width:0;margin:0 auto;width:min(760px,100%)}
#lobby .roomqr{background:#fff;padding:6px;border-radius:10px;line-height:0;flex:0 0 auto}
#lobby .roomqr img,#lobby .roomqr canvas{display:block;width:84px;height:84px}
#lobby .roomcode{display:flex;align-items:center;gap:14px;flex-wrap:nowrap}
#lobby .roomcode-main{display:flex;flex-direction:column;align-items:flex-start;gap:6px;flex:1;min-width:0}
@media(max-height:600px),(pointer:coarse) and (max-width:1100px){
#lobby>.lobby-card{display:grid;grid-template-columns:1.2fr 1fr;gap:12px 20px;padding:12px 14px}
#lobby>.lobby-card>h2{grid-column:1;font-size:20px;margin:0;line-height:1.2}
#lobby>.lobby-card>p.note{grid-column:1;font-size:14px;margin:6px 0}
#lobby>.lobby-card>.player-info{grid-column:2;grid-row:1;font-size:15px;padding:8px 0}
#lobby>.lobby-card>.player-info small{font-size:12px;display:block;margin-top:2px;color:#7ec8c8}
#lobby>.lobby-card>.roomcode{grid-column:1/-1;grid-row:auto;flex-direction:row;flex-wrap:nowrap;align-items:center;justify-content:space-between}
#lobby>.lobby-card>.roomcode-main>span{font-size:12px;display:block;margin-bottom:4px}
#lobby>.lobby-card>.roomcode-main>strong{font-size:20px;display:block;margin-bottom:8px}
#lobby>.lobby-card>.roomcode-main>button{font-size:13px;min-height:36px;padding:6px 10px}
#lobby>.lobby-card>.roomqr{width:64px;padding:4px}
#lobby>.lobby-card>.roomqr img,#lobby>.lobby-card>.roomqr canvas{width:56px;height:56px}
#lobby>.lobby-card>.lobby-buttons{grid-column:1/-1;grid-row:auto;margin-top:8px;gap:8px;flex-wrap:wrap;align-items:flex-start}
#lobby>.lobby-card button{font-size:14px;min-height:44px;padding:9px 12px;border-radius:8px}
#role>.brief-card{padding:12px 14px}
#role>.brief-card h2{font-size:18px;margin:6px 0}
#role>.brief-card p,#role>.brief-card .note{font-size:13px;margin:6px 0}
#role>.brief-card label{font-size:13px;margin-bottom:4px}
#role>.brief-card input{height:40px;font-size:16px;margin-bottom:8px;padding:0 10px}
#role>.brief-card button{font-size:14px;min-height:44px;padding:9px 12px;border-radius:8px}
#role>.brief-card .lobby-buttons{gap:8px;flex-wrap:wrap;margin-top:10px}
#role>.brief-card.join-mode #role-buttons,#role>.brief-card.join-mode #role-hint,#role>.brief-card.create-mode #role-buttons,#role>.brief-card.create-mode #role-hint{display:none}
}
/* --- Лобби: правила импульса слева, команда справа --- */
#lobby>.lobby-card{display:grid;grid-template-columns:minmax(0,.9fr) minmax(0,1.1fr);align-items:stretch;gap:10px 18px;padding:10px 14px}
#lobby .lobby-rules{min-width:0;display:flex;flex-direction:column;justify-content:center;padding:8px 12px;background:rgba(10,26,30,.55);border:1px solid rgba(190,245,245,.25);border-radius:12px}
#lobby .lobby-rules h3{margin:0 0 6px;font-size:clamp(10px,1.8vh,13px);line-height:1.2;letter-spacing:.13em;text-transform:uppercase;color:#9fd8d8;font-weight:700}
#lobby .imp-table{width:100%;border-collapse:collapse}
#lobby .imp-table td{padding:1px 0;font-size:clamp(14px,2.2vh,17px);line-height:1.22;color:#fff;white-space:nowrap}
#lobby .imp-table td.v{width:52px;text-align:right;padding-right:10px;font-size:clamp(16px,2.6vh,20px);font-weight:700}
#lobby .imp-table td.v.plus{color:#30e5dc;font-weight:800}
#lobby .imp-sub{margin:8px 0 3px;font-size:clamp(10px,1.6vh,12px);letter-spacing:.1em;text-transform:uppercase;color:#9fd8d8}
#lobby .lobby-team{min-width:0;display:flex;flex-direction:column;justify-content:center;gap:clamp(3px,.8vh,6px)}
#lobby .lobby-team h2{margin:0;font-size:clamp(18px,3.2vh,26px);line-height:1.15;text-align:left;text-transform:none;color:#fff}
#lobby .lobby-team .note{margin:0;font-size:clamp(12px,1.9vh,15px);line-height:1.3;color:#9fd8d8}
#lobby .lobby-team .player-info{padding:0;font-size:clamp(12px,1.9vh,15px);color:#fff}
#lobby .lobby-team .player-info small{display:block;margin-top:2px;font-size:10px;color:#7ec8c8}
#lobby .lobby-team .roomcode{display:grid;grid-template-columns:minmax(0,1fr) auto;align-items:center;gap:8px;margin:0;padding:6px 10px;background:rgba(9,24,28,.72);border:1px solid rgba(190,245,245,.28);border-radius:10px}
#lobby .lobby-team .roomcode-main{display:flex;flex-direction:column;align-items:flex-start;gap:3px;min-width:0}
#lobby .lobby-team .roomcode-main span{display:block;margin:0;font-size:clamp(10px,1.5vh,12px);color:#9fd8d8;white-space:normal}
#lobby .lobby-team .roomcode-main strong{display:block;margin:0;font-size:clamp(20px,3.6vh,28px);line-height:1;letter-spacing:.04em}
#lobby .lobby-team .roomcode-main button{min-height:clamp(32px,5vh,38px);padding:0 12px;border-radius:8px;font-size:clamp(11px,1.8vh,14px)}
#lobby .lobby-team .roomqr{width:clamp(64px,14vh,86px);padding:3px;border-radius:7px}
#lobby .lobby-team .roomqr img,#lobby .lobby-team .roomqr canvas{display:block;width:100%;height:100%}
#lobby .lobby-team .lobby-start{width:100%;margin:0;flex:0 0 auto;min-height:clamp(46px,8vh,54px)!important;padding:0 14px;font-size:clamp(14px,2.4vh,18px)!important;border-radius:10px}
@media (max-height:340px){
  #lobby>.lobby-card{gap:6px 14px;padding:7px 12px}
  #lobby .imp-table td{padding:0}
  #lobby .lobby-rules h3{margin-bottom:3px}
}
/* На телефоне лобби занимает весь экран под шапкой; на айфоне по бокам
   остаются отступы под вырез (safe-area), на андроиде они равны нулю. */
@media (max-height:640px),(pointer:coarse){
  #lobby{padding:0!important}
  #lobby>.lobby-card{
    width:100%!important;max-width:none!important;
    height:100%!important;min-height:100%!important;
    margin:0!important;border:0!important;border-radius:0!important;
    padding:10px calc(16px + env(safe-area-inset-right,0px)) 10px calc(16px + env(safe-area-inset-left,0px))!important;
    align-content:center;align-items:center;
  }
  #lobby .lobby-rules,#lobby .lobby-team{max-height:100%;min-height:0}
  #lobby .lobby-team{flex-shrink:0}
}
/* --- отклик плашки импульса на прибавку и штраф --- */
#impulse-plaque .imp-value.imp-bump{animation:impBump .55s cubic-bezier(.2,1.6,.4,1)}
@keyframes impBump{0%{transform:scale(1)}35%{transform:scale(1.34)}100%{transform:scale(1)}}
#impulse-plaque .imp-delta.plus{background:rgba(8,34,36,.95);border-color:rgba(48,229,220,.65);color:#30e5dc}
.imp-result-card.imp-pop{animation:impPop .8s ease-out}
@keyframes impPop{
  0%{box-shadow:0 0 18px rgba(48,229,220,.18)}
  35%{box-shadow:0 0 0 5px rgba(48,229,220,.32),0 0 34px rgba(48,229,220,.7)}
  100%{box-shadow:0 0 18px rgba(48,229,220,.18)}
}
@media (prefers-reduced-motion:reduce){
  #impulse-plaque .imp-value.imp-bump,.imp-result-card.imp-pop{animation:none}
}
/* прибавка числом на строке итога задания */
.imp-result-card .imp-rc-delta{display:none;font-style:normal;font-size:26px;font-weight:800;
  line-height:1;color:#30e5dc;margin-left:2px}
.imp-result-card .imp-rc-delta.show{display:inline-block;animation:impDeltaIn .5s ease-out}
@keyframes impDeltaIn{0%{transform:translateY(6px);opacity:0}100%{transform:translateY(0);opacity:1}}
@media(max-height:560px){.imp-result-card .imp-rc-delta{font-size:21px}}
@media (prefers-reduced-motion:reduce){.imp-result-card .imp-rc-delta.show{animation:none}}
/* дельта стоит рядом с числом тем же кеглем, а не мелкой подписью снизу */
#impulse-plaque .imp-row{display:flex;align-items:baseline;justify-content:center;gap:6px}
#impulse-plaque .imp-delta{position:static;display:none;margin:0;padding:0;border:0;background:none;
  font-style:normal;font-size:18px;font-weight:800;line-height:1;color:#fff}
#impulse-plaque .imp-delta.show{display:inline-block}
#impulse-plaque .imp-delta.plus{color:#30e5dc}
.battle-hud #impulse-plaque .imp-delta{font-size:24px}
@media(max-height:550px),(max-width:740px){.battle-hud #impulse-plaque .imp-delta{font-size:20px}}
@media(max-height:560px){#impulse-plaque .imp-delta{font-size:15px}}
`;
const st=document.createElement('style');st.textContent=css;document.head.appendChild(st);
})();
const diagnostics={version:'08-final',userAgent:navigator.userAgent,events:[],counts:{spawns:{},sounds:{},bossBursts:0}};
function report(kind,file,error){const record={at:new Date().toISOString(),kind,file,error:error?.name?error.name+': '+error.message:String(error)};diagnostics.events.push(record);if(diagnostics.events.length>250)diagnostics.events.shift();console.warn(record);}
window.anomalyDiagnostics=diagnostics;
function showDiagnostics(){const summary={...diagnostics,video:Object.fromEntries(Object.entries(videos).map(([k,v])=>[k,{file:files[k],time:v.currentTime,ready:v.readyState,paused:v.paused,error:v.error?.code,quality:v.getVideoPlaybackQuality?.()}]))};let panel=$('diagnostic-panel');if(!panel){panel=document.createElement('div');panel.id='diagnostic-panel';panel.style.cssText='position:fixed;inset:8%;z-index:999;background:#14282c;padding:20px;overflow:auto';panel.innerHTML='<button id="close-diag">Закрыть</button><p>Скопируйте текст отчёта и отправьте в чат.</p><textarea style="width:100%;height:65%;font:14px monospace"></textarea>';document.body.append(panel);$('close-diag').onclick=()=>panel.remove();}panel.querySelector('textarea').value=JSON.stringify(summary,null,2);}
document.addEventListener('keydown',e=>{if(e.key==='F8'){e.preventDefault();if(game)pause();showDiagnostics();}});
const pools={},music=new Audio(asset('music_defense_loop.mp3'));let musicEnabled=true,musicMissing=false;music.loop=true;music.volume=.16;music.preload='none';music.onerror=()=>{musicMissing=true;report('optional-music','music_defense_loop.mp3','Not available; game continues');};
function startMusic(){if(muted||!musicEnabled||musicMissing)return;music.play().catch(e=>report('music-play','music_defense_loop.mp3',e));}
const musicButton=document.createElement('button');musicButton.className='secondary';musicButton.textContent='Музыка: вкл';musicButton.onclick=()=>{musicEnabled=!musicEnabled;musicButton.textContent=musicEnabled?'Музыка: вкл':'Музыка: выкл';if(!musicEnabled)music.pause();else if(game&&!game.paused)startMusic();};$('pause-modal').querySelector('.glass')?.append(musicButton);
window.__setMuted=function(v){muted=!!v;try{music.muted=muted;}catch(e){}playing.forEach(a=>{a.muted=muted;});const mv=$('movie');if(mv)mv.muted=muted;};
function getPool(file){if(!pools[file]){pools[file]=Array.from({length:file==='v01_hits_rules.mp3'?1:4},()=>{const v=new Audio(asset(file));v.preload='auto';v.onerror=()=>report('audio-load',file,'MediaError '+v.error?.code);v.addEventListener('playing',()=>{diagnostics.counts.audioPlaying??={};diagnostics.counts.audioPlaying[file]=(diagnostics.counts.audioPlaying[file]||0)+1;});v.load();return v;});}return pools[file];}
Object.values(fx).forEach(getPool);
function sound(file,volume=.4){const pool=getPool(file);let a=pool.find(v=>v.paused||v.ended);if(!a){/* все копии уже звучат: удар не обрываем и не перезапускаем — иначе частые касания «заедают» */if(file===fx.impulse)return null;a=pool[0];}a.pause();a.currentTime=0;a.volume=volume;a.muted=muted;diagnostics.counts.sounds[file]=(diagnostics.counts.sounds[file]||0)+1;if(playing.length>40)playing=playing.filter(v=>!v.paused&&!v.ended);if(!playing.includes(a))playing.push(a);a.play().catch(e=>{report('audio-play',file,e);if(file==='v01_hits_rules.mp3')toast('Нажмите «Повторить инструкцию», чтобы включить звук.');});return a;}
let __hintVoice=null;
// Озвучка подсказок: один канал на всю игру, новая фраза глушит предыдущую.
window.playHintVoice=function(name,vol){
  if(!name)return;
  // Подсказки озвучиваем только капитану: у игроков звук идёт со своих телефонов и даёт эхо.
  if(!(window.NET&&window.NET.isCaptain&&window.NET.isCaptain()))return;
  try{
    if(__hintVoice){try{__hintVoice.pause();}catch(e){}}
    const a=new Audio('assets/voiceover/'+encodeURIComponent(name+'.mp3'));
    a.volume=typeof vol==='number'?vol:.9;
    a.preload='auto';
    __hintVoice=a;
    a.play().catch(function(){});
  }catch(e){}
};
function identify(){player=$('name').value.trim()||'Игрок';store('anomaly-name',player);const c=normCode($('access-code').value);$('access-code').value=c;store('anomaly-code',c);return c;}
function entryError(text){
  const el=$('entry-error');
  if(!el)return;
  el.textContent=text||'';
  el.style.display=text?'block':'none';
}
function enterAs(role){
  armFullscreen();$('role-name').textContent='Игрок: '+player;
  screen('role');
  setTimeout(applyAccessRights,0);
  const fromQr=roomFromUrl();
  if(fromQr){joinFromLink(fromQr);}
}
$('entry').onsubmit=e=>{
  e.preventDefault();
  entryError('');
  const fromQr=roomFromUrl();
  const name=($('name').value||'').trim()||'Игрок';
  // Заход по QR или по ссылке комнаты: только имя, код покупки не спрашиваем.
  if(fromQr){
    player=name;store('anomaly-name',player);
    enterAs();
    return;
  }
  // Обычный заход: код покупки обязателен — без него на сайт не пускаем.
  const code=normCode($('access-code').value);
  if(!code){entryError('Введите код покупки.');const f=$('access-code');if(f)f.focus();return;}
  player=name;store('anomaly-name',player);store('anomaly-code',code);
  const letIn=function(){
    entryError('');accessOk=true;store('anomaly-buyer','1');
    const hidden=$('access-code');if(hidden)hidden.value=code;
    enterAs();
  };
  const reject=function(msg){
    accessOk=false;screen('home');entryError(msg||'Код не подошёл.');
  };
  // Вход не ждёт базу: раньше здесь висело «Проверяем код…», пока не ответит сервер.
  // Пускаем сразу, а проверку кода ведём параллельно; если код плохой — вернём на вход.
  if(read('anomaly-code-ok')===code){
    letIn();
    verifyAccess(code,function(ok,msg){if(!ok)reject(msg);});
    return;
  }
  letIn();
  verifyAccess(code,function(ok,msg){
    if(!ok)reject(msg);else store('anomaly-code-ok',code);
  });
};
// У игрока по ссылке поле кода доступа скрыто: он вводит только имя.
(function entryMode(){
  const apply=function(){
    const fromQr=roomFromUrl(), field=$('code-field');
    if(!field)return;
    // Код покупки есть у всех, кто открыл сайт сам. У пришедших по QR/ссылке комнаты
    // поля нет: они входят только по коду команды.
    if(fromQr)field.dataset.hide='1';else{field.removeAttribute('data-hide');}
    const btn=document.querySelector('.home-go');
    if(btn)btn.innerHTML=fromQr?'Войти в комнату <span aria-hidden="true">→</span>':'Продолжить <span aria-hidden="true">→</span>';
  };
  apply();
  window.addEventListener('hashchange',apply);
  window.addEventListener('popstate',apply);
})();
// Код покупки спрашиваем только у покупателя — в момент создания комнаты.
function showBuyCode(){
  const box=$('buy-code-box');if(!box)return;
  box.classList.remove('hidden');
  $('role-buttons').style.display='none';
  $('role-hint').style.display='none';
  const err=$('buy-code-err');if(err)err.textContent='';
  setTimeout(function(){const i=$('buy-code');if(i)i.focus();},50);
}
function checkBuyCode(){
  const input=$('buy-code'), err=$('buy-code-err');
  const code=normCode(input?input.value:'');
  if(err)err.textContent='';
  if(!code){if(err)err.textContent='Введите код покупки.';return;}
  if(err)err.textContent='Проверяем…';
  verifyAccess(code,function(ok,msg){
    if(!ok){if(err)err.textContent=msg||'Код не подошёл.';return;}
    accessOk=true;
    store('anomaly-buyer','1');
    const hidden=$('access-code');if(hidden)hidden.value=code;
    store('anomaly-code',code);
    const box=$('buy-code-box');if(box)box.classList.add('hidden');
    $('role-buttons').style.display='';$('role-hint').style.display='';
    applyAccessRights();
    startCreateRoom();
  });
}
// Без проверенного кода покупки можно только войти в чужую комнату, создавать комнату нельзя.
function applyAccessRights(){
  const capBtn=$('role-captain'), joinBtn=$('role-join');
  if(!capBtn||!joinBtn)return;
  if(accessOk){
    capBtn.style.display='';joinBtn.style.display='none';
    joinBtn.classList.add('secondary');joinBtn.classList.remove('primary');
    return;
  }
  // Код покупки проверен не был (новый телефон, код сгорел после прохождения).
  // Телефон, на котором код уже вводили, — это телефон покупателя: ему показываем
  // кнопку капитана, чтобы он мог ввести НОВЫЙ код покупки. Игрокам её не показываем.
  const buyer=(read('anomaly-buyer')==='1')||!!read('anomaly-code');
  if(buyer){
    capBtn.style.display='';
    joinBtn.style.display='';joinBtn.classList.remove('primary');joinBtn.classList.add('secondary');
  }else{
    capBtn.style.display='none';
    joinBtn.style.display='';joinBtn.classList.remove('secondary');joinBtn.classList.add('primary');
  }
}
// Игрок пришёл по QR/ссылке капитана: один экран — только имя, дальше сразу в его комнату.
// Капитан (тот, кто открыл игру без ссылки и купил её) создаёт комнату один раз.
function roomFromUrl(){try{const m=location.search.match(/[?&]room=([a-zA-Z0-9]{4,8})/);return m?m[1].toLowerCase():'';}catch(e){return '';}}
async function joinFromLink(code){
const card=$('role-card');if(!card)return;
card.classList.add('join-mode');           // у гостя нет кнопок «я капитан» и «я игрок»
const ib=$('join-box');if(ib)ib.classList.add('hidden');
if(!window.NET){$('role-status').textContent='Нет связи с Firebase.';if(ib)ib.classList.remove('hidden');$('room-input').value=code;return;}
$('role-status').textContent='Входим в команду '+code+'…';
try{await NET.joinRoom(code.toUpperCase(),player);toast('Вы в команде: '+code);screen('lobby');}
catch(e){
$('role-status').textContent='';
if(ib)ib.classList.remove('hidden');
$('room-input').value=code;
$('join-error').textContent=e&&e.message?e.message:'Не удалось войти в комнату.';
}
}
const homeBtn=$('home-button');if(homeBtn)homeBtn.onclick=()=>screen('home');
const preloaded={};
function preloadVideo(name){if(preloaded[name])return preloaded[name];const v=document.createElement('video');v.src=asset(name);v.muted=true;v.preload='auto';v.playsInline=true;v.load();preloaded[name]=v;return v;}
function connectedPlayers(){const r=window.NET&&NET.room;if(!r)return[];return Object.entries(r.players||{}).filter(([uid,p])=>p.connected!==false);}
function doneCount(phase){return connectedPlayers().filter(([uid,p])=>p.seg===phase).length;}
function allDone(phase){const ps=connectedPlayers();return ps.length>0&&ps.every(([uid,p])=>p.seg===phase);}
function refreshMovieGate(){if(!(window.NET&&NET.inRoom()&&NET.isCaptain())||!movie.gate)return;const ps=connectedPlayers();if(allDone(movie.gate)){$('movie-next').classList.remove('hidden');$('movie-title').textContent='Команда готова — продолжайте';}else{$('movie-next').classList.add('hidden');$('movie-title').textContent='Ждём игроков… '+doneCount(movie.gate)+'/'+ps.length;}}
function refreshBattleGate(){if(!(window.NET&&NET.inRoom()&&NET.isCaptain()))return;const ps=connectedPlayers();if(allDone('rules')){$('battle-start').disabled=false;$('loading-note').textContent='';}else{$('battle-start').disabled=true;$('loading-note').textContent='Ждём, когда все дослушают… '+doneCount('rules')+'/'+ps.length;}}
async function movie(file,title,next,offset){stopAudio();screen('cinema');const v=$('movie');v.src=asset(file);v.muted=muted||!(window.NET&&NET.inRoom()&&NET.isCaptain());v.loop=false;clearTimeout(movie.waitT);clearTimeout(movie.stallT);clearTimeout(movie.forceT);if(offset&&offset>0.5){const seek=()=>{try{const d=v.duration||0;v.currentTime=d>0?Math.min(offset,Math.max(0,d-0.5)):offset;}catch(e){}};v.addEventListener('loadedmetadata',seek,{once:true});}
v.onended=()=>{clearTimeout(movie.stallT);const segId=(next===cinemaNext)?'cinema':'intro';if(window.NET&&NET.inRoom()){NET.setSeg(segId);if(NET.isCaptain()){movie.gate=segId;refreshMovieGate();movie.forceT=setTimeout(()=>{if(current==='cinema'&&NET.isCaptain()&&$('movie-next').classList.contains('hidden')){$('movie-next').classList.remove('hidden');$('movie-title').textContent='Продолжаем без отстающих';}},12000);}else{$('movie-next').classList.add('hidden');$('movie-title').textContent='Ожидание капитана…';}}else{$('movie-next').classList.remove('hidden');}};v.onwaiting=()=>{clearTimeout(movie.stallT);movie.stallT=setTimeout(()=>{if(window.NET&&NET.inRoom()&&NET.isCaptain()&&current==='cinema'&&!v.ended){toast('Видео застряло. Нажмите «Продолжить», чтобы вести команду дальше.');$('movie-next').classList.remove('hidden');}},12000);};v.onplaying=()=>{clearTimeout(movie.stallT);};v.onerror=()=>{toast('Не удалось загрузить видео.');$('movie-retry').classList.remove('hidden');};$('movie-title').textContent=title;$('movie-next').classList.add('hidden');$('movie-retry').classList.add('hidden');$('movie-next').onclick=(window.NET&&NET.inRoom()&&NET.isCaptain())?((next===cinemaNext)?cinemaNext:introNext):next;try{await v.play();}catch{setTimeout(()=>{v.play().catch(()=>{$('movie-retry').classList.remove('hidden');});},1200);}}
$('movie-retry').onclick=()=>{$('movie').play().then(()=>$('movie-retry').classList.add('hidden')).catch(()=>toast('Коснитесь кнопки ещё раз, чтобы включить видео.'));};

function showBrief(){screen('brief');const online=window.NET&&NET.inRoom();const cap=online&&NET.isCaptain();$('battle-start').disabled=true;$('loading-note').textContent=online&&!cap?'Ждём, когда капитан начнёт оборону…':'';const enable=()=>{if(window.NET&&NET.inRoom()){NET.setSeg('rules');if(NET.isCaptain()){refreshBattleGate();clearTimeout(showBrief.forceT);showBrief.forceT=setTimeout(()=>{if(current==='brief'&&NET.isCaptain()&&$('battle-start').disabled){$('battle-start').disabled=false;$('loading-note').textContent='';toast('Не все игроки ответили — продолжаем.');}},25000);}else{$('battle-start').disabled=true;$('loading-note').textContent='Ждём, когда капитан начнёт оборону…';}}else{$('battle-start').disabled=false;$('loading-note').textContent='';}};const a=sound('v01_hits_rules.mp3',.9);if(a){a.onended=enable;a.onerror=()=>{toast('Не удалось загрузить инструкцию.');enable();};}else{enable();}if(online)loadAssets().catch(()=>{});}
function intro(){movie('v01_intro.mp4','ВОЛЬТ · ОБОРОНА',showBrief);}
$('start').onclick=()=>{goFullscreen();movie('prologue_volt_city.mp4','ПРОЛОГ · ГОРОД',intro);};
// Кнопок «Инструкция» и «Повторить видео» на экране обороны больше нет — проверяем, что они есть,
// иначе обращение к отсутствующему узлу роняло весь модуль обороны.
const repeatIntroBtn=$('repeat-intro'),rulesAudioBtn=$('rules-audio');
if(repeatIntroBtn)repeatIntroBtn.onclick=intro;
if(rulesAudioBtn)rulesAudioBtn.onclick=showBrief;
// ---- Загрузка атласов тварей: терпимо к медленной сети и к Safari на iPhone ----
// Safari сообщает «загружено» раньше, чем готов рисовать кадр, и одна медленная
// картинка раньше роняла всю пачку — бой оставался с одними точками здоровья.
// Теперь каждая картинка грузится отдельно, с повторами, и проверяется пробным кадром.
// Пробный кадр нужен только чтобы браузер распаковал картинку. Выбрасывать атлас
// по нему НЕЛЬЗЯ: у глаза и материнской сферы первый кадр полностью прозрачный,
// и такая проверка оставляла вместо твари круг-заглушку.
function spriteDraws(im,meta){
  try{
    var c=document.createElement('canvas');c.width=64;c.height=64;
    var cx=c.getContext('2d');
    var frames=[0,Math.floor(meta.frames/2),meta.frames-1];
    for(var k=0;k<frames.length;k++){
      var idx=frames[k],sx=(idx%meta.cols)*meta.cellW,sy=Math.floor(idx/meta.cols)*meta.cellH;
      cx.clearRect(0,0,64,64);
      cx.drawImage(im,sx,sy,meta.cellW,meta.cellH,0,0,64,64);
      var d=cx.getImageData(0,0,64,64).data,seen=0;
      for(var i=3;i<d.length;i+=4){if(d[i]>24){seen++;if(seen>20)return true;}}
    }
    return false;
  }catch(e){return true;}
}
function loadSprite(key){
  if(sprites[key]||spritePending[key])return Promise.resolve(!!sprites[key]);
  var meta=SPRITES[key],attempt=0;
  return new Promise(function(resolve){
    function next(){
      attempt++;
      var im=new Image(),done=false;
      spritePending[key]=true;
      function finish(ok){
        if(done)return;done=true;clearTimeout(timer);
        if(ok){sprites[key]=im;spritePending[key]=false;}
        else if(attempt<3){setTimeout(next,700*attempt);return;}
        else spritePending[key]=false;
        resolve(!!ok);
      }
      var timer=setTimeout(function(){finish(false);},30000);
      im.onload=function(){
        var dec=(typeof im.decode==='function')?im.decode().catch(function(){}):Promise.resolve();
        dec.then(function(){finish(!!im.naturalWidth);});
      };
      im.onerror=function(){finish(false);};
      im.src='assets/'+meta.file+(attempt>1?('?r='+attempt):'');
    }
    next();
  });
}
function retrySprite(key){if(!SPRITES[key]||sprites[key])return;loadSprite(key);}
async function loadAssets(){
if(mediaConfig)return;
// Покадровая анимация: пять картинок-атласов с прозрачностью вместо пяти видео.
// Так одинаково работает и на iPhone, и на Android, и не упирается в лимит видео.
const config={"motherOpenStart":1.5,"motherOpenEnd":2.8,"crops":{}};
mediaConfig=config;
await Promise.all(Object.keys(SPRITES).map(loadSprite));
}
$('battle-start').onclick=async()=>{const btn=$('battle-start');btn.disabled=true;$('loading-note').textContent='Подготовка обороны…';try{await loadAssets();if(window.NET&&NET.inRoom()){if(!NET.isCaptain()){toast('Старт обороны даёт капитан.');$('loading-note').textContent='Ждём, когда капитан начнёт оборону…';}else{NET.setPhase('battle',Date.now()+6000,300000);$('loading-note').textContent='Ожидаем общий старт…';}}else{await playSources();begin(300);}}catch(e){toast('Не удалось загрузить: '+e.message);}finally{btn.disabled=false;if(!(window.NET&&NET.inRoom()))$('loading-note').textContent='';}};
function stopMonsters(){Object.values(videos).forEach(v=>v.pause());$('monsters').replaceChildren();}
async function playSources(){return Promise.resolve();}
function monsterNode(key){return{};}
const animationRates={spider:1,octopus:1,eye:1,sphere:1,mother:1};
function drawSpriteFallback(key,x,y,size){
  // Если картинка не готова — рисуем заметный силуэт, но не пустоту.
  const c={spider:'#7a3fa0',sphere:'#2fb7c9',octopus:'#3f8f78',eye:'#c94a4a',mother:'#9b3ad0'}[key]||'#59d6c9';
  ctx.save();ctx.globalAlpha=.92;ctx.fillStyle=c;
  ctx.beginPath();ctx.ellipse(x,y,size*.34,size*.30,0,0,Math.PI*2);ctx.fill();ctx.restore();
}
function positionMonster(node,key,x,y,size){const s=SPRITES[key],im=sprites[key];if(!s)return;if(!im){retrySprite(key);drawSpriteFallback(key,x,y,size);return;}const t=(node&&typeof node.t==='number'?node.t:0);const idx=Math.floor(t*s.fps)%s.frames;const sx=(idx%s.cols)*s.cellW,sy=Math.floor(idx/s.cols)*s.cellH;const scale=size/Math.max(s.cellW,s.cellH);/* рисуем только по целым пикселям: дробный край давал сглаженную полосу на телефоне */const dw=Math.round(s.cellW*scale),dh=Math.round(s.cellH*scale),dx=Math.round(x-dw/2),dy=Math.round(y-dh/2);ctx.drawImage(im,sx,sy,s.cellW,s.cellH,dx,dy,dw,dh);}
function motherCanHit(){if(!game||!game.boss||game.elapsed<game.stunnedUntil)return false;const s=SPRITES.mother,dur=s.frames/s.fps,t=(game.boss.t||0)%dur;return t>=mediaConfig.motherOpenStart&&t<=mediaConfig.motherOpenEnd&&!game.boss.hitThisCycle;}
const canvas=$('field'),ctx=canvas.getContext('2d');let width=0,height=0;
function resize(){const r=canvas.getBoundingClientRect();width=r.width||innerWidth;height=r.height||innerHeight;const dpr=Math.min(devicePixelRatio||1,2);canvas.width=Math.round(width*dpr);canvas.height=Math.round(height*dpr);ctx.setTransform(dpr,0,0,dpr,0,0);}
window.addEventListener('resize',()=>{if(game){resize();if(innerHeight>innerWidth)pause();}});
function begin(duration){if(game)return;/* второй запуск боя на том же устройстве запрещён: отсюда «бой пошёл заново» */stopAudio();startMusic();screen('battle');resize();game={duration,elapsed:0,score:0,kills:0,stuns:0,stunnedUntil:0,monsters:[],sparks:[],spawn:0,last:performance.now(),paused:false,mother:false,boss:null,netClock:0,netWarn:false};$('pause-modal').classList.add('hidden');$('boss-tip').classList.add('hidden');$('street').currentTime=0;$('street').play().catch(()=>{});$('score').textContent='0';$('team-score').textContent='0';$('clock').textContent=timeLabel(duration);if(window.NET&&NET.inRoom()){NET.checkNode().then(ok=>{if(!ok&&game&&!game.nodeWarn){game.nodeWarn=true;toast('Устройство не зарегистрировано в комнате — счёт не попадёт в общий.');}});}requestAnimationFrame(tick);}


// Просмотр боя без комнаты: index.html?field=1 (проверить тварей на живом телефоне).

window.__fieldPreview=function(){try{toast('Загрузка тварей…');return loadAssets().then(function(){screen('battle');resize();begin(900);return 'started';}).catch(function(e){console.warn('field',e);return String(e);});}catch(e){console.warn('field',e);return String(e);}};

if(/[?&]field=1/.test(location.search))setTimeout(function(){window.__fieldPreview();},800);
// Атласы тварей прогреваем заранее, чтобы бой начинался без ожидания.
setTimeout(function(){try{loadAssets().catch(function(){});}catch(e){}},3000);function spawn(type,origin=null){diagnostics.counts.spawns[type]=(diagnostics.counts.spawns[type]||0)+1;const child=!!origin;const ground=type==='spider';const lane=.76+Math.random()*.13;game.monsters.push({type,hp:TYPES[type].hp,maxHp:TYPES[type].hp,x:origin?.x??(.43+Math.random()*.14),y:origin?.y??(ground?lane:.43+Math.random()*.15),angle:ground?(Math.random()<.5?0:Math.PI):(.25+Math.random()*.5)*Math.PI,age:0,phase:Math.random()*6,dead:false,flash:0,node:monsterNode(type),child,scale:child?.42:1,lane,vx:(Math.random()-.5)*.3,vy:child?.20:0});}
function animateMonster(m,dt){m.age+=dt;const speed=TYPES[m.type].speed;
if(m.child&&m.age<.65){m.vy+=.65*dt;m.x+=m.vx*dt;m.y+=m.vy*dt;return;}
if(m.type==='spider'){const direction=Math.cos(m.angle)>=0?1:-1;m.x+=direction*speed*2.3*dt;m.y+=(m.lane-m.y)*Math.min(1,dt*9);}
else{m.x+=Math.cos(m.angle)*speed*1.5*dt;m.y+=Math.sin(m.angle)*speed*1.5*dt;if(m.type==='eye')m.angle+=Math.sin(m.age*3+m.phase)*1.7*dt;if(m.type==='octopus')m.x+=Math.sin(m.age*4+m.phase)*.055*dt;}
}
function drawMonster(m,size){/* целые координаты: дробное смещение давало сглаженную полосу по краю кадра на телефоне */const x=Math.round(m.x*width),y=Math.round(m.y*height);const actual=size*m.scale;ctx.save();ctx.translate(x,y);let bob=m.type==='spider'?Math.sin(m.age*17+m.phase)*actual*.012:Math.sin(m.age*7+m.phase)*actual*.025;let tilt=m.type==='spider'?Math.sin(m.age*13+m.phase)*.025:Math.sin(m.age*5+m.phase)*.06;ctx.rotate(tilt);if(m.type==='spider'){ctx.save();ctx.fillStyle='rgba(0,0,0,.28)';ctx.beginPath();ctx.ellipse(0,actual*.32,actual*.36,actual*.06,0,0,Math.PI*2);ctx.fill();ctx.restore();}positionMonster({t:m.age+m.phase},m.type,0,bob,actual);ctx.restore();}
function tick(now){if(!game)return;if(game.paused){game.last=now;requestAnimationFrame(tick);return;}const dt=Math.min((now-game.last)/1000,.1);game.last=now;game.elapsed+=dt;if(game.elapsed>=game.duration){finish();return;}const wave=waveAt(game.elapsed,game.duration),size=Math.max(90,width*.14);
game.spawn+=dt;const interval=[1.3,.85,.95,.7,.85][wave];if(wave<4&&game.spawn>=interval&&game.monsters.length<16&&game.elapsed>=game.stunnedUntil){game.spawn=0;const count=wave===1?3:wave===3?2:1;for(let i=0;i<count;i++)spawn(chooseType(wave));}
game.mother=wave===4;if(window.NET&&NET.inRoom()){game.netClock+=dt;if(game.netClock>=2){game.netClock=0;NET.reportResult({score:game.score,kills:game.kills,stuns:game.stuns}).catch(()=>{if(game&&!game.netWarn){game.netWarn=true;toast('Не удалось отправить счёт — проверьте связь.');}});}}$('clock').textContent=timeLabel(game.duration-game.elapsed);$('score').textContent=game.score;$('team-score').textContent=window.NET&&NET.inRoom()?teamScore+game.score:game.score;
ctx.clearRect(0,0,width,height);
if(game.mother){if(!game.boss){game.boss={t:0,hitThisCycle:false,burstThisCycle:false,spawnClock:0};}game.boss.t+=dt;positionMonster(game.boss,'mother',width*.5,height*.43,Math.min(height*.65,width*.28));}
for(const m of game.monsters){animateMonster(m,dt);drawMonster(m,size);
const x=m.x*width,y=m.y*height,actual=size*m.scale;
if(m.maxHp>1){for(let i=0;i<m.maxHp;i++){ctx.beginPath();ctx.arc(x+(i-(m.maxHp-1)/2)*10,y-actual*.32,3,0,Math.PI*2);ctx.fillStyle=i<m.hp?'#43f1de':'#405c60';ctx.fill();}}
if(m.flash>0){m.flash-=dt;ctx.strokeStyle='#dffffb';ctx.lineWidth=2;ctx.beginPath();ctx.arc(x,y,actual*.3,0,Math.PI*2);ctx.stroke();}
if(m.x<-.12||m.x>1.12||m.y<-.15||m.y>1.15)m.dead=true;
}
game.monsters=game.monsters.filter(m=>!m.dead);
if(game.mother){const boss=game.boss,s=SPRITES.mother,dur=s.frames/s.fps,t=(boss.t||0)%dur;if(t<boss.lastTime){boss.hitThisCycle=false;boss.burstThisCycle=false;}boss.lastTime=t;
if(motherCanHit()&&game.elapsed>=game.stunnedUntil){boss.spawnClock+=dt;if(boss.spawnClock>=.13&&game.monsters.length<36){boss.spawnClock=0;diagnostics.counts.bossBursts++;const types=['spider','sphere','octopus','eye'];const type=types[Math.floor(Math.random()*types.length)];const s=Math.min(height*.65,width*.28);spawn(type,{x:.5+(Math.random()-.5)*.04,y:.43+s*.23/height});}}else boss.spawnClock=0;
$('boss-tip').classList.toggle('hidden',!motherCanHit());
}
for(const s of game.sparks){s.life-=dt;ctx.globalAlpha=Math.max(0,s.life/.6);ctx.strokeStyle='#45eee2';ctx.lineWidth=2;ctx.beginPath();ctx.arc(s.x,s.y,(.6-s.life)*70+8,0,Math.PI*2);ctx.stroke();if(s.text){ctx.fillStyle='#30e5dc';ctx.font='700 28px QuestSans';ctx.textAlign='center';ctx.fillText(s.text,s.x,s.y-20-(.6-s.life)*35);}ctx.globalAlpha=1;}
game.sparks=game.sparks.filter(s=>s.life>0);requestAnimationFrame(tick);
}
canvas.addEventListener('pointerdown',e=>{if(!game||game.paused||e.button>0)return;e.preventDefault();const r=canvas.getBoundingClientRect(),x=e.clientX-r.left,y=e.clientY-r.top;let points=0;const size=Math.max(90,width*.14);
let hitMonster=false;
for(let i=game.monsters.length-1;i>=0;i--){const m=game.monsters[i];if(!m.dead&&Math.hypot(x-m.x*width,y-m.y*height)<size*m.scale*.38){hitMonster=true;const hit=applyHit(m);m.flash=.15;points=hit.points;if(hit.killed){game.kills++;sound(fx[m.type]);}break;}}
if(!hitMonster&&game.mother&&Math.hypot(x-width*.5,y-height*.43)<Math.min(height*.65,width*.28)*.35&&motherCanHit()){game.boss.hitThisCycle=true;points=100;game.stuns++;game.stunnedUntil=game.elapsed+5;sound(fx.mother);}
game.score+=points;$('score').textContent=game.score;$('team-score').textContent=window.NET&&NET.inRoom()?teamScore+game.score:game.score;game.sparks.push({x,y,life:.6,text:points?'+'+points:''});sound(fx.impulse,.25);
});
function pause(){if(!game||game.paused)return;game.paused=true;Object.values(videos).forEach(v=>v.pause());$('street').pause();stopAudio();$('pause-modal').classList.remove('hidden');}
$('battle-pause').onclick=pause;window.__testSkipBattle=function(){if(game){game.elapsed=game.duration;}};$('resume').onclick=()=>{if(!game)return;game.paused=false;Object.entries(videos).forEach(([k,v])=>v.play().catch(e=>report('video-resume',files[k],e)));startMusic();game.last=performance.now();$('pause-modal').classList.add('hidden');$('street').play().catch(()=>{});};
$('quit').onclick=()=>{game=null;stopMonsters();$('street').pause();$('pause-modal').classList.add('hidden');screen('brief');};
document.addEventListener('visibilitychange',()=>{if(document.hidden){if(game)pause();if(current==='cinema'){$('movie').pause();}}});
function finish(){const g=game;$('clock').textContent='00:00';game=null;stopMonsters();$('street').pause();stopAudio();$('result-score').textContent=g.score;$('result-name').textContent=player;$('result-kills').textContent=(g.kills+g.stuns);$('result-stuns').textContent=g.stuns;store('anomaly-last-result',JSON.stringify({player,score:g.score,kills:g.kills,stuns:g.stuns}));if(window.NET&&NET.inRoom()){lastOwnFinal=g.score;NET.reportResult({score:g.score,kills:g.kills,stuns:g.stuns}).then(()=>new Promise(res=>setTimeout(res,1200))).then(()=>NET.readTeam()).then(players=>{let total=g.score;Object.entries(players||{}).forEach(([uid,p])=>{if(uid!==NET.uid)total+=(p.score||0);});$('result-team').textContent=total;}).catch(()=>{$('result-team').textContent=(teamScore+g.score);});}else{$('result-team').textContent=g.score;}screen('result');if(window.NET&&NET.inRoom()&&NET.isCaptain()){/* комнату выводим из состояния «бой»: иначе перезагрузка или переподключение устройства запускали бой заново вместо итога */NET.setPhase('result',Date.now()).catch(()=>{});}}

// ===== КОМАНДНАЯ ИГРА ЧЕРЕЗ FIREBASE (финальная версия) =====
let teamScore=0;let lastOwnFinal=0;let warnedNoNode=false;let selectedSize=2;
function esc(s){return String(s).replace(/[&<>"]/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[c]));}
if(!$('result-team')){const rt=document.createElement('p');rt.className='note';rt.id='result-team';$('result').querySelector('.result-stats').after(rt);}
(function probeStreet(){const v=$('street');if(v.getAttribute('src'))return;const cand=['defense_street.mp4','street_loop.webm','street.webm','street_loop.mp4','street.mp4'];let i=0;const tryNext=()=>{if(i>=cand.length)return;v.src=asset(cand[i++]);v.onerror=tryNext;v.onloadeddata=()=>{v.onerror=null;};v.load();};tryNext();})();
const roleSec=document.createElement('section');roleSec.className='screen';roleSec.id='role';
roleSec.innerHTML='<div class="glass brief-card" id="role-card"><p class="note" id="role-name"></p><p class="note" id="role-hint"></p><div class="lobby-buttons" id="role-buttons"><button class="primary" id="role-captain" type="button">Я капитан — создать комнату</button><button class="secondary" id="role-join" type="button" style="display:none">Я игрок — ввести код</button></div><div id="buy-code-box" class="hidden"><p class="note">Код покупки спрашиваем один раз: дальше он запомнится на этом телефоне.</p><label for="buy-code">Код покупки</label><input id="buy-code" autocomplete="off" autocapitalize="characters" spellcheck="false" placeholder="Код покупки"><div class="lobby-buttons"><button class="primary" id="buy-code-go" type="button">Проверить и создать комнату</button></div><p class="note" id="buy-code-err"></p></div><div id="create-box" class="hidden"><label>Сколько игроков в команде (включая вас)? Нажмите цифру:</label><div id="size-grid" style="display:grid;grid-template-columns:repeat(5,1fr);gap:6px;margin:8px 0">'+[1,2,3,4,5,6,7,8,9,10].map(n=>'<button type="button" class="secondary size-pick" data-n="'+n+'">'+n+'</button>').join('')+'</div><div class="lobby-buttons"><button class="primary" id="create-go" type="button">Создать комнату →</button></div><p class="note" id="create-error"></p></div><div id="join-box" class="hidden"><label for="room-input">Код команды</label><input id="room-input" placeholder="например a1b2c3" autocomplete="off" enterkeyhint="go"><div class="lobby-buttons"><button class="primary" id="join-go" type="button">Войти в команду →</button></div><p class="note" id="join-error"></p></div><p class="note" id="role-status"></p><div class="lobby-buttons"><button class="secondary hidden" id="role-solo" type="button">Продолжить одному</button></div></div>';
$('app').append(roleSec);
function pickSize(n){selectedSize=n;roleSec.querySelectorAll('.size-pick').forEach(b=>{const on=+b.dataset.n===n;b.classList.toggle('primary',on);b.classList.toggle('secondary',!on);});}
roleSec.addEventListener('click',e=>{const b=e.target.closest?e.target.closest('.size-pick'):null;if(b)pickSize(+b.dataset.n);});
function exitRoleModes(){const card=$('role-card');card.classList.remove('join-mode');card.classList.remove('create-mode');$('role-buttons').style.display='';$('role-hint').style.display='';$('join-box').classList.add('hidden');$('create-box').classList.add('hidden');$('join-error').textContent='';$('create-error').textContent='';$('role-status').textContent='';}
function markRoleChoice(which){['role-captain','role-join'].forEach(function(id){const b=$(id);if(!b)return;const on=(id==='role-'+which);b.classList.toggle('primary',on);b.classList.toggle('secondary',!on);});const rn=$('role-name');if(rn)rn.textContent=(which==='captain'?'Капитан: ':'Игрок: ')+player;}
$('role-join').onclick=()=>{exitRoleModes();markRoleChoice('join');$('role-card').classList.add('join-mode');$('join-box').classList.remove('hidden');$('room-input').value='';setTimeout(()=>{$('room-input').focus();},50);};
function startCreateRoom(){
if(!window.NET){$('role-status').textContent='Нет связи с Firebase — доступен одиночный режим.';$('role-solo').classList.remove('hidden');return;}
exitRoleModes();$('role-card').classList.add('create-mode');
$('role-buttons').style.display='none';$('role-hint').style.display='none';
$('create-box').classList.remove('hidden');
pickSize(parseInt(read('anomaly-teamsize'),10)||2);
}
$('role-captain').onclick=()=>{markRoleChoice('captain');if(!accessOk){showBuyCode();return;}startCreateRoom();};
document.addEventListener('click',function(e){if(e.target&&e.target.id==='buy-code-go')checkBuyCode();});
$('create-go').onclick=async()=>{if(!window.NET){$('role-status').textContent='Нет связи с Firebase.';$('role-solo').classList.remove('hidden');return;}const n=selectedSize;store('anomaly-teamsize',String(n));goFullscreen();$('role-status').textContent='Создаём комнату…';try{const code=await NET.createRoom(player,n);toast('Сохраните код команды: '+code.toLowerCase());screen('lobby');}catch(e){$('role-status').textContent=e.message||'Не удалось создать комнату.';}};
$('room-input').addEventListener('focus',()=>{setTimeout(()=>{$('room-input').scrollIntoView({block:'center',behavior:'smooth'});},350);});
$('room-input').addEventListener('keydown',e=>{if(e.key==='Enter'){e.preventDefault();$('join-go').click();}});
$('role-solo').onclick=()=>screen('lobby');
$('join-go').onclick=async()=>{if(!window.NET){$('role-status').textContent='Нет связи с Firebase.';$('role-solo').classList.remove('hidden');return;}goFullscreen();const code=($('room-input').value||'').trim().toUpperCase();if(code.length<4){$('join-error').textContent='Введите код команды.';return;}$('join-error').textContent='';$('role-status').textContent='Подключаемся…';try{await NET.joinRoom(code,player);toast('Вы в команде. Сохраните код: '+code.toLowerCase());screen('lobby');}catch(e){$('role-status').textContent='';$('join-error').textContent=e.message||'Комната не найдена';}};
function renderLobby(room){preloadVideo('prologue_volt_city.mp4');preloadVideo('v01_intro.mp4');const host=$('lobby').querySelector('.lobby-card')||$('lobby').firstElementChild;if(!host)return;const isCap=!!(room&&room.captain===NET.uid);const list=room?Object.entries(room.players||{}):[];const online=list.filter(([uid,p])=>p.connected!==false).length;const size=(room&&room.state&&room.state.teamSize)||2;const full=online>=size;const ph=room.state&&room.state.phase;
const sig=[isCap?1:0,online,size,ph,room?room.code:'',list.map(([u,p])=>u+(p.connected!==false?1:0)+(p.name||'')).join(',')].join('|');
if(host.dataset.sig===sig)return;host.dataset.sig=sig;
host.innerHTML='<div class="lobby-rules"><h3>Импульс команды</h3>'
+'<table class="imp-table"><tbody><tr><td class="v plus">+100</td><td>задание пройдено</td></tr></tbody></table>'
+'<div class="imp-sub">Штрафы</div>'
+'<table class="imp-table"><tbody>'
+'<tr><td class="v">−15</td><td>подсказка</td></tr>'
+'<tr><td class="v">−25</td><td>помощь Вольта</td></tr>'
+'<tr><td class="v">−8</td><td>неверная попытка</td></tr>'
+'<tr><td class="v">−5</td><td>повтор просмотра</td></tr>'
+'</tbody></table></div>'
+'<div class="lobby-team">'
+'<h2>Команда на связи</h2>'
+'<p class="note">'+(room?(ph==='result'?'Оборона завершена. Ждите, пока капитан запустит повтор.':(isCap?(full?'Все в сборе — можно начинать квест.':'Ожидание игроков: подключилось '+online+' из '+size+'.'):'Подключилось '+online+' из '+size+'. Ждём старта капитана…')):'Подключаемся…')+'</p>'
+'<div class="player-info"><strong>'+(isCap?'Капитан: ':'Игрок: ')+esc(player)+'</strong>'+(room&&!NET.captainOnline()?'<small>⚠ капитан не на связи — выбираем нового</small>':'')+'</div>'
+'<div class="roomcode"><div class="roomcode-main"><span>Код команды</span><strong id="room-code">'+(room?room.code.toLowerCase():'…')+'</strong><button class="secondary" id="room-copy" type="button">Копировать</button></div><div class="roomqr" id="room-qr"></div></div>'
+(isCap?'<button class="primary lobby-start" id="start-quest" type="button"'+(full?'':' disabled')+'>Начать квест →</button>':'')
+'</div>';
const qrEl=host.querySelector('#room-qr');
if(qrEl&&room&&window.QRCode){const code=room.code.toLowerCase();if(qrEl.dataset.code!==code){qrEl.dataset.code=code;qrEl.innerHTML='';try{new QRCode(qrEl,{text:location.origin+location.pathname+'?room='+code,width:104,height:104,correctLevel:QRCode.CorrectLevel.M});}catch(e){}}}
}
$('lobby').addEventListener('click',e=>{
const id=e.target&&e.target.id;const r=window.NET&&NET.room;const curSize=(r&&r.state&&r.state.teamSize)||2;
if(id==='room-copy'){const el=$('room-code');const c=el?el.textContent:'';if(c&&navigator.clipboard)navigator.clipboard.writeText(c).then(()=>toast('Код скопирован: '+c));}
else if(id==='start-quest'){if(!window.NET||!r||!NET.isCaptain())return;const online=Object.entries(r.players||{}).filter(([uid,p])=>p.connected!==false).length;if(online<curSize){toast('Подключилось '+online+' из '+curSize+'. Дождитесь игроков.');return;}NET.setPhase('cinema',Date.now()+2500);}
else if(id==='leave-room'){if(window.NET)NET.leaveRoom();screen('home');}});
function cinemaNext(){if(window.NET&&NET.inRoom()){if(NET.isCaptain())NET.setPhase('intro',Date.now()+800);}else intro();}
function introNext(){if(window.NET&&NET.inRoom()){if(NET.isCaptain())NET.setPhase('brief',0);}else showBrief();}
let syncCinemaAt=0,syncIntroAt=0,syncBattleAt=0;
if(window.NET){NET.onProgress(t=>{if(current==='role')$('role-status').textContent=t;});
NET.onRoom(room=>{if(current==='lobby')renderLobby(room);if(!room||!room.state)return;const st=room.state;const now=Date.now();
teamScore=Object.entries(room.players||{}).reduce((s,[uid,p])=>uid===NET.uid?s:s+(p.score||0),0);
if(game)$('team-score').textContent=teamScore+game.score;
if(current==='result'){const ownReported=(room.players&&room.players[NET.uid])?room.players[NET.uid].score||0:0;$('result-team').textContent=(teamScore+Math.max(lastOwnFinal,ownReported));}
if(current==='battle'&&room.players&&!room.players[NET.uid]&&!warnedNoNode){warnedNoNode=true;toast('Устройство не зарегистрировано в комнате. Перезайдите по коду.');}
if(window.NET&&NET.isCaptain()){if(current==='cinema')refreshMovieGate();if(current==='brief')refreshBattleGate();}
if(st.phase==='cinema'&&syncCinemaAt!==st.startsAt){syncCinemaAt=st.startsAt||0;syncIntroAt=0;syncBattleAt=0;const d=Math.max(0,(st.startsAt||0)-now);const off=Math.max(0,(now-(st.startsAt||0))/1000);preloadVideo('v01_intro.mp4');setTimeout(()=>{const r=NET.room;if(r&&r.state&&r.state.phase==='cinema')movie('prologue_volt_city.mp4','ПРОЛОГ · ГОРОД',cinemaNext,off);},d);}
if(st.phase==='intro'&&syncIntroAt!==st.startsAt){syncIntroAt=st.startsAt||0;const d=Math.max(0,(st.startsAt||0)-now);const off=Math.max(0,(now-(st.startsAt||0))/1000);setTimeout(()=>{const r=NET.room;if(r&&r.state&&r.state.phase==='intro')movie('v01_intro.mp4','ВОЛЬТ · ОБОРОНА',introNext,off);},d);}
if(st.phase==='brief'&&current!=='brief'&&current!=='battle'){showBrief();}
if(st.phase==='result'&&(current==='battle'||current==='brief')){
// Капитан уже завершил оборону: у всех встаёт итог, а не продолжение боя.
if(game){const g=game;game=null;stopMonsters();$('street').pause();stopAudio();lastOwnFinal=g.score;$('result-score').textContent=g.score;$('result-name').textContent=player;$('result-kills').textContent=(g.kills+g.stuns);$('result-stuns').textContent=g.stuns;$('pause-modal').classList.add('hidden');}
screen('result');
}
if(st.phase==='battle'&&syncBattleAt!==st.startsAt){syncBattleAt=st.startsAt||0;const dur=(st.durationMs||300000)/1000;const startAt=st.startsAt||0;const remain=(startAt+dur*1000-now)/1000;if(remain>1&&!game&&current!=='result'){const d=Math.max(0,startAt-now);if(current!=='brief'&&current!=='battle')showBrief();$('loading-note').textContent=d>0?'Общий старт через '+Math.ceil(d/1000)+'…':'Подключение к идущей обороне…';loadAssets().then(()=>{setTimeout(()=>{const r=NET.room;if(!game&&r&&r.state&&r.state.phase==='battle'){const left=(startAt+dur*1000-Date.now())/1000;if(left>1)playSources().then(()=>begin(left)).catch(()=>begin(left));}},d);}).catch(e=>{syncBattleAt=0;window.__battleRetryN=(window.__battleRetryN||0)+1;if(window.__battleRetryN<=2)toast('Не удалось загрузить видео обороны. Повторяем…');if($('loading-note'))$('loading-note').textContent='Повторяем подключение к обороне…';});}}
});}
screen('home');
})();

// ============================================================
// Подсказка «чей ход», служебные плашки, защита экрана от сна
// ============================================================
(function(){
var CAP_STAGES={code:1,answer:1,quiz:1,protocol:1,play:1,clip:1,reveal:1,result:1,done:1,
countdown:1,city:1,run:1,ask:1,reaction:1,guess:1,verdict:1,word:1,order:1};
var prevCap=null,capHintEl=null,sysEl=null,sysTimer=null,offline=false;

function ensure(id,cls){
var e=document.getElementById(id);
if(!e){e=document.createElement('div');e.id=id;if(cls)e.className=cls;document.body.appendChild(e);}
return e;
}
function room(){return (window.NET&&NET.room)||null;}
function isCap(){return !!(window.NET&&NET.isCaptain&&NET.isCaptain());}
function taskNode(scr){
var r=room();if(!r||!r.tasks)return null;
return r.tasks[scr==='brief'?'task01':scr]||null;
}
function showSys(text,warn,ms){
sysEl=ensure('sys-plaque');
sysEl.textContent=text;
sysEl.className='show'+(warn?' warn':'');
clearTimeout(sysTimer);
if(ms)sysTimer=setTimeout(function(){if(sysEl)sysEl.className='';},ms);
}
function hideSys(){if(sysEl)sysEl.className='';}

// «Следующий шаг у капитана» / «Капитан запускает видео» — только для игроков и только
// в самих заданиях: на инструкции показываем про видео, в игре — про ход капитана.
function paintCapHint(){
try{
var scr=String(document.body.dataset.screen||'');
var isTask=/^task\d+$/.test(scr)||scr==='brief';
var el=ensure('cap-hint');
// Подсказка «Следующий шаг у капитана» убрана совсем (просьба автора 26.11):
// она перекрывала надписи и видео. Плашки «капитан сменился» и «нет связи» остаются.
el.className='';el.textContent='';return;
if(!isTask||isCap()){el.className='';el.textContent='';return;}
var n=taskNode(scr),st=n?(n.stage||''):'';
var txt='';
if(st==='wait')txt='Капитан запускает инструкцию — смотрите вместе';
else if(st&&st!=='intro'&&CAP_STAGES[st])txt='Следующий шаг у капитана';
if(!txt){el.className='';el.textContent='';return;}
if(el.textContent!==txt)el.textContent=txt;
el.className='show';
}catch(e){}
}

function onRoom(room){
try{
paintCapHint();
if(!room)return;
var capUid=room.captain||'';
if(prevCap&&capUid&&capUid!==prevCap&&capUid!==((window.NET&&NET.uid)||'')){
var p=(room.players||{})[capUid];
showSys('Капитан сменился: теперь ведёт '+(p&&p.name?p.name:'другой игрок'),false,7000);
}
prevCap=capUid||prevCap;
}catch(e){}
}
ensure('cap-hint');ensure('sys-plaque');
if(window.NET&&NET.onRoom)NET.onRoom(onRoom);
setInterval(paintCapHint,1000);

// Нет связи: показываем «Нет связи, ждём…» и сами ждём восстановления —
// Firebase переподключается сам, повторных нажатий не нужно.
try{
firebase.database().ref('.info/connected').on('value',function(s){
var on=!!s.val();
if(on===offline)return;
offline=!on;
if(!on)showSys('Нет связи, ждём…',true,0);
// связь вернулась — просто убираем плашку, без сообщения «Связь восстановлена»
else hideSys();
});
}catch(e){}

// Экран не должен гаснуть на всём квесте.
var wakeRef=null;
function keepAwake(){
try{
if(!navigator.wakeLock||!navigator.wakeLock.request||wakeRef)return;
navigator.wakeLock.request('screen').then(function(s){
wakeRef=s;s.addEventListener('release',function(){wakeRef=null;});
}).catch(function(){});
}catch(e){}
}
document.addEventListener('visibilitychange',function(){if(document.visibilityState==='visible')keepAwake();});
document.addEventListener('pointerdown',function(){keepAwake();},{passive:true});
if(document.readyState!=='loading')keepAwake();else document.addEventListener('DOMContentLoaded',keepAwake);

window.__paintCapHint=paintCapHint;
window.__showSys=showSys;
})();
/* ================== ИМПУЛЬС КОМАНДЫ ==================
   Название только «Импульс команды»; слов «баллы», «очки», «резонанс» нет.
   Каждое задание даёт до 100, копится до 1000. Штрафы: подсказка -15,
   «Помощь Вольта» -25, неверная попытка -8, повтор просмотра -5.
   Ниже нуля задание не опускается, штрафы одного задания на другие не переходят.
   Счётчики заданий обнуляются на каждом раунде (Химеры, Голос, Танец), поэтому
   штрафы копятся в комнате: tasks/<задание>/impPen. Пишет только капитан —
   правила базы разрешают запись в задания; остальные видят общую цифру.
   Плашка стоит на экране идущего задания и в бою, а на входе, в лобби,
   на инструкции и на итогах её нет. Итог задания дописывается строкой
   на экран завершения, в карточке города — отдельной строкой. */
(function(){
var ORDER=['task01','task02','task03','task04','task05','task06','task07','task08','task09','task10'];
var TITLES={task01:'Оборона',task02:'Кристальный шифр',task03:'Чувства Лума',task04:'Химеры',
task05:'Голос аномалии',task06:'Танец Лума',task07:'Прорыв к лаборатории',task08:'Код Ядра',
task09:'Стабилизатор',task10:'Город'};
var P_HINT=15,P_ERR=8,P_REPLAY=5,P_VOLT=25;
// Импульс виден только тогда, когда задание действительно играется.
// На первом экране («Запустить инструкцию») и на экране завершения плашки нет:
// там показывать нечего, а строку итога дописываем на экран завершения.
var SHOW_STAGES={
task02:['sequence','swap','reveal'],
task03:['play','reaction'],
task04:['clip','answer'],
task05:['play'],
task06:['dance','order','word'],
task07:['run'],
task08:['view','code'],
task09:['charge'],
task10:['code','protocol','countdown','city']};
// экраны завершения заданий: куда дописывается строка «ИМПУЛЬС КОМАНДЫ — N»
// Каждый экран завершения привязан к своей фазе. Иначе карточка обороны (#result)
// остаётся «видимой» в разметке и перехватывает рамку, пока идёт задание, — и на экране
// завершения задания импульса не видно (нашёл 26.11).
var DONE_SEL=[
{sel:'#t2 .t2-nextwrap',ph:'task02'},
{sel:'#t3 .t3-done',ph:'task03'},
{sel:'#t4 .t4-done',ph:'task04'},
{sel:'#t5 .t5-done',ph:'task05'},
{sel:'#t6 .t6-done',ph:'task06'},
{sel:'#t8 .t8-done',ph:'task08'},
{sel:'#t9 .t9-done',ph:'task09'},
{sel:'#t10 .t10-done',ph:'task10'},
{sel:'#result .result-card',ph:'result'}];

function num(v){v=+v||0;return isFinite(v)?v:0;}
function sum(o){var s=0;if(o&&typeof o==='object'){for(var k in o)s+=num(o[k]);}else s=num(o);return s;}
function room(){return (window.NET&&NET.room)||null;}
function imCap(){try{return !!(window.NET&&NET.isCaptain&&NET.isCaptain());}catch(e){return false;}}
function phase(){try{return String((room()&&room().state&&room().state.phase)||'');}catch(e){return '';}}
function node(name){var r=room();return (r&&r.tasks&&r.tasks[name])||null;}

// ——— какие счётчики задания сколько стоят ———
var WATCH={
task02:[{id:'hint',get:function(n){return num(n.hintLevel);},p:function(v){return v>=3?P_VOLT:P_HINT;},w:'подсказка'}],
task04:[{id:'hint',get:function(n){return sum(n.hintLevel);},p:P_HINT,w:'подсказка'},
        {id:'tries',get:function(n){return sum(n.attempts);},p:P_ERR,w:'ошибка'},
        {id:'reps',get:function(n){return num(n.replays);},p:P_REPLAY,w:'повтор'}],
task05:[{id:'hint',get:function(n){return num(n.hintLevel);},p:function(v){return v>=3?P_VOLT:P_HINT;},w:'подсказка'}],
task06:[{id:'hint',get:function(n){return num(n.hintOrder)+num(n.hintWord);},p:P_HINT,w:'подсказка'},
        {id:'tries',get:function(n){return num(n.attemptsOrder)+num(n.attemptsWord);},p:P_ERR,w:'ошибка'},
        {id:'reps',get:function(n){return num(n.replayClearedAt);},p:P_REPLAY,w:'повтор',stamp:true}],
// Задание 7 штрафов не имеет: только 100 при входе в лабораторию (решение автора 05.12.2026).
task08:[{id:'hint',get:function(n){return num(n.hintLevel);},p:P_HINT,w:'подсказка'},
        {id:'tries',get:function(n){return num(n.attempts);},p:P_ERR,w:'ошибка'},
        {id:'reps',get:function(n){return num(n.replayClearedAt);},p:P_REPLAY,w:'повтор',stamp:true},
        {id:'replay',get:function(n){return num(n.replayId);},p:P_REPLAY,w:'повтор',stamp:true}]
};

var seen={},pen={},seeded={},lastPenalty=null,lastTotal=null,lastParts=null;

// Штрафы копим по приросту счётчиков: сброс раунда (значение уменьшилось) штрафом не считается.
function ledger(){
  if(!imCap())return;
  var r=room();if(!r||!r.code)return;
  Object.keys(WATCH).forEach(function(name){
    var n=node(name);if(!n)return;
    var list=WATCH[name],first=!seeded[name];
    if(first){seeded[name]=true;pen[name]=Math.max(num(pen[name]),num(n.impPen));
      list.forEach(function(k){seen[name+':'+k.id]=k.get(n);});
      return;
    }
    var pts=0,why='',best=0;
    list.forEach(function(k){
      var key=name+':'+k.id,v=k.get(n),prev=seen[key];
      if(prev===undefined){seen[key]=v;return;}
      // Счётчик уменьшился — значение сброшено новым раундом/этапом.
      // Принимаем новое значение за базу и прибавки не начисляем: раньше остаток
      // считался заново, и переход «порядок → слово» съедал лишние 15.
      if(v<prev){seen[key]=v;return;}
      if(v>prev){
        // «Помощь Вольта» дороже обычной подсказки, поэтому каждая прибавленная ступень
        // оценивается отдельно: prev+1, prev+2, ...
        var add=0;
        if(typeof k.p==='function'){for(var i=prev+1;i<=v;i++)add+=k.p(i);}
        else if(k.stamp)add=k.p;
        else add=(v-prev)*k.p;
        // Неверный ответ и подсказка приходят одним событием: берём больший
        // штраф, а не два сразу.
        if(add>best){best=add;why=k.w;}
      }
      seen[key]=v;
    });
    pts=best;
    if(pts>0){
      pen[name]=num(pen[name])+pts;
      lastPenalty={pts:pts,why:why||'штраф',name:name,at:Date.now()};
      try{firebase.database().ref('rooms/'+r.code+'/tasks/'+name+'/impPen').set(Math.round(pen[name]));}catch(e){}
    }
  });
  // Чувства Лума: вердикт перезаписывается каждый раунд, истории в комнате нет.
  // Поэтому ошибку ловим по смене пары «раунд|верно/неверно».
  var n3=node('task03');
  if(n3&&n3.verdict&&typeof n3.verdict.round==='number'){
    var vk=Math.round(num(n3.verdict.round))+':'+(n3.verdict.correct?1:0);
    if(seen['task03:verdict']===undefined){
      // Первый вердикт тоже штрафуем: иначе первая же ошибка в задании
      // выглядит бесплатной, и автор видит «штрафы не считаются».
      seen['task03:verdict']=vk;
      if(n3.verdict.correct){
        var rcur=Math.round(num(n3.verdict.round));
        var rlast=n3.rightRound===undefined?-1:num(n3.rightRound);
        if(rcur>rlast){
          try{firebase.database().ref('rooms/'+r.code+'/tasks/task03').update({right:num(n3.right)+1,rightRound:rcur});}catch(e){}
        }
      }else if(!doneTask('task03')){
        pen['task03']=num(pen['task03'])+P_ERR;
        lastPenalty={pts:P_ERR,why:'ошибка',name:'task03',at:Date.now()};
        try{firebase.database().ref('rooms/'+r.code+'/tasks/task03/impPen').set(Math.round(pen['task03']));}catch(e){}
      }
    }
    else if(seen['task03:verdict']!==vk){
      seen['task03:verdict']=vk;
      if(n3.verdict.correct){
        var rcur2=Math.round(num(n3.verdict.round));
        var rlast2=n3.rightRound===undefined?-1:num(n3.rightRound);
        if(rcur2>rlast2){
          try{firebase.database().ref('rooms/'+r.code+'/tasks/task03').update({right:num(n3.right)+1,rightRound:rcur2});}catch(e){}
        }
      }else{
        pen['task03']=num(pen['task03'])+P_ERR;
        lastPenalty={pts:P_ERR,why:'ошибка',name:'task03',at:Date.now()};
        try{firebase.database().ref('rooms/'+r.code+'/tasks/task03/impPen').set(Math.round(pen['task03']));}catch(e){}
      }
    }
  }
}

function doneTask(name){
  var ph=phase();
  if(name==='task01')return ph==='result'||/^task\d\d$/.test(ph);
  var n=node(name);if(!n)return false;
  if(name==='task07'){
    // Сотня появляется на ПОСЛЕДНЕМ экране задания — где кнопка «Войти в лабораторию»,
    // а не после перехода к записи с камер. Признак финиша 10-го участка: номер 9
    // и новый итог забега (roundAt хранит итог 9-го участка, с которого начался десятый).
    if(ph==='task08'||ph==='task09'||ph==='task10')return true;
    if(num(n.round)>=9&&n.result&&n.result.at){
      var ra=String(n.roundAt||'');
      return !ra||String(n.result.at)!==ra;
    }
    return false;
  }
  return n.stage==='done'||n.completed===true||num(n.completedAt)>0;
}
// Штрафы: у остальных заданий они уже накоплены в комнате, у задания 10 — только по счётчикам.
function penaltyOf(name){
  // Задание 7 штрафов не начисляет вовсе (решение автора 05.12.2026).
  if(name==='task07')return 0;
  var n=node(name),p=num(pen[name]);
  // Своя копия счёта может отставать (капитан ошибся — записал штраф в комнату).
  // Берём большее: тогда цифра одинаковая у всех устройств.
  if(n&&num(n.impPen)>p)p=num(n.impPen);
  if(n){
    // по заданию 10 в комнату новые поля писать нельзя (правила базы), поэтому считаем
    // по накопленным счётчикам кода и протокола
    if(name==='task10')p=Math.max(p,
      Math.max(num(n.codeHintLevel)*P_HINT,num(n.codeAttempts)*P_ERR)+
      Math.max(num(n.protocolHintLevel)*P_HINT,num(n.protocolAttempts)*P_ERR));
  }
  return p;
}
// Сколько из 100 задание уже заработало. Часть заданий идёт порциями
// (по раундам, участкам, фрагментам, процентам зарядки), остальные — целиком в конце.
function earnedOf(name){
  if(name==='task01')return doneTask('task01')?100:0;
  var n=node(name);if(!n)return 0;
  // Чувства Лума: +10 за верный ответ раунда — даже если до этого судья ошибся
  // и исправился. Число засчитанных раундов капитан пишет в поле right.
  if(name==='task03')return Math.min(100,Math.max(0,num(n.right)))*10;
  if(doneTask(name))return 100;
  if(name==='task04'){
    var r=Math.max(0,Math.min(9,num(n.round)));
    return r*10;
  }
  if(name==='task05'){
    var f=Math.max(0,Math.min(3,num(n.fragment)));
    return f*25;
  }
  if(name==='task09'){
    var t=num(n.target)||800,step=t/10;
    return Math.max(0,Math.min(9,Math.floor(num(n.charge)/step)))*10;
  }
  // Финальный экран шифра и города — это уже пройденное задание:
  // код принят / город восстановлен. Сотня должна быть видна здесь же.
  if(name==='task02'&&String(n.stage||'')==='reveal')return 100;
  if(name==='task10'&&String(n.stage||'')==='city')return 100;
  // Остальные (танец, код ядра, прорыв) — сотня в момент завершения:
  // у прорыва это вход в лабораторию (переход к заданию 8).
  return 0;
}
function scoreOf(name){
  if(!node(name)&&name!=='task01')return 0;
  // Штраф идущего задания уменьшает общий импульс сразу: после обороны 100
  // подсказка даёт 85, а сотня добавится по завершении.
  var sc=Math.min(100,earnedOf(name)-Math.round(penaltyOf(name)));
  // Пройденное задание ниже нуля не уходит: долг не переходит на другие задания.
  if(doneTask(name)&&sc<0)sc=0;
  return sc;
}
function totals(){
  var out={total:0,max:ORDER.length*100,parts:[]};
  ORDER.forEach(function(name){
    var done=doneTask(name),sc=scoreOf(name);
    // Часть заданий отдаёт импульс порциями по ходу (раунды, участки, фрагменты,
    // зарядка), остальные — все 100 в момент завершения. До старта задания 0.
    out.parts.push({name:name,title:TITLES[name]||name,score:sc,done:done});
    out.total+=sc;
  });
  out.total=Math.max(0,out.total);
  return out;
}
try{window.__impAddPen=function(name,pts){
  if(!imCap())return;
  var r=room();if(!r||!r.code)return;
  pen[name]=num(pen[name])+num(pts);
  lastPenalty={pts:num(pts),why:'ошибка',name:name,at:Date.now()};
  try{firebase.database().ref('rooms/'+r.code+'/tasks/'+name+'/impPen').set(Math.round(pen[name]));}catch(e){}
};}catch(e){}
try{window.__impulseTotal=function(){try{return totals().total;}catch(e){return 0;}};
window.__impulseTotals=function(){try{return totals();}catch(e){return null;}};}catch(e){}

// ——— плашка ———
function plaque(){
  var e=document.getElementById('impulse-plaque');
  if(!e){
    e=document.createElement('div');e.id='impulse-plaque';
    e.innerHTML='<small class="imp-label">Импульс</small><span class="imp-row"><b class="imp-value">0</b><i class="imp-delta"></i></span>';
    document.body.appendChild(e);
  }
  return e;
}
function showScreen(ph){
  if(ph==='battle')return true;
  if(!/^task\d\d$/.test(ph)||ph==='task01')return false;
  var n=node(ph),st=n?String(n.stage||''):'';
  var allow=SHOW_STAGES[ph]||[];
  return allow.indexOf(st)>=0;
}
function placeIn(e,ph){
  var host=null;
  if(ph==='battle')host=document.querySelector('.battle-hud');
  else if(ph==='task07')host=document.getElementById('t7-hud');
  if(host){
    if(e.parentElement!==host)host.appendChild(e);
    e.classList.add('in-row');
    if(ph==='battle')e.classList.add('hud-panel');else e.classList.remove('hud-panel');
    return true;
  }
  if(e.parentElement!==document.body)document.body.appendChild(e);
  e.classList.remove('in-row');e.classList.remove('hud-panel');
  return false;
}
function impSound(up){
  try{sound(up?'sfx_imp_plus.mp3':'sfx_ui_error.mp3',up?.35:.22);}catch(e){}
}
function impPlus(d,val){
  impSound(true);
  if(val){
    val.classList.remove('imp-bump');void val.offsetWidth;val.classList.add('imp-bump');
    setTimeout(function(){val.classList.remove('imp-bump');},560);
  }
  var e=document.getElementById('impulse-plaque'),dl=e&&e.querySelector('.imp-delta');
  if(dl){
    dl.textContent='+'+d;
    dl.className='imp-delta show plus';
    clearTimeout(paint._t);
    paint._t=setTimeout(function(){dl.className='imp-delta';},2200);
  }
}
// Прибавка в момент завершения: плашки на экране уже нет, поэтому вспыхивает
// та же строка «ИМПУЛЬС КОМАНДЫ — N», которая там стоит.
function impResultFlash(d){
  setTimeout(function(){
    var el=document.querySelector('.imp-result-card')||document.getElementById('imp-t7');
    if(!el)return;
    el.classList.remove('imp-pop');void el.offsetWidth;el.classList.add('imp-pop');
    // На экране итога только итоговое число: прибавку отдельно не пишем.
    setTimeout(function(){el.classList.remove('imp-pop');},800);
  },180);
}
function paint(){
  var e=plaque(),ph=phase(),t=totals(),val=e.querySelector('.imp-value'),dl=e.querySelector('.imp-delta');
  var show=showScreen(ph);
  if(show)placeIn(e,ph);
  e.style.display=show?'inline-flex':'none';
  // Пока висит дельта, число остаётся прежним: 100 → «−15» → через пару секунд 85.
  if(paint._hold){
    if(t.total!==paint._hold.value||!show){
      paint._hold=null;
    }else if(Date.now()<paint._hold.until){
      val.textContent=paint._hold.from;
      lastTotal=t.total;lastParts=t.parts;
      injectResults(t);
      return;
    }else{
      paint._hold=null;
    }
  }
  val.textContent=t.total;
  var prev=lastTotal,d=prev===null?0:t.total-prev;
  // Свежий штраф показываем даже когда сумма выросла (раунд дал +10, ошибка −8).
  var freshPen=lastPenalty&&Date.now()-lastPenalty.at<1400&&show&&prev!==null;
  if(freshPen&&d!==0){
    val.textContent=prev;
    dl.textContent='−'+lastPenalty.pts;
    dl.className='imp-delta show';
    impSound(false);
    paint._hold={from:prev,value:t.total,until:Date.now()+2000};
    lastPenalty=null;
    clearTimeout(paint._t);
    paint._t=setTimeout(function(){dl.className='imp-delta';},2000);
  }else if(d!==0&&show){
    var sign=d>0?'+':'−';
    val.textContent=prev;
    dl.textContent=sign+Math.abs(d);
    dl.className='imp-delta show'+(d>0?' plus':'');
    impSound(d>0);
    if(d>0&&val){
      val.classList.remove('imp-bump');void val.offsetWidth;val.classList.add('imp-bump');
      setTimeout(function(){val.classList.remove('imp-bump');},560);
    }
    paint._hold={from:prev,value:t.total,until:Date.now()+2000};
    clearTimeout(paint._t);
    paint._t=setTimeout(function(){dl.className='imp-delta';},2000);
  }else if(d===0&&show&&lastPenalty&&Date.now()-lastPenalty.at<1800){
    dl.textContent='−'+lastPenalty.pts;
    dl.className='imp-delta show';
    impSound(false);
    lastPenalty=null;
    clearTimeout(paint._t);
    paint._t=setTimeout(function(){dl.className='imp-delta';},2000);
  }else if(!show&&d>0){
    impSound(true);
    impResultFlash(d);
  }
  // строку итога дописываем и когда плашка скрыта: экран завершения задания — не задание
  if(!show){lastTotal=t.total;lastParts=t.parts;injectResults(t);return;}
  lastTotal=t.total;lastParts=t.parts;
  injectResults(t);
}

// ——— строка итога на экране завершения задания ———
function visible(el){
  if(!el)return false;
  var cs=getComputedStyle(el);
  if(cs.display==='none'||cs.visibility==='hidden')return false;
  if(el.hidden)return false;
  var r=el.getBoundingClientRect();
  return r.width>60&&r.height>20;
}
// Рамка должна стоять на одинаковом расстоянии от текста сверху и от кнопки снизу.
// Меряем фактические просветы и добавляем отступ туда, где его меньше.
function balanceCard(line){
  try{
    line.style.marginTop='0px';line.style.marginBottom='0px';
    var r=line.getBoundingClientRect();
    var prev=line.previousElementSibling,next=line.nextElementSibling;
    var above=prev?Math.max(0,Math.round(r.top-prev.getBoundingClientRect().bottom)):0;
    var below=next?Math.max(0,Math.round(next.getBoundingClientRect().top-r.bottom)):0;
    // не больше 16 px добавки: иначе на экранах с «растянутым» содержимым
    // рамка отодвигала кнопку далеко вниз (так было в конце обороны)
    var target=Math.min(Math.max(above,below,12),28);
    line.style.marginTop=Math.max(0,target-above)+'px';
    line.style.marginBottom=Math.max(0,target-below)+'px';
  }catch(e){}
}
var watchedHosts=[];
function watchHost(host,line){
  try{
    if(host.__impWatched)return;
    host.__impWatched=true;
    if(!window.MutationObserver)return;
    var mo=new MutationObserver(function(){
      try{if(line&&!host.contains(line))injectResults(null);}catch(e){}
    });
    mo.observe(host,{childList:true});
    watchedHosts.push(mo);
  }catch(e){}
}
function injectResults(t){
  // Итог импульса на экране завершения видят все — и капитан, и игроки (просьба автора 26.11)
  if(!t)t={total:(typeof lastTotal==='number'?lastTotal:0)};
  // Плашку 7 задания убираем, как только началось другое задание —
  // иначе она висит посреди экрана до конца квеста (нашёл 26.11).
  if(phase()!=='task07'){
    var stale7=document.getElementById('imp-t7');
    if(stale7&&stale7.style.display!=='none')stale7.style.display='none';
    if(document.body.classList.contains('t7-fin'))document.body.classList.remove('t7-fin');
  }
  // Задание 7: последний экран — дверь лаборатории с кнопкой «Войти в лабораторию».
  // Кнопка стоит поверх кадра, поэтому рамку ставим так же — над ней по центру.
  if(phase()==='task07'){
    var lab=document.getElementById('t7-lab');
    var f7=document.getElementById('imp-t7');
    if(lab&&visible(lab)){
      if(!f7){
        f7=document.createElement('div');f7.id='imp-t7';f7.className='imp-result-card imp-fixed-t7';
        f7.innerHTML='<span class="imp-rc-label">ИМПУЛЬС КОМАНДЫ</span><i class="imp-rc-dash">—</i><b class="imp-rc-value">0</b>';
        document.body.appendChild(f7);
      }
      var v7=f7.querySelector('.imp-rc-value');
      var n7=String((t&&t.total)||0);
      if(v7&&v7.textContent!==n7)v7.textContent=n7;
      f7.style.display='flex';
      // положение задаётся стилями (.imp-fixed-t7 и .t7-lab-btn при классе .t7-fin):
      // табличка → рамка → кнопка, всё сверху, без прыжков и без замера
      document.body.classList.add('t7-fin');
    }else{
      if(f7)f7.style.display='none';
      document.body.classList.remove('t7-fin');
    }
    var h7=document.querySelector('.imp-result-card:not(.imp-fixed-t7)');
    if(h7)h7.parentElement&&h7.parentElement.removeChild(h7);
    return;
  }
  var host=null,phNow=phase();
  for(var i=0;i<DONE_SEL.length;i++){
    if(DONE_SEL[i].ph!==phNow)continue;
    var el=document.querySelector(DONE_SEL[i].sel);
    if(el&&visible(el)){host=el;break;}
  }
  if(!host)return;
  // В карточке города импульс уже стоит отдельной строкой рядом с общим временем —
  // вторую рамку там не ставим.
  if(host.closest('#t10'))return;
  // Оборона: рамка идёт внутри карточки итогов, перед рядом кнопок — как на других экранах.
  var line=host.querySelector('.imp-result-card');
  if(!line){
    line=document.createElement('div');
    line.className='imp-result-card';
    line.innerHTML='<span class="imp-rc-label">ИМПУЛЬС КОМАНДЫ</span><i class="imp-rc-dash">—</i><b class="imp-rc-value">0</b>';
  }
  // Химеры: плашка стоит рядом с капсулой, двумя строками под процентами заряда,
  // и ничего не сдвигает — кнопка «Продолжить квест» остаётся на месте.
  if(phNow==='task04'){
    var charge=host.querySelector('.t4-charge')||host;
    line.className='imp-result-card imp-stack';
    line.style.marginTop='';line.style.marginBottom='';
    if(line.parentElement!==charge)charge.appendChild(line);
    var v4=line.querySelector('.imp-rc-value');
    var n4=String((t&&t.total)||0);
    if(v4&&v4.textContent!==n4)v4.textContent=n4;
    return;
  }
  line.className='imp-result-card';
  // «приклеенное» положение сбрасываем только при переходе на другой экран,
  // иначе рамка каждый тик отклеивается и приклеивается заново (дрожит)
  if(line._host!==host){
    line._host=host;
    line.style.position='';line.style.left='';line.style.top='';line.style.bottom='';
    line.style.transform='';line.style.zIndex='';
  }
  // Место рамки — прямо перед кнопкой перехода. Кнопка может лежать внутри обёртки,
  // поэтому ищем её по всему экрану и поднимаемся до прямого ребёнка экрана.
  // небольшие кнопки («Да»/«Нет» в 8 задании) тоже считаем кнопками:
  // раньше порог отсекал их, и рамка падала в самый низ экрана
  var btns=[].filter.call(host.querySelectorAll('button'),function(b){
    if(b.closest('.imp-result-card'))return false;
    var r=b.getBoundingClientRect();
    return r.width>4&&r.height>4;
  });
  var target=null;
  for(var bi=0;bi<btns.length;bi++){
    if(/продолж|дальше|заверш|квест/i.test(String(btns[bi].textContent||''))){target=btns[bi];break;}
  }
  if(!target&&btns.length)target=btns[btns.length-1];
  // Рамка стоит ПО ЦЕНТРУ, прямо над кнопкой перехода, с одинаковым отступом от неё
  // и от текста выше. Отступы заданы в стилях (14 px), поэтому на всех экранах одинаково.
  if(target&&target.parentElement){
    var par=target.parentElement;
    var pcs=getComputedStyle(par);
    if(/flex/.test(pcs.display)&&/row/.test(pcs.flexDirection)&&par.parentElement){
      // ряд кнопок (например «Да»/«Нет») — рамку ставим перед всем рядом
      if(line.parentElement!==par.parentElement||line.nextElementSibling!==par)
        par.parentElement.insertBefore(line,par);
    }else{
      // кнопка остаётся в своей панели: перенос в отдельный контейнер отрывал её
      // от обработчиков и оформления, из-за чего переходы переставали работать
      if(line.parentElement!==par||line.nextElementSibling!==target)par.insertBefore(line,target);
    }
  }else if(line.parentElement!==host||line.nextElementSibling){
    host.appendChild(line);
  }
  // в строке с кнопкой отступы задаёт сама строка; иначе выравниваем замером
  line.style.marginTop='';line.style.marginBottom='';
  // одинаковый отступ от текста выше и от кнопки ниже (не больше 28 px добавки)
  balanceCard(line);
  // и сразу после перерисовки кадра — чтобы рамка не «прыгала» на глазах
  if(window.requestAnimationFrame)requestAnimationFrame(function(){balanceCard(line);});
  watchHost(host,line);
  var val=line.querySelector('.imp-rc-value');
  var num=String((t&&t.total)||0);
  if(val&&val.textContent!==num)val.textContent=num;
  // кнопка снова в своей панели: выравниваем плашку замером, как было до 26 ноября
  if(target)stickAbove(line,target);
}

// Кнопка перехода бывает приклеена к низу экрана (position:absolute) — тогда рамка
// в обычном потоке оказывается под ней и они слипаются. В этом случае вешаем рамку
// прямо над кнопкой: тот же центр, отступ 14 px и та же высота, что у кнопки.
function stickAbove(line,btn){
  var run=function(){
    try{
      var br=btn.getBoundingClientRect();
      if(!br.width||!br.height)return;
      var cs=getComputedStyle(btn);
      var pinned=(cs.position==='fixed'||cs.position==='absolute');
      if(!pinned)return;                 // обычную кнопку не трогаем: рамка стоит в потоке
      var pr=line.getBoundingClientRect();
      var overlap=!(pr.right<br.left||pr.left>br.right||pr.bottom<br.top-2||pr.top>br.bottom-2);
      if(!overlap)return;
      // Кнопка приклеена к низу экрана и наезжает на рамку. Поднимаем кнопку
      // прямо под рамку: тот же центр, отступ 14 px и одна высота с плашкой.
      line.style.marginBottom='0';
      line.style.height=Math.round(br.height)+'px';
      var lr=line.getBoundingClientRect();
      btn.style.position='fixed';
      btn.style.left='50%';
      btn.style.transform='translateX(-50%)';
      btn.style.bottom='auto';
      btn.style.top=Math.round(lr.bottom+14)+'px';
      btn.style.zIndex='8640';
    }catch(e){}
  };
  run();
  if(window.requestAnimationFrame)requestAnimationFrame(run);
}

function tick(){
  try{ledger();}catch(e){}
  try{paint();}catch(e){}
}
if(window.NET&&NET.onRoom)NET.onRoom(function(){try{ledger();}catch(e){}try{paint();}catch(e){}});
document.addEventListener('pointerdown',function(){setTimeout(tick,60);},{passive:true});
setInterval(tick,1200);
if(document.readyState!=='loading')setTimeout(tick,300);else document.addEventListener('DOMContentLoaded',function(){setTimeout(tick,300);});
})();
