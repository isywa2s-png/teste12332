/* ==========================================================
   FLAMENGO TPS
   ESTATÍSTICAS COLETIVAS, DESTAQUES E DESEMPENHO INDIVIDUAL
========================================================== */

const FlamengoStatistics = (() => {
    const POSITION_LABELS = {
        goleiro: '🧤 Goleiro',
        zagueiro: '🛡️ Zagueiro',
        ala: '🏃 Ala',
        meio: '🎯 Meio de campo',
        centroavante: '⚽ Centroavante / Pivô'
    };

    const STATUS_MAP = {
        active: { label: '🟢 Ativo', cssClass: 'active' },
        inactive: { label: '🔴 Inativo', cssClass: 'inactive' },
        absent: { label: '🟡 Ausente', cssClass: 'absent' }
    };

    let isSavingTeamStats = false;
    let busyPlayerId = null;

    function escapeHtml(value) {
        return String(value ?? '')
            .replace(/&/g, '&amp;')
            .replace(/</g, '&lt;')
            .replace(/>/g, '&gt;')
            .replace(/"/g, '&quot;');
    }

    function getStateSnapshot(state) {
        if (state && typeof state === 'object') {
            return state;
        }
        if (window.FlamengoApp && typeof window.FlamengoApp.getState === 'function') {
            return window.FlamengoApp.getState();
        }
        return {
            players: [],
            teamStatistics: null,
            settings: { current_season: 'S1' }
        };
    }

    function getCurrentSeason(state) {
        if (window.FlamengoApp && typeof window.FlamengoApp.getCurrentSeasonCode === 'function') {
            return window.FlamengoApp.getCurrentSeasonCode();
        }
        return (state && state.settings && state.settings.current_season) || 'S1';
    }

    function renderTeamStatistics(state) {
        const currentSeason = getCurrentSeason(state);
        const stats = state.teamStatistics || {};
        const matchesSeason = !stats.season_code || String(stats.season_code) === String(currentSeason);

        const games = matchesSeason ? Math.max(0, Number(stats.games_played ?? stats.games ?? 0) || 0) : 0;
        const goalsScored = matchesSeason ? Math.max(0, Number(stats.goals_scored ?? 0) || 0) : 0;
        const goalsConceded = matchesSeason ? Math.max(0, Number(stats.goals_conceded ?? 0) || 0) : 0;

        const gamesEl = document.getElementById('stat-games');
        const scoredEl = document.getElementById('stat-goals-scored');
        const concededEl = document.getElementById('stat-goals-conceded');

        if (gamesEl) gamesEl.textContent = String(games);
        if (scoredEl) scoredEl.textContent = String(goalsScored);
        if (concededEl) concededEl.textContent = String(goalsConceded);
    }

    function renderLeaders(players) {
        const topScorerNameEl = document.getElementById('top-scorer-name');
        const topScorerGoalsEl = document.getElementById('top-scorer-goals');
        const topAssisterNameEl = document.getElementById('top-assister-name');
        const topAssisterCountEl = document.getElementById('top-assister-count');

        if (!Array.isArray(players) || players.length === 0) {
            if (topScorerNameEl) topScorerNameEl.textContent = 'A definir';
            if (topScorerGoalsEl) topScorerGoalsEl.textContent = '0 gols';
            if (topAssisterNameEl) topAssisterNameEl.textContent = 'A definir';
            if (topAssisterCountEl) topAssisterCountEl.textContent = '0 assistências';
            return;
        }

        const scorerCandidates = [...players].sort((a, b) => {
            const diff = (Number(b.goals) || 0) - (Number(a.goals) || 0);
            if (diff !== 0) return diff;
            return String(a.name || '').localeCompare(String(b.name || ''), 'pt-BR');
        });

        const topScorer = scorerCandidates[0];
        const maxGoals = Number(topScorer.goals) || 0;

        if (topScorerNameEl) {
            topScorerNameEl.textContent = maxGoals > 0 ? (topScorer.name || 'Jogador') : 'A definir';
        }
        if (topScorerGoalsEl) {
            topScorerGoalsEl.textContent = `${maxGoals} ${maxGoals === 1 ? 'gol' : 'gols'}`;
        }

        const assisterCandidates = [...players].sort((a, b) => {
            const diff = (Number(b.assists) || 0) - (Number(a.assists) || 0);
            if (diff !== 0) return diff;
            return String(a.name || '').localeCompare(String(b.name || ''), 'pt-BR');
        });

        const topAssister = assisterCandidates[0];
        const maxAssists = Number(topAssister.assists) || 0;

        if (topAssisterNameEl) {
            topAssisterNameEl.textContent = maxAssists > 0 ? (topAssister.name || 'Jogador') : 'A definir';
        }
        if (topAssisterCountEl) {
            topAssisterCountEl.textContent = `${maxAssists} ${maxAssists === 1 ? 'assistência' : 'assistências'}`;
        }
    }

    function renderIndividualTable(players) {
        const tbody = document.getElementById('individual-statistics-body');
        if (!tbody) return;

        if (!Array.isArray(players) || players.length === 0) {
            tbody.innerHTML = `
                <tr>
                    <td colspan="7" class="table-empty">Nenhum dado disponível.</td>
                </tr>
            `;
            return;
        }

        const sorted = [...players].sort((a, b) => {
            const gDiff = (Number(b.goals) || 0) - (Number(a.goals) || 0);
            if (gDiff !== 0) return gDiff;
            const aDiff = (Number(b.assists) || 0) - (Number(a.assists) || 0);
            if (aDiff !== 0) return aDiff;
            return (Number(a.shirt_number ?? a.number ?? 0)) - (Number(b.shirt_number ?? b.number ?? 0));
        });

        tbody.innerHTML = sorted
            .map((player) => {
                const idAttr = escapeHtml(player.id);
                const safeName = escapeHtml(player.name || 'Jogador');
                const shirt = Number(player.shirt_number ?? player.number ?? 0);
                const posKey = String(player.position || '').toLowerCase().trim();
                const posLabel = POSITION_LABELS[posKey] || escapeHtml(player.position || 'Jogador');
                const games = Number(player.games) || 0;
                const goals = Number(player.goals) || 0;
                const assists = Number(player.assists) || 0;
                const statusKey = String(player.status || 'active').toLowerCase().trim();
                const statusInfo = STATUS_MAP[statusKey] || STATUS_MAP.active;

                return `
                    <tr data-player-id="${idAttr}">
                        <td>#${shirt} ${safeName}</td>
                        <td>${posLabel}</td>
                        <td>${games}</td>
                        <td>${goals}</td>
                        <td>${assists}</td>
                        <td>
                            <span class="player-status ${statusInfo.cssClass}">${statusInfo.label}</span>
                        </td>
                        <td class="admin-only">
                            <div class="player-actions">
                                <button type="button"
                                    class="quick-inc-btn"
                                    data-stat-action="inc-game"
                                    data-id="${idAttr}"
                                    title="+1 Jogo"
                                    aria-label="+1 Jogo para ${safeName}">
                                    +J
                                </button>
                                <button type="button"
                                    class="quick-inc-btn"
                                    data-stat-action="inc-goal"
                                    data-id="${idAttr}"
                                    title="+1 Gol"
                                    aria-label="+1 Gol para ${safeName}">
                                    +G
                                </button>
                                <button type="button"
                                    class="quick-inc-btn"
                                    data-stat-action="inc-assist"
                                    data-id="${idAttr}"
                                    title="+1 Assistência"
                                    aria-label="+1 Assistência para ${safeName}">
                                    +A
                                </button>
                                <button type="button"
                                    class="quick-status-btn"
                                    data-stat-action="cycle-status"
                                    data-id="${idAttr}"
                                    title="Alternar Status (Ativo / Inativo / Ausente)"
                                    aria-label="Alternar status de ${safeName}">
                                    <i data-lucide="refresh-cw"></i>
                                </button>
                                <button type="button"
                                    data-stat-action="edit-player"
                                    data-id="${idAttr}"
                                    title="Editar jogador completo"
                                    aria-label="Editar ${safeName}">
                                    <i data-lucide="pencil"></i>
                                </button>
                            </div>
                        </td>
                    </tr>
                `;
            })
            .join('');
    }

    function render(state = {}) {
        const snap = getStateSnapshot(state);
        const players = Array.isArray(snap.players) ? snap.players : [];
        const currentSeason = getCurrentSeason(snap);

        const seasonPlayers = players.filter((p) => {
            if (!p.season_code) return true;
            return String(p.season_code) === String(currentSeason);
        });

        const activePool = seasonPlayers.length > 0 ? seasonPlayers : players;

        renderTeamStatistics(snap);
        renderLeaders(activePool);
        renderIndividualTable(activePool);

        if (window.FlamengoApp && typeof window.FlamengoApp.refreshIcons === 'function') {
            window.FlamengoApp.refreshIcons();
        }
    }

    function openTeamStatisticsModal() {
        if (window.FlamengoAuth && typeof window.FlamengoAuth.requireAdmin === 'function') {
            if (!window.FlamengoAuth.requireAdmin('alterar as estatísticas coletivas da temporada')) return;
        }

        const snap = getStateSnapshot();
        const stats = snap.teamStatistics || {};

        const gamesInput = document.getElementById('team-games');
        const scoredInput = document.getElementById('team-goals-scored');
        const concededInput = document.getElementById('team-goals-conceded');

        if (gamesInput) gamesInput.value = String(Number(stats.games_played ?? stats.games ?? 0) || 0);
        if (scoredInput) scoredInput.value = String(Number(stats.goals_scored ?? 0) || 0);
        if (concededInput) concededInput.value = String(Number(stats.goals_conceded ?? 0) || 0);

        if (window.FlamengoApp && typeof window.FlamengoApp.openModal === 'function') {
            window.FlamengoApp.openModal('team-statistics-modal');
        }
    }

    async function handleTeamStatisticsSubmit(event) {
        event.preventDefault();
        if (isSavingTeamStats) return;

        if (window.FlamengoAuth && typeof window.FlamengoAuth.requireAdmin === 'function') {
            if (!window.FlamengoAuth.requireAdmin('salvar as estatísticas coletivas')) return;
        }

        const gamesPlayed = Math.max(0, Number(document.getElementById('team-games')?.value) || 0);
        const goalsScored = Math.max(0, Number(document.getElementById('team-goals-scored')?.value) || 0);
        const goalsConceded = Math.max(0, Number(document.getElementById('team-goals-conceded')?.value) || 0);
        const seasonCode = getCurrentSeason(getStateSnapshot());

        isSavingTeamStats = true;
        try {
            await FlamengoDB.saveTeamStatistics({
                season_code: seasonCode,
                games_played: gamesPlayed,
                goals_scored: goalsScored,
                goals_conceded: goalsConceded
            });

            if (window.FlamengoApp && typeof window.FlamengoApp.closeModal === 'function') {
                window.FlamengoApp.closeModal('team-statistics-modal');
            }

            if (window.FlamengoApp && typeof window.FlamengoApp.showToast === 'function') {
                window.FlamengoApp.showToast(`Estatísticas da temporada ${seasonCode} atualizadas!`, 'success');
            }

            if (window.FlamengoApp && typeof window.FlamengoApp.loadAllData === 'function') {
                await window.FlamengoApp.loadAllData({ silent: true });
            }
        } catch (err) {
            console.error('[FlamengoStatistics] Erro ao salvar estatísticas coletivas:', err);
            if (window.FlamengoApp && typeof window.FlamengoApp.showToast === 'function') {
                window.FlamengoApp.showToast('Erro ao salvar estatísticas coletivas.', 'error');
            }
        } finally {
            isSavingTeamStats = false;
        }
    }

    async function handleTableAction(action, playerId) {
        if (busyPlayerId) return;

        if (action === 'edit-player') {
            if (window.FlamengoSquad && typeof window.FlamengoSquad.openEditModal === 'function') {
                window.FlamengoSquad.openEditModal(playerId);
            }
            return;
        }

        if (window.FlamengoAuth && typeof window.FlamengoAuth.requireAdmin === 'function') {
            if (!window.FlamengoAuth.requireAdmin('atualizar números dos jogadores')) return;
        }

        const snap = getStateSnapshot();
        const players = Array.isArray(snap.players) ? snap.players : [];
        const player = players.find((p) => String(p.id) === String(playerId));
        if (!player) return;

        let patch = null;
        let toastMsg = '';

        if (action === 'inc-game') {
            const nextGames = (Number(player.games) || 0) + 1;
            patch = { games: nextGames };
            toastMsg = `${player.name}: ${nextGames} ${nextGames === 1 ? 'jogo' : 'jogos'}`;
        } else if (action === 'inc-goal') {
            const nextGoals = (Number(player.goals) || 0) + 1;
            patch = { goals: nextGoals };
            toastMsg = `${player.name}: ${nextGoals} ${nextGoals === 1 ? 'gol' : 'gols'}`;
        } else if (action === 'inc-assist') {
            const nextAssists = (Number(player.assists) || 0) + 1;
            patch = { assists: nextAssists };
            toastMsg = `${player.name}: ${nextAssists} ${nextAssists === 1 ? 'assistência' : 'assistências'}`;
        } else if (action === 'cycle-status') {
            const order = ['active', 'inactive', 'absent'];
            const currentStatus = String(player.status || 'active').toLowerCase().trim();
            const idx = order.indexOf(currentStatus);
            const nextStatus = order[(idx + 1) % order.length];
            patch = { status: nextStatus };
            toastMsg = `${player.name}: ${STATUS_MAP[nextStatus].label}`;
        }

        if (!patch) return;

        busyPlayerId = String(playerId);
        try {
            await FlamengoDB.updatePlayer(playerId, patch);
            if (window.FlamengoApp && typeof window.FlamengoApp.showToast === 'function') {
                window.FlamengoApp.showToast(toastMsg, 'success');
            }
            if (window.FlamengoApp && typeof window.FlamengoApp.loadAllData === 'function') {
                await window.FlamengoApp.loadAllData({ silent: true });
            }
        } catch (err) {
            console.error('[FlamengoStatistics] Erro ao atualizar jogador:', err);
            if (window.FlamengoApp && typeof window.FlamengoApp.showToast === 'function') {
                window.FlamengoApp.showToast('Erro ao atualizar estatística do jogador.', 'error');
            }
        } finally {
            busyPlayerId = null;
        }
    }

    function bindEvents() {
        const form = document.getElementById('team-statistics-form');
        if (form) {
            form.addEventListener('submit', handleTeamStatisticsSubmit);
        }

        const statsOverviewGrid = document.querySelector('.statistics-overview-grid');
        if (statsOverviewGrid) {
            statsOverviewGrid.addEventListener('click', () => {
                const isAdmin = window.FlamengoAuth && typeof window.FlamengoAuth.isAdmin === 'function'
                    ? window.FlamengoAuth.isAdmin()
                    : false;
                if (isAdmin) {
                    openTeamStatisticsModal();
                }
            });
        }

        const tbody = document.getElementById('individual-statistics-body');
        if (tbody) {
            tbody.addEventListener('click', (e) => {
                const btn = e.target.closest('button[data-stat-action][data-id]');
                if (!btn) return;
                const action = btn.getAttribute('data-stat-action');
                const playerId = btn.getAttribute('data-id');
                handleTableAction(action, playerId);
            });
        }
    }

    function init() {
        bindEvents();
        render();
    }

    if (document.readyState === 'loading') {
        document.addEventListener('DOMContentLoaded', init);
    } else {
        init();
    }

    return {
        init,
        render,
        openTeamStatisticsModal
    };
})();

window.FlamengoStatistics = FlamengoStatistics;