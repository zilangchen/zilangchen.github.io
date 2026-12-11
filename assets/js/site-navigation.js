// The masthead stays centered independently of the two sets of controls.
(function () {
  const bar = document.querySelector('.masthead');
  if (!bar) return;
  const nav = bar.querySelector('#site-nav');
  const list = nav.querySelector('.visible-links');
  const cursor = nav.querySelector('.nav-cursor');
  const page = nav.querySelector('a[aria-current]');
  const rail = document.querySelector('.research-frame > .research-rail');
  const narrow = matchMedia('(max-width: 900px)');
  let sectionLabel = null;
  let hovered = null;
  let focused = null;

  function moveCursor() {
    const target = [focused, hovered, page, sectionLabel].find(function (item) { return item && item.offsetWidth; });
    const bounds = target && target.getBoundingClientRect();
    cursor.hidden = !bounds || !bounds.width;
    if (cursor.hidden) return;
    const x = bounds.left - nav.getBoundingClientRect().left;
    cursor.style.width = bounds.width + 'px';
    cursor.style.transform = 'translateX(' + x + 'px)';
  }

  nav.querySelectorAll('a[href]').forEach(function (link) {
    link.addEventListener('pointerenter', function () {
      hovered = link;
      moveCursor();
    });
    link.addEventListener('focus', function () {
      focused = link;
      moveCursor();
    });
    link.addEventListener('blur', function () {
      focused = null;
      moveCursor();
    });
  });
  list.addEventListener('pointerleave', function () {
    hovered = null;
    moveCursor();
  });
  window.addEventListener('pageshow', function () {
    hovered = focused = null;
    moveCursor();
  });
  window.addEventListener('resize', moveCursor);
  if ('ResizeObserver' in window) new ResizeObserver(moveCursor).observe(list);
  if (document.fonts) document.fonts.ready.then(moveCursor);

  // The joint on the underline doubles as a reading progress marker.
  let scrolling = false;
  function updateReadingPosition() {
    const total = document.documentElement.scrollHeight - window.innerHeight;
    const fraction = total > 0 ? Math.min(1, Math.max(0, window.scrollY / total)) : 0;
    bar.classList.toggle('is-scrolled', window.scrollY > 28);
    cursor.style.setProperty('--read', (fraction * 100).toFixed(2) + '%');
    scrolling = false;
  }
  function schedulePosition() {
    if (scrolling) return;
    scrolling = true;
    requestAnimationFrame(updateReadingPosition);
  }
  window.addEventListener('scroll', schedulePosition, { passive: true });
  window.addEventListener('resize', schedulePosition);
  if ('ResizeObserver' in window) new ResizeObserver(schedulePosition).observe(document.body);
  updateReadingPosition();

  // Reuse the desktop rail, including its email and in-page links, on phones.
  if (rail && typeof HTMLDialogElement !== 'undefined') {
    const frame = rail.parentElement;
    const toggle = bar.querySelector('.rail-toggle');
    sectionLabel = document.createElement('span');
    const dialog = document.createElement('dialog');
    const close = document.createElement('button');
    sectionLabel.className = 'masthead-section';
    sectionLabel.textContent = page ? page.textContent : 'Zilang Chen';
    nav.append(sectionLabel);
    dialog.id = 'rail-dialog';
    dialog.setAttribute('aria-label', 'Profile and navigation');
    close.type = 'button';
    close.className = 'rail-close';
    close.setAttribute('aria-label', 'Close navigation');
    close.textContent = '×';
    dialog.append(close);
    document.body.append(dialog);
    bar.classList.add('has-drawer');
    toggle.addEventListener('click', function () { dialog.showModal(); });
    close.addEventListener('click', function () { dialog.close(); });
    dialog.addEventListener('click', function (event) {
      if (event.target === dialog && event.clientX > dialog.getBoundingClientRect().right) dialog.close();
    });
    // Close before the shared anchor handler moves focus to the destination.
    window.addEventListener('click', function (event) {
      if (dialog.open && event.target.closest('a[href]')) dialog.close();
    }, true);
    function placeRail() {
      toggle.hidden = !narrow.matches;
      if (narrow.matches) {
        dialog.append(rail);
      } else {
        if (dialog.open) dialog.close();
        frame.prepend(rail);
      }
      moveCursor();
    }
    narrow.addEventListener('change', placeRail);
    placeRail();
  }

  moveCursor();
  // Wait until the initial position is painted before sliding between links.
  requestAnimationFrame(function () {
    requestAnimationFrame(function () { bar.classList.add('is-ready'); });
  });
})();
