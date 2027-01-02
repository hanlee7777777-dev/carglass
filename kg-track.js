/* 카글라스 방문 기록 (숫자 집계용 · IP 등 개인정보 저장 안 함 · 관리자 기기 제외) */
(function(){try{
 if(/^\/(admin|api)/.test(location.pathname))return;
 /* 메인 첫 화면 오른쪽 위(평생보증서 발행 오른쪽 빈 곳)를 누르면 관리자 로그인 열기 · 보이지 않음 */
 try{ (function(){ function put(){ var h=document.querySelector('section.heroHome'); if(!h||document.getElementById('kgAdmTap'))return;
   if(getComputedStyle(h).position==='static')h.style.position='relative';
   var d=document.createElement('div'); d.id='kgAdmTap'; d.setAttribute('aria-hidden','true');
   d.style.cssText='position:absolute;top:8px;right:8px;width:100px;height:90px;z-index:6;background:transparent;cursor:default;-webkit-tap-highlight-color:transparent;';
   d.addEventListener('click',function(e){ e.preventDefault(); e.stopPropagation(); location.href='/admin'; });
   h.appendChild(d); }
   if(location.pathname==='/'||location.pathname==='/index.html'){ if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',put); else put(); } })(); }catch(e){}
 try{ if(localStorage.getItem('kgAdmDevice')==='1')return; }catch(e){}
 var t=new Date(Date.now()+9*3600e3).toISOString().slice(0,10), u=false;
 /* 재방문 구분 rv: 0=처음 온 사람, 1=전에 왔던 사람, 2=오늘 다시 온 사람 — 접속을 시작할 때 한 번만 정하고, 페이지를 옮겨도 그대로 */
 var rv=null; try{ var sr=sessionStorage.getItem('kgRv'); if(/^[012]$/.test(sr||'')) rv=+sr; else { var pd=localStorage.getItem('kgVisitDay'); rv=!pd?0:(pd!==t?1:2); sessionStorage.setItem('kgRv',String(rv)); } }catch(e){ rv=null; }
 try{ u=localStorage.getItem('kgVisitDay')!==t; if(u)localStorage.setItem('kgVisitDay',t); }catch(e){ u=false; }
 function rid(){ return Math.random().toString(36).slice(2,10)+Date.now().toString(36).slice(-4); }
 var did=''; try{ did=localStorage.getItem('kgDid')||''; if(!/^[a-z0-9]{6,24}$/.test(did)){ did=rid(); localStorage.setItem('kgDid',did); } }catch(e){ did=''; }  /* 기기(브라우저) 구분용 무작위 번호 · 개인정보 아님 */
 var sid=''; try{ sid=sessionStorage.getItem('kgSid')||''; if(!sid){ sid=rid(); sessionStorage.setItem('kgSid',sid); } }catch(e){ sid=rid(); }
 function post(o){ var d=JSON.stringify(o); try{ if(navigator.sendBeacon&&navigator.sendBeacon('/api/track',new Blob([d],{type:'text/plain'})))return; }catch(e){} try{ fetch('/api/track',{method:'POST',body:d,keepalive:true,headers:{'Content-Type':'text/plain'}}); }catch(e){} }
 var src=(location.search.match(/[?&]src=([\w-]{1,30})/)||[])[1]||'';

 /* 현재 보고 있는 화면 (메인 안에서 열린 화면은 /sub/번호 로 따로 셈) */
 var cur={p:location.pathname,ti:'',vid:rid(),ms:0,at:document.visibilityState==='visible'?Date.now():0,sent:0};
 function dur(v,gone){ var ms=v.ms+(v.at?Date.now()-v.at:0); if(!gone&&ms-v.sent<1000)return; v.sent=ms; var o={t:'dur',vid:v.vid,ms:Math.round(ms),did:did,sid:sid}; if(gone)o.gone=1; post(o); }
 /* 지금 접속 중: 화면을 보고 있는 동안 30초마다 '보는 중' 신호 (100초 동안 소식 없으면 나간 사람으로 처리됨) */
 function hb(){ if(document.visibilityState!=='visible')return; var ms=cur.ms+(cur.at?Date.now()-cur.at:0); post({t:'hb',vid:cur.vid,ms:Math.round(ms),did:did,sid:sid,p:cur.p,ti:cur.ti,d:devType(),l:lang(),rv:rv}); }
 setInterval(hb,30000);
 /* 사이트 안 다른 페이지로 넘어가는 중이면 '나감' 신호를 보내지 않음 */
 var navAt=0; document.addEventListener('click',function(ev){ var a=ev.target.closest&&ev.target.closest('a[href]'); if(!a)return; try{ var u=new URL(a.href,location.href); if(u.origin===location.origin&&/^https?:$/.test(u.protocol)&&!/^\/(admin|api)/.test(u.pathname)&&(u.pathname!==location.pathname||u.search!==location.search)&&a.target!=='_blank')navAt=Date.now(); }catch(e){} },true);
 function leaving(){ return Date.now()-navAt>3000; }
 function pause(v){ if(v.at){ v.ms+=Date.now()-v.at; v.at=0; } }
 document.addEventListener('visibilitychange',function(){ if(document.visibilityState==='hidden'){ pause(cur); dur(cur,leaving()); } else { cur.at=Date.now(); hb(); } });
 window.addEventListener('pagehide',function(){ pause(cur); dur(cur,leaving()); });
 function lang(){ var l=(document.documentElement.getAttribute('lang')||'ko'); return /^(ko|en|zh-CN|zh-TW|vi|th|ja)$/.test(l)?l:'ko'; }
 function devType(){ var a=navigator.userAgent||'', tp=navigator.maxTouchPoints||0;
   if(/ipad|tablet|kindle|silk/i.test(a)||(/android/i.test(a)&&!/mobile/i.test(a))||(/macintosh/i.test(a)&&tp>0)) return 't';
   if(/mobi|iphone|ipod|android/i.test(a)) return 'm'; return 'p'; }
 function first(){ var o={p:location.pathname,r:document.referrer||'',u:u,vid:cur.vid,sid:sid,did:did,d:devType(),l:lang(),rv:rv}; if(src)o.s=src; post(o); }

 /* 메인(/)에서 안쪽 화면을 열고 닫을 때 */
 function subTitle(el){
   var n=el.querySelector('.nav .back'); var s=n?n.textContent:'';
   if(!s||!s.replace(/[‹\s]/g,'')){ var h=el.querySelector('h1,h2,.hero .sub,.eyebrow'); s=h?h.textContent:''; }
   return s.replace('‹','').replace(/\s+/g,' ').trim().slice(0,60);
 }
 function openSub(){ var els=document.querySelectorAll('[id^="subPage"]'); for(var i=0;i<els.length;i++){ var e=els[i]; if(getComputedStyle(e).display!=="none"&&e.getBoundingClientRect().height>0) return e; } return null; }
 if(location.pathname==='/'||location.pathname==='/index.html'){
   var last='', start=Date.now();
   setInterval(function(){
     if(Date.now()-start<1500) return;
     var e=openSub(), key=e?e.id:'';
     if(key===last) return; last=key;
     var prev=cur.p; pause(cur); dur(cur);  /* 메인 안에서 화면만 바뀐 것 → 나감 아님 */
     var p=e?('/sub/'+(e.id.replace('subPage','')||'1')):'/', ti=e?subTitle(e):'';
     cur={p:p,ti:ti,vid:rid(),ms:0,at:document.visibilityState==='visible'?Date.now():0,sent:0};
     post({p:p,ti:ti,i:1,pv:prev,u:false,vid:cur.vid,sid:sid,did:did,d:devType(),l:lang(),rv:rv});
   },700);
 }

 /* 전화·문자·카카오톡 버튼 누른 횟수 (누른 기준, 실제 통화·전송과 다를 수 있음) */
 function click(k){ post({t:'click',k:k,p:cur.p,ti:cur.ti,sid:sid}); }
 window.addEventListener('click',function(ev){
   var a=ev.target.closest&&ev.target.closest('a'); if(!a)return;
   var h=a.getAttribute('href')||'', c=' '+(a.className||'')+' ', k='';
   if(/^tel:/i.test(h)) k='tel';
   else if(/^sms:/i.test(h)||/ (bBlog|sBlog) /.test(c)) k='sms';
   else if(/kakao\.com/i.test(h)||/ (bKakao|sKakao) /.test(c)) k='kakao';
   if(k) click(k);
 },true);
 /* 문의 양식에서 "문자로 보내기·카톡으로 보내기"를 눌러 문자·카톡 창이 열릴 때 */
 function wrap(name,kind){ var f=window[name]; if(typeof f!=='function'||f.__kg)return; var g=function(){ try{ click(typeof kind==='function'?kind.apply(null,arguments):kind); }catch(e){} return f.apply(this,arguments); }; g.__kg=1; window[name]=g; }
 function hook(){
   wrap('inqSendSMS','form_sms'); wrap('inqSendSMSMain','form_sms');
   wrap('inqSendKakao','form_kakao'); wrap('inqSendKakaoMain','form_kakao');
   var f=window.inqConfirmSendGeneric;
   if(typeof f==='function'&&!f.__kg){ var g=function(s){ try{ var m=window.inqPendingActionMap||{}, a=m[s]; if(a==='sms')click('form_sms'); else if(a==='kakao')click('form_kakao'); }catch(e){} return f.apply(this,arguments); }; g.__kg=1; window.inqConfirmSendGeneric=g; }
 }
 hook(); window.addEventListener('load',hook);
 if(document.readyState==='complete')setTimeout(first,300); else window.addEventListener('load',function(){ setTimeout(first,300); });
}catch(e){}})();
