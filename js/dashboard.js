/* ==========================================================
   FLAMENGO TPS
   PAINEL GERAL, RESUMO DO CLUBE E ÚLTIMAS CONTRATAÇÕES
========================================================== */

const FlamengoDashboard = (() => {
    function formatEuro(value, { showPlus = false } = {}) {
        const numeric = Number(value) || 0;
        const absFormatted = Math.abs(numeric).toLocaleString('pt-BR', {
            minimumFractionDigits: 2,
            maximumFractionDigits: 2
        });

        if (numeric < 0) {
            return `-€ ${absFormatted}`;
        }
        if (numeric > 0 && showPlus) {
            return `+€ ${absFormatted}`;
        }
        return `€ ${absFormatted}`;
    }

    function applyFinanceColor(el, amount) {
        if (!el) return;
        const numeric = Number(amount) || 0;
        el.classList.remove('finance-positive', 'finance-negative');
        if (numeric < 0) {
            el.classList.add('finance-negative');
        } else {
            el.classList.add('finance-positive');
        }
    }

    function getPositionLabel(position) {
        const map = {
            goleiro: '🧤 Goleiro',
            zagueiro: '🛡️ Zagueiro',
            ala: '🏃 Ala',
            meio: '🎯 Meio de Campo',
            centroavante: '⚽ Centroavante / Pivô'
        };
        return map[String(position || '').toLowerCase()] || (position || 'Jogador');
    }

    function getCategoryLabel(category) {
        return category === 'youth' ? '🌱 Base' : '⚽ Profissional';
    }

    function renderClubOverview(state = {}) {
        const players = Array.isArray(state.players) ? state.players : [];
        const transactions = Array.isArray(state.transactions) ? state.transactions : [];
        const trophies = Array.isArray(state.trophies) ? state.trophies : [];
        const settings = state.settings || {};

        // 1. Jogadores no clube (Profissional x Base)
        const totalPlayers = players.length;
        const youthCount = players.filter((p) => p.category === 'youth').length;
        const proCount = totalPlayers - youthCount;

        const totalEl = document.getElementById('overview-total-players');
        const proEl = document.getElementById('overview-professional');
        const youthEl = document.getElementById('overview-youth');

        if (totalEl) totalEl.textContent = String(totalPlayers);
        if (proEl) proEl.textContent = String(Math.max(0, proCount));
        if (youthEl) youthEl.textContent = String(Math.max(0, youthCount));

        // 2. Financeiro em Euro (€): positivo verde, negativo vermelho com traço
        let incomeTotal = 0;
        let expensesTotal = 0;

        transactions.forEach((tx) => {
            const amount = Math.abs(Number(tx.amount) || 0);
            if (tx.type === 'expense') {
                expensesTotal += amount;
            } else {
                incomeTotal += amount;
            }
        });

        const balance = incomeTotal - expensesTotal;

        const balanceEl = document.getElementById('overview-balance');
        const incomeEl = document.getElementById('overview-income');
        const expensesEl = document.getElementById('overview-expenses');

        if (balanceEl) {
            balanceEl.textContent = formatEuro(balance);
            applyFinanceColor(balanceEl, balance);
        }

        if (incomeEl) {
            incomeEl.textContent = formatEuro(incomeTotal);
            incomeEl.classList.remove('finance-negative');
            incomeEl.classList.add('finance-positive');
        }

        if (expensesEl) {
            expensesEl.textContent = expensesTotal > 0 ? `-${formatEuro(expensesTotal)}` : formatEuro(0);
            expensesEl.classList.remove('finance-positive');
            expensesEl.classList.add('finance-negative');
        }

        // 3. Conquistas (soma de titles_count)
        const totalTitles = trophies.reduce((sum, item) => sum + (Number(item.titles_count) || 0), 0);
        const trophiesEl = document.getElementById('overview-trophies');
        if (trophiesEl) {
            trophiesEl.textContent = String(totalTitles);
        }

        // 4. Temporada em andamento
        const currentSeason =
            (window.FlamengoApp && typeof window.FlamengoApp.getCurrentSeasonCode === 'function'
                ? window.FlamengoApp.getCurrentSeasonCode()
                : settings.current_season) || 'S1';

        const seasonEl = document.getElementById('overview-season');
        const identitySeasonEl = document.getElementById('identity-season');
        if (seasonEl) seasonEl.textContent = currentSeason;
        if (identitySeasonEl) identitySeasonEl.textContent = currentSeason;
    }

    function renderLatestSignings(state = {}) {
        const container = document.getElementById('dashboard-signings');
        if (!container) return;

        const players = Array.isArray(state.players) ? state.players : [];
        if (players.length === 0) {
            container.innerHTML = `
                <div class="empty-state">
                    <div class="empty-state-icon">⚽</div>
                    <h3>Nenhuma contratação registrada</h3>
                    <p>As novas contratações aparecerão automaticamente aqui.</p>
                </div>
            `;
            return;
        }

        const sorted = [...players].sort((a, b) => {
            const dateA = a.created_at ? new Date(a.created_at).getTime() : 0;
            const dateB = b.created_at ? new Date(b.created_at).getTime() : 0;
            if (dateB !== dateA) return dateB - dateA;
            return (Number(b.id) || 0) - (Number(a.id) || 0);
        });

        const latestSix = sorted.slice(0, 6);

        container.innerHTML = latestSix
            .map((player) => {
                const safeName = String(player.name || 'Jogador').replace(/</g, '&lt;').replace(/>/g, '&gt;');
                const shirt = Number(player.shirt_number ?? player.number ?? 0);
                const posLabel = getPositionLabel(player.position);
                const catLabel = getCategoryLabel(player.category);
                const catClass = player.category === 'youth' ? 'youth' : 'professional';

                return `
                    <article class="player-card signing-card">
                        <div class="player-card-top">
                            <div class="player-number">#${shirt}</div>
                            <div class="player-information">
                                <h3>🆕 ${safeName}</h3>
                                <span>${posLabel}</span>
                                <span class="player-category-badge ${catClass}">${catLabel}</span>
                            </div>
                        </div>
                    </article>
                `;
            })
            .join('');
    }

    function render(state = {}) {
        renderClubOverview(state);
        renderLatestSignings(state);
    }

    function openFinanceFromDashboard() {
        if (window.FlamengoAuth && typeof window.FlamengoAuth.requireAdmin === 'function') {
            if (!window.FlamengoAuth.requireAdmin('alterar o financeiro do clube')) return;
        }
        if (window.FlamengoFinance && typeof window.FlamengoFinance.openModal === 'function') {
            window.FlamengoFinance.openModal();
        } else if (window.FlamengoApp && typeof window.FlamengoApp.openModal === 'function') {
            window.FlamengoApp.openModal('finance-modal');
        }
    }

    function bindEvents() {
        const editFinanceBtn = document.getElementById('edit-finance-button');
        const financeCard = document.getElementById('finance-overview-card');

        if (editFinanceBtn) {
            editFinanceBtn.addEventListener('click', (e) => {
                e.stopPropagation();
                openFinanceFromDashboard();
            });
        }

        if (financeCard) {
            financeCard.addEventListener('click', () => {
                const isAdmin = window.FlamengoAuth && typeof window.FlamengoAuth.isAdmin === 'function'
                    ? window.FlamengoAuth.isAdmin()
                    : false;
                if (isAdmin) {
                    openFinanceFromDashboard();
                }
            });
        }
    }

    function init() {
        bindEvents();
        if (window.FlamengoApp && typeof window.FlamengoApp.getState === 'function') {
            render(window.FlamengoApp.getState());
        }
    }

    if (document.readyState === 'loading') {
        document.addEventListener('DOMContentLoaded', init);
    } else {
        init();
    }

    return {
        init,
        render,
        formatEuro
    };
})();

window.FlamengoDashboard = FlamengoDashboard;