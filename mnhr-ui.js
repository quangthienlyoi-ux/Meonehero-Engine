/* MNHR UI - frosted-glass controls for HTML projects and Android WebViews. Pairs with mnhr-ui.css.
   <select> opens a glass picker when tapped; <video> gets a floating glass control bar.
   API: MNHRUI.init(), .mountVideo(video), .refresh(), .closePicker() */
(function (global) {
  'use strict';
  if (global.MNHRUI && global.MNHRUI.ready) return;

  var doc = document;
  var picker = null, started = false, playerId = 0;
  var mounted = new WeakSet();
  function noop() {}

  /* ---------- helpers ---------- */
  function make(tag, cls) { var n = doc.createElement(tag); if (cls) n.className = cls; return n; }
  function svg(body, solid) {
    return '<svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true" focusable="false" ' +
      (solid ? 'fill="currentColor"' : 'fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"') +
      '>' + body + '</svg>';
  }
  var SPEAKER = '<path d="M4 9v6h4l5 4V5L8 9z" fill="currentColor" stroke="none"/>';
  var ICON = {
    play: svg('<path d="M7 4.5v15l12-7.5z"/>', true),
    pause: svg('<path d="M6 4h4v16H6zM14 4h4v16h-4z"/>', true),
    sound: svg(SPEAKER + '<path d="M16.5 8.5a5 5 0 0 1 0 7M19 6a8.5 8.5 0 0 1 0 12"/>'),
    mute: svg(SPEAKER + '<path d="m16 9 5 6m0-6-5 6"/>'),
    full: svg('<path d="M4 9V4h5M15 4h5v5M20 15v5h-5M9 20H4v-5"/>'),
    exit: svg('<path d="M9 4v5H4M20 9h-5V4M15 20v-5h5M4 15h5v5"/>')
  };
  function setLabel(el, text) { el.setAttribute('aria-label', text); el.title = text; }
  function iconButton(name, label, cls) {
    var b = make('button', cls);
    b.type = 'button'; b.innerHTML = ICON[name]; setLabel(b, label);
    return b;
  }
  function clock(seconds) {
    if (!isFinite(seconds) || seconds < 0) return '0:00';
    var whole = Math.floor(seconds), h = Math.floor(whole / 3600), m = Math.floor(whole % 3600 / 60), s = whole % 60;
    return (h ? h + ':' + String(m).padStart(2, '0') : m) + ':' + String(s).padStart(2, '0');
  }

  /* ---------- video ---------- */
  function mountVideo(video) {
    if (!video || mounted.has(video) || !video.parentNode) return null;
    mounted.add(video);
    var wasPlaying = !video.paused && !video.ended;
    var wrap = make('div', 'mnhr-video-player');
    wrap.tabIndex = 0;
    wrap.setAttribute('data-mnhr-player', String(++playerId));
    video.parentNode.insertBefore(wrap, video);
    wrap.appendChild(video);                              // moving a <video> pauses it
    if (wasPlaying) video.play().catch(noop);
    video.controls = false;
    video.setAttribute('playsinline', '');
    if (!video.hasAttribute('aria-label')) video.setAttribute('aria-label', 'Video player');

    var big = iconButton('play', 'Phát', 'mnhr-video-big');
    var bar = make('div', 'mnhr-video-controls');
    var play = iconButton('play', 'Phát');
    var cur = make('span', 'mnhr-video-time'), dur = make('span', 'mnhr-video-time');
    var box = make('div', 'mnhr-video-seek'), tip = make('span', 'mnhr-video-tip');
    var seek = make('input', 'mnhr-video-range');
    seek.type = 'range'; seek.min = '0'; seek.max = '1000'; seek.value = '0'; seek.setAttribute('aria-label', 'Tua video');
    box.append(seek, tip);
    var mute = iconButton('sound', 'Tắt tiếng');
    var full = iconButton('full', 'Toàn màn hình');
    bar.append(play, cur, box, dur, mute, full);
    wrap.append(big, bar);
    var scrubbing = false, idleTimer = 0, pressedIdle = false;

    function toggle() { if (video.paused || video.ended) video.play().catch(noop); else video.pause(); }
    function skip(sec) {
      if (isFinite(video.duration)) video.currentTime = Math.max(0, Math.min(video.duration, video.currentTime + sec));
    }
    function wake() {                                     // show the bar, hide it again after a pause in activity
      wrap.classList.remove('mnhr-idle');
      clearTimeout(idleTimer);
      if (!video.paused && !video.ended) idleTimer = setTimeout(function () { if (!scrubbing) wrap.classList.add('mnhr-idle'); }, 2600);
    }
    function buffered() {
      var b = video.buffered, t = video.currentTime, d = video.duration;
      if (!isFinite(d) || !d) return 0;
      for (var i = 0; i < b.length; i++) if (t >= b.start(i) - 0.25 && t <= b.end(i)) return b.end(i) / d * 100;
      return t / d * 100;
    }
    function paintPlay() {
      var on = !video.paused && !video.ended;
      play.innerHTML = ICON[on ? 'pause' : 'play']; setLabel(play, on ? 'Tạm dừng' : 'Phát');
      wrap.classList.toggle('mnhr-paused', !on);
      wake();
    }
    function paintTime() {
      var d = isFinite(video.duration) ? video.duration : 0;
      var p = d ? video.currentTime / d * 100 : 0;
      cur.textContent = clock(video.currentTime); dur.textContent = clock(d);
      if (!scrubbing) seek.value = Math.round(p * 10);
      seek.style.setProperty('--p', (scrubbing ? seek.value / 10 : p) + '%');
      seek.style.setProperty('--b', Math.max(p, buffered()) + '%');
    }
    function paintMute() {
      var off = video.muted || video.volume === 0;
      mute.innerHTML = ICON[off ? 'mute' : 'sound']; setLabel(mute, off ? 'Bật tiếng' : 'Tắt tiếng');
    }
    function setFull(on) {
      wrap.classList.toggle('mnhr-fullscreen', on);
      full.innerHTML = ICON[on ? 'exit' : 'full']; setLabel(full, on ? 'Thoát toàn màn hình' : 'Toàn màn hình');
    }
    function tipAt(x) {                                   // time bubble above the pointer while hovering or scrubbing
      var r = seek.getBoundingClientRect(), f = Math.max(0, Math.min(1, (x - r.left) / r.width));
      tip.textContent = clock(f * (isFinite(video.duration) ? video.duration : 0));
      tip.style.left = Math.max(22, Math.min(r.width - 22, f * r.width)) + 'px';
      box.classList.add('mnhr-tip');
    }

    play.addEventListener('click', toggle);
    big.addEventListener('click', toggle);
    video.addEventListener('click', function () { if (pressedIdle) pressedIdle = false; else toggle(); });
    wrap.addEventListener('pointerdown', function () { pressedIdle = wrap.classList.contains('mnhr-idle'); wake(); }, true);
    ['pointermove', 'keydown'].forEach(function (n) { wrap.addEventListener(n, wake); });
    ['play', 'pause', 'ended'].forEach(function (n) { video.addEventListener(n, paintPlay); });
    ['timeupdate', 'durationchange', 'loadedmetadata', 'seeked', 'progress'].forEach(function (n) { video.addEventListener(n, paintTime); });
    video.addEventListener('volumechange', paintMute);
    seek.addEventListener('pointerdown', function (e) { scrubbing = true; tipAt(e.clientX); });
    box.addEventListener('pointermove', function (e) { tipAt(e.clientX); });
    ['pointerleave', 'pointerup', 'pointercancel'].forEach(function (n) {
      box.addEventListener(n, function () { box.classList.remove('mnhr-tip'); });
    });
    ['pointerup', 'pointercancel', 'change'].forEach(function (n) {
      seek.addEventListener(n, function () { scrubbing = false; paintTime(); wake(); });
    });
    seek.addEventListener('input', function () {
      if (isFinite(video.duration) && video.duration > 0) video.currentTime = seek.value / 1000 * video.duration;
      seek.style.setProperty('--p', seek.value / 10 + '%');
    });
    mute.addEventListener('click', function () {
      video.muted = !video.muted;
      if (!video.muted && video.volume === 0) video.volume = 1;
    });
    full.addEventListener('click', function () { setFull(!wrap.classList.contains('mnhr-fullscreen')); });
    wrap.addEventListener('keydown', function (e) {
      if (e.target !== wrap && e.target !== video) return;
      var k = e.key, used = true;
      if (k === ' ' || k === 'k') toggle();
      else if (k === 'ArrowLeft') skip(-5);
      else if (k === 'ArrowRight') skip(5);
      else if (k === 'm') mute.click();
      else if (k === 'f') full.click();
      else used = false;
      if (used) e.preventDefault();
    });
    paintPlay(); paintTime(); paintMute();
    return wrap;
  }

  /* ---------- select picker ---------- */
  function selectOf(target) {
    var s = target && target.closest ? target.closest('select') : null;
    return s && !s.disabled && !s.multiple && s.size <= 1 ? s : null;
  }
  function titleOf(select) {                              // aria-label, title, or the row label placed before it
    var t = select.getAttribute('aria-label') || select.title;
    var prev = select.previousElementSibling;
    if (!t && prev && prev.tagName === 'SPAN') t = prev.textContent;
    return (t || '').trim();
  }

  function closePicker() {
    if (!picker) return false;
    var s = picker.select;
    picker.backdrop.remove();
    picker = null;
    s.removeAttribute('aria-expanded');
    if (s.isConnected) { try { s.focus({ preventScroll: true }); } catch (e) {} }
    return true;
  }

  function openPicker(select) {
    if (picker && picker.select === select) return;
    closePicker();
    var backdrop = make('div', 'mnhr-select-backdrop');
    var panel = make('div', 'mnhr-select-panel');
    var list = make('div', 'mnhr-select-options');
    var title = titleOf(select);
    panel.setAttribute('role', 'listbox');
    panel.setAttribute('aria-label', title || 'Chọn một mục');

    function addOption(option, groupOff) {
      var item = make('button', 'mnhr-select-option');
      var text = make('span'), dot = make('span', 'mnhr-option-radio');
      item.type = 'button';
      item.setAttribute('role', 'option');
      item.setAttribute('aria-selected', option.selected ? 'true' : 'false');
      item.disabled = option.disabled || groupOff;
      text.textContent = (option.label || option.textContent || '').trim() || ' ';
      dot.setAttribute('aria-hidden', 'true');
      item.append(text, dot);
      item.addEventListener('click', function () {
        var changed = select.selectedIndex !== option.index;
        select.selectedIndex = option.index;
        closePicker();
        if (changed) {                                   // same events a native select fires
          select.dispatchEvent(new Event('input', { bubbles: true }));
          select.dispatchEvent(new Event('change', { bubbles: true }));
        }
      });
      list.appendChild(item);
    }
    Array.prototype.forEach.call(select.children, function (node) {
      if (node.tagName === 'OPTION') addOption(node, false);
      else if (node.tagName === 'OPTGROUP') {
        var head = make('div', 'mnhr-select-group');
        head.textContent = node.label;
        list.appendChild(head);
        Array.prototype.forEach.call(node.children, function (o) { if (o.tagName === 'OPTION') addOption(o, node.disabled); });
      }
    });

    var foot = make('div', 'mnhr-select-foot'), close = make('button', 'mnhr-select-close');
    close.type = 'button'; close.textContent = 'Đóng';
    close.addEventListener('click', closePicker);
    foot.appendChild(close);
    panel.appendChild(make('div', 'mnhr-select-grab'));
    if (title) { var head1 = make('div', 'mnhr-select-title'); head1.textContent = title; panel.appendChild(head1); }
    panel.append(list, foot);
    backdrop.appendChild(panel);
    backdrop.addEventListener('click', function (e) { if (e.target === backdrop) closePicker(); });
    backdrop.addEventListener('contextmenu', function (e) { e.preventDefault(); });
    doc.body.appendChild(backdrop);
    select.setAttribute('aria-expanded', 'true');
    picker = { select: select, backdrop: backdrop, panel: panel };
    var current = list.querySelector('[aria-selected="true"]:not(:disabled)') || list.querySelector('.mnhr-select-option:not(:disabled)');
    if (current) { current.focus({ preventScroll: true }); current.scrollIntoView({ block: 'center' }); }
  }

  // Block the native popup on press, open our picker on click: a scroll that starts on a select never opens it.
  function onPress(e) {
    if (!selectOf(e.target)) return;
    if (e.pointerType === 'mouse' && e.button !== 0) return;
    e.preventDefault();
  }
  function onClick(e) {
    var s = selectOf(e.target);
    if (!s) return;
    e.preventDefault();
    e.stopPropagation();
    openPicker(s);
  }

  function onKey(e) {
    var k = e.key;
    if (picker) {                                        // modal: the editor never sees keys meant for the picker
      var items = Array.prototype.filter.call(picker.panel.querySelectorAll('.mnhr-select-option, .mnhr-select-close'), function (b) { return !b.disabled; });
      var i = items.indexOf(doc.activeElement), to = -1;
      if (items.length) {
        if (k === 'ArrowDown' || (k === 'Tab' && !e.shiftKey)) to = (i + 1) % items.length;
        else if (k === 'ArrowUp' || (k === 'Tab' && e.shiftKey)) to = (i <= 0 ? items.length : i) - 1;
        else if (k === 'Home') to = 0;
        else if (k === 'End') to = items.length - 1;
      }
      if (k === 'Escape') closePicker();
      if (k === 'Escape' || to >= 0) e.preventDefault();
      if (to >= 0) { items[to].focus({ preventScroll: true }); items[to].scrollIntoView({ block: 'nearest' }); }
      e.stopPropagation();
      return;
    }
    if (k === 'Escape') {
      var fs = doc.querySelector('.mnhr-video-player.mnhr-fullscreen');
      if (fs) { fs.querySelector('.mnhr-video-controls button:last-child').click(); e.preventDefault(); }
      return;
    }
    var s = selectOf(e.target);
    if (s && !(e.ctrlKey || e.metaKey || e.altKey) && (k === 'Enter' || k === ' ' || k === 'ArrowDown' || k === 'ArrowUp')) {
      e.preventDefault();
      openPicker(s);
    }
  }

  /* ---------- setup ---------- */
  function scan(root) {
    if (!root) return;
    if (root.matches && root.matches('video')) mountVideo(root);
    if (root.querySelectorAll) root.querySelectorAll('video').forEach(mountVideo);
  }

  function init() {
    if (started) return;
    started = true;
    doc.documentElement.classList.add('mnhr-native-ui');
    doc.addEventListener('pointerdown', onPress, true);
    doc.addEventListener('mousedown', onPress, true);
    doc.addEventListener('click', onClick, true);
    doc.addEventListener('keydown', onKey, true);
    doc.addEventListener('contextmenu', function (e) { if (selectOf(e.target)) e.preventDefault(); }, true);
    scan(doc);
    if (global.MutationObserver) {
      new MutationObserver(function (records) {
        if (picker && !picker.select.isConnected) closePicker();   // the editor re-rendered under an open picker
        records.forEach(function (r) { r.addedNodes.forEach(function (n) { if (n.nodeType === 1) scan(n); }); });
      }).observe(doc.documentElement, { childList: true, subtree: true });
    }
  }

  global.MNHRUI = { ready: true, init: init, mountVideo: mountVideo, closePicker: closePicker, refresh: function () { scan(doc); } };
  if (doc.readyState === 'loading') doc.addEventListener('DOMContentLoaded', init, { once: true });
  else init();
})(window);
