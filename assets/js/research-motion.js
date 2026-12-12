/* Viewport-driven previews and small, progressive enhancements. */
document.addEventListener('DOMContentLoaded', function () {
  document.querySelectorAll('[data-copy-email]').forEach(function (button) {
    button.hidden = false;
    button.addEventListener('click', async function () {
      const status = button.parentElement.querySelector('[role="status"]');
      const email = button.dataset.copyEmail;
      button.disabled = true;
      try {
        if (!navigator.clipboard || !navigator.clipboard.writeText) {
          throw new Error('Clipboard is unavailable');
        }
        await navigator.clipboard.writeText(email);
        status.textContent = 'Email copied.';
      } catch (error) {
        // The selectable address remains available when clipboard access is blocked.
        status.textContent = 'Could not copy. Select the address above to copy it manually.';
      } finally {
        button.disabled = false;
      }
    });
  });

  const reduce = window.matchMedia('(prefers-reduced-motion: reduce)');
  const saveData = Boolean(navigator.connection && navigator.connection.saveData);
  const videos = [...document.querySelectorAll('video[data-autoplay]')];
  const states = new Map();
  const motionButton = document.querySelector('[data-motion-toggle]');
  let pausedByUser = false;
  try {
    pausedByUser = sessionStorage.getItem('site-motion') === 'paused';
  } catch (_) { /* Browsers can block tab storage. Controls still work on this page. */ }

  function setButton(button, paused, label) {
    button.setAttribute('aria-label', label);
    const icon = button.querySelector('i');
    if (icon) {
      icon.classList.toggle('fa-play', paused);
      icon.classList.toggle('fa-pause', !paused);
    }
    button.title = label;
  }

  function play(video) {
    video.play().catch(function (error) {
      // A blocked autoplay leaves the poster and native play control usable.
      if (error.name !== 'AbortError') video.dataset.playback = 'manual';
    });
  }
  function pause(video, state) {
    if (!video.paused) {
      // The browser queues the pause event, even when we resume immediately.
      state.systemPauses++;
      video.pause();
    }
  }
  function sync(video, state) {
    if (!state.visible || document.hidden) {
      pause(video, state);
      return;
    }
    if (pausedByUser || reduce.matches || saveData || state.userPaused || !video.paused) return;
    // Native controls update .paused immediately, before the pause event runs.
    if (!state.systemPauses && video.dataset.playback === 'playing') return;
    play(video);
  }
  const mediaObserver = 'IntersectionObserver' in window ? new IntersectionObserver(function (entries) {
    entries.forEach(function (entry) {
      const state = states.get(entry.target);
      state.visible = entry.isIntersecting && entry.intersectionRatio >= 0.35;
      sync(entry.target, state);
    });
  }, { threshold: [0, 0.35] }) : null;

  videos.forEach(function (video) {
    const state = { visible: false, userPaused: false, systemPauses: 0 };
    states.set(video, state);
    if (video.dataset.panda) {
      // The two short renders share a timeline. Load only the current theme.
      const root = document.documentElement;
      const selectRender = function () {
        const theme = root.dataset.theme === 'dark' ? 'dark' : 'light';
        const source = video.dataset.panda + '-' + theme + '.mp4';
        if (video.getAttribute('src') === source) return;
        const time = video.currentTime;
        pause(video, state);
        video.setAttribute('src', source);
        if (time && state.visible && !pausedByUser && !reduce.matches && !saveData) video.currentTime = time;
        sync(video, state);
      };
      selectRender();
      new MutationObserver(selectRender).observe(root, { attributes: true, attributeFilter: ['data-theme'] });
    }
    video.muted = true;
    video.loop = true;
    video.addEventListener('pause', function () {
      if (state.systemPauses) state.systemPauses--;
      else state.userPaused = true;
      if (video.paused) video.dataset.playback = 'paused';
    });
    video.addEventListener('play', function () {
      state.userPaused = false;
      if (!video.paused) video.dataset.playback = 'playing';
    });
    if (mediaObserver) mediaObserver.observe(video);
  });

  document.querySelectorAll('[data-film-toggle]').forEach(function (button) {
    const article = document.getElementById(button.dataset.filmToggle);
    const video = article && article.querySelector('video');
    if (!video) return;
    const heading = article.querySelector('h2, h3');
    const name = heading ? heading.textContent.trim() : video.getAttribute('aria-label') || 'video';
    function updateButton() {
      setButton(button, video.paused, (video.paused ? 'Play ' : 'Pause ') + name);
    }
    button.hidden = false;
    button.addEventListener('click', function () {
      if (video.paused) play(video);
      else video.pause();
    });
    video.addEventListener('play', updateButton);
    video.addEventListener('pause', updateButton);
    updateButton();
  });

  document.addEventListener('visibilitychange', function () {
    states.forEach(function (state, video) { sync(video, state); });
  });

  const revealTargets = document.querySelectorAll('.project-section, .research-section, .research-feature, .project-row, .publication-row, .album-cover, .photo-album, .photography-teaser');
  if (!reduce.matches && 'IntersectionObserver' in window) {
    const revealObserver = new IntersectionObserver(function (entries) {
      entries.forEach(function (entry) {
        if (entry.isIntersecting) {
          entry.target.classList.add('is-revealed');
          revealObserver.unobserve(entry.target);
        }
      });
    }, { threshold: 0.03, rootMargin: '0px 0px -20px 0px' });
    revealTargets.forEach(function (element) {
      // Initial content is visible immediately, including when JS is unavailable.
      if (element.getBoundingClientRect().top > window.innerHeight) {
        element.classList.add('reveal-pending');
        revealObserver.observe(element);
      }
    });
  }

  function updateMotion() {
    const paused = pausedByUser || reduce.matches;
    document.documentElement.classList.toggle('motion-paused', paused);
    if (motionButton) {
      motionButton.hidden = reduce.matches;
      setButton(motionButton, paused, paused ? 'Resume motion' : 'Pause all motion');
    }
    if (paused) revealTargets.forEach(function (element) { element.classList.remove('reveal-pending'); });
    states.forEach(function (state, video) {
      if (paused) pause(video, state);
      else sync(video, state);
    });
    document.dispatchEvent(new Event('site-motion-change'));
  }
  if (motionButton) {
    motionButton.addEventListener('click', function () {
      pausedByUser = !pausedByUser;
      try {
        if (pausedByUser) sessionStorage.setItem('site-motion', 'paused');
        else sessionStorage.removeItem('site-motion');
      } catch (_) { /* The in-memory preference remains active. */ }
      updateMotion();
    });
  }
  reduce.addEventListener('change', updateMotion);
  updateMotion();

  const toc = document.querySelector('.research-rail__toc');
  if (toc) {
    const headings = [...document.querySelectorAll('#main h2')].filter(function (heading) {
      return !heading.closest('.project-row, .research-details, .publication-row, .publication-body, .album-cover');
    }).slice(0, 12);
    headings.forEach(function (heading, index) {
      if (!heading.id) heading.id = 'section-' + (index + 1);
      const link = document.createElement('a');
      link.href = '#' + heading.id;
      link.textContent = heading.textContent.replace(/\s+/g, ' ').trim();
      toc.appendChild(link);
    });
    if (!toc.children.length) toc.parentElement.hidden = true;
    const entries = [...toc.querySelectorAll('a')];
    function highlightSection() {
      let current = -1;
      let currentTop = -Infinity;
      headings.forEach(function (heading, index) {
        const top = heading.getBoundingClientRect().top;
        if (top >= window.innerHeight * 0.4 || !heading.getClientRects().length) return;
        // Side-by-side sections share one scroll position. Prefer the first
        // heading unless the visitor deliberately navigated to its neighbour.
        const sameRow = Math.abs(top - currentTop) < 12;
        if (sameRow ? location.hash === '#' + heading.id : top > currentTop) {
          current = index;
          currentTop = top;
        }
      });
      entries.forEach(function (link, index) {
        if (index === current) link.setAttribute('aria-current', 'location');
        else link.removeAttribute('aria-current');
      });
    }
    let ticking = false;
    function scheduleHighlight() {
      if (ticking) return;
      ticking = true;
      window.requestAnimationFrame(function () { highlightSection(); ticking = false; });
    }
    window.addEventListener('scroll', scheduleHighlight, { passive: true });
    window.addEventListener('resize', scheduleHighlight);
    window.addEventListener('hashchange', scheduleHighlight);
    document.addEventListener('focusin', function (event) {
      if (headings.includes(event.target)) scheduleHighlight();
    });
    highlightSection();
  }
});
