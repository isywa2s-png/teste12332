/* ==========================================================
   FLAMENGO TPS
   TEMPORADAS, COMPETIÇÕES, RESUMOS E HISTÓRICO
========================================================== */

const FlamengoSeasons = (() => {
    const RESULT_LABELS = {
        champion: '🏆 Campeão',
        runner_up: '🥈 Vice-campeão',
        semifinal: 'Semifinal',
        quarterfinal: 'Quartas de final',
        round_of_16: 'Oitavas de final',
        group_stage: 'Fase de grupos',
        ongoing: 'Em andamento',
        other: 'Outro'
    };

    let isSavingComp = false;
    let isAdvancingSeason = false;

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
            settings: { current_season: 'S1' },
            players: [],
            teamStatistics: null,
            seasons: [],
            competitions: [],
            trophies: []
        };
    }

    function getCurrentSeasonCode(state) {
        if (window.FlamengoApp && typeof window.FlamengoApp.getCurrentSeasonCode === 'function') {
            return window.FlamengoApp.getCurrentSeasonCode();
        }
        return (state && state.settings && state.settings.current_season) || 'S1';
    }

    function getNextSeasonCode(currentCode) {
        const clean = String(currentCode || 'S1').trim().toUpperCase();
        const match = clean.match(/^([A-Z]+)?(\d+)$/);
        if (match) {
            const prefix = match[1] || 'S';
            const num = Number(match[2]) + 1;
            return `${prefix}${num}`;
        }
        return `${clean}_2`;
    }

    function computeSeasonHighlights(players = []) {
        if (!Array.isArray(players) || players.length === 0) {
            return {
                topScorer: 'A definir (0 gols)',
                topAssister: 'A definir (0 assistências)',
                bestGoalkeeper: 'A definir'
            };
        }

        const byGoals = [...players].sort((a, b) => (Number(b.goals) || 0) - (Number(a.goals) || 0));
        const scorer = byGoals[0];
        const goalsCount = Number(scorer?.goals) || 0;
        const topScorer = goalsCount > 0 && scorer
            ? `${scorer.name} (${goalsCount} ${goalsCount === 1 ? 'gol' : 'gols'})`
            : 'A definir (0 gols)';

        const byAssists = [...players].sort((a, b) => (Number(b.assists) || 0) - (Number(a.assists) || 0));
        const assister = byAssists[0];
        const assistsCount = Number(assister?.assists) || 0;
        const topAssister = assistsCount > 0 && assister
            ? `${assister.name} (${assistsCount} ${assistsCount === 1 ? 'assistência' : 'assistências'})`
            : 'A definir (0 assistências)';

        const goalkeepers = players
            .filter((p) => String(p.position || '').toLowerCase().trim() === 'goleiro')
            .sort((a, b) => (Number(b.games) || 0) - (Number(a.games) || 0));
        const bestGoalkeeper = goalkeepers.length > 0
            ? `${goalkeepers[0].name} (${Number(goalkeepers[0].games) || 0} ${Number(goalkeepers[0].games) === 1 ? 'jogo' : 'jogos'})`
            : 'A definir';

        return { topScorer, topAssister, bestGoalkeeper };
    }

    function renderCurrentSeasonCard(state) {
        const currentSeason = getCurrentSeasonCode(state);
        const nameEl = document.getElementById('seasons-current-name');
        if (nameEl) {
            nameEl.textContent = currentSeason;
        }
    }

    function renderCompetitions(state) {
        const container = document.getElementById('current-competitions');
        if (!container) return;

        const currentSeason = getCurrentSeasonCode(state);
        const allComps = Array.isArray(state.competitions) ? state.competitions : [];
        const seasonComps = allComps.filter(
            (c) => !c.season_code || String(c.season_code) === String(currentSeason)
        );

        if (seasonComps.length === 0) {
            container.innerHTML = `
                <div class="empty-state">
                    <div class="empty-state-icon">🏆</div>
                    <h3>Nenhuma competição cadastrada</h3>
                    <p>As competições da temporada aparecerão aqui.</p>
                </div>
            `;
            return;
        }

        container.innerHTML = seasonComps
            .map((comp) => {
                const idAttr = escapeHtml(comp.id);
                const safeName = escapeHtml(comp.name || 'Competição');
                const resultKey = String(comp.result || 'other').toLowerCase().trim();
                const resultLabel = RESULT_LABELS[resultKey] || escapeHtml(comp.result || 'Outro');
                const safeSummary = escapeHtml(comp.summary || 'Sem resumo registrado para esta competição.');

                return `
                    <article class="competition-card" data-competition-id="${idAttr}">
                        <h3>🏆 ${safeName}</h3>
                        <span class="competition-result">${resultLabel}</span>
                        <p>${safeSummary}</p>
                        <div class="competition-actions admin-only">
                            <button type="button"
                                data-comp-action="edit"
                                data-id="${idAttr}"
                                title="Editar competição / resumo"
                                aria-label="Editar ${safeName}">
                                <i data-lucide="pencil"></i>
                            </button>
                            <button type="button"
                                data-comp-action="delete"
                                data-id="${idAttr}"
                                title="Excluir competição"
                                aria-label="Excluir ${safeName}">
                                <i data-lucide="trash-2"></i>
                            </button>
                        </div>
                    </article>
                `;
            })
            .join('');
    }

    function renderSeasonHistory(state) {
        const listEl = document.getElementById('season-history');
        if (!listEl) return;

        const currentSeason = getCurrentSeasonCode(state);
        const seasons = Array.isArray(state.seasons) ? state.seasons : [];

        const finishedSeasons = seasons.filter((s) => {
            const isFinished = String(s.status || '').toLowerCase() === 'finished';
            const notCurrent = String(s.code || '') !== String(currentSeason);
            return isFinished && notCurrent;
        });

        if (finishedSeasons.length === 0) {
            listEl.innerHTML = `
                <div class="empty-state">
                    <div class="empty-state-icon">📅</div>
                    <h3>Nenhuma temporada finalizada</h3>
                    <p>Quando uma temporada for encerrada, ela aparecerá neste histórico.</p>
                </div>
            `;
            return;
        }

        listEl.innerHTML = finishedSeasons
            .map((season) => {
                const title = escapeHtml(season.name || `Temporada ${season.code || ''}`);
                const finishedDate = season.finished_at
                    ? new Date(season.finished_at).toLocaleDateString('pt-BR')
                    : 'Encerrada';

                return `
                    <div class="season-history-item" data-season-id="${escapeHtml(season.id)}">
                        <div>
                            <h3>📅 ${title} — Temporada finalizada</h3>
                            <span>Encerramento: ${escapeHtml(finishedDate)}</span>
                        </div>
                        <button type="button"
                            class="view-season-btn"
                            data-season-id="${escapeHtml(season.id)}">
                            👁️ Ver
                        </button>
                    </div>
                `;
            })
            .join('');
    }

    function render(state = {}) {
        const snap = getStateSnapshot(state);
        renderCurrentSeasonCard(snap);
        renderCompetitions(snap);
        renderSeasonHistory(snap);

        if (window.FlamengoApp && typeof window.FlamengoApp.refreshIcons === 'function') {
            window.FlamengoApp.refreshIcons();
        }
    }

    function openCompetitionModal(competitionId = null) {
        if (window.FlamengoAuth && typeof window.FlamengoAuth.requireAdmin === 'function') {
            if (!window.FlamengoAuth.requireAdmin('gerenciar competições da temporada')) return;
        }

        const form = document.getElementById('competition-form');
        if (form) form.reset();

        const idInput = document.getElementById('competition-id');
        const nameInput = document.getElementById('competition-name');
        const resultInput = document.getElementById('competition-result');
        const summaryInput = document.getElementById('competition-summary');

        if (idInput) idInput.value = '';
        if (resultInput) resultInput.value = 'other';

        if (competitionId) {
            const snap = getStateSnapshot();
            const comps = Array.isArray(snap.competitions) ? snap.competitions : [];
            const comp = comps.find((c) => String(c.id) === String(competitionId));
            if (comp) {
                if (idInput) idInput.value = String(comp.id);
                if (nameInput) nameInput.value = comp.name || '';
                if (resultInput) resultInput.value = comp.result || 'other';
                if (summaryInput) summaryInput.value = comp.summary || '';
            }
        }

        if (window.FlamengoApp && typeof window.FlamengoApp.openModal === 'function') {
            window.FlamengoApp.openModal('competition-modal');
        }
    }

    async function handleCompetitionSubmit(event) {
        event.preventDefault();
        if (isSavingComp) return;

        if (window.FlamengoAuth && typeof window.FlamengoAuth.requireAdmin === 'function') {
            if (!window.FlamengoAuth.requireAdmin('salvar competições da temporada')) return;
        }

        const idVal = (document.getElementById('competition-id')?.value || '').trim();
        const nameVal = (document.getElementById('competition-name')?.value || '').trim();
        const resultVal = (document.getElementById('competition-result')?.value || 'other').trim();
        const summaryVal = (document.getElementById('competition-summary')?.value || '').trim();

        if (!nameVal) {
            if (window.FlamengoApp && typeof window.FlamengoApp.showToast === 'function') {
                window.FlamengoApp.showToast('Informe o nome da competição.', 'warning');
            }
            return;
        }

        const seasonCode = getCurrentSeasonCode(getStateSnapshot());
        const payload = {
            season_code: seasonCode,
            name: nameVal,
            result: resultVal || 'other',
            summary: summaryVal
        };

        isSavingComp = true;
        try {
            if (idVal) {
                await FlamengoDB.updateCompetition(idVal, payload);
                if (window.FlamengoApp && typeof window.FlamengoApp.showToast === 'function') {
                    window.FlamengoApp.showToast(`Competição "${nameVal}" atualizada!`, 'success');
                }
            } else {
                await FlamengoDB.createCompetition(payload);
                if (window.FlamengoApp && typeof window.FlamengoApp.showToast === 'function') {
                    window.FlamengoApp.showToast(`Competição "${nameVal}" adicionada à ${seasonCode}!`, 'success');
                }
            }

            if (window.FlamengoApp && typeof window.FlamengoApp.closeModal === 'function') {
                window.FlamengoApp.closeModal('competition-modal');
            }

            if (window.FlamengoApp && typeof window.FlamengoApp.loadAllData === 'function') {
                await window.FlamengoApp.loadAllData({ silent: true });
            }
        } catch (err) {
            console.error('[FlamengoSeasons] Erro ao salvar competição:', err);
            if (window.FlamengoApp && typeof window.FlamengoApp.showToast === 'function') {
                window.FlamengoApp.showToast('Erro ao salvar competição no Supabase.', 'error');
            }
        } finally {
            isSavingComp = false;
        }
    }

    function handleDeleteCompetition(competitionId) {
        if (window.FlamengoAuth && typeof window.FlamengoAuth.requireAdmin === 'function') {
            if (!window.FlamengoAuth.requireAdmin('excluir competições')) return;
        }

        const snap = getStateSnapshot();
        const comps = Array.isArray(snap.competitions) ? snap.competitions : [];
        const comp = comps.find((c) => String(c.id) === String(competitionId));
        const label = comp ? comp.name : 'esta competição';

        const executeDelete = async () => {
            try {
                await FlamengoDB.deleteCompetition(competitionId);
                if (window.FlamengoApp && typeof window.FlamengoApp.showToast === 'function') {
                    window.FlamengoApp.showToast(`Competição "${label}" removida.`, 'success');
                }
                if (window.FlamengoApp && typeof window.FlamengoApp.loadAllData === 'function') {
                    await window.FlamengoApp.loadAllData({ silent: true });
                }
            } catch (err) {
                console.error('[FlamengoSeasons] Erro ao excluir competição:', err);
                if (window.FlamengoApp && typeof window.FlamengoApp.showToast === 'function') {
                    window.FlamengoApp.showToast('Erro ao excluir competição.', 'error');
                }
            }
        };

        if (window.FlamengoApp && typeof window.FlamengoApp.confirmAction === 'function') {
            window.FlamengoApp.confirmAction(
                'Excluir competição',
                `Deseja realmente remover "${label}" da temporada?`,
                executeDelete
            );
        } else {
            executeDelete();
        }
    }

    function openSeasonDetailsModal(seasonId) {
        const snap = getStateSnapshot();
        const seasons = Array.isArray(snap.seasons) ? snap.seasons : [];
        const season = seasons.find((s) => String(s.id) === String(seasonId));

        const titleEl = document.getElementById('season-details-title');
        const contentEl = document.getElementById('season-details-content');

        if (!season || !contentEl) return;

        if (titleEl) {
            titleEl.textContent = `📅 ${season.name || season.code || 'Temporada'} — Histórico`;
        }

        let snapshot = season.snapshot;
        if (typeof snapshot === 'string') {
            try {
                snapshot = JSON.parse(snapshot);
            } catch (_) {
                snapshot = null;
            }
        }
        snapshot = snapshot || {};

        const teamStats = snapshot.team_statistics || {};
        const playersList = Array.isArray(snapshot.players) ? snapshot.players : [];
        const compsList = Array.isArray(snapshot.competitions) ? snapshot.competitions : [];
        const trophiesList = Array.isArray(snapshot.trophies) ? snapshot.trophies : [];

        const highlights = {
            topScorer: season.top_scorer || snapshot.top_scorer || computeSeasonHighlights(playersList).topScorer,
            topAssister: season.top_assister || snapshot.top_assister || computeSeasonHighlights(playersList).topAssister,
            bestGoalkeeper: season.best_goalkeeper || snapshot.best_goalkeeper || computeSeasonHighlights(playersList).bestGoalkeeper
        };

        const compsHtml = compsList.length > 0
            ? compsList.map((c) => {
                const resLabel = RESULT_LABELS[c.result] || c.result || 'Outro';
                return `
                    <div class="competition-card">
                        <h3>🏆 ${escapeHtml(c.name)}</h3>
                        <span class="competition-result">${escapeHtml(resLabel)}</span>
                        <p>${escapeHtml(c.summary || 'Sem resumo registrado.')}</p>
                    </div>
                `;
            }).join('')
            : '<div class="empty-state compact"><p>Nenhuma competição registrada nesta temporada.</p></div>';

        const playersHtml = playersList.length > 0
            ? `
                <div class="table-container">
                    <table class="data-table">
                        <thead>
                            <tr>
                                <th>JOGADOR</th>
                                <th>POSIÇÃO</th>
                                <th>JOGOS</th>
                                <th>GOLS</th>
                                <th>ASSIST.</th>
                            </tr>
                        </thead>
                        <tbody>
                            ${playersList.map((p) => `
                                <tr>
                                    <td>#${Number(p.shirt_number ?? p.number ?? 0)} ${escapeHtml(p.name)}</td>
                                    <td>${escapeHtml(p.position || '-')}</td>
                                    <td>${Number(p.games) || 0}</td>
                                    <td>${Number(p.goals) || 0}</td>
                                    <td>${Number(p.assists) || 0}</td>
                                </tr>
                            `).join('')}
                        </tbody>
                    </table>
                </div>
            `
            : '<div class="empty-state compact"><p>Sem registro individual salvo para esta temporada.</p></div>';

        const trophiesTitles = trophiesList.reduce((acc, t) => acc + (Number(t.titles_count) || 0), 0);

        contentEl.innerHTML = `
            <div class="statistics-overview-grid" style="margin-bottom: 18px;">
                <div class="statistic-card">
                    <div class="statistic-icon red"><i data-lucide="calendar-check"></i></div>
                    <span>Jogos disputados</span>
                    <strong>${Number(teamStats.games_played ?? teamStats.games ?? 0)}</strong>
                </div>
                <div class="statistic-card">
                    <div class="statistic-icon green"><i data-lucide="goal"></i></div>
                    <span>Gols marcados</span>
                    <strong>${Number(teamStats.goals_scored ?? 0)}</strong>
                </div>
                <div class="statistic-card">
                    <div class="statistic-icon dark"><i data-lucide="shield"></i></div>
                    <span>Gols sofridos</span>
                    <strong>${Number(teamStats.goals_conceded ?? 0)}</strong>
                </div>
            </div>

            <div class="club-identity-card" style="margin-bottom: 18px;">
                <div class="identity-grid" style="padding-top: 0;">
                    <div class="identity-item">
                        <span>⚽ Artilheiro</span>
                        <strong>${escapeHtml(highlights.topScorer)}</strong>
                    </div>
                    <div class="identity-item">
                        <span>🎯 Líder de Assistências</span>
                        <strong>${escapeHtml(highlights.topAssister)}</strong>
                    </div>
                    <div class="identity-item">
                        <span>🧤 Melhor Goleiro</span>
                        <strong>${escapeHtml(highlights.bestGoalkeeper)}</strong>
                    </div>
                    <div class="identity-item">
                        <span>🏆 Títulos no Acervo</span>
                        <strong>${trophiesTitles}</strong>
                    </div>
                </div>
            </div>

            <div class="section-heading" style="margin-top: 16px;">
                <h3>🏆 Competições e Resumos</h3>
            </div>
            <div class="competitions-grid" style="margin-bottom: 20px;">
                ${compsHtml}
            </div>

            <div class="section-heading" style="margin-top: 16px;">
                <h3>📊 Números dos Jogadores</h3>
            </div>
            ${playersHtml}
        `;

        if (window.FlamengoApp && typeof window.FlamengoApp.openModal === 'function') {
            window.FlamengoApp.openModal('season-details-modal');
        }
        if (window.FlamengoApp && typeof window.FlamengoApp.refreshIcons === 'function') {
            window.FlamengoApp.refreshIcons();
        }
    }

    async function executeAdvanceSeason() {
        if (isAdvancingSeason) return;
        isAdvancingSeason = true;

        try {
            const snap = getStateSnapshot();
            const currentCode = getCurrentSeasonCode(snap);
            const nextCode = getNextSeasonCode(currentCode);

            const players = Array.isArray(snap.players) ? snap.players : [];
            const comps = Array.isArray(snap.competitions) ? snap.competitions : [];
            const trophies = Array.isArray(snap.trophies) ? snap.trophies : [];
            const stats = snap.teamStatistics || { games_played: 0, goals_scored: 0, goals_conceded: 0 };

            const seasonComps = comps.filter((c) => !c.season_code || String(c.season_code) === String(currentCode));
            const highlights = computeSeasonHighlights(players);

            const snapshotPayload = {
                season_code: currentCode,
                team_statistics: {
                    games_played: Number(stats.games_played ?? stats.games ?? 0),
                    goals_scored: Number(stats.goals_scored ?? 0),
                    goals_conceded: Number(stats.goals_conceded ?? 0)
                },
                players: players.map((p) => ({
                    id: p.id,
                    name: p.name,
                    shirt_number: p.shirt_number ?? p.number ?? 0,
                    position: p.position,
                    category: p.category,
                    games: Number(p.games) || 0,
                    goals: Number(p.goals) || 0,
                    assists: Number(p.assists) || 0,
                    status: p.status || 'active'
                })),
                competitions: seasonComps.map((c) => ({
                    name: c.name,
                    result: c.result || 'other',
                    summary: c.summary || ''
                })),
                trophies: trophies.map((t) => ({
                    competition_name: t.competition_name,
                    titles_count: Number(t.titles_count) || 0,
                    seasons_won: t.seasons_won || ''
                })),
                top_scorer: highlights.topScorer,
                top_assister: highlights.topAssister,
                best_goalkeeper: highlights.bestGoalkeeper
            };

            const existingSeasons = Array.isArray(snap.seasons) ? snap.seasons : [];
            const existingCurrent = existingSeasons.find((s) => String(s.code) === String(currentCode));

            if (existingCurrent && existingCurrent.id !== undefined) {
                await FlamengoDB.updateSeason(existingCurrent.id, {
                    status: 'finished',
                    result_type: 'other',
                    top_scorer: highlights.topScorer,
                    top_assister: highlights.topAssister,
                    best_goalkeeper: highlights.bestGoalkeeper,
                    snapshot: snapshotPayload,
                    finished_at: new Date().toISOString()
                });
            } else {
                await FlamengoDB.createSeason({
                    code: currentCode,
                    name: `Temporada ${currentCode}`,
                    status: 'finished',
                    result_type: 'other',
                    top_scorer: highlights.topScorer,
                    top_assister: highlights.topAssister,
                    best_goalkeeper: highlights.bestGoalkeeper,
                    snapshot: snapshotPayload,
                    finished_at: new Date().toISOString()
                });
            }

            const existingNext = existingSeasons.find((s) => String(s.code) === String(nextCode));
            if (existingNext && existingNext.id !== undefined) {
                await FlamengoDB.updateSeason(existingNext.id, {
                    name: `Temporada ${nextCode}`,
                    status: 'active',
                    result_type: 'other',
                    finished_at: null
                });
            } else {
                await FlamengoDB.createSeason({
                    code: nextCode,
                    name: `Temporada ${nextCode}`,
                    status: 'active',
                    result_type: 'other'
                });
            }

            await FlamengoDB.updateClubSettings({
                current_season: nextCode
            });

            await FlamengoDB.saveTeamStatistics({
                season_code: nextCode,
                games_played: 0,
                goals_scored: 0,
                goals_conceded: 0
            });

            await Promise.all(
                players
                    .filter((player) => player && player.id !== undefined)
                    .map((player) =>
                        FlamengoDB.updatePlayer(player.id, {
                            games: 0,
                            goals: 0,
                            assists: 0,
                            season_code: nextCode
                        })
                    )
            );

            if (window.FlamengoApp && typeof window.FlamengoApp.showToast === 'function') {
                window.FlamengoApp.showToast(
                    `Temporada ${currentCode} salva no histórico! Bem-vindo à ${nextCode}.`,
                    'success'
                );
            }

            if (window.FlamengoApp && typeof window.FlamengoApp.loadAllData === 'function') {
                await window.FlamengoApp.loadAllData({ silent: true });
            }
        } catch (err) {
            console.error('[FlamengoSeasons] Erro ao avançar temporada:', err);
            if (window.FlamengoApp && typeof window.FlamengoApp.showToast === 'function') {
                window.FlamengoApp.showToast('Erro ao avançar temporada no Supabase.', 'error');
            }
        } finally {
            isAdvancingSeason = false;
        }
    }

    function requestAdvanceSeason() {
        if (window.FlamengoAuth && typeof window.FlamengoAuth.requireAdmin === 'function') {
            if (!window.FlamengoAuth.requireAdmin('avançar a temporada do clube')) return;
        }

        const snap = getStateSnapshot();
        const currentCode = getCurrentSeasonCode(snap);
        const nextCode = getNextSeasonCode(currentCode);

        const message = `Encerrar a temporada ${currentCode} (salvando números, competições e resumos no histórico) e iniciar a temporada ${nextCode}?`;

        if (window.FlamengoApp && typeof window.FlamengoApp.confirmAction === 'function') {
            window.FlamengoApp.confirmAction('Avançar temporada', message, executeAdvanceSeason);
        } else {
            executeAdvanceSeason();
        }
    }

    function bindEvents() {
        const advanceBtn = document.getElementById('advance-season-button');
        const addCompBtn = document.getElementById('add-competition-button');
        const compForm = document.getElementById('competition-form');
        const compsGrid = document.getElementById('current-competitions');
        const historyList = document.getElementById('season-history');

        if (advanceBtn) {
            advanceBtn.addEventListener('click', requestAdvanceSeason);
        }

        if (addCompBtn) {
            addCompBtn.addEventListener('click', () => openCompetitionModal(null));
        }

        if (compForm) {
            compForm.addEventListener('submit', handleCompetitionSubmit);
        }

        if (compsGrid) {
            compsGrid.addEventListener('click', (e) => {
                const btn = e.target.closest('button[data-comp-action][data-id]');
                if (!btn) return;
                const action = btn.getAttribute('data-comp-action');
                const compId = btn.getAttribute('data-id');
                if (action === 'edit') {
                    openCompetitionModal(compId);
                } else if (action === 'delete') {
                    handleDeleteCompetition(compId);
                }
            });
        }

        if (historyList) {
            historyList.addEventListener('click', (e) => {
                const btn = e.target.closest('button[data-season-id]');
                if (!btn) return;
                const seasonId = btn.getAttribute('data-season-id');
                openSeasonDetailsModal(seasonId);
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
        openCompetitionModal,
        openSeasonDetailsModal,
        requestAdvanceSeason
    };
})();

window.FlamengoSeasons = FlamengoSeasons;