/* ==========================================================================
   AMANIX SPATIAL ADMIN AI & LIQUID GLASS INTERACTION ENGINE
   ========================================================================== */
(function () {
    'use strict';
    if (window.__axAdminAiBooted) return;
    window.__axAdminAiBooted = true;

    function ensureAuroraBackdrop() {
        if (document.querySelector('.ax-admin-aurora')) return;
        const aurora = document.createElement('div');
        aurora.className = 'ax-admin-aurora';
        aurora.setAttribute('aria-hidden', 'true');
        aurora.innerHTML = '<span class="ax-orb ax-orb-1"></span><span class="ax-orb ax-orb-2"></span><span class="ax-orb ax-orb-3"></span>';
        document.body.prepend(aurora);
    }

    /* 1. Login Password Visibility Toggle */
    function initLoginEnhancements() {
        const toggleBtn = document.getElementById('axAdminPassToggle');
        const passInput = document.getElementById('id_password');
        if (toggleBtn && passInput) {
            toggleBtn.addEventListener('click', () => {
                const isPwd = passInput.type === 'password';
                passInput.type = isPwd ? 'text' : 'password';
                const icon = toggleBtn.querySelector('i');
                if (icon) {
                    icon.classList.toggle('fa-eye', !isPwd);
                    icon.classList.toggle('fa-eye-slash', isPwd);
                }
            });
        }
    }

    /* 2. Specular Cursor Sheen (rAF-throttled) */
    function initAdminSpecular() {
        const selector = '.ax-kpi-tile, .card, .app-sidebar, .login-box > .card';
        let rafPending = false;
        let lastEv = null;
        document.addEventListener('pointermove', (e) => {
            lastEv = e;
            if (rafPending) return;
            rafPending = true;
            requestAnimationFrame(() => {
                rafPending = false;
                if (!lastEv) return;
                const target = lastEv.target.closest(selector);
                if (!target) return;
                const rect = target.getBoundingClientRect();
                if (!rect.width || !rect.height) return;
                const x = ((lastEv.clientX - rect.left) / rect.width) * 100;
                const y = ((lastEv.clientY - rect.top) / rect.height) * 100;
                target.style.setProperty('--mx', `${x.toFixed(1)}%`);
                target.style.setProperty('--my', `${y.toFixed(1)}%`);
            });
        }, { passive: true });
    }

    /* 3. Dashboard AI Insights & Copilot */
    async function fetchAdminAi(params = {}) {
        const qs = new URLSearchParams(params).toString();
        const resp = await fetch(`/api/admin-ai/${qs ? '?' + qs : ''}`, {
            credentials: 'same-origin'
        });
        if (!resp.ok) throw new Error('AI API unavailable');
        return resp.json();
    }

    function escapeHtml(txt) {
        const d = document.createElement('div');
        d.textContent = txt == null ? '' : String(txt);
        return d.innerHTML;
    }

    function renderInsights(data) {
        const k = data.kpis || {};
        const revEl = document.getElementById('kpiRevenue');
        const vipsEl = document.getElementById('kpiVips');
        const usersEl = document.getElementById('kpiUsers');
        const expEl = document.getElementById('kpiExpiring');
        const catEl = document.getElementById('kpiCatalog');
        const songsEl = document.getElementById('kpiSongs');
        const ratEl = document.getElementById('kpiRating');

        if (revEl && k.total_revenue != null) revEl.textContent = `₹${Number(k.total_revenue).toLocaleString('en-IN')}`;
        if (vipsEl && k.active_vips != null) vipsEl.textContent = `Active VIPs: ${k.active_vips}`;
        if (usersEl && k.total_users != null) usersEl.textContent = k.total_users;
        if (expEl && k.expiring_soon != null) expEl.textContent = `Expiring in 7d: ${k.expiring_soon}`;
        if (catEl && k.total_movies != null) catEl.textContent = `${k.total_movies} Movies • ${k.total_series} Series`;
        if (songsEl && k.total_songs != null) songsEl.textContent = `${k.total_songs} Audio Tracks`;
        if (ratEl) ratEl.textContent = k.avg_app_rating != null ? `${k.avg_app_rating} ★` : 'Ready';

        const insightsList = document.getElementById('axAdminInsightsList');
        if (insightsList) {
            const list = data.insights || [];
            insightsList.innerHTML = list.map(item => `
                <a href="${escapeHtml(item.url)}" class="ax-ai-insight-item">
                    <div style="min-width:0;">
                        <div style="font-weight:700;font-size:0.86rem;color:#fff;">${escapeHtml(item.title)}</div>
                        <div style="font-size:0.75rem;color:#99a6c2;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;">${escapeHtml(item.detail)}</div>
                    </div>
                    <span class="ax-admin-pill" style="flex-shrink:0;">${escapeHtml(item.action)}</span>
                </a>
            `).join('') || '<div class="text-muted small">No alerts.</div>';
        }

        const ansEl = document.getElementById('axAdminCopilotAnswer');
        if (ansEl && data.copilot_answer) ansEl.textContent = data.copilot_answer;

        const matchEl = document.getElementById('axAdminCopilotMatches');
        if (matchEl) {
            const matches = data.matches || [];
            matchEl.innerHTML = matches.map(m => `
                <a href="${escapeHtml(m.url)}" class="ax-ai-match-row">
                    <span style="font-size:0.84rem;font-weight:600;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;">${escapeHtml(m.label)}</span>
                    <span class="badge bg-warning text-dark rounded-pill" style="flex-shrink:0;">${escapeHtml(m.badge)}</span>
                </a>
            `).join('');
        }
    }

    function initDashboardCopilot() {
        const dashCard = document.getElementById('axDashboardAiCard');
        if (!dashCard) return;

        fetchAdminAi({}).then(renderInsights).catch(() => {});

        const form = document.getElementById('axAdminAiForm');
        const input = document.getElementById('axAdminAiInput');
        if (form) {
            form.addEventListener('submit', async (e) => {
                e.preventDefault();
                document.querySelectorAll('#axAdminTopicBtns .ax-ai-topic-btn').forEach(b => b.classList.remove('active'));
                const q = input ? input.value.trim() : '';
                const ansEl = document.getElementById('axAdminCopilotAnswer');
                if (ansEl) ansEl.textContent = 'Analyzing live database...';
                try {
                    const data = await fetchAdminAi({ q });
                    renderInsights(data);
                } catch (_) {
                    if (ansEl) ansEl.textContent = 'Unable to run AI analysis right now.';
                }
            });
        }

        document.querySelectorAll('#axAdminTopicBtns .ax-ai-topic-btn').forEach(btn => {
            btn.addEventListener('click', async () => {
                const topic = btn.dataset.topic || '';
                document.querySelectorAll('#axAdminTopicBtns .ax-ai-topic-btn').forEach(b => b.classList.toggle('active', b === btn));
                try {
                    const data = await fetchAdminAi({ topic });
                    renderInsights(data);
                } catch (_) {}
            });
        });
    }

    /* 4. Global Floating Admin AI Orb (Available on every Admin Subpage) */
    function initFloatingAiOrb() {
        if (document.body.classList.contains('login-page') || document.body.classList.contains('popup')) return;
        const orb = document.createElement('button');
        orb.type = 'button';
        orb.className = 'ax-admin-ai-orb';
        orb.title = 'Amanix AI Admin Copilot (Ctrl+I)';
        orb.setAttribute('aria-label', 'Open Admin AI Copilot');
        orb.innerHTML = '<i class="fas fa-wand-magic-sparkles"></i>';
        document.body.appendChild(orb);

        const modalHtml = `
            <div class="modal fade" id="axGlobalAdminAiModal" tabindex="-1" aria-hidden="true">
                <div class="modal-dialog modal-dialog-centered modal-lg">
                    <div class="modal-content card border-0 p-2" style="background: rgba(12,18,36,0.92) !important; backdrop-filter: blur(42px);">
                        <div class="modal-header border-0">
                            <h5 class="modal-title"><i class="fas fa-wand-magic-sparkles me-2" style="color:#f0cf85;"></i> Amanix Admin AI Copilot</h5>
                            <button type="button" class="btn-close btn-close-white" data-bs-dismiss="modal" aria-label="Close"></button>
                        </div>
                        <div class="modal-body">
                            <form id="axGlobalAiForm" class="ax-admin-ai-prompt mb-3">
                                <i class="fas fa-wand-magic-sparkles" style="color:#f0cf85;"></i>
                                <input type="text" id="axGlobalAiInput" class="ax-admin-ai-input" placeholder="Search revenue, missing videos, feedback, VIPs, or any title..." autocomplete="off">
                                <button type="submit" class="btn btn-primary btn-sm px-4">Ask</button>
                            </form>
                            <div id="axGlobalAiAnswer" class="ax-ai-answer mb-3">Ask AI about platform telemetry, catalog issues, or specific records.</div>
                            <div id="axGlobalAiMatches" class="ax-ai-matches-list"></div>
                        </div>
                    </div>
                </div>
            </div>`;
        document.body.insertAdjacentHTML('beforeend', modalHtml);

        const modalEl = document.getElementById('axGlobalAdminAiModal');
        const getModal = () => (window.bootstrap && modalEl ? window.bootstrap.Modal.getOrCreateInstance(modalEl) : null);

        const openGlobalAi = async () => {
            const m = getModal();
            if (m) m.show();
            setTimeout(() => document.getElementById('axGlobalAiInput')?.focus(), 180);
            try {
                const data = await fetchAdminAi({});
                const ans = document.getElementById('axGlobalAiAnswer');
                const mat = document.getElementById('axGlobalAiMatches');
                if (ans) ans.textContent = data.copilot_answer || '';
                if (mat) {
                    mat.innerHTML = (data.matches || []).map(x => `
                        <a href="${escapeHtml(x.url)}" class="ax-ai-match-row">
                            <span>${escapeHtml(x.label)}</span>
                            <span class="badge bg-warning text-dark rounded-pill">${escapeHtml(x.badge)}</span>
                        </a>`).join('');
                }
            } catch (_) {}
        };

        orb.addEventListener('click', openGlobalAi);
        document.addEventListener('keydown', (e) => {
            if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'i') {
                e.preventDefault();
                openGlobalAi();
            }
        });

        const gForm = document.getElementById('axGlobalAiForm');
        if (gForm) {
            gForm.addEventListener('submit', async (e) => {
                e.preventDefault();
                const q = document.getElementById('axGlobalAiInput')?.value.trim() || '';
                const ans = document.getElementById('axGlobalAiAnswer');
                const mat = document.getElementById('axGlobalAiMatches');
                if (ans) ans.textContent = 'Analyzing...';
                try {
                    const data = await fetchAdminAi({ q });
                    if (ans) ans.textContent = data.copilot_answer || '';
                    if (mat) {
                        mat.innerHTML = (data.matches || []).map(x => `
                            <a href="${escapeHtml(x.url)}" class="ax-ai-match-row">
                                <span>${escapeHtml(x.label)}</span>
                                <span class="badge bg-warning text-dark rounded-pill">${escapeHtml(x.badge)}</span>
                            </a>`).join('');
                    }
                } catch (_) {
                    if (ans) ans.textContent = 'Could not connect to AI endpoint.';
                }
            });
        }
    }

    document.addEventListener('DOMContentLoaded', () => {
        ensureAuroraBackdrop();
        initLoginEnhancements();
        initAdminSpecular();
        initDashboardCopilot();
        initFloatingAiOrb();
    });
})();
