(function () {
  var root = document.documentElement;
  var sidebar = document.querySelector('.sidebar');
  var logo = document.querySelector('.logo');
  var handle = document.querySelector('.resize');
  var themeButton = document.querySelector('.theme');
  var phone = window.matchMedia('(max-width: 700px)');
  var MIN = 160, MAX = 480, COLLAPSE_BELOW = 110;

  function save(key, value) {
    try { localStorage.setItem('site:' + key, value); } catch (e) {}
  }

  // Theme
  function label() {
    var next = root.dataset.theme === 'black' ? 'White' : 'Black';
    themeButton.querySelector('.label').textContent = next;
    themeButton.setAttribute('aria-label', 'Switch to the ' + next.toLowerCase() + ' theme');
  }
  themeButton.addEventListener('click', function () {
    root.dataset.theme = root.dataset.theme === 'black' ? 'white' : 'black';
    save('theme', root.dataset.theme);
    label();
  });
  label();

  // Collapse: the logo is the toggle. On a phone it folds the page list instead.
  function setCollapsed(collapsed) {
    root.classList.toggle('collapsed', collapsed);
    logo.setAttribute('aria-expanded', !collapsed);
    logo.setAttribute('aria-label', collapsed ? 'Expand sidebar' : 'Collapse sidebar');
    save('sidebarCollapsed', collapsed ? '1' : '0');
  }
  logo.addEventListener('click', function () {
    if (phone.matches) {
      logo.setAttribute('aria-expanded', sidebar.classList.toggle('open'));
    } else {
      setCollapsed(!root.classList.contains('collapsed'));
    }
  });
  if (!phone.matches) setCollapsed(root.classList.contains('collapsed'));

  // Resize
  function setWidth(width) {
    width = Math.round(Math.min(MAX, Math.max(MIN, width)));
    root.style.setProperty('--sidebar-w', width + 'px');
    save('sidebarWidth', width);
  }
  handle.addEventListener('pointerdown', function (event) {
    if (event.button !== 0) return;
    event.preventDefault();
    handle.setPointerCapture(event.pointerId);
    root.classList.add('resizing');
  });
  handle.addEventListener('pointermove', function (event) {
    if (!handle.hasPointerCapture(event.pointerId)) return;
    var x = event.clientX - sidebar.getBoundingClientRect().left;
    if (x < COLLAPSE_BELOW) {
      if (!root.classList.contains('collapsed')) setCollapsed(true);
    } else {
      if (root.classList.contains('collapsed')) setCollapsed(false);
      setWidth(x);
    }
  });
  function stop(event) {
    if (handle.hasPointerCapture(event.pointerId)) handle.releasePointerCapture(event.pointerId);
    root.classList.remove('resizing');
  }
  handle.addEventListener('pointerup', stop);
  handle.addEventListener('pointercancel', stop);
  handle.addEventListener('dblclick', function () { setCollapsed(false); setWidth(MIN); });
  handle.addEventListener('keydown', function (event) {
    var step = event.key === 'ArrowLeft' ? -16 : event.key === 'ArrowRight' ? 16 : 0;
    if (!step) return;
    event.preventDefault();
    if (root.classList.contains('collapsed')) {
      if (step > 0) setCollapsed(false);
      return;
    }
    setWidth(sidebar.getBoundingClientRect().width + step);
  });
})();

