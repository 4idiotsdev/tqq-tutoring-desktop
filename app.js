(() => {
  function detectRepo() {
    const { hostname, pathname, search } = window.location;
    if (hostname.endsWith('.github.io')) {
      const owner = hostname.slice(0, -'.github.io'.length);
      return owner + '/' + (pathname.split('/').filter(Boolean)[0] || hostname);
    }
    if (['', 'localhost', '127.0.0.1'].includes(hostname)) {
      const previewRepo = new URLSearchParams(search).get('repo');
      if (previewRepo && /^[\w.-]+\/[\w.-]+$/.test(previewRepo)) return previewRepo;
    }
    return '';
  }

  function recommendPlatform() {
    const platform = (navigator.userAgentData?.platform || navigator.platform || '').toLowerCase();
    const userAgent = navigator.userAgent.toLowerCase();
    const mobileApple = /iphone|ipad|ipod/.test(userAgent)
      || (platform === 'macintel' && navigator.maxTouchPoints > 1);
    if (mobileApple) return;
    let os = '';
    if (userAgent.includes('android') || platform.includes('android')) os = 'android';
    else if (platform.includes('win')) os = 'windows';
    else if (/mac|darwin/.test(platform)) os = 'macos';
    else if (/linux|x11/.test(platform)) os = 'linux';
    const card = os && document.querySelector('.os-card[data-os="' + os + '"]');
    if (!card) return;
    card.classList.add('is-recommended');
    card.querySelector('.os-badge').hidden = false;
  }

  function formatBytes(bytes) {
    if (!Number.isFinite(bytes) || bytes <= 0) return '';
    const mb = bytes / 1048576;
    return (mb >= 100 ? Math.round(mb) : mb.toFixed(1)) + ' MB';
  }

  function markUnavailable(link) {
    link.removeAttribute('href');
    link.setAttribute('aria-disabled', 'true');
    link.querySelector('.btn-meta').textContent = 'Unavailable';
  }

  async function hydrateLatestRelease() {
    const repo = detectRepo();
    if (!repo) return;
    const releases = 'https://github.com/' + repo + '/releases';
    const info = document.getElementById('release-version');
    info.textContent = 'Checking release…';
    const installers = document.querySelectorAll('[data-asset]');
    for (const id of ['nav-releases-link', 'all-releases-link']) {
      document.getElementById(id).href = releases;
    }
    try {
      const response = await fetch('https://api.github.com/repos/' + repo + '/releases/latest', {
        headers: { Accept: 'application/vnd.github+json' },
        signal: AbortSignal.timeout(8000),
      });
      if (response.status === 404) {
        info.textContent = 'No release published';
        installers.forEach(markUnavailable);
        return;
      }
      if (!response.ok) throw new Error('Release lookup failed');
      const release = await response.json();
      const assets = Array.isArray(release.assets) ? release.assets : [];
      info.textContent = release.tag_name || 'Latest release';
      for (const link of installers) {
        const asset = assets.find(item => item.name === link.dataset.asset && item.state === 'uploaded');
        if (!asset) {
          markUnavailable(link);
          continue;
        }
        link.href = releases + '/latest/download/' + encodeURIComponent(asset.name);
        const details = link.querySelector('.btn-meta');
        const size = formatBytes(asset.size);
        if (size) details.textContent = details.textContent + ' · ' + size;
      }
    } catch {
      info.textContent = 'See GitHub for release status';
    }
  }

  function connectTrailer() {
    const video = document.getElementById('release-trailer');
    const playButton = document.getElementById('trailer-play');
    const status = document.getElementById('trailer-status');
    if (!video || !playButton || !status) return;
    video.controls = false;
    playButton.hidden = false;
    playButton.addEventListener('click', async () => {
      playButton.disabled = true;
      status.textContent = 'Loading trailer…';
      try {
        // Assemble the MP4 only on demand so the poster stays lightweight.
        const count = Number(video.dataset.trailerParts);
        const parts = await Promise.all(Array.from({ length: count }, async (_, index) => {
          const response = await fetch(video.dataset.trailerPrefix + (index + 1) + '.txt');
          if (!response.ok) throw new Error('Trailer part unavailable');
          const encoded = await response.text();
          return Uint8Array.from(atob(encoded), character => character.charCodeAt(0));
        }));
        video.src = URL.createObjectURL(new Blob(parts, { type: 'video/mp4' }));
      } catch {
        status.textContent = 'Trailer couldn’t load. Try again.';
        playButton.disabled = false;
        return;
      }
      status.textContent = '';
      video.controls = true;
      playButton.hidden = true;
      video.focus();
      try {
        await video.play();
      } catch {
        // Native playback controls are available if the browser blocks this attempt.
      }
    });
  }

  function connectLightbox() {
    const box = document.getElementById('lightbox');
    const image = document.getElementById('lightbox-img');
    const caption = document.getElementById('lightbox-caption');
    const close = document.getElementById('lightbox-close');
    if (!box || typeof box.showModal !== 'function') return;
    document.querySelectorAll('.shot-trigger').forEach(button => {
      button.addEventListener('click', () => {
        image.src = button.dataset.full;
        image.alt = button.querySelector('img')?.alt || '';
        caption.textContent = button.dataset.caption || '';
        box.showModal();
      });
    });
    close.addEventListener('click', () => box.close());
    box.addEventListener('click', event => {
      if (event.target === box) box.close();
    });
  }

  function animateSections() {
    if (!('IntersectionObserver' in window) || matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    const observer = new IntersectionObserver(entries => {
      for (const entry of entries) {
        if (!entry.isIntersecting) continue;
        entry.target.setAttribute('data-built', '');
        observer.unobserve(entry.target);
      }
    }, { threshold: 0.12 });
    document.querySelectorAll('[data-assemble]').forEach(section => {
      section.querySelectorAll(':scope > .build-piece').forEach((piece, index) => {
        piece.style.setProperty('--build-order', Math.min(4, index));
      });
      observer.observe(section);
    });
  }

  recommendPlatform();
  void hydrateLatestRelease();
  connectTrailer();
  connectLightbox();
  animateSections();
})();
