// This static reader accepts a link fragment. It never persists the fragment.
(async () => {
  'use strict';
  const notice = document.getElementById('notice');
  const fragment = () => location.hash.slice(1).split('~')[0];
  const code = fragment();
  window.addEventListener('hashchange', () => {
    if (fragment() !== code) location.reload();
  });
  if (!/^[A-Za-z0-9_-]{43}$/.test(code)) return;
  const decode = text => Uint8Array.from(atob(text), c => c.charCodeAt(0));
  const objectURL = (type, bytes) => URL.createObjectURL(new Blob([bytes], {type}));
  try {
    notice.textContent = 'Opening the shared preview…';
    const raw = decode(code.replaceAll('-', '+').replaceAll('_', '/') + '=');
    const key = await crypto.subtle.importKey('raw', raw, 'AES-GCM', false, ['decrypt']);
    async function read(name) {
      const response = await fetch(name, {credentials: 'omit', redirect: 'error', referrerPolicy: 'no-referrer'});
      if (!response.ok) throw new Error('Unavailable');
      const bytes = new Uint8Array(await response.arrayBuffer());
      const params = {name: 'AES-GCM', iv: bytes.subarray(0, 12), additionalData: new TextEncoder().encode(name)};
      return crypto.subtle.decrypt(params, key, bytes.subarray(12));
    }

    const bundle = JSON.parse(new TextDecoder().decode(await read('content.bin')));
    const page = location.pathname.split('/').pop() || 'index.html';
    let html = bundle.pages[page];
    if (!html) throw new Error('Unknown page');
    for (const [name, [type, encoded]] of Object.entries(bundle.assets)) {
      const url = objectURL(type, decode(encoded));
      html = html.replaceAll(name, url);
      bundle.css = bundle.css.replaceAll(name, url);
      bundle.script = bundle.script.replaceAll(name, url);
    }
    const style = document.getElementById('startup');
    style.textContent = bundle.css;
    document.body.dataset.page = page.split('.')[0];
    document.body.innerHTML = html;
    const element = document.createElement('script');
    element.src = objectURL('text/javascript', bundle.script);
    const loaded = new Promise((resolve, reject) => {
      element.onload = resolve;
      element.onerror = reject;
    });
    document.head.append(element);
    await loaded;
    URL.revokeObjectURL(element.src);

    for (const [index, file] of bundle.clips.entries()) {
      const link = document.querySelector('[data-clip="' + index + '"]');
      if (!link) continue;
      const player = document.querySelector('video[data-clip="' + index + '"]');
      const download = document.querySelector('a[data-clip="' + index + '"]');
      // Copied links must still open the presentation before the file is ready.
      download.href = '#' + code + '~replay';
      let pending;
      async function load() {
        if (!pending) pending = read(file).then(data => {
          const url = objectURL('video/mp4', data);
          if (player) player.src = url;
          download.href = url;
        }).catch(error => {
          pending = null;
          document.querySelector('[role="alert"]').hidden = false;
          throw error;
        });
        return pending;
      }
      download.addEventListener('click', async event => {
        if (download.protocol === 'blob:') return;
        event.preventDefault();
        await load();
        download.click();
      });
      if (player) {
        player.prepare = load;
        load().catch(() => {});
      }
    }
  } catch {
    if (notice.isConnected) {
      notice.textContent = 'Unable to open this preview. Check the full link and your connection, then reload.';
    } else {
      const alert = document.querySelector('[role="alert"]');
      if (alert) alert.hidden = false;
    }
  }
})();
