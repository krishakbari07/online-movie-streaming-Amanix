/* ==========================================================================
   AMANIX LUXURY UI ENGINE
   - Specular Liquid Glass Cursor Sheen
   - Ctrl+K Spotlight Command Palette
   - Quick-View Cinema Modal
   - Personal Watchlist (localStorage + UI Sync)
   - Continue Watching Tracker
   - Unified Liquid Glass Toast Notifications
   ========================================================================== */
(function () {
    'use strict';

    const WATCHLIST_KEY = 'amanix_watchlist_v1';
    const CONTINUE_KEY = 'amanix_continue_v1';

    /* ── Toast Helper ────────────────────────────────────────────────────── */
    window.showLuxuryToast = function (message, type = 'info') {
        let container = document.getElementById('ax-toast-container');
        if (!container) {
            container = document.createElement('div');
            container.id = 'ax-toast-container';
            container.className = 'ax-toast-container';
            document.body.appendChild(container);
        }

        const iconMap = {
            success: 'fa-circle-check',
            error: 'fa-circle-xmark',
            info: 'fa-sparkles'
        };
        const toast = document.createElement('div');
        toast.className = `ax-toast ax-toast--${type}`;
        toast.innerHTML = `<i class="fa-solid ${iconMap[type] || 'fa-circle-info'}"></i><span>${escapeHtml(String(message))}</span>`;
        container.appendChild(toast);

        requestAnimationFrame(() => toast.classList.add('show'));
        setTimeout(() => {
            toast.classList.remove('show');
            setTimeout(() => toast.remove(), 380);
        }, 3200);
    };

    function escapeHtml(text) {
        const div = document.createElement('div');
        div.textContent = text;
        return div.innerHTML;
    }

    /* ── Specular Liquid Glass Mouse Spotlight (rAF-throttled) ─────────── */
    function initSpecularGlass() {
        const selector = '.liquid-glass, .sidebar, .ax-topbar, .ax-hero-hud, .ax-discovery-wrap, .ax-featured-band, .ax-bento-tile, .t-item, .webseries-card, .artist-card, .plan, .detail-panel, .result-card, .feature-card, .dev-card, .contact-card';
        let rafPending = false;
        let lastEvent = null;

        document.addEventListener('pointermove', (e) => {
            lastEvent = e;
            if (rafPending) return;
            rafPending = true;
            requestAnimationFrame(() => {
                rafPending = false;
                const ev = lastEvent;
                if (!ev) return;
                const target = ev.target.closest(selector);
                if (!target) return;
                const rect = target.getBoundingClientRect();
                if (!rect.width || !rect.height) return;
                const x = ((ev.clientX - rect.left) / rect.width) * 100;
                const y = ((ev.clientY - rect.top) / rect.height) * 100;
                target.style.setProperty('--mx', `${x.toFixed(1)}%`);
                target.style.setProperty('--my', `${y.toFixed(1)}%`);
            });
        }, { passive: true });
    }

    /* ── iOS 27 Staggered Spatial Entrance ───────────────────────────────── */
    function initIosSpatialMotion() {
        if (window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
        const rows = document.querySelectorAll('.trending, .webseries-grid, .movies-grid, .artists-grid, .ax-bento-strip');
        rows.forEach((row) => {
            const children = Array.from(row.children).slice(0, 14);
            children.forEach((child, idx) => {
                child.style.setProperty('--stagger-delay', `${idx * 45}ms`);
                child.classList.add('ax-ios-stagger');
            });
        });
    }

    /* ── Liquid Glass Ripple Effect on Buttons & Pills ───────────────────── */
    function initGlassRipples() {
        document.addEventListener('pointerdown', (e) => {
            const btn = e.target.closest('.lg-btn, .lg-pill, .language-chip, .btn-play-float, .filter-btn');
            if (!btn) return;
            const rect = btn.getBoundingClientRect();
            const size = Math.max(rect.width, rect.height);
            const ripple = document.createElement('span');
            ripple.className = 'ax-ripple';
            ripple.style.width = `${size}px`;
            ripple.style.height = `${size}px`;
            ripple.style.left = `${e.clientX - rect.left - size / 2}px`;
            ripple.style.top = `${e.clientY - rect.top - size / 2}px`;
            btn.appendChild(ripple);
            setTimeout(() => ripple.remove(), 580);
        }, { passive: true });
    }

    /* ── Scroll Progress Bar & Back-to-Top Glass Orb ─────────────────────── */
    function initScrollChrome() {
        const topbar = document.getElementById('axTopbar');
        const progressBar = document.getElementById('axScrollProgress');
        const backTop = document.getElementById('axBackToTop');

        let scrollRaf = false;
        const updateScroll = () => {
            scrollRaf = false;
            const y = window.scrollY || window.pageYOffset;
            if (topbar) topbar.classList.toggle('scrolled', y > 24);
            if (backTop) backTop.classList.toggle('visible', y > 360);
            if (progressBar) {
                const max = document.documentElement.scrollHeight - window.innerHeight;
                const pct = max > 0 ? Math.min(100, (y / max) * 100) : 0;
                progressBar.style.width = `${pct.toFixed(1)}%`;
            }
        };

        window.addEventListener('scroll', () => {
            if (!scrollRaf) {
                scrollRaf = true;
                requestAnimationFrame(updateScroll);
            }
        }, { passive: true });

        if (backTop) {
            backTop.addEventListener('click', () => {
                window.scrollTo({ top: 0, behavior: 'smooth' });
            });
        }
        updateScroll();
    }

    /* ── Watchlist Engine (localStorage) ─────────────────────────────────── */
    function getWatchlist() {
        try {
            return JSON.parse(localStorage.getItem(WATCHLIST_KEY) || '[]');
        } catch (_) {
            return [];
        }
    }

    function saveWatchlist(list) {
        try {
            localStorage.setItem(WATCHLIST_KEY, JSON.stringify(list));
        } catch (_) {}
        syncWatchlistUI();
    }

    window.AmanixWatchlist = {
        has(id, type) {
            return getWatchlist().some(item => String(item.id) === String(id) && item.type === type);
        },
        toggle(item) {
            const list = getWatchlist();
            const idx = list.findIndex(x => String(x.id) === String(item.id) && x.type === item.type);
            let added = false;
            if (idx >= 0) {
                list.splice(idx, 1);
                window.showLuxuryToast(`Removed "${item.title}" from My List`, 'info');
            } else {
                list.unshift({
                    id: String(item.id),
                    type: item.type || 'movie',
                    title: item.title || 'Untitled',
                    image: item.image || '',
                    meta: item.meta || '',
                    url: item.url || '#'
                });
                added = true;
                window.showLuxuryToast(`Added "${item.title}" to My List`, 'success');
            }
            saveWatchlist(list.slice(0, 40));
            return added;
        },
        remove(id, type) {
            const list = getWatchlist().filter(x => !(String(x.id) === String(id) && x.type === type));
            saveWatchlist(list);
        },
        getAll: getWatchlist
    };

    function syncWatchlistUI() {
        const list = getWatchlist();
        const badge = document.getElementById('axWatchlistBadge');
        if (badge) {
            badge.textContent = list.length;
            badge.classList.toggle('visible', list.length > 0);
        }

        // Update all card bookmark buttons & quick-view button
        document.querySelectorAll('[data-wl-id]').forEach(btn => {
            const id = btn.dataset.wlId;
            const type = btn.dataset.wlType || 'movie';
            const active = window.AmanixWatchlist.has(id, type);
            btn.classList.toggle('in-list', active);
            const icon = btn.querySelector('i');
            if (icon) {
                icon.className = active ? 'fa-solid fa-bookmark' : 'fa-regular fa-bookmark';
            }
            if (btn.dataset.wlLabel === 'true') {
                btn.innerHTML = active
                    ? '<i class="fa-solid fa-check"></i> In My List'
                    : '<i class="fa-solid fa-plus"></i> My List';
            }
        });

        renderWatchlistDrawer();
        renderHomeWatchlistSection();
    }

    function renderWatchlistDrawer() {
        const container = document.getElementById('axDrawerWatchlistBody');
        if (!container) return;
        const list = getWatchlist();

        if (!list.length) {
            container.innerHTML = `
                <div class="ax-wl-empty">
                    <i class="fa-regular fa-bookmark"></i>
                    <h4 style="color:#fff;margin:0 0 8px;">Your Watchlist is Empty</h4>
                    <p style="font-size:0.86rem;margin:0;">Tap the bookmark icon on any movie or series to curate your private cinema queue.</p>
                </div>
            `;
            return;
        }

        container.innerHTML = list.map(item => `
            <div class="ax-wl-item">
                <img src="${escapeHtml(item.image)}" alt="${escapeHtml(item.title)}" onerror="this.style.display='none'">
                <div class="ax-wl-info">
                    <div class="ax-wl-title">${escapeHtml(item.title)}</div>
                    <div class="ax-wl-meta">${escapeHtml(item.type === 'series' ? 'Web Series' : 'Movie')}${item.meta ? ' • ' + escapeHtml(item.meta) : ''}</div>
                </div>
                <div class="ax-wl-actions">
                    <a href="${escapeHtml(item.url)}" class="ax-icon-btn" title="Watch" style="width:34px;height:34px;background:rgba(229,9,20,0.85);border-color:rgba(255,255,255,0.2);">
                        <i class="fa-solid fa-play" style="font-size:0.75rem;"></i>
                    </a>
                    <button type="button" class="ax-icon-btn js-wl-remove" data-id="${escapeHtml(item.id)}" data-type="${escapeHtml(item.type)}" title="Remove" style="width:34px;height:34px;">
                        <i class="fa-solid fa-trash-can" style="font-size:0.75rem;"></i>
                    </button>
                </div>
            </div>
        `).join('');

        container.querySelectorAll('.js-wl-remove').forEach(btn => {
            btn.addEventListener('click', () => {
                window.AmanixWatchlist.remove(btn.dataset.id, btn.dataset.type);
            });
        });
    }

    function renderHomeWatchlistSection() {
        const section = document.getElementById('axHomeWatchlistSection');
        const row = document.getElementById('axHomeWatchlistRow');
        if (!section || !row) return;
        const list = getWatchlist();
        if (!list.length) {
            section.style.display = 'none';
            return;
        }
        section.style.display = 'block';
        row.innerHTML = list.map(item => `
            <div class="t-item" onclick="window.location.href='${escapeHtml(item.url)}'" style="cursor:pointer;">
                <div class="t-item-image-wrapper">
                    <img src="${escapeHtml(item.image)}" alt="${escapeHtml(item.title)}">
                    <span class="featured-badge" style="background: linear-gradient(135deg, #e6b86a, #b88435); color:#09090d;">My List</span>
                </div>
                <div class="ax-card-quick-actions">
                    <button type="button" class="ax-card-action-btn in-list" title="Remove from My List" onclick="event.stopPropagation(); window.AmanixWatchlist.remove('${escapeHtml(item.id)}', '${escapeHtml(item.type)}');">
                        <i class="fa-solid fa-xmark"></i>
                    </button>
                </div>
                <div class="info">
                    <div class="title">${escapeHtml(item.title)}</div>
                    <div class="year">${escapeHtml(item.meta || (item.type === 'series' ? 'Web Series' : 'Movie'))}</div>
                    <a href="${escapeHtml(item.url)}" class="btn-play-float" onclick="event.stopPropagation();"><i class="fa-solid fa-play"></i></a>
                </div>
            </div>
        `).join('');
    }

    /* ── Continue Watching Engine ────────────────────────────────────────── */
    function getContinueList() {
        try {
            return JSON.parse(localStorage.getItem(CONTINUE_KEY) || '[]');
        } catch (_) {
            return [];
        }
    }

    window.AmanixContinue = {
        save(entry) {
            if (!entry || !entry.id) return;
            const list = getContinueList().filter(x => !(String(x.id) === String(entry.id) && x.type === entry.type));
            list.unshift({
                id: String(entry.id),
                type: entry.type || 'movie',
                title: entry.title || '',
                subtitle: entry.subtitle || '',
                image: entry.image || '',
                url: entry.url || '#',
                currentTime: Number(entry.currentTime || 0),
                duration: Number(entry.duration || 0),
                progress: Math.min(100, Math.max(0, Number(entry.progress || 0))),
                updatedAt: Date.now()
            });
            try {
                localStorage.setItem(CONTINUE_KEY, JSON.stringify(list.slice(0, 12)));
            } catch (_) {}
        },
        getPosition(id, type) {
            return getContinueList().find(x => String(x.id) === String(id) && x.type === type) || null;
        },
        clear(id, type) {
            const list = getContinueList().filter(x => !(String(x.id) === String(id) && x.type === type));
            try {
                localStorage.setItem(CONTINUE_KEY, JSON.stringify(list));
            } catch (_) {}
            renderHomeContinueSection();
        }
    };

    function renderHomeContinueSection() {
        const section = document.getElementById('axContinueSection');
        const row = document.getElementById('axContinueRow');
        if (!section || !row) return;
        const list = getContinueList().filter(x => x.progress > 1 && x.progress < 98);
        if (!list.length) {
            section.style.display = 'none';
            return;
        }
        section.style.display = 'block';
        row.innerHTML = list.map(item => `
            <div class="t-item" onclick="window.location.href='${escapeHtml(item.url)}'" style="cursor:pointer;">
                <div class="t-item-image-wrapper">
                    <img src="${escapeHtml(item.image)}" alt="${escapeHtml(item.title)}">
                    <span class="featured-badge" style="background: rgba(10,12,18,0.82); border: 1px solid rgba(255,255,255,0.2);">Resume • ${Math.round(item.progress)}%</span>
                </div>
                <div class="ax-card-quick-actions">
                    <button type="button" class="ax-card-action-btn" title="Remove" onclick="event.stopPropagation(); window.AmanixContinue.clear('${escapeHtml(item.id)}', '${escapeHtml(item.type)}');">
                        <i class="fa-solid fa-xmark"></i>
                    </button>
                </div>
                <div class="ax-cw-progress">
                    <div class="ax-cw-progress-bar" style="width:${item.progress.toFixed(1)}%;"></div>
                </div>
                <div class="info" style="padding-bottom: 24px;">
                    <div class="title">${escapeHtml(item.title)}</div>
                    <div class="year">${escapeHtml(item.subtitle || 'Continue Watching')}</div>
                    <a href="${escapeHtml(item.url)}" class="btn-play-float" onclick="event.stopPropagation();"><i class="fa-solid fa-play"></i></a>
                </div>
            </div>
        `).join('');
    }

    /* ── Watchlist Drawer Open/Close ─────────────────────────────────────── */
    function initWatchlistDrawer() {
        const drawer = document.getElementById('axWatchlistDrawer');
        const backdrop = document.getElementById('axDrawerBackdrop');
        const closeBtn = document.getElementById('axDrawerClose');
        const triggers = document.querySelectorAll('.js-open-watchlist');

        if (!drawer || !backdrop) return;

        const open = () => {
            renderWatchlistDrawer();
            backdrop.classList.add('open');
            drawer.classList.add('open');
        };
        const close = () => {
            drawer.classList.remove('open');
            backdrop.classList.remove('open');
        };

        triggers.forEach(btn => btn.addEventListener('click', (e) => { e.preventDefault(); open(); }));
        if (closeBtn) closeBtn.addEventListener('click', close);
        backdrop.addEventListener('click', close);
        document.addEventListener('keydown', (e) => { if (e.key === 'Escape') close(); });
    }

    /* ── Quick View Cinema Modal ─────────────────────────────────────────── */
    function initQuickViewModal() {
        const backdrop = document.getElementById('axQuickViewModal');
        if (!backdrop) return;

        const closeBtn = document.getElementById('axQvClose');
        const imgEl = document.getElementById('axQvImg');
        const titleEl = document.getElementById('axQvTitle');
        const badgesEl = document.getElementById('axQvBadges');
        const descEl = document.getElementById('axQvDesc');
        const creditsEl = document.getElementById('axQvCredits');
        const watchEl = document.getElementById('axQvWatchBtn');
        const wlEl = document.getElementById('axQvWlBtn');

        let currentItem = null;

        window.openQuickView = function (data) {
            currentItem = data;
            if (imgEl) imgEl.src = data.image || '';
            if (titleEl) titleEl.textContent = data.title || '';
            if (descEl) descEl.textContent = data.description || 'Experience cinema in crisp detail exclusively on Amanix.';

            if (badgesEl) {
                const pills = [];
                if (data.rating) pills.push(`<span class="lg-pill lg-pill--gold"><i class="fa-solid fa-star"></i> ${escapeHtml(data.rating)}</span>`);
                if (data.year) pills.push(`<span class="lg-pill">${escapeHtml(data.year)}</span>`);
                if (data.duration) pills.push(`<span class="lg-pill">${escapeHtml(data.duration)}</span>`);
                if (data.genre) pills.push(`<span class="lg-pill lg-pill--accent">${escapeHtml(data.genre)}</span>`);
                badgesEl.innerHTML = pills.join('');
            }

            if (creditsEl) {
                const rows = [];
                if (data.director) rows.push(`<div><strong>Director:</strong> ${escapeHtml(data.director)}</div>`);
                if (data.cast) rows.push(`<div><strong>Cast:</strong> ${escapeHtml(data.cast)}</div>`);
                creditsEl.innerHTML = rows.join('');
            }

            if (watchEl) watchEl.href = data.watchUrl || data.url || '#';
            if (wlEl) {
                wlEl.dataset.wlId = data.id;
                wlEl.dataset.wlType = data.type || 'movie';
                wlEl.dataset.wlLabel = 'true';
            }

            syncWatchlistUI();
            backdrop.classList.add('open');
        };

        if (wlEl) {
            wlEl.addEventListener('click', () => {
                if (!currentItem) return;
                window.AmanixWatchlist.toggle({
                    id: currentItem.id,
                    type: currentItem.type || 'movie',
                    title: currentItem.title,
                    image: currentItem.image,
                    meta: currentItem.year || currentItem.duration || '',
                    url: currentItem.url || currentItem.watchUrl
                });
            });
        }

        const close = () => backdrop.classList.remove('open');
        const shareBtn = document.getElementById('axQvShareBtn');
        if (shareBtn) {
            shareBtn.addEventListener('click', async () => {
                if (!currentItem) return;
                const shareUrl = new URL(currentItem.url || currentItem.watchUrl || window.location.href, window.location.origin).href;
                try {
                    if (navigator.share) {
                        await navigator.share({ title: currentItem.title || 'Amanix', url: shareUrl });
                    } else if (navigator.clipboard) {
                        await navigator.clipboard.writeText(shareUrl);
                        window.showLuxuryToast(`Copied link for "${currentItem.title}"`, 'success');
                    }
                } catch (_) {}
            });
        }
        if (closeBtn) closeBtn.addEventListener('click', close);
        backdrop.addEventListener('click', (e) => { if (e.target === backdrop) close(); });
        document.addEventListener('keydown', (e) => { if (e.key === 'Escape') close(); });
    }

    /* ── Spotlight Command Palette (Ctrl+K / ⌘+K) ────────────────────────── */
    function initSpotlightSearch() {
        const modal = document.getElementById('axSpotlightModal');
        const input = document.getElementById('axSpotlightInput');
        const results = document.getElementById('axSpotlightResults');
        const closeBtn = document.getElementById('axSpotlightClose');
        const triggers = document.querySelectorAll('.js-open-spotlight');

        if (!modal || !input || !results) return;

        const defaultHTML = results.innerHTML;
        let timer = null;
        let selectedIdx = -1;

        const open = () => {
            modal.classList.add('open');
            setTimeout(() => input.focus(), 60);
        };
        const close = () => {
            modal.classList.remove('open');
            selectedIdx = -1;
        };

        triggers.forEach(t => t.addEventListener('click', (e) => { e.preventDefault(); open(); }));
        if (closeBtn) closeBtn.addEventListener('click', close);
        modal.addEventListener('click', (e) => { if (e.target === modal) close(); });

        document.addEventListener('keydown', (e) => {
            if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') {
                e.preventDefault();
                if (modal.classList.contains('open')) close();
                else open();
            } else if (e.key === 'Escape' && modal.classList.contains('open')) {
                close();
            }
        });

        input.addEventListener('input', () => {
            const q = input.value.trim();
            clearTimeout(timer);
            selectedIdx = -1;
            if (q.length < 2) {
                results.innerHTML = defaultHTML;
                return;
            }
            timer = setTimeout(() => {
                fetch(`/autocomplete/?q=${encodeURIComponent(q)}&type=all`)
                    .then(r => r.json())
                    .then(data => {
                        const list = data.suggestions || [];
                        if (!list.length) {
                            results.innerHTML = `
                                <div class="ax-sp-section-label">No instant matches</div>
                                <a class="ax-sp-item" href="/search/?q=${encodeURIComponent(q)}">
                                    <div class="ax-sp-item-left">
                                        <div class="ax-sp-icon"><i class="fa-solid fa-magnifying-glass"></i></div>
                                        <div>Search full catalog for "<strong>${escapeHtml(q)}</strong>"</div>
                                    </div>
                                    <span class="ax-sp-type">Enter</span>
                                </a>`;
                            return;
                        }
                        results.innerHTML = `<div class="ax-sp-section-label">Top Matches</div>` + list.map(item => `
                            <a class="ax-sp-item" href="${escapeHtml(item.url || ('/search/?q=' + encodeURIComponent(item.value)))}">
                                <div class="ax-sp-item-left">
                                    ${item.poster
                                        ? `<img class="ax-sp-thumb" src="${escapeHtml(item.poster)}" alt="">`
                                        : `<div class="ax-sp-icon"><i class="fa-solid ${item.type === 'Star' ? 'fa-star' : item.type === 'Web Series' ? 'fa-tv' : item.type === 'Song' ? 'fa-music' : 'fa-film'}"></i></div>`
                                    }
                                    <div>
                                        <div>${escapeHtml(item.value)}</div>
                                        ${item.meta ? `<div style="font-size:0.74rem;color:var(--ax-text-muted);">${escapeHtml(item.meta)}</div>` : ''}
                                    </div>
                                </div>
                                <span class="ax-sp-type">${escapeHtml(item.type || 'Title')}</span>
                            </a>
                        `).join('') + `
                            <a class="ax-sp-item" href="/search/?q=${encodeURIComponent(q)}">
                                <div class="ax-sp-item-left">
                                    <div class="ax-sp-icon"><i class="fa-solid fa-arrow-right"></i></div>
                                    <div>See all results for "<strong>${escapeHtml(q)}</strong>"</div>
                                </div>
                                <span class="ax-sp-type">Search All</span>
                            </a>`;
                    })
                    .catch(() => {});
            }, 200);
        });

        input.addEventListener('keydown', (e) => {
            const items = Array.from(results.querySelectorAll('.ax-sp-item'));
            if (e.key === 'ArrowDown' && items.length) {
                e.preventDefault();
                selectedIdx = (selectedIdx + 1) % items.length;
                items.forEach((el, i) => el.classList.toggle('selected', i === selectedIdx));
            } else if (e.key === 'ArrowUp' && items.length) {
                e.preventDefault();
                selectedIdx = (selectedIdx - 1 + items.length) % items.length;
                items.forEach((el, i) => el.classList.toggle('selected', i === selectedIdx));
            } else if (e.key === 'Enter') {
                if (selectedIdx >= 0 && items[selectedIdx]) {
                    e.preventDefault();
                    window.location.href = items[selectedIdx].href;
                } else if (input.value.trim()) {
                    e.preventDefault();
                    window.location.href = `/search/?q=${encodeURIComponent(input.value.trim())}`;
                }
            }
        });
    }

    /* ── Global Delegated Clicks for Card Watchlist & Quick-View ─────────── */
    function initCardDelegation() {
        document.addEventListener('click', (e) => {
            const wlBtn = e.target.closest('.js-card-wl');
            if (wlBtn) {
                e.preventDefault();
                e.stopPropagation();
                window.AmanixWatchlist.toggle({
                    id: wlBtn.dataset.wlId,
                    type: wlBtn.dataset.wlType || 'movie',
                    title: wlBtn.dataset.title,
                    image: wlBtn.dataset.image,
                    meta: wlBtn.dataset.meta,
                    url: wlBtn.dataset.url
                });
                return;
            }

            const qvBtn = e.target.closest('.js-card-qv');
            if (qvBtn && typeof window.openQuickView === 'function') {
                e.preventDefault();
                e.stopPropagation();
                window.openQuickView({
                    id: qvBtn.dataset.id,
                    type: qvBtn.dataset.type || 'movie',
                    title: qvBtn.dataset.title,
                    image: qvBtn.dataset.image,
                    description: qvBtn.dataset.description,
                    year: qvBtn.dataset.year,
                    duration: qvBtn.dataset.duration,
                    rating: qvBtn.dataset.rating,
                    genre: qvBtn.dataset.genre,
                    director: qvBtn.dataset.director,
                    cast: qvBtn.dataset.cast,
                    url: qvBtn.dataset.url,
                    watchUrl: qvBtn.dataset.watchUrl
                });
            }
        });
    }

    /* ── Amanix AI Cinema Concierge (Mood, NL Prompt & Voice) ───────────── */
    function initAiConcierge() {
        const modal = document.getElementById('axAiModal');
        const form = document.getElementById('axAiForm');
        const input = document.getElementById('axAiInput');
        const voiceBtn = document.getElementById('axAiVoiceBtn');
        const statusEl = document.getElementById('axAiStatus');
        const resultsEl = document.getElementById('axAiResults');
        const closeBtn = document.getElementById('axAiClose');
        const surpriseBtn = document.getElementById('axAiSurpriseBtn');
        const triggers = document.querySelectorAll('.js-open-ai');
        const moodChips = document.querySelectorAll('#axAiMoods .ax-ai-chip[data-mood]');
        const typeTabs = document.querySelectorAll('#axAiTypeTabs .ax-ai-type-btn[data-type]');

        if (!modal || !resultsEl) return;

        let activeMood = '';
        let activeType = 'auto';
        let hasLoadedInitial = false;

        function syncTypeTabs(selectedType) {
            typeTabs.forEach(t => t.classList.toggle('active', t.dataset.type === selectedType));
        }

        async function runQuery({ q = '', mood = '', mode = 'match', type = activeType } = {}) {
            if (statusEl) statusEl.textContent = 'Analyzing catalog & matching your exact requirements...';
            resultsEl.innerHTML = '<div style="grid-column:1/-1;padding:24px;text-align:center;color:var(--ax-text-muted);"><i class="fa-solid fa-spinner fa-spin"></i> Thinking...</div>';
            try {
                const params = new URLSearchParams();
                if (q) params.set('q', q);
                if (mood) params.set('mood', mood);
                if (mode) params.set('mode', mode);
                if (type && type !== 'auto') params.set('type', type);
                const resp = await fetch(`/api/ai-concierge/?${params.toString()}`);
                const data = await resp.json();
                const list = data.results || [];
                if (statusEl) statusEl.textContent = data.summary || 'Top AI matches';
                if (type === 'auto' && data.detected_type) {
                    syncTypeTabs(data.detected_type);
                }

                if (!list.length) {
                    resultsEl.innerHTML = '<div style="grid-column:1/-1;padding:28px;text-align:center;color:var(--ax-text-muted);">No matching titles found. Try a broader vibe or switch type filter above.</div>';
                    return;
                }

                resultsEl.innerHTML = list.map((item, idx) => `
                    <div class="ax-ai-card">
                        <img src="${escapeHtml(item.image)}" alt="${escapeHtml(item.title)}" onerror="this.style.visibility='hidden'">
                        <div class="ax-ai-card-body">
                            <span class="ax-ai-match"><i class="fa-solid fa-wand-magic-sparkles"></i> ${item.match_score}% Match • ${escapeHtml(item.type)}</span>
                            <div class="ax-ai-card-title">${escapeHtml(item.title)}</div>
                            <div class="ax-ai-card-sub">${escapeHtml(item.subtitle || item.meta)}</div>
                            <div class="ax-ai-card-reason">${escapeHtml(item.reason)}</div>
                            <div class="ax-ai-card-actions">
                                <a href="${escapeHtml(item.watch_url || item.url)}" class="lg-btn lg-btn-light" style="height:28px;min-height:28px;padding:0 12px;font-size:0.74rem;">
                                    <i class="fa-solid fa-play"></i> ${item.wl_type === 'song' ? 'Listen' : 'Watch'}
                                </a>
                                <button type="button" class="lg-btn js-ai-qv" data-ai-idx="${idx}" style="height:28px;min-height:28px;padding:0 12px;font-size:0.74rem;">
                                    Details
                                </button>
                            </div>
                        </div>
                    </div>
                `).join('');

                resultsEl.querySelectorAll('.js-ai-qv').forEach(btn => {
                    btn.addEventListener('click', () => {
                        const item = list[Number(btn.dataset.aiIdx)];
                        if (item && typeof window.openQuickView === 'function') {
                            close();
                            window.openQuickView({
                                id: item.id,
                                type: item.wl_type || 'movie',
                                title: item.title,
                                image: item.image,
                                description: item.description,
                                year: item.year,
                                duration: item.duration,
                                rating: item.rating,
                                genre: item.genre,
                                director: item.director,
                                cast: item.cast,
                                url: item.url,
                                watchUrl: item.watch_url
                            });
                        }
                    });
                });
            } catch (_) {
                if (statusEl) statusEl.textContent = 'Unable to reach AI concierge right now.';
                resultsEl.innerHTML = '';
            }
        }

        const open = () => {
            modal.classList.add('open');
            setTimeout(() => input && input.focus(), 60);
            if (!hasLoadedInitial) {
                hasLoadedInitial = true;
                runQuery({ mood: 'top', type: activeType });
            }
        };
        const close = () => modal.classList.remove('open');

        triggers.forEach(t => t.addEventListener('click', (e) => { e.preventDefault(); open(); }));
        if (closeBtn) closeBtn.addEventListener('click', close);
        modal.addEventListener('click', (e) => { if (e.target === modal) close(); });

        document.addEventListener('keydown', (e) => {
            if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'i') {
                e.preventDefault();
                if (modal.classList.contains('open')) close();
                else open();
            } else if (e.key === 'Escape' && modal.classList.contains('open')) {
                close();
            }
        });

        typeTabs.forEach(tab => {
            tab.addEventListener('click', () => {
                activeType = tab.dataset.type || 'auto';
                syncTypeTabs(activeType);
                runQuery({ q: input ? input.value.trim() : '', mood: activeMood, mode: 'match', type: activeType });
            });
        });

        if (form) {
            form.addEventListener('submit', (e) => {
                e.preventDefault();
                runQuery({ q: input ? input.value.trim() : '', mood: activeMood, mode: 'match', type: activeType });
            });
        }

        moodChips.forEach(chip => {
            chip.addEventListener('click', () => {
                const m = chip.dataset.mood || '';
                activeMood = activeMood === m ? '' : m;
                moodChips.forEach(c => c.classList.toggle('active', c.dataset.mood === activeMood));
                runQuery({ q: input ? input.value.trim() : '', mood: activeMood, mode: 'match', type: activeType });
            });
        });

        if (surpriseBtn) {
            surpriseBtn.addEventListener('click', () => {
                activeMood = '';
                moodChips.forEach(c => c.classList.remove('active'));
                runQuery({ q: input ? input.value.trim() : '', mode: 'surprise', type: activeType });
            });
        }

        // Optional Web Speech Voice Search
        const SpeechRec = window.SpeechRecognition || window.webkitSpeechRecognition;
        if (SpeechRec && voiceBtn) {
            voiceBtn.style.display = 'inline-flex';
            const rec = new SpeechRec();
            rec.lang = 'en-US';
            rec.interimResults = false;
            voiceBtn.addEventListener('click', () => {
                try {
                    voiceBtn.classList.add('listening');
                    rec.start();
                } catch (_) {
                    voiceBtn.classList.remove('listening');
                }
            });
            rec.onresult = (ev) => {
                const spoken = ev.results?.[0]?.[0]?.transcript || '';
                if (input && spoken) {
                    input.value = spoken;
                    runQuery({ q: spoken, mood: activeMood, mode: 'match' });
                }
            };
            rec.onend = () => voiceBtn.classList.remove('listening');
            rec.onerror = () => voiceBtn.classList.remove('listening');
        }
    }

    /* ── Smooth Drag-to-Scroll & Edge-Aware Carousel Arrows ──────────────── */
    function initSmoothCarousels() {
        document.querySelectorAll('.row-container').forEach(container => {
            const scroller = container.querySelector('.trending, .webseries-grid, .artists-slider');
            if (!scroller) return;
            const prev = container.querySelector('.row-nav.prev');
            const next = container.querySelector('.row-nav.next');

            const syncArrows = () => {
                if (!prev && !next) return;
                const max = scroller.scrollWidth - scroller.clientWidth;
                if (prev) prev.classList.toggle('is-edge', scroller.scrollLeft <= 6);
                if (next) next.classList.toggle('is-edge', scroller.scrollLeft >= max - 6);
            };
            scroller.addEventListener('scroll', syncArrows, { passive: true });
            window.addEventListener('resize', syncArrows, { passive: true });
            syncArrows();

            // Smooth mouse grab scrolling without breaking card clicks
            let isDown = false;
            let startX = 0;
            let scrollLeft = 0;
            let dragged = false;

            scroller.addEventListener('mousedown', (e) => {
                if (e.button !== 0 || e.target.closest('button, a')) return;
                isDown = true;
                dragged = false;
                startX = e.pageX - scroller.offsetLeft;
                scrollLeft = scroller.scrollLeft;
                scroller.classList.add('is-grabbing');
            });

            window.addEventListener('mousemove', (e) => {
                if (!isDown) return;
                const x = e.pageX - scroller.offsetLeft;
                const walk = x - startX;
                if (Math.abs(walk) > 6) dragged = true;
                if (dragged) scroller.scrollLeft = scrollLeft - walk * 1.25;
            });

            window.addEventListener('mouseup', () => {
                if (!isDown) return;
                isDown = false;
                scroller.classList.remove('is-grabbing');
            });

            scroller.addEventListener('click', (e) => {
                if (dragged) {
                    e.preventDefault();
                    e.stopPropagation();
                    dragged = false;
                }
            }, true);
        });
    }

    document.addEventListener('DOMContentLoaded', () => {
        initSpecularGlass();
        initIosSpatialMotion();
        initGlassRipples();
        initScrollChrome();
        initWatchlistDrawer();
        initQuickViewModal();
        initSpotlightSearch();
        initAiConcierge();
        initSmoothCarousels();
        initCardDelegation();
        syncWatchlistUI();
        renderHomeContinueSection();
    });
})();
