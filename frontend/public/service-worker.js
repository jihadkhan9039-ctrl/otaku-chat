const CACHE_NAME = 'otaku-chat-v1';
const urlsToCache = [
  '/',
  '/index.html',
  '/icon.png',
  // আপনার সিএসএস বা মেইন জেএস ফাইল থাকলে এখানে নাম দিতে পারেন
];

// সার্ভিস ওয়ার্কার ইন্সটল করা এবং ফাইল ক্যাশ করা
self.addEventListener('install', event => {
  event.waitUntil(
    caches.open(CACHE_NAME)
      .then(cache => {
        return cache.addAll(urlsToCache);
      })
  );
});

// নেটওয়ার্ক রিকোয়েস্ট হ্যান্ডেল করা
self.addEventListener('fetch', event => {
  event.respondWith(
    caches.match(event.request)
      .then(response => {
        return response || fetch(event.request);
      })
  );
});
