/* ==========================================================
   FLAMENGO TPS
   GERENCIAMENTO DO ELENCO (PROFISSIONAL E BASE)
========================================================== */

const FlamengoSquad = (() => {
    const POSITIONS = [
        { key: 'goleiro', label: 'Goleiro', singular: 'Goleiro', emoji: '🧤' },
        { key: 'zagueiro', label: 'Zagueiros', singular: 'Zagueiro', emoji: '🛡️' },
        { key: 'ala', label: 'Alas', singular: 'Ala', emoji: '🏃' },
        { key: 'meio', label: 'Meio de Campo', singular: 'Meio de campo', emoji: '🎯' },
        { key: 'centroavante', label: 'Centroavantes / Pivôs', singular: 'Centroavante / Pivô', emoji: '⚽' }
    ];

    const STATUS_META = {
        active: { label: '🟢 Ativo', cssClass: 'active' },
        inactive: { label: '🔴 Inativo', cssClass: 'inactive' },
        absent: { label: '🟡 Ausente', cssClass: 'absent' }
    };

    let searchTerm = '';
    let categoryFilter = 'all';
    let isSubmitting = false;

    function escapeHtml(value) {
        return String(value ?? '')
            .replace(/&/g, '&amp;')
            .replace(/</g, '&lt;')
            .replace(/>/g, '&gt;')
            .replace(/"/g, '&quot;');
    }

    function getPositionMeta(key) {
        const normalized = String(key || '').toLowerCase().trim();
        return POSITIONS.find((p) => p.key === normalized) || {
            key: normalized || 'meio',
            label: key || 'Jogador',
            singular: key || 'Jogador',
            emoji: '⚽'
        };
    }

    function getStatusMeta(status) {
        const key = String(status || 'active').toLowerCase().trim();
        return STATUS_META[key] || STATUS_META.active;
    }

    function getPlayersFromState(state) {
        if (state && Array.isArray(state.players)) {
            return state.players;
        }
        if (window.FlamengoApp && typeof window.FlamengoApp.getState === 'function') {
            const current = window.FlamengoApp.getState();
            return Array.isArray(current.players) ? current.players : [];
        }
        return [];
    }

    function filterPlayers(players) {
        const q = searchTerm.trim().toLowerCase();

        return players.filter((player) => {
            const playerCategory = player.category === 'youth' ? 'youth' : 'professional';
            if (categoryFilter !== 'all' && playerCategory !== categoryFilter) {
                return false;
            }

            if (!q) return true;

            const nameMatch = String(player.name || '').toLowerCase().includes(q);
            const numMatch = String(player.shirt_number ?? player.number ?? '').includes(q);
            const posMatch = getPositionMeta(player.position).singular.toLowerCase().includes(q);
            return nameMatch || numMatch || posMatch;
        });
    }

    function renderSummary(allPlayers) {
        const total = allPlayers.length;
        const youth = allPlayers.filter((p) => p.category === 'youth').length;
        const professional = Math.max(0, total - youth);

        const totalEl = document.getElementById('squad-total');
        const proEl = document.getElementById('squad-professional');
        const youthEl = document.getElementById('squad-youth');

        if (totalEl) totalEl.textContent = String(total);
        if (proEl) proEl.textContent = String(professional);
        if (youthEl) youthEl.textContent = String(youth);
    }

    function renderPlayerCard(player) {
        const safeName = escapeHtml(player.name || 'Jogador');
        const shirt = Number(player.shirt_number ?? player.number ?? 0);
        const posMeta = getPositionMeta(player.position);
        const isYouth = player.category === 'youth';
        const catClass = isYouth ? 'youth' : 'professional';
        const catLabel = isYouth ? '🌱 Base' : '⚽ Profissional';
        const games = Number(player.games) || 0;
        const goals = Number(player.goals) || 0;
        const assists = Number(player.assists) || 0;
        const statusMeta = getStatusMeta(player.status);
        const idAttr = escapeHtml(player.id);

        return `
            <article class="player-card" data-player-id="${idAttr}">
                <div class="player-card-top">
                    <div class="player-number">#${shirt}</div>
                    <div class="player-information">
                        <h3>${safeName}</h3>
                        <span>${posMeta.emoji} ${escapeHtml(posMeta.singular)}</span>
                        <span class="player-category-badge ${catClass}">${catLabel}</span>
                    </div>
                </div>

                <div class="player-stats">
                    <div class="player-stat">
                        <span>🏟️ Jogos</span>
                        <strong>${games}</strong>
                    </div>
                    <div class="player-stat">
                        <span>⚽ Gols</span>
                        <strong>${goals}</strong>
                    </div>
                    <div class="player-stat">
                        <span>🎯 Assist.</span>
                        <strong>${assists}</strong>
                    </div>
                </div>

                <div class="player-card-bottom">
                    <span class="player-status ${statusMeta.cssClass}">${statusMeta.label}</span>

                    <div class="player-actions admin-only">
                        <button type="button"
                            class="edit-player-btn"
                            data-action="edit"
                            data-id="${idAttr}"
                            title="Editar jogador"
                            aria-label="Editar ${safeName}">
                            <i data-lucide="pencil"></i>
                        </button>
                        <button type="button"
                            class="delete-player-btn"
                            data-action="delete"
                            data-id="${idAttr}"
                            title="Excluir jogador"
                            aria-label="Excluir ${safeName}">
                            <i data-lucide="trash-2"></i>
                        </button>
                    </div>
                </div>
            </article>
        `;
    }

    function renderPositions(filteredPlayers) {
        POSITIONS.forEach((pos) => {
            const listEl = document.getElementById(`players-${pos.key}`);
            const countEl = document.getElementById(`count-${pos.key}`);

            const groupPlayers = filteredPlayers
                .filter((p) => String(p.position || '').toLowerCase().trim() === pos.key)
                .sort((a, b) => (Number(a.shirt_number ?? a.number ?? 0)) - (Number(b.shirt_number ?? b.number ?? 0)));

            if (countEl) {
                countEl.textContent = `${groupPlayers.length} ${groupPlayers.length === 1 ? 'jogador' : 'jogadores'}`;
            }

            if (!listEl) return;

            if (groupPlayers.length === 0) {
                listEl.innerHTML = `
                    <div class="empty-state compact">
                        <p>Nenhum ${escapeHtml(pos.singular.toLowerCase())} encontrado.</p>
                    </div>
                `;
                return;
            }

            listEl.innerHTML = groupPlayers.map(renderPlayerCard).join('');
        });
    }

    function render(state = {}) {
        const allPlayers = getPlayersFromState(state);
        renderSummary(allPlayers);
        const filtered = filterPlayers(allPlayers);
        renderPositions(filtered);

        if (window.FlamengoApp && typeof window.FlamengoApp.refreshIcons === 'function') {
            window.FlamengoApp.refreshIcons();
        }
    }

    function resetPlayerForm() {
        const form = document.getElementById('player-form');
        if (form) form.reset();

        const idInput = document.getElementById('player-id');
        const gamesInput = document.getElementById('player-games');
        const goalsInput = document.getElementById('player-goals');
        const assistsInput = document.getElementById('player-assists');
        const categoryInput = document.getElementById('player-category');
        const statusInput = document.getElementById('player-status');

        if (idInput) idInput.value = '';
        if (gamesInput) gamesInput.value = '0';
        if (goalsInput) goalsInput.value = '0';
        if (assistsInput) assistsInput.value = '0';
        if (categoryInput) categoryInput.value = 'professional';
        if (statusInput) statusInput.value = 'active';
    }

    function openAddModal() {
        if (window.FlamengoAuth && typeof window.FlamengoAuth.requireAdmin === 'function') {
            if (!window.FlamengoAuth.requireAdmin('adicionar jogadores ao elenco')) return;
        }

        resetPlayerForm();
        const titleEl = document.getElementById('player-modal-title');
        if (titleEl) titleEl.textContent = '⚽ Adicionar jogador';

        if (window.FlamengoApp && typeof window.FlamengoApp.openModal === 'function') {
            window.FlamengoApp.openModal('player-modal');
        }
    }

    function openEditModal(playerId) {
        if (window.FlamengoAuth && typeof window.FlamengoAuth.requireAdmin === 'function') {
            if (!window.FlamengoAuth.requireAdmin('editar jogadores do elenco')) return;
        }

        const players = getPlayersFromState();
        const player = players.find((p) => String(p.id) === String(playerId));
        if (!player) {
            if (window.FlamengoApp && typeof window.FlamengoApp.showToast === 'function') {
                window.FlamengoApp.showToast('Jogador não encontrado.', 'error');
            }
            return;
        }

        resetPlayerForm();
        const titleEl = document.getElementById('player-modal-title');
        if (titleEl) titleEl.textContent = `✏️ Editar jogador — ${player.name || ''}`;

        const idInput = document.getElementById('player-id');
        const nameInput = document.getElementById('player-name');
        const numberInput = document.getElementById('player-number');
        const positionInput = document.getElementById('player-position');
        const categoryInput = document.getElementById('player-category');
        const gamesInput = document.getElementById('player-games');
        const goalsInput = document.getElementById('player-goals');
        const assistsInput = document.getElementById('player-assists');
        const statusInput = document.getElementById('player-status');

        if (idInput) idInput.value = String(player.id);
        if (nameInput) nameInput.value = player.name || '';
        if (numberInput) numberInput.value = String(player.shirt_number ?? player.number ?? 0);
        if (positionInput) positionInput.value = player.position || '';
        if (categoryInput) categoryInput.value = player.category === 'youth' ? 'youth' : 'professional';
        if (gamesInput) gamesInput.value = String(Number(player.games) || 0);
        if (goalsInput) goalsInput.value = String(Number(player.goals) || 0);
        if (assistsInput) assistsInput.value = String(Number(player.assists) || 0);
        if (statusInput) statusInput.value = player.status || 'active';

        if (window.FlamengoApp && typeof window.FlamengoApp.openModal === 'function') {
            window.FlamengoApp.openModal('player-modal');
        }
    }

    function handleDeletePlayer(playerId) {
        if (window.FlamengoAuth && typeof window.FlamengoAuth.requireAdmin === 'function') {
            if (!window.FlamengoAuth.requireAdmin('remover jogadores do elenco')) return;
        }

        const players = getPlayersFromState();
        const player = players.find((p) => String(p.id) === String(playerId));
        const label = player ? `${player.name} (#${player.shirt_number ?? player.number ?? 0})` : 'este jogador';

        const executeDelete = async () => {
            try {
                await FlamengoDB.deletePlayer(playerId);
                if (window.FlamengoApp && typeof window.FlamengoApp.showToast === 'function') {
                    window.FlamengoApp.showToast(`${label} removido do elenco.`, 'success');
                }
                if (window.FlamengoApp && typeof window.FlamengoApp.loadAllData === 'function') {
                    await window.FlamengoApp.loadAllData({ silent: true });
                }
            } catch (err) {
                console.error('[FlamengoSquad] Erro ao excluir jogador:', err);
                if (window.FlamengoApp && typeof window.FlamengoApp.showToast === 'function') {
                    window.FlamengoApp.showToast('Erro ao excluir jogador.', 'error');
                }
            }
        };

        if (window.FlamengoApp && typeof window.FlamengoApp.confirmAction === 'function') {
            window.FlamengoApp.confirmAction(
                'Remover jogador',
                `Deseja realmente remover ${label} do elenco do Flamengo?`,
                executeDelete
            );
        } else {
            executeDelete();
        }
    }

    async function handleFormSubmit(event) {
        event.preventDefault();
        if (isSubmitting) return;

        if (window.FlamengoAuth && typeof window.FlamengoAuth.requireAdmin === 'function') {
            if (!window.FlamengoAuth.requireAdmin('salvar dados do jogador')) return;
        }

        const idVal = (document.getElementById('player-id')?.value || '').trim();
        const nameVal = (document.getElementById('player-name')?.value || '').trim();
        const numberVal = Number(document.getElementById('player-number')?.value);
        const positionVal = (document.getElementById('player-position')?.value || '').trim();
        const categoryVal = (document.getElementById('player-category')?.value || 'professional').trim();
        const gamesVal = Math.max(0, Number(document.getElementById('player-games')?.value) || 0);
        const goalsVal = Math.max(0, Number(document.getElementById('player-goals')?.value) || 0);
        const assistsVal = Math.max(0, Number(document.getElementById('player-assists')?.value) || 0);
        const statusVal = (document.getElementById('player-status')?.value || 'active').trim();

        const validPositions = POSITIONS.map((p) => p.key);
        if (!nameVal || !validPositions.includes(positionVal) || Number.isNaN(numberVal) || numberVal < 0) {
            if (window.FlamengoApp && typeof window.FlamengoApp.showToast === 'function') {
                window.FlamengoApp.showToast('Preencha nome, número válido e posição permitida.', 'warning');
            }
            return;
        }

        const currentSeason =
            window.FlamengoApp && typeof window.FlamengoApp.getCurrentSeasonCode === 'function'
                ? window.FlamengoApp.getCurrentSeasonCode()
                : 'S1';

        const payload = {
            name: nameVal,
            shirt_number: numberVal,
            position: positionVal,
            category: categoryVal === 'youth' ? 'youth' : 'professional',
            games: gamesVal,
            goals: goalsVal,
            assists: assistsVal,
            status: statusVal,
            season_code: currentSeason
        };

        isSubmitting = true;
        try {
            if (idVal) {
                await FlamengoDB.updatePlayer(idVal, payload);
                if (window.FlamengoApp && typeof window.FlamengoApp.showToast === 'function') {
                    window.FlamengoApp.showToast(`Jogador ${nameVal} atualizado com sucesso!`, 'success');
                }
            } else {
                await FlamengoDB.createPlayer(payload);
                if (window.FlamengoApp && typeof window.FlamengoApp.showToast === 'function') {
                    window.FlamengoApp.showToast(`${nameVal} (#${numberVal}) adicionado ao elenco!`, 'success');
                }
            }

            if (window.FlamengoApp && typeof window.FlamengoApp.closeModal === 'function') {
                window.FlamengoApp.closeModal('player-modal');
            }

            if (window.FlamengoApp && typeof window.FlamengoApp.loadAllData === 'function') {
                await window.FlamengoApp.loadAllData({ silent: true });
            }
        } catch (err) {
            console.error('[FlamengoSquad] Erro ao salvar jogador:', err);
            if (window.FlamengoApp && typeof window.FlamengoApp.showToast === 'function') {
                window.FlamengoApp.showToast('Erro ao salvar jogador no Supabase.', 'error');
            }
        } finally {
            isSubmitting = false;
        }
    }

    function bindEvents() {
        const addBtn = document.getElementById('add-player-button');
        const form = document.getElementById('player-form');
        const searchInput = document.getElementById('player-search');
        const categorySelect = document.getElementById('player-category-filter');
        const squadSection = document.getElementById('page-squad');

        if (addBtn) {
            addBtn.addEventListener('click', openAddModal);
        }

        if (form) {
            form.addEventListener('submit', handleFormSubmit);
        }

        if (searchInput) {
            searchInput.addEventListener('input', (e) => {
                searchTerm = e.target.value || '';
                render();
            });
        }

        if (categorySelect) {
            categorySelect.addEventListener('change', (e) => {
                categoryFilter = e.target.value || 'all';
                render();
            });
        }

        if (squadSection) {
            squadSection.addEventListener('click', (e) => {
                const actionBtn = e.target.closest('button[data-action][data-id]');
                if (!actionBtn) return;

                const action = actionBtn.getAttribute('data-action');
                const playerId = actionBtn.getAttribute('data-id');

                if (action === 'edit') {
                    openEditModal(playerId);
                } else if (action === 'delete') {
                    handleDeletePlayer(playerId);
                }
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
        openAddModal,
        openEditModal,
        getPositionMeta,
        getStatusMeta
    };
})();

window.FlamengoSquad = FlamengoSquad;