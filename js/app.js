/* ==========================================================
   FLAMENGO TPS
   ORQUESTRADOR GLOBAL, NAVEGAÇÃO, MODAIS E TEMPO REAL
========================================================== */

const FlamengoApp = (() => {
    const PAGE_META = {
        dashboard: {
            title: 'Painel Geral',
            subtitle: 'CLUBE DE REGATAS DO FLAMENGO'
        },
        squad: {
            title: 'Nosso Elenco',
            subtitle: 'PLANTEL PROFISSIONAL E BASE'
        },
        statistics: {
            title: 'Estatísticas',
            subtitle: 'NÚMEROS COLETIVOS E INDIVIDUAIS'
        },
        seasons: {
            title: 'Temporadas',
            subtitle: 'CAMPANHAS, COMPETIÇÕES E HISTÓRICO'
        },
        trophies: {
            title: 'Sala de Troféus',
            subtitle: 'CONQUISTAS DA HISTÓRIA RUBRO-NEGRA'
        }
    };

    const state = {
        currentPage: 'dashboard',
        settings: null,
        players: [],
        teamStatistics: null,
        transactions: [],
        seasons: [],
        competitions: [],
        trophies: [],
        loading: false
    };

    const listeners = new Set();
    let confirmCallback = null;
    let pollInterval = null;
    let reloadDebounceTimer = null;

    function notify() {
        const snapshot = getState();
        listeners.forEach((cb) => {
            try {
                cb(snapshot);
            } catch (err) {
                console.error('[FlamengoApp] Erro em listener de estado:', err);
            }
        });
    }

    function onStateChange(callback) {
        listeners.add(callback);
        return () => listeners.delete(callback);
    }

    function getState() {
        return {
            ...state,
            settings: state.settings ? { ...state.settings } : null,
            players: [...state.players],
            teamStatistics: state.teamStatistics ? { ...state.teamStatistics } : null,
            transactions: [...state.transactions],
            seasons: [...state.seasons],
            competitions: [...state.competitions],
            trophies: [...state.trophies]
        };
    }

    function refreshIcons() {
        if (window.lucide && typeof window.lucide.createIcons === 'function') {
            window.lucide.createIcons();
        }
    }

    // ======================================================
    // NOTIFICAÇÕES (TOAST)
    // ======================================================

    function showToast(message, type = 'success') {
        const container = document.getElementById('toast-container');
        if (!container) return;

        const toast = document.createElement('div');
        toast.className = `toast ${type}`;

        const iconMap = {
            success: '🔴',
            error: '⚠️',
            warning: '🟡'
        };

        const iconEl = document.createElement('span');
        iconEl.className = 'toast-icon';
        iconEl.textContent = iconMap[type] || '🔴';

        const msgEl = document.createElement('span');
        msgEl.className = 'toast-message';
        msgEl.textContent = String(message || '');

        toast.appendChild(iconEl);
        toast.appendChild(msgEl);
        container.appendChild(toast);

        setTimeout(() => {
            toast.style.opacity = '0';
            toast.style.transform = 'translateX(15px)';
            toast.style.transition = 'opacity 0.25s ease, transform 0.25s ease';
            setTimeout(() => toast.remove(), 260);
        }, 3200);
    }

    // ======================================================
    // NAVEGAÇÃO ENTRE PÁGINAS E MENU MOBILE
    // ======================================================

    function navigateTo(pageKey) {
        const targetPage = PAGE_META[pageKey] ? pageKey : 'dashboard';
        state.currentPage = targetPage;

        document.querySelectorAll('.page-section[data-page-content]').forEach((section) => {
            const isActive = section.getAttribute('data-page-content') === targetPage;
            section.classList.toggle('active', isActive);
        });

        document.querySelectorAll('.nav-item[data-page]').forEach((btn) => {
            btn.classList.toggle('active', btn.getAttribute('data-page') === targetPage);
        });

        document.querySelectorAll('.mobile-nav-item[data-page]').forEach((btn) => {
            btn.classList.toggle('active', btn.getAttribute('data-page') === targetPage);
        });

        const meta = PAGE_META[targetPage];
        const titleEl = document.getElementById('page-title');
        const subtitleEl = document.querySelector('.topbar-subtitle');
        if (titleEl) titleEl.textContent = meta.title;
        if (subtitleEl) subtitleEl.textContent = meta.subtitle;

        closeMobileMenu();
        window.scrollTo({ top: 0, behavior: 'smooth' });
        refreshIcons();
        notify();
    }

    function openMobileMenu() {
        const panel = document.getElementById('mobile-menu-panel');
        const overlay = document.getElementById('mobile-menu-overlay');
        const menuBtn = document.getElementById('mobile-menu-button');

        if (panel) panel.classList.add('active');
        if (overlay) overlay.classList.add('active');
        if (menuBtn) menuBtn.setAttribute('aria-expanded', 'true');
        document.body.classList.add('menu-open');
        refreshIcons();
    }

    function closeMobileMenu() {
        const panel = document.getElementById('mobile-menu-panel');
        const overlay = document.getElementById('mobile-menu-overlay');
        const menuBtn = document.getElementById('mobile-menu-button');

        if (panel) panel.classList.remove('active');
        if (overlay) overlay.classList.remove('active');
        if (menuBtn) menuBtn.setAttribute('aria-expanded', 'false');
        document.body.classList.remove('menu-open');
    }

    // ======================================================
    // MODAIS E CONFIRMAÇÃO
    // ======================================================

    function openModal(modalId) {
        const modal = document.getElementById(modalId);
        if (!modal) return;

        modal.classList.add('active');
        modal.setAttribute('aria-hidden', 'false');
        document.body.classList.add('modal-open');
        refreshIcons();
    }

    function closeModal(modalId) {
        const modal = document.getElementById(modalId);
        if (!modal) return;

        modal.classList.remove('active');
        modal.setAttribute('aria-hidden', 'true');

        const anyOpen = document.querySelector('.modal-overlay.active');
        if (!anyOpen) {
            document.body.classList.remove('modal-open');
        }
    }

    function closeAllModals() {
        document.querySelectorAll('.modal-overlay.active').forEach((modal) => {
            modal.classList.remove('active');
            modal.setAttribute('aria-hidden', 'true');
        });
        document.body.classList.remove('modal-open');
    }

    function confirmAction(title, message, onConfirm) {
        const titleEl = document.getElementById('confirmation-title');
        const msgEl = document.getElementById('confirmation-message');

        if (titleEl) titleEl.textContent = title || 'Confirmar ação';
        if (msgEl) msgEl.textContent = message || 'Deseja realmente continuar?';

        confirmCallback = typeof onConfirm === 'function' ? onConfirm : null;
        openModal('confirmation-modal');
    }

    // ======================================================
    // CARREGAMENTO E SINCRONIZAÇÃO DE DADOS
    // ======================================================

    function getCurrentSeasonCode() {
        if (state.settings && state.settings.current_season) {
            return String(state.settings.current_season).trim();
        }
        const activeSeason = state.seasons.find((s) => s.status === 'active');
        return activeSeason && activeSeason.code ? String(activeSeason.code) : 'S1';
    }

    function syncSeasonBadges() {
        const seasonLabel = getCurrentSeasonCode();
        const ids = [
            'header-season',
            'hero-season',
            'overview-season',
            'identity-season',
            'seasons-current-name'
        ];

        ids.forEach((id) => {
            const el = document.getElementById(id);
            if (el) el.textContent = seasonLabel;
        });

        const statSeasonLabel = document.getElementById('statistics-season-label');
        if (statSeasonLabel) {
            statSeasonLabel.textContent = `Temporada ${seasonLabel}`;
        }
    }

    function renderAllModules() {
        syncSeasonBadges();

        const payload = getState();

        if (window.FlamengoDashboard && typeof window.FlamengoDashboard.render === 'function') {
            window.FlamengoDashboard.render(payload);
        }
        if (window.FlamengoSquad && typeof window.FlamengoSquad.render === 'function') {
            window.FlamengoSquad.render(payload);
        }
        if (window.FlamengoStatistics && typeof window.FlamengoStatistics.render === 'function') {
            window.FlamengoStatistics.render(payload);
        }
        if (window.FlamengoSeasons && typeof window.FlamengoSeasons.render === 'function') {
            window.FlamengoSeasons.render(payload);
        }
        if (window.FlamengoTrophies && typeof window.FlamengoTrophies.render === 'function') {
            window.FlamengoTrophies.render(payload);
        }
        if (window.FlamengoFinance && typeof window.FlamengoFinance.render === 'function') {
            window.FlamengoFinance.render(payload);
        }

        refreshIcons();
    }

    async function loadAllData({ silent = false } = {}) {
        if (!window.FlamengoDB) return;

        if (!silent) {
            state.loading = true;
        }

        try {
            const [
                settingsRow,
                playersRows,
                transactionsRows,
                seasonsRows,
                competitionsRows,
                trophiesRows
            ] = await Promise.all([
                FlamengoDB.getClubSettings().catch(() => null),
                FlamengoDB.getPlayers().catch(() => []),
                FlamengoDB.getTransactions().catch(() => []),
                FlamengoDB.getSeasons().catch(() => []),
                FlamengoDB.getCompetitions().catch(() => []),
                FlamengoDB.getTrophies().catch(() => [])
            ]);

            state.settings = settingsRow || {
                club_name: 'Clube de Regatas do Flamengo',
                president_nick: 'Koee_annaa',
                modality: 'TPS Futebol de Rua',
                country: 'Brasil',
                founder: 'Dark',
                current_season: 'S1'
            };

            state.players = Array.isArray(playersRows) ? playersRows : [];
            state.transactions = Array.isArray(transactionsRows) ? transactionsRows : [];
            state.seasons = Array.isArray(seasonsRows) ? seasonsRows : [];
            state.competitions = Array.isArray(competitionsRows) ? competitionsRows : [];
            state.trophies = Array.isArray(trophiesRows) ? trophiesRows : [];

            const seasonCode = getCurrentSeasonCode();
            state.teamStatistics = await FlamengoDB.getTeamStatistics(seasonCode).catch(() => null);

            await FlamengoDB.checkConnection();
            renderAllModules();
            notify();
        } catch (err) {
            console.error('[FlamengoApp] Erro ao carregar dados:', err);
            if (!silent) {
                showToast('Erro ao sincronizar dados com o Supabase.', 'error');
            }
        } finally {
            state.loading = false;
        }
    }

    function scheduleRealtimeReload(tableName) {
        if (reloadDebounceTimer) {
            clearTimeout(reloadDebounceTimer);
        }
        reloadDebounceTimer = setTimeout(() => {
            loadAllData({ silent: true });
            if (tableName) {
                notify();
            }
        }, 180);
    }

    function hideLoadingScreen() {
        const loadingScreen = document.getElementById('loading-screen');
        if (loadingScreen) {
            loadingScreen.classList.add('hidden');
        }
    }

    function setFooterYear() {
        const yearEl = document.getElementById('current-year');
        if (yearEl) {
            yearEl.textContent = String(new Date().getFullYear());
        }
    }

    function bindEvents() {
        document.querySelectorAll('.nav-item[data-page], .mobile-nav-item[data-page]').forEach((btn) => {
            btn.addEventListener('click', () => {
                const page = btn.getAttribute('data-page');
                navigateTo(page);
            });
        });

        const mobileMenuBtn = document.getElementById('mobile-menu-button');
        const closeMobileBtn = document.getElementById('close-mobile-menu');
        const mobileOverlay = document.getElementById('mobile-menu-overlay');

        if (mobileMenuBtn) {
            mobileMenuBtn.addEventListener('click', openMobileMenu);
        }
        if (closeMobileBtn) {
            closeMobileBtn.addEventListener('click', closeMobileMenu);
        }
        if (mobileOverlay) {
            mobileOverlay.addEventListener('click', closeMobileMenu);
        }

        document.querySelectorAll('[data-close-modal]').forEach((btn) => {
            btn.addEventListener('click', () => {
                const modalId = btn.getAttribute('data-close-modal');
                if (modalId) closeModal(modalId);
            });
        });

        document.querySelectorAll('.modal-overlay').forEach((overlay) => {
            overlay.addEventListener('click', (e) => {
                if (e.target === overlay && overlay.id) {
                    closeModal(overlay.id);
                }
            });
        });

        const cancelConfirmBtn = document.getElementById('cancel-confirmation');
        const confirmActionBtn = document.getElementById('confirm-action');

        if (cancelConfirmBtn) {
            cancelConfirmBtn.addEventListener('click', () => {
                confirmCallback = null;
                closeModal('confirmation-modal');
            });
        }

        if (confirmActionBtn) {
            confirmActionBtn.addEventListener('click', async () => {
                const fn = confirmCallback;
                confirmCallback = null;
                closeModal('confirmation-modal');
                if (fn) {
                    await fn();
                }
            });
        }

        document.addEventListener('keydown', (e) => {
            if (e.key === 'Escape') {
                closeMobileMenu();
                closeAllModals();
            }
        });

        if (window.FlamengoAuth && typeof window.FlamengoAuth.onChange === 'function') {
            window.FlamengoAuth.onChange(() => {
                renderAllModules();
            });
        }

        if (window.FlamengoDB) {
            FlamengoDB.on('change', (ev) => {
                scheduleRealtimeReload(ev ? ev.table : null);
            });

            FlamengoDB.on('connection', ({ connected }) => {
                if (connected) {
                    loadAllData({ silent: true });
                }
            });
        }

        // Fallback leve de atualização em tempo real a cada 30s
        pollInterval = setInterval(() => {
            if (document.visibilityState === 'visible') {
                loadAllData({ silent: true });
            }
        }, 30000);
    }

    async function init() {
        setFooterYear();
        bindEvents();
        navigateTo(state.currentPage);

        if (window.FlamengoDB) {
            FlamengoDB.connectRealtime();
        }

        await loadAllData({ silent: false });
        hideLoadingScreen();
        refreshIcons();
    }

    if (document.readyState === 'loading') {
        document.addEventListener('DOMContentLoaded', init);
    } else {
        init();
    }

    return {
        init,
        getState,
        onStateChange,
        getCurrentSeasonCode,
        loadAllData,
        renderAllModules,
        navigateTo,
        openMobileMenu,
        closeMobileMenu,
        openModal,
        closeModal,
        closeAllModals,
        confirmAction,
        showToast,
        refreshIcons
    };
})();

window.FlamengoApp = FlamengoApp;