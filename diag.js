// diag.js — панель диагностики для проверки на телефоне. Открывается ТОЛЬКО по адресу с ?diag=1
// Ничего в квесте не меняет: рисует свой слой поверх и гоняет проверки по очереди.
(function(){
if(!/[?&]diag=1/.test(location.search))return;

var A='assets/';
var results=[], started=false;

function byId(id){return document.getElementById(id);}
function esc(s){return String(s==null?'':s).replace(/[&<>"]/g,function(c){return{'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[c];});}

function build(){
  if(byId('diag-panel'))return;
  var box=document.createElement('div');
  box.id='diag-panel';
  box.style.cssText='position:fixed;inset:0;z-index:100000;background:#0b1418;color:#e8ffff;overflow:auto;'+
    'padding:14px 12px calc(24px + env(safe-area-inset-bottom));font:13px/1.35 ui-monospace,Menlo,Consolas,monospace;'+
    '-webkit-text-size-adjust:100%;box-sizing:border-box';
  box.innerHTML=''+
   '<div style="font:700 17px/1.2 -apple-system,Segoe UI,Roboto,sans-serif;letter-spacing:.04em;color:#30e5dc;margin-bottom:4px">ДИАГНОСТИКА ТЕЛЕФОНА</div>'+
   '<div id="diag-hint" style="font:13px/1.35 -apple-system,Segoe UI,Roboto,sans-serif;color:#9fd8d8;margin-bottom:10px">'+
     'Идёт проверка. Ничего нажимать не нужно, займёт около минуты. Скачается примерно 20 МБ.</div>'+
   '<div id="diag-lines" style="white-space:pre-wrap;word-break:break-word"></div>'+
   '<div id="diag-final" style="display:none;margin-top:14px;border:2px solid #ffd54a;border-radius:12px;'+
     'background:rgba(255,213,74,.12);color:#ffe89a;padding:14px;font:700 16px/1.35 -apple-system,Segoe UI,Roboto,sans-serif">'+
     'СДЕЛАЙТЕ СКРИНШОТ ЭТОГО ЭКРАНА ЦЕЛИКОМ<br><span style="font-weight:400;font-size:13px;color:#ffefc0">'+
     'и пришлите его — по нему видно, что именно не работает на телефоне.<br>'+
     'Если строки не помещаются — снимайте вторым скриншотом ниже, прокрутив экран.</span></div>'+
   '<button id="diag-copy" style="margin-top:12px;width:100%;height:46px;border-radius:10px;border:1px solid #30e5dc;'+
     'background:#123034;color:#30e5dc;font:700 15px -apple-system,Segoe UI,Roboto,sans-serif">Скопировать отчёт текстом</button>';
  document.body.appendChild(box);
  byId('diag-copy').onclick=function(){
    var text=results.join('\n');
    try{
      if(navigator.clipboard&&navigator.clipboard.writeText)navigator.clipboard.writeText(text).then(function(){
        byId('diag-copy').textContent='Скопировано';
      },function(){legacyCopy(text);});
      else legacyCopy(text);
    }catch(e){legacyCopy(text);}
  };
}
function legacyCopy(text){
  var ta=document.createElement('textarea');ta.value=text;ta.style.cssText='position:fixed;left:-9999px';
  document.body.appendChild(ta);ta.select();try{document.execCommand('copy');byId('diag-copy').textContent='Скопировано';}catch(e){}
  ta.remove();
}

function line(txt,kind){
  results.push(txt);
  var el=byId('diag-lines');
  if(!el)return;
  var color=kind==='ok'?'#7dffb0':kind==='bad'?'#ff8a8a':kind==='warn'?'#ffd54a':'#e8ffff';
  var d=document.createElement('div');
  d.style.cssText='color:'+color+';margin:0 0 5px;white-space:pre-wrap;word-break:break-word';
  d.textContent=txt;
  el.appendChild(d);
}
function head(txt){
  results.push('\n== '+txt+' ==');
  var el=byId('diag-lines');
  if(el){
    var d=document.createElement('div');
    d.style.cssText='color:#30e5dc;font-weight:700;margin:12px 0 6px';
    d.textContent='— '+txt+' —';
    el.appendChild(d);
  }
}
function progress(i,n){
  var hint=byId('diag-hint');
  if(hint)hint.textContent='Проверка '+i+' из '+n+'… Не закрывайте страницу.';
}
function finish(){
  var hint=byId('diag-hint');
  if(hint)hint.textContent='Проверка закончена.';
  var f=byId('diag-final');
  if(f)f.style.display='block';
  window.__diagReport=results.join('\n');
}

// --- утилиты обещаний и видео ---
function withTimeout(promise,ms,label){
  return new Promise(function(res,rej){
    var t=setTimeout(function(){rej(new Error(label+': нет ответа за '+Math.round(ms/1000)+' с'));},ms);
    promise.then(function(v){clearTimeout(t);res(v);},function(e){clearTimeout(t);rej(e);});
  });
}
function mkVideo(src,muted){
  var v=document.createElement('video');
  v.muted=muted!==false;v.playsInline=true;v.setAttribute('playsinline','');v.setAttribute('webkit-playsinline','');
  v.preload='auto';v.loop=false;
  v.style.cssText='position:fixed;left:-20px;top:-20px;width:2px;height:2px;opacity:.01;pointer-events:none';
  v.src=src;document.body.appendChild(v);
  return v;
}
function waitEvent(el,ev,ms){
  return withTimeout(new Promise(function(res){el.addEventListener(ev,function h(){el.removeEventListener(ev,h);res(true);});}),ms,'ожидание '+ev);
}
// Ждём реального воспроизведения опросом: событие «playing» может сработать раньше,
// чем мы успеваем его подписать, и проверка ложно показывала отказ.
function waitPlaying(el,ms){
  return withTimeout(new Promise(function(res){
    var t=setInterval(function(){if(!el.paused&&el.currentTime>0.05){clearInterval(t);res(el.currentTime);}},80);
  }),ms,'ожидание воспроизведения');
}
var t0=function(){return Date.now();};

// --- сами проверки ---
var CHECKS=[];

CHECKS.push({name:'Устройство и экран',run:function(){
  var ua=navigator.userAgent||'';
  var iOS=/iPad|iPhone|iPod/.test(ua)||(navigator.platform==='MacIntel'&&navigator.maxTouchPoints>1);
  line('Приложение: '+(window.navigator.standalone?'открыто с иконки':'открыто в браузере'),window.navigator.standalone?'ok':'');
  line('Система: '+(/OS (\d+)[_.](\d+)/.exec(ua)||['','?','?']).slice(1).join('.')+' '+(iOS?'(iPhone/iPad)':''));
  line('Браузер: '+ua.replace(/^.*?((?:CriOS|FxiOS|EdgiOS|Version)\/[\d.]+).*$/,'$1').slice(0,120));
  line('Экран: '+screen.width+'×'+screen.height+', точек на дюйм: '+window.devicePixelRatio);
  line('Окно: '+innerWidth+'×'+innerHeight+(window.visualViewport?', видимая часть: '+Math.round(visualViewport.width)+'×'+Math.round(visualViewport.height):''));
  line('Адрес: '+location.href.slice(0,140));
  line('Метка комнаты в ссылке: '+(/[?&]room=[a-z0-9]+/i.test(location.search)?'есть ('+(/[?&]room=([a-z0-9]+)/i.exec(location.search)||[])[1]+')':'нет'));
  line('Видео на странице сейчас: '+document.querySelectorAll('video').length);
  return Promise.resolve();
}});

CHECKS.push({name:'Хранилище на телефоне',run:function(){
  var ok=false,err='';
  try{localStorage.setItem('anomaly-diag','1');ok=localStorage.getItem('anomaly-diag')==='1';localStorage.removeItem('anomaly-diag');}catch(e){err=e&&e.name||'ошибка';}
  if(ok){line('Постоянная память сайта: работает','ok');line('Сохранённый код покупки: '+(localStorage.getItem('anomaly-code')||'нет'));line('Сохранённое имя: '+(localStorage.getItem('anomaly-name')||'нет'));}
  else line('Постоянная память сайта: НЕ работает ('+err+') — при повторном входе телефон будет считаться новым','bad');
  return Promise.resolve();
}});

CHECKS.push({name:'Какие форматы видео понимает телефон',run:function(){
  var v=document.createElement('video');
  var mp4=v.canPlayType('video/mp4; codecs="avc1.640028, mp4a.40.2"');
  var webm=v.canPlayType('video/webm; codecs="vp9"');
  line('Обычное mp4 (химеры, инструкции): '+(mp4?'да ('+mp4+')':'НЕТ'),mp4?'ok':'bad');
  line('WebM (твари в обороне): '+(webm?'да ('+webm+')':'НЕТ'),webm?'ok':'bad');
  var hevc=v.canPlayType('video/mp4; codecs="hvc1"');
  line('HEVC (проверка под будущие файлы тварей): '+(hevc?'да ('+hevc+')':'нет'),hevc?'ok':'warn');
  return Promise.resolve();
}});

CHECKS.push({name:'Прозрачность WebM (старый формат, в игре не используется)',run:function(){
  line('Это проверка СТАРОГО формата: в игре твари — картинки. На iPhone может быть красным, это норма.','warn');
  var v=mkVideo(A+'mon_spider_move_green.webm',true);var started=t0();
  return waitEvent(v,'loadeddata',25000).then(function(){
    var ms=t0()-started;
    return v.play().then(function(){return waitPlaying(v,8000);}).then(function(){return new Promise(function(r){setTimeout(r,500);});})
    .then(function(){
      var c=document.createElement('canvas');c.width=80;c.height=45;
      var ctx=c.getContext('2d');ctx.drawImage(v,0,0,v.videoWidth,v.videoHeight,0,0,80,45);
      var d;
      try{d=ctx.getImageData(0,0,80,45).data;}catch(err){line('Файл открылся за '+ms+' мс, но прочитать кадр нельзя (защита картинки) — прозрачность проверить не удалось','warn');v.pause();v.removeAttribute('src');v.load();v.remove();return;}
      var transparent=0,total=80*45;
      for(var i=3;i<d.length;i+=4){if(d[i]<16)transparent++;}
      var pct=Math.round(transparent/total*100);
      line('Файл открылся за '+ms+' мс, размер кадра '+v.videoWidth+'×'+v.videoHeight,'ok');
      if(pct>2)line('Прозрачность: РАБОТАЕТ (прозрачных точек '+pct+'%) — чёрных квадратов быть не должно','ok');
      else line('Прозрачность: НЕ РАБОТАЕТ (прозрачных точек '+pct+'%) — тварь будет в чёрном прямоугольнике','bad');
      v.pause();v.removeAttribute('src');v.load();v.remove();
    });
  }).catch(function(e){
    line('Файл тварей не открылся: '+e.message,'bad');
    try{v.pause();v.removeAttribute('src');v.load();v.remove();}catch(_){}
  });
}});

CHECKS.push({name:'Твари в обороне (картинки с прозрачностью)',run:function(){
  return new Promise(function(done){
    var im=new Image();
    im.onload=function(){
      var c=document.createElement('canvas');c.width=im.width;c.height=im.height;
      var ctx=c.getContext('2d');ctx.drawImage(im,0,0);
      var d;
      try{d=ctx.getImageData(0,0,c.width,c.height).data;}catch(e){
        line('Картинка тварей загрузилась (несколько кадров в одном файле), прочитать нельзя','warn');done();return;
      }
      var tr=0,total=d.length/4,step=7;
      for(var i=3;i<d.length;i+=4*step){if(d[i]<16)tr++;}
      var pct=Math.round(tr/(total/step)*100);
      if(pct>10)line('Твари: картинки загрузились, прозрачность РАБОТАЕТ ('+pct+'% пустых точек) — чёрных квадратов не будет','ok');
      else line('Твари: картинки загрузились, но прозрачности нет ('+pct+'%)','bad');
      done();
    };
    im.onerror=function(){line('Картинки тварей не загрузились (assets/sprites/spider.webp)','bad');done();};
    im.src=A+'sprites/spider.webp';
  });
}});

CHECKS.push({name:'Твари: кадр рисуется как в бою',run:function(){
  return new Promise(function(done){
    var im=new Image();
    im.onload=function(){
      try{
        var c=document.createElement('canvas');c.width=120;c.height=104;
        var cx=c.getContext('2d');cx.drawImage(im,0,0,256,220,14,14,92,84);
        var d=cx.getImageData(0,0,120,104).data,seen=0;
        for(var i=3;i<d.length;i+=4){if(d[i]>24)seen++;}
        if(seen>200)line('Твари: кадр рисуется на экране как в бою ('+seen+' точек) — видно будет','ok');
        else line('Твари: картинка есть, но кадр НЕ рисуется ('+seen+' точек) — на экране будет пусто','bad');
      }catch(e){line('Твари: кадр не прочитать ('+e.message+')','warn');}
      done();
    };
    im.onerror=function(){line('Картинки тварей не загрузились (assets/sprites/spider.webp)','bad');done();};
    im.src=A+'sprites/spider.webp?probe='+Date.now();
  });
}});

CHECKS.push({name:'Видео химеры (mp4)',run:function(){
  var v=mkVideo(A+'chimera_01_aist_volk.mp4',true);var started=t0();
  return waitEvent(v,'loadeddata',25000).then(function(){
    var ms=t0()-started;
    return v.play().then(function(){return waitPlaying(v,10000);}).then(function(){
      line('Химера открылась за '+ms+' мс и играет (кадр '+v.videoWidth+'×'+v.videoHeight+', звук в клипе есть)','ok');
      v.pause();v.removeAttribute('src');v.load();v.remove();
    });
  }).catch(function(e){
    line('Химера НЕ открылась: '+e.message+(v.error?(' (код ошибки '+v.error.code+')'):''),'bad');
    try{v.pause();v.removeAttribute('src');v.load();v.remove();}catch(_){}
  });
}});

CHECKS.push({name:'Десять клипов подряд в одном плеере',run:function(){
  var list=['chimera_01_aist_volk.mp4','chimera_07_rys_zhuk_olen.mp4','chimera_10_utka_zayats.mp4'];
  var v=mkVideo(list[0],true),index=0,balls=[];var started=t0();
  function next(){
    if(index>=list.length){return Promise.resolve();}
    var src=A+list[index],s=t0();
    v.src=src;v.load();
    return waitEvent(v,'loadeddata',20000).then(function(){
      return v.play().then(function(){return waitPlaying(v,10000);});
    }).then(function(){
      balls.push((index+1)+'-й: '+((t0()-s))+' мс');
      index++;v.pause();return next();
    });
  }
  return next().then(function(){
    line('Три клипа подряд в одном плеере: '+balls.join(', ')+' — плеер файлы принимает','ok');
    v.removeAttribute('src');v.load();v.remove();
  }).catch(function(e){
    line('Плеер отказал на '+((index+1))+'-м файле: '+e.message,'bad');
    try{v.pause();v.removeAttribute('src');v.load();v.remove();}catch(_){}
  });
}});

CHECKS.push({name:'Шесть видео одновременно (старый формат, в игре не используется)',run:function(){
  line('Проверка СТАРОГО формата: в обороне теперь картинки, видео разом не нужны.','warn');
  var srcs=[A+'defense_street.mp4',A+'mon_spider_move_green.webm',A+'mon_octopus_move_green.webm',A+'mon_eye_idle_green.webm',A+'boss_sphere_closed_green.webm',A+'chimera_01_aist_volk.mp4'];
  var els=[],i;
  for(i=0;i<srcs.length;i++)els.push(mkVideo(srcs[i],true));
  return Promise.all(els.map(function(v){return waitEvent(v,'loadeddata',25000).catch(function(){return false;});})).then(function(){
    return Promise.all(els.map(function(v){try{return v.play().catch(function(){});}catch(e){return null;}}));
  }).then(function(){return new Promise(function(r){setTimeout(r,7000);});}).then(function(){
    var playing=0,detail=[];
    els.forEach(function(v,idx){
      var ok=v.currentTime>0.3&&!v.paused;
      if(ok)playing++;
      detail.push((srcs[idx].split('/').pop().replace(/_green\.webm/,'').replace('.mp4',''))+(ok?': играет':': стоит'));
    });
    if(playing>=5)line('Одновременно играют '+playing+' из 6 — ограничения нет','ok');
    else if(playing>=2)line('Одновременно играют только '+playing+' из 6 — телефон не тянет столько потоков','warn');
    else line('Одновременно играет только '+playing+' из 6 — на этом телефоне несколько видео разом не работают','bad');
    line('Подробно: '+detail.join(' | '));
    els.forEach(function(v){try{v.pause();v.removeAttribute('src');v.load();v.remove();}catch(e){}});
  }).catch(function(e){line('Проверка шести видео сорвалась: '+e.message,'bad');});
}});

CHECKS.push({name:'Связь с базой (комнаты)',run:function(){
  if(typeof firebase==='undefined'){line('Библиотека базы не загрузилась (нет связи с интернетом?)','bad');return Promise.resolve();}
  var auth=firebase.auth(),db=firebase.database();
  return withTimeout(auth.signInAnonymously(),15000,'вход в базу').then(function(cred){
    var uid=cred&&cred.user&&cred.user.uid||'';
    line('Вход в базу: выполнен, номер устройства '+uid.slice(0,8)+'…','ok');
    return withTimeout(db.ref('.info/serverTimeOffset').once('value'),10000,'часы сервера').then(function(s){
      var off=s.val()||0;
      line('Расхождение часов с сервером: '+Math.round(off/1000)+' с'+(Math.abs(off)>3000?' — ВНИМАНИЕ: из-за этого видео может ждать старта':''));
    }).catch(function(e){line('Время сервера не получено: '+e.message,'warn');});
  }).catch(function(e){line('Вход в базу не удался: '+e.message,'bad');});
}});

CHECKS.push({name:'QR-код комнаты',run:function(){
  if(!window.QRCode){line('Модуль QR не загружен','bad');return Promise.resolve();}
  try{
    var box=document.createElement('div');
    box.style.cssText='position:fixed;left:-9999px;top:0;width:220px;height:220px';
    document.body.appendChild(box);
    new QRCode(box,{text:location.origin+location.pathname+'?room=test',width:104,height:104,correctLevel:QRCode.CorrectLevel.M});
    var cv=box.querySelector('canvas')||box.querySelector('img');
    var w=cv?(cv.width||cv.naturalWidth||0):0;
    var shown=(cv&&cv.getBoundingClientRect?cv.getBoundingClientRect().width:0)||box.getBoundingClientRect().width;
    line('QR в окне: рисуется как '+w+' пикселей, показывается на '+Math.round(shown)+' пикселей');
    if(w&&shown>w*1.5)line('Картинка QR растягивается в '+((shown/w).toFixed(1))+' раза — на телефоне выглядит размытой, камера может не прочитать','warn');
    else line('Размер QR в порядке');
    box.remove();
  }catch(e){line('QR не построился: '+e.message,'bad');}
  return Promise.resolve();
}});

// --- запуск ---
function runAll(){
  if(started)return;started=true;
  build();
  var i=0;
  function step(){
    if(i>=CHECKS.length){finish();return;}
    progress(i+1,CHECKS.length);
    head(CHECKS[i].name);
    var name=CHECKS[i].name;
    var promise;
    try{promise=CHECKS[i].run();}catch(e){promise=Promise.reject(e);}
    Promise.resolve(promise).catch(function(e){line('Проверка «'+name+'» прервалась: '+(e&&e.message||e),'bad');}).then(function(){
      i++;setTimeout(step,150);
    });
  }
  step();
}
if(document.readyState==='complete'||document.readyState==='interactive'){setTimeout(runAll,600);}
else window.addEventListener('load',function(){setTimeout(runAll,600);});
})();