// viewport-fix.js — приводит экран к реальной видимой области телефона.
// Зачем: #app был жёстко привязан к «высоте экрана» (100dvh) и начинался от самого верха.
// В Safari на iPhone панели браузера и «вырез» съедают полосу, из-за чего весь интерфейс
// уезжал к верхнему краю, а низ (кнопки) оказывался под панелью.
// Здесь высота и верх берутся из visualViewport — это и есть та часть экрана, которую
// человек реально видит. Работает и в Safari, и в приложении с иконки, и на Android.
(function(){
  var root=document.documentElement;
  var lastH=-1,lastTop=-1,timer=0;

  function read(){
    var vv=window.visualViewport;
    var h=Math.round((vv&&vv.height)||window.innerHeight||0);
    var top=Math.round((vv&&vv.offsetTop)||0);
    return [h,top];
  }
  function apply(){
    timer=0;
    var v=read(),h=v[0],top=v[1];
    if(!h)return;
    if(h===lastH&&top===lastTop)return;
    lastH=h;lastTop=top;
    root.style.setProperty('--app-h',h+'px');
    root.style.setProperty('--app-top',top+'px');
  }
  // Без requestAnimationFrame: в фоновой вкладке он не вызывается, и экран
  // остаётся с прошлой высотой — это и есть «меню съехало».
  function schedule(){
    if(timer)clearTimeout(timer);
    timer=setTimeout(apply,30);
  }

  apply();
  window.addEventListener('resize',schedule,false);
  window.addEventListener('orientationchange',function(){schedule();setTimeout(apply,150);setTimeout(apply,500);},false);
  window.addEventListener('pageshow',apply,false);
  window.addEventListener('scroll',schedule,false);
  document.addEventListener('visibilitychange',function(){if(!document.hidden)apply();},false);
  if(window.visualViewport){
    window.visualViewport.addEventListener('resize',schedule,false);
    window.visualViewport.addEventListener('scroll',schedule,false);
  }
  // Страховка: Safari иногда меняет высоту без событий (панель прячется при прокрутке).
  setInterval(function(){
    var v=read();
    if(v[0]!==lastH||v[1]!==lastTop)apply();
  },700);
  // После закрытия клавиатуры Safari оставляет страницу сдвинутой вверх.
  document.addEventListener('focusout',function(){
    setTimeout(function(){try{window.scrollTo(0,0);}catch(e){}lastH=-1;apply();},150);
  },true);
  // Safari зумит страницу от двойного касания и «щипка», а после зума остаётся
  // увеличенной: интерфейс не помещается, часть экрана уходит за край и её надо
  // пролистывать. Зум в игре не нужен — блокируем его.
  document.addEventListener('gesturestart',function(e){e.preventDefault();},false);
  document.addEventListener('gesturechange',function(e){e.preventDefault();},false);
  var lastTap=0,lastX=0,lastY=0;
  document.addEventListener('touchend',function(e){
    var t=e.changedTouches&&e.changedTouches[0];
    if(!t)return;
    var el=e.target;
    var tag=(el&&el.tagName||'').toLowerCase();
    if(tag==='input'||tag==='textarea'||tag==='select')return;
    var now=Date.now();
    if(now-lastTap<320&&Math.abs(t.clientX-lastX)<45&&Math.abs(t.clientY-lastY)<45){
      e.preventDefault();
    }
    lastTap=now;lastX=t.clientX;lastY=t.clientY;
  },false);
})();
