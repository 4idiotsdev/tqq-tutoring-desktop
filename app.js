(() => {
  // Optional explicit override (e.g. "your-username/The-Quintessential-Tutors").
  // When left empty, the site automatically detects owner/repo on GitHub Pages.
  const EXPLICIT_REPO = '';

  function detectRepo() {
    if (EXPLICIT_REPO) return EXPLICIT_REPO;
    const host = window.location.hostname;
    const parts = window.location.pathname.split('/').filter(Boolean);
    if (host.endsWith('.github.io')) {
      const owner = host.slice(0, -'.github.io'.length);
      const repo = parts[0] || `${owner}.github.io`;
      return `${owner}/${repo}`;
    }
    if (!host || host === 'localhost' || host === '127.0.0.1') {
      const queryRepo = new URLSearchParams(window.location.search).get('repo');
      if (queryRepo && /^[\w.-]+\/[\w.-]+$/.test(queryRepo)) return queryRepo;
    }
    return '';
  }

  function detectOS() {
    const ua = (navigator.userAgentData?.platform || navigator.platform || navigator.userAgent || '').toLowerCase();
    if (ua.includes('android')) return 'android';
    if (ua.includes('mac') || ua.includes('darwin')) return 'macos';
    if (ua.includes('win')) return 'windows';
    if (ua.includes('linux') || ua.includes('x11')) return 'linux';
    return '';
  }

  function formatBytes(bytes) {
    if (!Number.isFinite(bytes) || bytes <= 0) return '';
    const mb = bytes / (1024 * 1024);
    return mb >= 100 ? `${Math.round(mb)} MB` : `${mb.toFixed(1)} MB`;
  }

  // Interactive FMOR Tier Selector on website download deck
  const FMOR_TIER_INFO = {
    lite: {
      name: 'FMOR L.1 Lite',
      size: '~2.65 GB installed',
      note: 'Selected: <strong>FMOR L.1 Lite</strong> (~2.65 GB installed · Free · 4–6 GB RAM). Setup constructs FMOR L.1 Lite automatically before finishing — switch versions anytime in <strong>Settings → AI</strong>.',
      winAsset: 'The-Quintessential-Tutors-Setup-Windows-FMOR-L1-Lite.exe',
    },
    balanced: {
      name: 'FMOR L.1',
      size: '~4.01 GB installed',
      note: 'Selected: <strong>FMOR L.1</strong> (~4.01 GB installed · Recommended · Free · 8 GB+ RAM). Setup constructs FMOR L.1 automatically before finishing — switch versions anytime in <strong>Settings → AI</strong>.',
      winAsset: 'The-Quintessential-Tutors-Setup-Windows-FMOR-L1.exe',
    },
    full: {
      name: 'FMOR L.2',
      size: '~6.98 GB installed',
      note: 'Selected: <strong>FMOR L.2</strong> (~6.98 GB installed · Flagship · Early Access Key · 16 GB RAM). Setup constructs FMOR L.2 automatically — switch versions anytime in <strong>Settings → AI</strong>.',
      winAsset: 'The-Quintessential-Tutors-Setup-Windows-FMOR-L2.exe',
    },
  };

  let latestReleaseAssets = null;
  let selectedFmorTier = 'balanced';
  const tierButtons = document.querySelectorAll('[data-fmor-tier]');
  const pickerNote = document.getElementById('fmor-picker-note');
  const winLabel = document.querySelector('[data-dl-label="windows"]');

  function applySelectedTier(tierId) {
    if (!FMOR_TIER_INFO[tierId]) return;
    selectedFmorTier = tierId;
    const info = FMOR_TIER_INFO[tierId];
    tierButtons.forEach(btn => {
      const active = btn.dataset.fmorTier === tierId;
      btn.classList.toggle('is-selected', active);
      btn.setAttribute('aria-checked', String(active));
    });
    if (pickerNote) pickerNote.innerHTML = info.note;
    if (winLabel) winLabel.textContent = `Download for Windows (${info.name})`;
    // If a tier-specific Windows installer exists on the release, point directly to it;
    // otherwise use the universal Setup .exe which includes the interactive FMOR tier wizard.
    const winLink = document.querySelector('.os-card[data-os="windows"] [data-asset]');
    if (winLink && latestReleaseAssets && releasesUrl) {
      const exact = latestReleaseAssets.find(a => a.name === info.winAsset && a.state === 'uploaded');
      const fallback = latestReleaseAssets.find(a => a.name === winLink.dataset.asset && a.state === 'uploaded');
      const chosen = exact || fallback;
      if (chosen) {
        const size = formatBytes(chosen.size);
        showInstaller(winLink, `${releasesUrl}/latest/download/${encodeURIComponent(chosen.name)}`, `Setup .exe · ${size} (${info.size})`);
      }
    }
  }

  tierButtons.forEach(btn => {
    btn.addEventListener('click', () => applySelectedTier(btn.dataset.fmorTier));
  });

  // Highlight the visitor's current OS while keeping all platforms side by side.
  const detectedOS = detectOS();
  if (detectedOS) {
    const card = document.querySelector(`.os-card[data-os="${detectedOS}"]`);
    if (card) {
      card.classList.add('is-recommended');
      const badge = card.querySelector('.os-badge');
      if (badge) badge.hidden = false;
    }
  }

  // Bind GitHub Releases URLs automatically.
  const repo = detectRepo();
  const releasesUrl = repo ? `https://github.com/${repo}/releases` : '';
  const navReleases = document.getElementById('nav-releases-link');
  const allReleases = document.getElementById('all-releases-link');
  const versionEl = document.getElementById('release-version');
  const installerLinks = document.querySelectorAll('[data-asset]');
  if (releasesUrl && navReleases) navReleases.href = releasesUrl;
  if (releasesUrl && allReleases) allReleases.href = releasesUrl;

  function showInstaller(link, href, label) {
    const details = link.querySelector('.btn-meta');
    if (label && details) details.textContent = label;
    if (href) {
      link.href = href;
      link.removeAttribute('aria-disabled');
    }
  }

  async function hydrateLatestRelease() {
    if (!repo) {
      versionEl.textContent = 'Release status available on GitHub Pages';
      return;
    }
    try {
      const response = await fetch(`https://api.github.com/repos/${repo}/releases/latest`, {
        headers: { Accept: 'application/vnd.github+json' },
        signal: AbortSignal.timeout(8000),
      });
      if (response.status === 404) {
        versionEl.textContent = 'No release published yet';
        for (const link of installerLinks) showInstaller(link, '', 'Unavailable');
        return;
      }
      if (!response.ok) throw new Error(`GitHub returned ${response.status}`);
      const release = await response.json();
      latestReleaseAssets = Array.isArray(release.assets) ? release.assets : [];
      versionEl.textContent = release.tag_name || 'Latest release';
      for (const link of installerLinks) {
        const asset = release.assets.find(item => item.name === link.dataset.asset && item.state === 'uploaded');
        if (!asset) {
          showInstaller(link, '', 'Unavailable in this release');
          continue;
        }
        const details = link.querySelector('.btn-meta').textContent;
        const size = formatBytes(asset.size);
        showInstaller(link, `${releasesUrl}/latest/download/${encodeURIComponent(asset.name)}`, [details, size].filter(Boolean).join(' · '));
      }
      applySelectedTier(selectedFmorTier);
    } catch {
      versionEl.textContent = 'Check GitHub for the latest release';
      for (const link of installerLinks) {
        const fallback = link.getAttribute('href');
        if (fallback) showInstaller(link, fallback, 'Check GitHub for availability');
      }
    }
  }

  void hydrateLatestRelease();

  // Screenshot Lightbox
  const lightbox = document.getElementById('lightbox');
  const lightboxImg = document.getElementById('lightbox-img');
  const lightboxCaption = document.getElementById('lightbox-caption');
  const lightboxClose = document.getElementById('lightbox-close');

  document.querySelectorAll('.shot-trigger').forEach(trigger => {
    trigger.addEventListener('click', () => {
      if (!lightbox || !lightboxImg) return;
      lightboxImg.src = trigger.dataset.full || trigger.querySelector('img')?.src || '';
      lightboxImg.alt = trigger.querySelector('img')?.alt || '';
      if (lightboxCaption) lightboxCaption.textContent = trigger.dataset.caption || '';
      lightbox.showModal();
    });
  });

  if (lightbox && lightboxClose) {
    lightboxClose.addEventListener('click', () => lightbox.close());
    lightbox.addEventListener('click', event => {
      if (event.target === lightbox) lightbox.close();
    });
  }
})();
