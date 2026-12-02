/* ==========================================================
   FLAMENGO TPS
   SALA DE TROFÉUS, UPLOAD E PRÉ-VISUALIZAÇÃO DE CONQUISTAS
========================================================== */

const FlamengoTrophies = (() => {
    let currentPreviewUrl = null;
    let selectedFile = null;
    let isSavingTrophy = false;

    function escapeHtml(value) {
        return String(value ?? '')
            .replace(/&/g, '&amp;')
            .replace(/</g, '&lt;')
            .replace(/>/g, '&gt;')
            .replace(/"/g, '&quot;');
    }

    function getTrophiesFromState(state) {
        if (state && Array.isArray(state.trophies)) {
            return state.trophies;
        }
        if (window.FlamengoApp && typeof window.FlamengoApp.getState === 'function') {
            const snap = window.FlamengoApp.getState();
            return Array.isArray(snap.trophies) ? snap.trophies : [];
        }
        return [];
    }

    function normalizeSeasonsText(rawSeasons) {
        if (!rawSeasons) return '';
        return String(rawSeasons)
            .split(',')
            .map((part) => part.trim())
            .filter(Boolean)
            .join(', ');
    }

    function renderPreview(imageSrc) {
        const previewEl = document.getElementById('trophy-preview');
        if (!previewEl) return;

        if (imageSrc) {
            previewEl.innerHTML = `<img src="${escapeHtml(imageSrc)}" alt="Pré-visualização do troféu">`;
        } else {
            previewEl.innerHTML = `
                <div class="trophy-preview-placeholder">
                    <i data-lucide="image-plus"></i>
                    <span>Pré-visualização do troféu</span>
                </div>
            `;
        }

        if (window.FlamengoApp && typeof window.FlamengoApp.refreshIcons === 'function') {
            window.FlamengoApp.refreshIcons();
        }
    }

    function renderTrophies(state = {}) {
        const trophies = getTrophiesFromState(state);
        const totalEl = document.getElementById('trophies-total');
        const containerEl = document.getElementById('trophies-container');

        const totalTitles = trophies.reduce(
            (sum, item) => sum + Math.max(0, Number(item.titles_count) || 0),
            0
        );

        if (totalEl) {
            totalEl.textContent = String(totalTitles);
        }

        if (!containerEl) return;

        if (trophies.length === 0) {
            containerEl.innerHTML = `
                <div class="empty-state">
                    <div class="empty-state-icon">🏆</div>
                    <h3>Nenhum troféu cadastrado</h3>
                    <p>As conquistas do Flamengo aparecerão nesta galeria.</p>
                </div>
            `;
            return;
        }

        containerEl.innerHTML = trophies
            .map((trophy) => {
                const idAttr = escapeHtml(trophy.id);
                const safeName = escapeHtml(trophy.competition_name || 'Competição');
                const count = Math.max(0, Number(trophy.titles_count) || 0);
                const titleWord = count === 1 ? 'título' : 'títulos';
                const seasonsFormatted = normalizeSeasonsText(trophy.seasons_won);
                const seasonsLabel = seasonsFormatted
                    ? `Temporadas: ${escapeHtml(seasonsFormatted)}`
                    : 'Temporadas não informadas';

                const mediaHtml = trophy.image_url
                    ? `<img src="${escapeHtml(trophy.image_url)}" alt="${safeName}">`
                    : `<div class="trophy-placeholder">🏆</div>`;

                return `
                    <article class="trophy-card" data-trophy-id="${idAttr}">
                        <div class="trophy-image-container">
                            ${mediaHtml}
                        </div>
                        <h3>${safeName}</h3>
                        <strong>${count} ${titleWord}</strong>
                        <span>${seasonsLabel}</span>
                        <div class="trophy-card-actions admin-only">
                            <button type="button"
                                data-trophy-action="edit"
                                data-id="${idAttr}"
                                title="Editar troféu"
                                aria-label="Editar ${safeName}">
                                <i data-lucide="pencil"></i>
                            </button>
                            <button type="button"
                                data-trophy-action="delete"
                                data-id="${idAttr}"
                                title="Excluir troféu"
                                aria-label="Excluir ${safeName}">
                                <i data-lucide="trash-2"></i>
                            </button>
                        </div>
                    </article>
                `;
            })
            .join('');
    }

    function render(state = {}) {
        renderTrophies(state);
        if (window.FlamengoApp && typeof window.FlamengoApp.refreshIcons === 'function') {
            window.FlamengoApp.refreshIcons();
        }
    }

    function resetTrophyForm() {
        const form = document.getElementById('trophy-form');
        if (form) form.reset();

        const idInput = document.getElementById('trophy-id');
        const qtyInput = document.getElementById('trophy-quantity');
        const seasonsInput = document.getElementById('trophy-seasons');
        const fileInput = document.getElementById('trophy-image');

        if (idInput) idInput.value = '';
        if (qtyInput) qtyInput.value = '1';
        if (seasonsInput) seasonsInput.value = '';
        if (fileInput) fileInput.value = '';

        selectedFile = null;
        currentPreviewUrl = null;
        renderPreview(null);
    }

    function openAddModal() {
        if (window.FlamengoAuth && typeof window.FlamengoAuth.requireAdmin === 'function') {
            if (!window.FlamengoAuth.requireAdmin('adicionar troféus à sala de troféus')) return;
        }

        resetTrophyForm();
        const modalTitle = document.querySelector('#trophy-modal .modal-header h2');
        if (modalTitle) modalTitle.textContent = '🏆 Adicionar troféu';

        if (window.FlamengoApp && typeof window.FlamengoApp.openModal === 'function') {
            window.FlamengoApp.openModal('trophy-modal');
        }
    }

    function openEditModal(trophyId) {
        if (window.FlamengoAuth && typeof window.FlamengoAuth.requireAdmin === 'function') {
            if (!window.FlamengoAuth.requireAdmin('editar troféus da sala de troféus')) return;
        }

        const trophies = getTrophiesFromState();
        const trophy = trophies.find((t) => String(t.id) === String(trophyId));
        if (!trophy) {
            if (window.FlamengoApp && typeof window.FlamengoApp.showToast === 'function') {
                window.FlamengoApp.showToast('Troféu não encontrado.', 'error');
            }
            return;
        }

        resetTrophyForm();
        const modalTitle = document.querySelector('#trophy-modal .modal-header h2');
        if (modalTitle) modalTitle.textContent = `✏️ Editar troféu — ${trophy.competition_name || ''}`;

        const idInput = document.getElementById('trophy-id');
        const nameInput = document.getElementById('trophy-name');
        const qtyInput = document.getElementById('trophy-quantity');
        const seasonsInput = document.getElementById('trophy-seasons');

        if (idInput) idInput.value = String(trophy.id);
        if (nameInput) nameInput.value = trophy.competition_name || '';
        if (qtyInput) qtyInput.value = String(Math.max(1, Number(trophy.titles_count) || 1));
        if (seasonsInput) seasonsInput.value = normalizeSeasonsText(trophy.seasons_won);

        currentPreviewUrl = trophy.image_url || null;
        renderPreview(currentPreviewUrl);

        if (window.FlamengoApp && typeof window.FlamengoApp.openModal === 'function') {
            window.FlamengoApp.openModal('trophy-modal');
        }
    }

    function handleFileChange(event) {
        const file = event.target.files && event.target.files[0] ? event.target.files[0] : null;
        selectedFile = file;

        if (!file) {
            renderPreview(currentPreviewUrl);
            return;
        }

        const reader = new FileReader();
        reader.onload = () => {
            renderPreview(reader.result);
        };
        reader.readAsDataURL(file);
    }

    async function handleFormSubmit(event) {
        event.preventDefault();
        if (isSavingTrophy) return;

        if (window.FlamengoAuth && typeof window.FlamengoAuth.requireAdmin === 'function') {
            if (!window.FlamengoAuth.requireAdmin('salvar troféus na sala de troféus')) return;
        }

        const idVal = (document.getElementById('trophy-id')?.value || '').trim();
        const nameVal = (document.getElementById('trophy-name')?.value || '').trim();
        const qtyVal = Math.max(1, Number(document.getElementById('trophy-quantity')?.value) || 1);
        const seasonsVal = normalizeSeasonsText(document.getElementById('trophy-seasons')?.value || '');

        if (!nameVal) {
            if (window.FlamengoApp && typeof window.FlamengoApp.showToast === 'function') {
                window.FlamengoApp.showToast('Informe o nome da competição.', 'warning');
            }
            return;
        }

        isSavingTrophy = true;
        try {
            let finalImageUrl = currentPreviewUrl || null;

            if (selectedFile && window.FlamengoDB && typeof window.FlamengoDB.uploadTrophyImage === 'function') {
                finalImageUrl = await FlamengoDB.uploadTrophyImage(selectedFile);
            }

            const payload = {
                competition_name: nameVal,
                image_url: finalImageUrl,
                titles_count: qtyVal,
                seasons_won: seasonsVal
            };

            if (idVal) {
                await FlamengoDB.updateTrophy(idVal, payload);
                if (window.FlamengoApp && typeof window.FlamengoApp.showToast === 'function') {
                    window.FlamengoApp.showToast(`Troféu "${nameVal}" atualizado!`, 'success');
                }
            } else {
                await FlamengoDB.createTrophy(payload);
                if (window.FlamengoApp && typeof window.FlamengoApp.showToast === 'function') {
                    window.FlamengoApp.showToast(`Troféu "${nameVal}" adicionado à sala!`, 'success');
                }
            }

            if (window.FlamengoApp && typeof window.FlamengoApp.closeModal === 'function') {
                window.FlamengoApp.closeModal('trophy-modal');
            }

            if (window.FlamengoApp && typeof window.FlamengoApp.loadAllData === 'function') {
                await window.FlamengoApp.loadAllData({ silent: true });
            }
        } catch (err) {
            console.error('[FlamengoTrophies] Erro ao salvar troféu:', err);
            if (window.FlamengoApp && typeof window.FlamengoApp.showToast === 'function') {
                window.FlamengoApp.showToast('Erro ao salvar troféu no Supabase.', 'error');
            }
        } finally {
            isSavingTrophy = false;
        }
    }

    function handleDeleteTrophy(trophyId) {
        if (window.FlamengoAuth && typeof window.FlamengoAuth.requireAdmin === 'function') {
            if (!window.FlamengoAuth.requireAdmin('excluir troféus')) return;
        }

        const trophies = getTrophiesFromState();
        const trophy = trophies.find((t) => String(t.id) === String(trophyId));
        const label = trophy ? trophy.competition_name : 'este troféu';

        const executeDelete = async () => {
            try {
                await FlamengoDB.deleteTrophy(trophyId);
                if (window.FlamengoApp && typeof window.FlamengoApp.showToast === 'function') {
                    window.FlamengoApp.showToast(`Troféu "${label}" removido.`, 'success');
                }
                if (window.FlamengoApp && typeof window.FlamengoApp.loadAllData === 'function') {
                    await window.FlamengoApp.loadAllData({ silent: true });
                }
            } catch (err) {
                console.error('[FlamengoTrophies] Erro ao excluir troféu:', err);
                if (window.FlamengoApp && typeof window.FlamengoApp.showToast === 'function') {
                    window.FlamengoApp.showToast('Erro ao excluir troféu.', 'error');
                }
            }
        };

        if (window.FlamengoApp && typeof window.FlamengoApp.confirmAction === 'function') {
            window.FlamengoApp.confirmAction(
                'Excluir troféu',
                `Deseja realmente remover "${label}" da Sala de Troféus?`,
                executeDelete
            );
        } else {
            executeDelete();
        }
    }

    function bindEvents() {
        const addBtn = document.getElementById('add-trophy-button');
        const fileInput = document.getElementById('trophy-image');
        const form = document.getElementById('trophy-form');
        const gridEl = document.getElementById('trophies-container');

        if (addBtn) {
            addBtn.addEventListener('click', openAddModal);
        }

        if (fileInput) {
            fileInput.addEventListener('change', handleFileChange);
        }

        if (form) {
            form.addEventListener('submit', handleFormSubmit);
        }

        if (gridEl) {
            gridEl.addEventListener('click', (e) => {
                const btn = e.target.closest('button[data-trophy-action][data-id]');
                if (!btn) return;
                const action = btn.getAttribute('data-trophy-action');
                const trophyId = btn.getAttribute('data-id');
                if (action === 'edit') {
                    openEditModal(trophyId);
                } else if (action === 'delete') {
                    handleDeleteTrophy(trophyId);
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
        openEditModal
    };
})();

window.FlamengoTrophies = FlamengoTrophies;