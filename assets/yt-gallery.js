/* 썸네일 클릭 → 같은 자리에서 youtube-nocookie 플레이어로 교체 (lite embed) */
(function () {
  function play(a) {
    var id = a.getAttribute('data-yt');
    if (!/^[A-Za-z0-9_-]{11}$/.test(id)) return false;
    var f = document.createElement('iframe');
    f.src = 'https://www.youtube-nocookie.com/embed/' + id + '?autoplay=1&playsinline=1&rel=0';
    f.title = a.getAttribute('data-yt-title') || 'YouTube 동영상';
    f.allow = 'accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; web-share';
    f.setAttribute('allowfullscreen', '');
    f.referrerPolicy = 'strict-origin-when-cross-origin';
    a.parentNode.replaceChild(f, a);
    f.focus();
    return true;
  }
  document.addEventListener('click', function (e) {
    var a = e.target.closest && e.target.closest('a[data-yt]');
    if (!a || e.ctrlKey || e.metaKey || e.shiftKey) return;
    if (play(a)) e.preventDefault();
  });
})();
