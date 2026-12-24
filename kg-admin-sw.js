// 관리자 화면 앱 설치용 (관리자 화면 /admin 에서만 동작 · 저장/캐시 안 함)
self.addEventListener('install', function(){ self.skipWaiting(); });
self.addEventListener('activate', function(e){ e.waitUntil(self.clients.claim()); });
self.addEventListener('fetch', function(){ /* 그대로 인터넷에서 불러옴 */ });
