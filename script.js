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
