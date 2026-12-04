// task02.js — модуль задания 2 «Кристальный шифр» для командной интеграции (сборка 9).
window.Task02=(function(){
const MEDIA={intro:['assets/v02_intro_light.mp4'],sequence:['assets/crystal_sequence.mp4','crystal_sequence.mp4'],reveal:['assets/door_open_lum.mp4','door_open_lum.mp4']};
// Метка версии — своя у каждого файла. Меняется только тот ролик, который реально заменён,
// иначе телефоны зря перекачивают тяжёлые файлы, которые уже лежат в кеше.
const MEDIA_V={intro:'12',sequence:'10',reveal:'9'};
function mediaSrc(name,i){return MEDIA[name][i]+'?v='+MEDIA_V[name];}
const W='#ffffff';
const SHAPES={
diamond:'<svg viewBox="0 0 24 24"><path d="M12 2 L22 12 L12 22 L2 12 Z" fill="'+W+'"/></svg>',
square:'<svg viewBox="0 0 24 24"><rect x="4" y="4" width="16" height="16" fill="'+W+'"/></svg>',
cross:'<svg viewBox="0 0 24 24"><path d="M9 2 h6 v7 h7 v6 h-7 v7 h-6 v-7 H2 v-6 h7 Z" fill="'+W+'"/></svg>',
triangle:'<svg viewBox="0 0 24 24"><path d="M12 3 L22 21 L2 21 Z" fill="'+W+'"/></svg>',
colon:'<svg viewBox="0 0 24 24"><circle cx="12" cy="7" r="3" fill="'+W+'"/><circle cx="12" cy="17" r="3" fill="'+W+'"/></svg>',
oval:'<svg viewBox="0 0 24 24"><ellipse cx="12" cy="12" rx="10" ry="6" fill="'+W+'"/></svg>',
infinity:'<svg viewBox="0 0 24 24"><path d="M12 12c-2-2.7-3.6-4-6-4a4 4 0 0 0 0 8c2.4 0 4-1.3 6-4zm0 0c2 2.7 3.6 4 6 4a4 4 0 0 0 0-8c-2.4 0-4 1.3-6 4z" fill="'+W+'"/></svg>',
arc:'<svg viewBox="0 0 24 24"><path d="M4 17 A 10 10 0 0 1 20 17" fill="none" stroke="'+W+'" stroke-width="2.6" stroke-linecap="round"/></svg>',
waves:'<svg viewBox="0 0 24 24"><path d="M3 9.5 q3 -3 6 0 t6 0 t6 0 M3 15 q3 -3 6 0 t6 0 t6 0" fill="none" stroke="'+W+'" stroke-width="2.2" stroke-linecap="round"/></svg>',
semicolon:'<svg viewBox="0 0 24 24"><circle cx="12" cy="6.5" r="2.6" fill="'+W+'"/><path d="M12 12.2c2.6 0 4.2 1.7 4.2 4 0 2.9-2.3 4.8-4.8 6.2 1.3-1.9 1.9-3.1 1.9-4.8 0-1.7-1.3-2.7-1.3-5.4z" fill="'+W+'"/></svg>'
};
const LEFT=[{id:'diamond',digit:8},{id:'square',digit:5},{id:'colon',digit:0},{id:'triangle',digit:4},{id:'cross',digit:9}];
const RIGHT=[{id:'oval',digit:1},{id:'infinity',digit:3},{id:'arc',digit:2},{id:'waves',digit:6},{id:'semicolon',digit:7}];
const CODE=[2,5,1,9,3,8];
const HINT_SWAP='Порядок цифр должен совпадать с порядком фигур в ролике. Нажмите ОДНУ ячейку, затем ДРУГУЮ — они поменяются местами.';
const HINT_PLAYER='Код вводит капитан. Подсказывайте ему, в каком порядке шли цифры в ролике.';
let root=null,video=null,els={},S=null,active=false,lastKey='',digTimer=null,startTimer=null,curStage='wait',lastSrc='',stallTimer=null,phraseDone=false,hintVoiceLevel=0,playerSeqLock=false,pendingSeq=false,introStarted=false;
function cap(){return !!(window.NET&&window.NET.isCaptain());}
function ref(){return firebase.database().ref('rooms/'+window.NET.room.code+'/tasks/task02');}
function put(obj){ref().update(obj).catch(function(e){status('Ошибка записи: '+(e&&e.message||e));if(els.startBtn)els.startBtn.disabled=false;});}
function playSfx(file,volume){try{var a=new Audio('assets/'+file);a.volume=volume;a.play().catch(function(){});}catch(e){}}
var t2Music=null;
function startMusic(){if(t2Music){if(t2Music.paused)t2Music.play().catch(function(){});return;}try{t2Music=new Audio('assets/music_defense_loop.mp3');t2Music.loop=true;t2Music.volume=.05;t2Music.play().catch(function(){});}catch(e){t2Music=null;}}
function stopMusic(){if(t2Music){try{t2Music.pause();}catch(e){}}}
function goFullscreen(){/* просим общий полноэкранный режим из app.js: он входит один раз за сессию */try{if(window.__goFullscreen)window.__goFullscreen();}catch(e){}}
function mount(container){
if(root)unmount();
active=true;
S={digits:[],hl:null,wrong:-1,hintLevel:0,attempts:0,accepted:false,soundOn:cap(),seqEnded:false};
playerSeqLock=false;pendingSeq=false;introStarted=false;
root=document.createElement('div');root.id='t2';container.appendChild(root);
root.innerHTML=
'<video class="t2-video" playsinline preload="auto"></video>'+
'<div class="t2-broken" id="t2-broken" hidden><div class="t2-broken-bars"></div><div class="t2-broken-noise"></div><div class="t2-broken-blocks"><i></i><i></i><i></i></div><p>Аномалия испортила видео,<br>жди подсказки друзей.</p></div>'+
'<div class="t2-panel left" id="t2-left" hidden></div>'+
'<div class="t2-panel right" id="t2-right" hidden></div>'+
'<button class="t2-sound" id="t2-sound" type="button" title="Включить/выключить звук">'+(S.soundOn?'♪':'×')+'</button>'+
'<div class="t2-status" id="t2-status" style="display:none"></div>'+
'<div class="t2-bottom" id="t2-bottom" hidden>'+
'<div class="t2-hint" id="t2-hint"></div>'+
'<div class="t2-tip" id="t2-tip" hidden></div>'+
'<div class="t2-cells" id="t2-cells"></div>'+
'<div class="t2-buttons" id="t2-buttons" hidden>'+
'<button class="t2-btn" id="t2-remove" type="button">Убрать выбранную</button>'+
'<button class="t2-btn" id="t2-repeat" type="button">Повторить видео</button>'+
'<button class="t2-btn primary" id="t2-check" type="button" disabled>Открыть дверь</button>'+
'</div></div>'+
'<div class="t2-nextwrap" id="t2-nextwrap" hidden><button class="t2-btn primary t2-big" id="t2-continue" type="button">Продолжить квест →</button><p class="t2-nextnote" id="t2-playernote" hidden>Ждём капитана…</p><p class="t2-nextnote" id="t2-donenote" hidden>Задание 3 подключим на этапе интеграции.</p></div>'+
'<div class="t2-rotate">Поверните телефон горизонтально</div>'+
'<div class="t2-start" id="t2-start"><h1>Кристальный шифр</h1><button id="t2-start-btn" type="button">▶ Запустить видео для всех</button><p class="t2-nextnote" id="t2-waitnote" hidden>Ждём, когда капитан запустит видео…</p></div>';
video=root.querySelector('.t2-video');
// Как в исходной версии октября: ролик начинает загружаться и играть сразу при входе в задание,
// без ожидания нажатия. Звук выключен, картинка закрыта экраном описания. К моменту нажатия
// кнопки ролик уже загружен, поэтому запуск мгновенный.
try{if(window.__stopQuestAudio)window.__stopQuestAudio();}catch(e){}
try{video.preload='auto';lastSrc=mediaSrc('intro',0);video.src=lastSrc;video.muted=true;video.play().catch(function(){});}catch(e){}
els={left:root.querySelector('#t2-left'),right:root.querySelector('#t2-right'),broken:root.querySelector('#t2-broken'),status:root.querySelector('#t2-status'),sound:root.querySelector('#t2-sound'),bottom:root.querySelector('#t2-bottom'),hint:root.querySelector('#t2-hint'),tip:root.querySelector('#t2-tip'),cells:root.querySelector('#t2-cells'),buttons:root.querySelector('#t2-buttons'),remove:root.querySelector('#t2-remove'),repeat:root.querySelector('#t2-repeat'),check:root.querySelector('#t2-check'),nextwrap:root.querySelector('#t2-nextwrap'),continueBtn:root.querySelector('#t2-continue'),playernote:root.querySelector('#t2-playernote'),donenote:root.querySelector('#t2-donenote'),start:root.querySelector('#t2-start'),startBtn:root.querySelector('#t2-start-btn'),waitnote:root.querySelector('#t2-waitnote')};
LEFT.forEach(function(it){els.left.appendChild(makeRow(it));});
RIGHT.forEach(function(it){els.right.appendChild(makeRow(it));});
els.cells.addEventListener('click',function(e){const c=e.target.closest('.t2-cell');if(c)onCell(+c.dataset.i);});
els.remove.addEventListener('click',onRemove);
// Повторный просмотр НЕ стирает набранные цифры и не сбрасывает подсказки:
// капитан может пересмотреть ролик, не начиная набор заново.
els.repeat.addEventListener('click',function(){
if(cap()){clearTimeout(digTimer);put({stage:'sequence',startsAt:Date.now()+1500,digits:S.digits.join(',')});return;}
if(!active)return;
// Игрок смотрит ролик только у себя: комната и набор цифр не меняются.
playerSeqLock=true;startMedia('sequence',0,'sequence');
});
els.check.addEventListener('click',onCheck);
els.sound.addEventListener('click',toggleSound);
els.continueBtn.addEventListener('click',function(){els.continueBtn.hidden=true;els.donenote.hidden=false;});
// Ролик пошёл — убираем аварийную кнопку.
video.addEventListener('playing',function(){clearTimeout(stallTimer);status('');});
// Игрок не вводит цифры: при нажатии на кнопку задания показываем подсказку.
function notCaptainHint(){var t=document.getElementById('toast');if(!t)return;t.textContent='Код вводит капитан';t.style.display='block';clearTimeout(window.__t2hint);window.__t2hint=setTimeout(function(){t.style.display='none';},2200);}
if(root)root.addEventListener('click',function(e){var b=e.target&&e.target.closest?e.target.closest('button'):null;if(!b)return;if(b.id==='t2-start-btn'||b.id==='t2-sound'||b.id==='t2-repeat')return;if(!cap())notCaptainHint();},true);
els.startBtn.addEventListener('click',function(){
if(!cap())return;
S.soundOn=true;video.muted=false;els.sound.textContent='♪';
goFullscreen();els.startBtn.disabled=true;
// Запуск прямо в обработчике нажатия (жест пользователя) — как в версии октября.
// Раньше play() вызывался через 1.2 с по таймеру, и браузер мог отклонить запуск.
els.start.hidden=true;status('');
try{video.currentTime=0;}catch(e){}
startWithSound();
put({stage:'intro',startsAt:Date.now(),rev:1});
});
// Полноэкранный режим здесь не запрашиваем: запрос во время нажатия по цифре прерывал
// нажатие и блокировал ввод. Вход в полный экран делает общий обработчик страницы.
renderCells();
render(window.NET.room);
window.NET.onRoom(function(room){if(active)render(room);});
}
function makeRow(it){const r=document.createElement('div');r.className='t2-row';r.dataset.digit=it.digit;r.innerHTML='<span class="shape">'+SHAPES[it.id]+'</span><span class="digit">'+it.digit+'</span>';r.addEventListener('click',function(){onRow(it.digit);});return r;}
function unmount(){active=false;if(window.__t2unmute){document.removeEventListener('pointerdown',window.__t2unmute,true);window.__t2unmute=null;}clearTimeout(startTimer);clearTimeout(digTimer);clearTimeout(stallTimer);if(video){video.pause();video.removeAttribute('src');video.load();}if(root&&root.parentNode)root.parentNode.removeChild(root);root=null;video=null;els={};lastKey='';curStage='wait';lastSrc='';phraseDone=false;hintVoiceLevel=0;playerSeqLock=false;pendingSeq=false;introStarted=false;}
function status(t){if(!els.status)return;els.status.textContent=t||'';els.status.style.display=t?'':'none';}
function hint(t,kind){if(!els.hint)return;els.hint.textContent=t||'';els.hint.className='t2-hint'+(kind?' '+kind:'');}
// Подсказки живут в отдельной строке: инструкция по кнопкам её больше не затирает.
function tip(t){if(!els.tip)return;els.tip.textContent=t||'';els.tip.hidden=!t;}
// Единая отрисовка ступени подсказки — одинаково у капитана и у игроков.
function applyHintLevel(level){
S.hintLevel=Math.max(0,Math.min(3,level||0));
if(S.hintLevel>hintVoiceLevel&&S.hintLevel>0&&window.playHintVoice)window.playHintVoice('t02_hint'+S.hintLevel,.92);
hintVoiceLevel=S.hintLevel;
if(S.hintLevel>=2)dimFakeRows();else clearDim();
if(S.hintLevel<=0)tip('');
else if(S.hintLevel===1)tip('Подсказка 1: Пересмотрите видео и вводите цифры строго в том же порядке, как показано в видео.');
else if(S.hintLevel===2)tip('Подсказка 2: формы, которых нет в ролике, погасли — из них цифры не брать.');
else tip('Подсказка 3: подсвечена ячейка с неверной цифрой.');
if(els.cells)renderCells();
}
function toggleSound(){if((curStage==='intro'||curStage==='wait')&&!cap()){S.soundOn=false;video.muted=true;els.sound.textContent='×';return;}S.soundOn=!S.soundOn;video.muted=!S.soundOn;els.sound.textContent=S.soundOn?'♪':'×';if(S.soundOn&&video.paused&&(curStage==='intro'||curStage==='sequence'||curStage==='reveal'))video.play().catch(function(){});}
function render(room){
if(!root)return;
const t=room&&room.tasks&&room.tasks.task02;
const stage=t?t.stage:'wait';
const at=(t&&t.startsAt)||0;
const digits=(t&&t.digits)?String(t.digits).split(',').filter(function(x){return x!=='';}).map(Number):[];
const key=stage+':'+at;
// Ступень подсказки ведёт капитан и пишет в комнату — игроки показывают её же.
const roomHl=Math.max(0,Math.min(3,+((t&&t.hintLevel)||0)));
if(!cap()&&roomHl!==S.hintLevel){S.hintLevel=roomHl;if(curStage==='swap')applyHintLevel(roomHl);}
if(key!==lastKey){lastKey=key;S.digits=digits.slice();S.hl=null;S.wrong=-1;S.attempts=0;applyStage(stage,at);}
// У капитана набранные цифры — свои: обновление комнаты не должно их затирать,
// иначе правка («убрать лишнюю») терялась между нажатием и записью в комнату.
else{if(!cap())S.digits=digits.slice();renderCells();}
els.startBtn.hidden=!(cap()&&stage==='wait');
els.waitnote.hidden=!(!cap()&&stage==='wait');
els.continueBtn.hidden=!(cap()&&stage==='done');
els.playernote.hidden=!(!cap()&&stage==='done');
}
function applyStage(stage,at){
curStage=stage;clearTimeout(startTimer);clearTimeout(stallTimer);
// У игрока ролик с кристаллами идёт своим ходом: этап капитана его не обрывает.
if(!cap()&&stage==='sequence'&&introStarted&&lastSrc===mediaSrc('intro',0)&&video&&!video.ended){pendingSeq=true;
// Если ролик завис и сам не доиграет, не держим игрока вечно на вступлении.
setTimeout(function(){if(pendingSeq&&(!video||video.paused||video.readyState<2)){pendingSeq=false;applyStage('sequence',Date.now());}},8000);
return;}
// Полоса «испорченного видео» существует только на экране капитана и только на ролике с фигурами.
if(els.broken)els.broken.hidden=true;
if(video)video.classList.remove('broken');
// Смена этапа не сбрасывает подсказки: на шаге ввода они восстанавливаются,
// на остальных просто прячутся, а номер ступени остаётся в S и в комнате.
if(stage==='swap')applyHintLevel(S.hintLevel);else tip('');
if(stage==='swap')startMusic();else stopMusic();
// Фраза «капитан вводит код» убрана совсем (просьба автора 26.11): она дублировала
// похожую запись, которая уже звучит в начале задания, и накладывалась на неё.
// phraseDone оставлен, чтобы старые вызовы ничего не запускали.
// При смене этапа убираем аварийную плашку: иначе она оставалась поверх экрана
// и перекрывала нажатия по цифрам.
S.soundOn=(stage==='intro'||stage==='wait'||stage==='reveal')?cap():true;
video.muted=!S.soundOn;els.sound.textContent=S.soundOn?'♪':'×';
if(stage==='wait'){els.start.hidden=false;els.left.hidden=true;els.right.hidden=true;els.bottom.hidden=true;els.nextwrap.hidden=true;status('');
// На экране описания ролик идёт без звука у всех, включая капитана: иначе его музыка
// слышна ещё до нажатия кнопки. Звук включается только по нажатию.
S.soundOn=false;video.muted=true;els.sound.textContent='×';
if(video&&video.paused&&!video.error){video.play().catch(function(){});}}
else if(stage==='intro'){if(!cap())introStarted=true;els.start.hidden=true;els.left.hidden=true;els.right.hidden=true;els.bottom.hidden=true;els.nextwrap.hidden=true;
// У капитана ролик уже запущен нажатием кнопки — не перезапускаем его и не трогаем src.
if(cap()&&!video.paused&&lastSrc===mediaSrc('intro',0)){
status('');
// Единственная правка перехода: ролик уже играет, и обработчик окончания ему не назначен.
// Без этого инструкция доигрывала и оставалась на экране, а задание не начиналось.
video.onended=function(){if(cap())put({stage:'sequence',startsAt:Date.now()+2000});};
}
else if(cap()&&video.ended){put({stage:'sequence',startsAt:Date.now()+2000});}
else{schedulePlay('intro',at,'intro');}}
else if(stage==='sequence'){els.start.hidden=true;els.left.hidden=false;els.right.hidden=false;els.bottom.hidden=false;els.bottom.classList.add('compact');els.buttons.hidden=true;els.hint.style.display='none';els.nextwrap.hidden=true;clearDim();schedulePlay('sequence',at,'sequence');
// Капитан ролик с кристаллами не видит: он идёт, но под глитчем и затемнением,
// а цифры капитану подсказывают игроки, которые смотрят ролик нормально.
if(cap()){if(els.broken)els.broken.hidden=false;video.classList.add('broken');}}
else if(stage==='swap'){els.start.hidden=true;els.left.hidden=false;els.right.hidden=false;els.bottom.hidden=false;els.bottom.classList.remove('compact');els.nextwrap.hidden=true;if(cap())video.pause();else if(lastSrc===mediaSrc('intro',0))video.pause();status('');
if(cap()){els.buttons.hidden=false;els.remove.hidden=false;els.check.hidden=false;els.repeat.hidden=false;els.repeat.textContent='Повторить видео';els.hint.style.display='';updateDigitsHint();els.cells.style.pointerEvents='auto';els.left.style.pointerEvents='auto';els.right.style.pointerEvents='auto';}
else{els.buttons.hidden=false;els.remove.hidden=true;els.check.hidden=true;els.repeat.hidden=false;els.repeat.textContent='▶ Посмотреть ролик ещё раз';els.hint.style.display='';hint(HINT_PLAYER);els.cells.style.pointerEvents='none';els.left.style.pointerEvents='none';els.right.style.pointerEvents='none';}
renderCells();}
else if(stage==='reveal'){els.start.hidden=true;els.left.hidden=true;els.right.hidden=true;els.bottom.hidden=true;els.nextwrap.hidden=true;schedulePlay('reveal',at,'reveal');}
else if(stage==='done'){els.start.hidden=true;els.left.hidden=true;els.right.hidden=true;els.bottom.hidden=true;els.nextwrap.hidden=false;status('');}
}
// Проверка идёт по ПОРЯДКУ цифр: 251938, как фигуры идут в ролике. Возрастание отменено.
// Порядок цифр — тот же, что порядок фигур в ролике (251938). Возрастание отменено.
function codeOk(){
if(S.digits.length!==CODE.length)return false;
for(let i=0;i<CODE.length;i++)if(S.digits[i]!==CODE[i])return false;
return true;
}
function firstWrong(){
for(let i=0;i<CODE.length;i++)if(S.digits[i]!==CODE[i])return i;
return -1;
}
// Подсказка 2: гасим формы, которых нет в ролике (в коде их цифр нет).
function dimFakeRows(){
[els.left,els.right].forEach(function(p){
if(!p)return;
[].forEach.call(p.children,function(r){
const d=+r.dataset.digit;
if(CODE.indexOf(d)<0)r.classList.add('dim');else r.classList.remove('dim');
});
});
}
function clearDim(){
[els.left,els.right].forEach(function(p){
if(!p)return;
[].forEach.call(p.children,function(r){r.classList.remove('dim');});
});
}
// Переход к расстановке. Ролик при этом останавливается и НЕ повторяется:
// раньше ожидание на шаге показа видео заставляло его запускаться заново по кругу.
function goSwap(){
put({stage:'swap',startsAt:Date.now(),digits:S.digits.join(',')});
}
// Строка под ячейками: сначала «введите шесть цифр», потом инструкция обмена.
// Набор здесь НЕ проверяется: любые шесть цифр можно отправить на проверку,
// неверный набор отклоняет «Открыть дверь» и включает подсказки по ступеням.
function updateDigitsHint(){
if(!cap())return;
if(els.hint)els.hint.style.display='';
renderCells();
if(S.digits.length<6){
hint('Введите все шесть цифр — в том порядке, в каком они шли в ролике.');
return;
}
hint(HINT_SWAP);
}
function schedulePlay(name,at,stage){
// У игроков ролик всегда идёт с начала: догон по общему времени обрезал кристаллы.
if(!cap()){if(playerSeqLock&&stage!=='sequence')return;startMedia(name,0,stage);return;}
const delay=at-Date.now();
if(delay>250){status('Видео начнётся одновременно у всех…');startTimer=setTimeout(function(){status('');startMedia(name,0,stage);},delay);}
else{startMedia(name,Math.max(0,Date.now()-at)/1000,stage);}
}
// Запуск ролика. Своего «сторожа» с перезагрузкой файла здесь НЕТ намеренно: любой таймер,
// который заново ставит src/load(), обрывает уже идущую загрузку и превращает «медленно
// грузится» в «не грузится никогда» (этим задание уже болело в ноябре 2026).
// Запасной источник берём только по реальной ошибке файла (video.onerror).
function advance(stage){
if(!cap())return;
if(stage==='intro')put({stage:'sequence',startsAt:Date.now()+2000});
else if(stage==='sequence'){S.seqEnded=true;goSwap();}
else if(stage==='reveal')put({stage:'done',startsAt:Date.now()});
}
// Первое касание на экране возвращает звук, если браузер не разрешил его сразу.
function armUnmute(){
if(window.__t2unmute)return;
window.__t2unmute=function(){
document.removeEventListener('pointerdown',window.__t2unmute,true);
window.__t2unmute=null;
if(!active||!video)return;
if(curStage!=='intro'&&curStage!=='sequence'&&curStage!=='reveal')return;
S.soundOn=true;video.muted=false;els.sound.textContent='♪';
try{video.play().catch(function(){});}catch(e){}
};
document.addEventListener('pointerdown',window.__t2unmute,true);
}
function startMuted(){
if(!video)return;
S.soundOn=false;els.sound.textContent='×';video.muted=true;
const p=video.play();if(p&&p.catch)p.catch(function(){});
}
function startWithSound(){
if(!video)return;
S.soundOn=true;els.sound.textContent='♪';video.muted=false;
const p=video.play();
if(p&&p.catch)p.catch(function(){
video.muted=true;S.soundOn=false;els.sound.textContent='×';
const p2=video.play();if(p2&&p2.catch)p2.catch(function(){});
armUnmute();
});
}
function startMedia(name,offset,stage){
let i=0,seeked=false;
(function tryOne(){
if(i>=MEDIA[name].length){advance(stage);return;}
const url=mediaSrc(name,i++);
// Тот же адрес уже стоит в элементе — не переустанавливаем: повторная установка
// обрывает загрузку и начинает качать файл заново.
// Если этот же ролик уже идёт — не трогаем его: повторный currentTime=0
// запускал видео с начала второй раз (игрок успевал перейти на sequence,
// а из комнаты тут же приходил тот же этап).
// Обработчик окончания ставим ВСЕГДА: ранний выход без него оставлял ролик
// без перехода — инструкция доигрывала, а задание не начиналось.
video.onended=function(){
if(!cap()&&stage==='intro'&&pendingSeq){pendingSeq=false;applyStage('sequence',Date.now());return;}
if(!cap()&&stage==='sequence'){playerSeqLock=false;if(curStage==='reveal'){startMedia('reveal',0,'reveal');return;}}
advance(stage);
};
const same=lastSrc===url&&!video.error;
if(same&&!video.paused&&!video.ended)return;
if(same){try{video.currentTime=0;}catch(e){}}
else{lastSrc=url;video.src=url;}
const seek=function(){
if(seeked||offset<=0.5)return;
seeked=true;
try{const d=video.duration||0;video.currentTime=d>0?Math.min(offset,Math.max(0,d-0.5)):offset;}catch(e){}
};
video.onloadedmetadata=seek;
video.oncanplay=seek;
video.onerror=function(){if(i<MEDIA[name].length)tryOne();};
// Звук по ролям: у капитана всюду, у игроков — только на ролике с кристаллами
// (вступление и открытие двери у них беззвучные, чтобы не было эха).
if(!cap())playerSeqLock=(name==='sequence');
if(cap()||name==='sequence')startWithSound();else startMuted();
})();
}
function onRow(d){
if(!cap()||S.accepted)return;
if(curStage!=='sequence'&&curStage!=='swap')return;
if(S.digits.includes(d))return;
if(S.digits.length>=6)return;
S.digits.push(d);writeDigits();
if(curStage==='swap')updateDigitsHint();else renderCells();
// ролик уже кончился, а цифр не хватало — как только набраны все шесть и набор верный, к порядку
if(curStage==='sequence'&&S.seqEnded&&S.digits.length===6)goSwap();
}
function onCell(i){
if(!cap()||S.accepted)return;
// на шаге ввода выделяем цифру, чтобы убрать лишнюю (порядок здесь не важен)
if(curStage==='sequence'){
if(S.digits[i]===undefined)return;
S.hl=(S.hl===i)?null:i;
renderCells();
hint(S.hl===null?'Выберите цифру, чтобы убрать лишнюю.':'Нажмите «Убрать выбранную», чтобы убрать эту цифру.');
return;
}
if(curStage!=='swap')return;
if(S.digits[i]===undefined)return;
if(S.hl===null){S.hl=i;hint('Ячейка выделена. Теперь нажмите ячейку, с которой хотите поменять её местами.');}
else if(S.hl===i){S.hl=null;hint(HINT_SWAP);}
else{const t=S.digits[S.hl];S.digits[S.hl]=S.digits[i];S.digits[i]=t;S.hl=null;S.wrong=-1;hint(HINT_SWAP);}
renderCells();writeDigits();
}
function onRemove(){
if(!cap()||S.accepted||(curStage!=='swap'&&curStage!=='sequence')||S.hl===null)return;
S.digits.splice(S.hl,1);S.hl=null;S.wrong=-1;
if(curStage==='swap')updateDigitsHint();
else hint('Выберите лишнюю цифру и нажмите «Убрать выбранную».');
renderCells();writeDigits();
}
function writeDigits(){clearTimeout(digTimer);digTimer=setTimeout(function(){put({digits:S.digits.join(',')});},250);}
function renderCells(){
if(!els.cells)return;
els.cells.innerHTML='';
const wi=(S.hintLevel>=3)?firstWrong():-1;
for(let i=0;i<6;i++){const c=document.createElement('div');c.className='t2-cell'+(S.hl===i?' hl':'')+(wi===i?' wrong':'');c.dataset.i=i;c.textContent=S.digits[i]!==undefined?S.digits[i]:'';els.cells.appendChild(c);}
els.check.disabled=!(cap()&&curStage==='swap'&&S.digits.length===6&&!S.accepted);
els.remove.disabled=(S.hl===null);
}
function onCheck(){
if(!cap()||S.accepted||curStage!=='swap'||S.digits.length!==6)return;
if(codeOk()){S.accepted=true;playSfx('sfx_crystal_ready.mp3',.6);stopMusic();hint('Код принят!','ok');writeDigits();put({stage:'reveal',startsAt:Date.now()+1500,accepted:true});}
else{
S.attempts++;S.hl=null;S.wrong=-1;clearTimeout(digTimer);
// неверная попытка уходит в комнату: по ней считается импульс команды (-8)
put({attempts:S.attempts});
playSfx('sfx_ui_error.mp3',.55);
els.cells.classList.add('shake');setTimeout(function(){els.cells.classList.remove('shake');},500);
hint('Код не принят. Цифры остались на местах — исправьте те, что не подходят.','err');
// Уровень подсказки растёт от неверной попытки и живёт в отдельной строке,
// чтобы следующее нажатие по ячейке не стирало текст.
S.hintLevel=Math.min(3,(S.hintLevel||0)+1);
try{put({hintLevel:S.hintLevel});}catch(e){}
applyHintLevel(S.hintLevel);
renderCells();
}
}
return{mount:mount,unmount:unmount};
})();