// Heading outline, after glory2's rail (src/outline.rs): a bar per heading at
// the page's left edge. Hover names a heading; click or drag goes to it.
(function () {
  var page = document.querySelector('.page');
  var doc = document.querySelector('.doc');
  if (!page || !doc) return;
  var headings = Array.prototype.slice.call(doc.querySelectorAll('h1, h2, h3, h4, h5, h6'));
  // A rail of one bar shows nothing about a page's structure.
  var MIN_HEADINGS = 2;
  if (headings.length < MIN_HEADINGS) return;

  // Widths of a level 1 bar at rest and hovered; lower levels are fractions of it.
  var REST_WIDTH = 12, HOVER_WIDTH = 18, MIN_REST_WIDTH = 3;
  var LEVEL_WIDTHS = [1, 0.78, 0.6, 0.45, 0.33];
  // Every bar is BAR_HEIGHT tall, PITCH apart, until the rail runs out of room.
  var BAR_HEIGHT = 3, PITCH = 10, MIN_PITCH = 3;
  var RAIL_GAP = 2, HIT_PAD = 4, RAIL_INSET = 32, DRAG_SLOP = 3;
  var phone = window.matchMedia('(max-width: 700px)');
  var count = headings.length;
  var titles = headings.map(function (h) {
    return h.textContent.replace(/\s+/g, ' ').trim() || 'Untitled heading';
  });
  var fractions = headings.map(function (h) {
    return LEVEL_WIDTHS[Math.min(+h.tagName.charAt(1), LEVEL_WIDTHS.length) - 1];
  });

  var rail = document.createElement('div');
  rail.className = 'outline';
  rail.setAttribute('aria-hidden', 'true');
  var label = document.createElement('div');
  label.className = 'outline-label';
  label.setAttribute('aria-hidden', 'true');
  label.hidden = true;
  document.body.appendChild(rail);
  document.body.appendChild(label);

  var bars = [], representatives = [], rows = 0, pitch = PITCH, top = 0, railTop = 0;
  var current = null, selected = null;
  // The heading last gone to and the scroll it landed on. It stays current
  // there even if the page ends too soon to bring it to the top.
  var pick = null;
  var pointerY = null, inside = false, press = null, frame = 0;

  function scrollTop() { return phone.matches ? window.scrollY : page.scrollTop; }
  function viewTop() { return phone.matches ? 0 : page.getBoundingClientRect().top; }
  function padding(side) { return parseFloat(getComputedStyle(doc)['padding' + side]) || 0; }
  function headingTop(i) { return headings[i].getBoundingClientRect().top - viewTop(); }

  // The heading being gone to, or else the last whose top has reached the top of the page.
  function locate() {
    if (pick && Math.abs(pick.scroll - scrollTop()) >= 0.5) pick = null;
    if (pick) return pick.index;
    var reach = padding('Top') + 1, found = null;
    for (var i = 0; i < count && headingTop(i) <= reach; i++) found = i;
    return found;
  }

  function jump(index) {
    var delta = headingTop(index) - padding('Top');
    if (phone.matches) window.scrollTo(window.scrollX, window.scrollY + delta);
    else page.scrollTop += delta;
    pick = { index: index, scroll: scrollTop() };
    draw();
  }

  // Rows share headings only when there are more headings than rows; a shared
  // row shows the current heading if it holds it, or else its highest level.
  function group(row) {
    return [Math.floor(row * count / rows), Math.floor((row + 1) * count / rows)];
  }
  function representative(row) {
    var g = group(row), best = g[0];
    for (var i = g[0] + 1; i < g[1]; i++) if (fractions[i] > fractions[best]) best = i;
    return best;
  }
  function rowFor(index) { return Math.floor(((index + 1) * rows - 1) / count); }
  function headingAt(row) { return row === selected ? current : representatives[row]; }
  function rowAt(y) { return Math.min(Math.max(Math.floor((y - top) / pitch), 0), rows - 1); }

  function build(n) {
    rows = n;
    rail.textContent = '';
    bars = [];
    representatives = [];
    for (var row = 0; row < rows; row++) {
      var bar = document.createElement('div');
      bar.className = 'bar';
      rail.appendChild(bar);
      bars.push(bar);
      representatives.push(representative(row));
    }
  }

  function hide() {
    rail.hidden = true;
    label.hidden = true;
  }

  function draw() {
    frame = 0;
    var pane = page.getBoundingClientRect();
    var paneTop = Math.max(pane.top, 0);
    var paneBottom = Math.min(pane.bottom, window.innerHeight);
    var left = pane.left;
    // At rest the rail takes at most half the free margin, so it keeps its
    // distance from the text, and hovered it never reaches the text.
    var room = doc.getBoundingClientRect().left + padding('Left') - left - RAIL_GAP;
    var rest = Math.min(room * 0.5, REST_WIDTH);
    var hover = Math.max(Math.min(room, HOVER_WIDTH), rest);
    var height = paneBottom - paneTop - RAIL_INSET * 2;
    if (rest < MIN_REST_WIDTH || height < MIN_PITCH) return hide();
    rail.hidden = false;

    var n = Math.min(Math.max(Math.floor(height / MIN_PITCH), 1), count);
    if (n !== rows) build(n);
    pitch = Math.min(height / rows, PITCH);
    top = (paneTop + paneBottom) / 2 - pitch * rows / 2;
    var scale = window.devicePixelRatio || 1;
    var snap = function (y) { return Math.round(y * scale) / scale; };
    railTop = snap(top - HIT_PAD);
    rail.style.left = left + 'px';
    rail.style.top = railTop + 'px';
    rail.style.width = hover + 'px';
    rail.style.height = pitch * rows + HIT_PAD * 2 + 'px';
    rail.style.setProperty('--rest', rest + 'px');
    rail.style.setProperty('--hover', hover + 'px');

    current = locate();
    selected = current === null ? null : rowFor(current);
    var open = inside || (press !== null && press.dragging);
    var pointed = open && pointerY !== null ? rowAt(pointerY) : null;
    var barHeight = Math.min(BAR_HEIGHT, Math.max(pitch - 1, 1));
    rail.classList.toggle('open', open);
    for (var row = 0; row < rows; row++) {
      var index = headingAt(row);
      var bar = bars[row];
      bar.style.setProperty('--f', fractions[index]);
      bar.style.height = barHeight + 'px';
      bar.style.top = snap(top + pitch * (row + 0.5) - barHeight / 2) - railTop + 'px';
      bar.classList.toggle('current', index === current);
      bar.classList.toggle('hover', row === pointed);
    }

    if (pointed === null) {
      label.hidden = true;
      return;
    }
    var x = left + hover + 8;
    label.textContent = titles[headingAt(pointed)];
    label.style.left = x + 'px';
    label.style.top = top + pitch * (pointed + 0.5) + 'px';
    label.style.maxWidth = Math.min(Math.max(pane.right - x - 24, 80), 360) + 'px';
    label.hidden = false;
  }

  function schedule() {
    if (!frame) frame = requestAnimationFrame(draw);
  }

  function within(event) {
    var r = rail.getBoundingClientRect();
    return event.clientX >= r.left && event.clientX < r.right && event.clientY >= r.top && event.clientY < r.bottom;
  }

  rail.addEventListener('pointerdown', function (event) {
    if (event.button !== 0) return;
    event.preventDefault();
    rail.setPointerCapture(event.pointerId);
    press = { x: event.clientX, y: event.clientY, dragging: false };
    pointerY = event.clientY;
    inside = true;
    draw();
  });
  rail.addEventListener('pointermove', function (event) {
    pointerY = event.clientY;
    inside = within(event);
    if (press && !press.dragging &&
        Math.max(Math.abs(event.clientX - press.x), Math.abs(event.clientY - press.y)) > DRAG_SLOP) {
      press.dragging = true;
    }
    draw();
    if (press && press.dragging) {
      var index = headingAt(rowAt(pointerY));
      if (index !== current) jump(index);
    }
  });
  rail.addEventListener('pointerup', function (event) {
    if (!press) return;
    var clicked = !press.dragging && within(event);
    press = null;
    if (rail.hasPointerCapture(event.pointerId)) rail.releasePointerCapture(event.pointerId);
    inside = event.pointerType === 'mouse' && within(event);
    if (clicked) jump(headingAt(rowAt(event.clientY)));
    else draw();
  });
  rail.addEventListener('pointercancel', function () {
    press = null;
    inside = false;
    draw();
  });
  rail.addEventListener('pointerleave', function () {
    if (press) return;
    inside = false;
    draw();
  });

  page.addEventListener('scroll', schedule, { passive: true });
  window.addEventListener('scroll', schedule, { passive: true });
  window.addEventListener('resize', schedule);
  if (phone.addEventListener) phone.addEventListener('change', schedule);
  if (window.ResizeObserver) {
    var observer = new ResizeObserver(schedule);
    observer.observe(page);
    observer.observe(doc);
  }
  if (document.fonts && document.fonts.ready) document.fonts.ready.then(schedule);
  draw();
})();
