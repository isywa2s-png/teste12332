/* ==========================================================
   FLAMENGO TPS
   GESTÃO FINANCEIRA DO CLUBE EM EUROS (€)
========================================================== */

const FlamengoFinance = (() => {
    let isSubmittingTx = false;
    let busyTxId = null;

    function escapeHtml(value) {
        return String(value ?? '')
            .replace(/&/g, '&amp;')
            .replace(/</g, '&lt;')
            .replace(/>/g, '&gt;')
            .replace(/"/g, '&quot;');
    }

    function formatEuro(amount, { signedNegative = true } = {}) {
        const numeric = Number(amount) || 0;
        const formattedAbs = Math.abs(numeric).toLocaleString('pt-BR', {
            minimumFractionDigits: 2,
            maximumFractionDigits: 2
        });

        if (numeric < 0 && signedNegative) {
            return `-€ ${formattedAbs}`;
        }
        return `€ ${formattedAbs}`;
    }

    function getTransactionsFromState(state) {
        if (state && Array.isArray(state.transactions)) {
            return state.transactions;
        }
        if (window.FlamengoApp && typeof window.FlamengoApp.getState === 'function') {
            const snap = window.FlamengoApp.getState();
            return Array.isArray(snap.transactions) ? snap.transactions : [];
        }
        return [];
    }

    function calculateTotals(transactions) {
        let income = 0;
        let expenses = 0;

        transactions.forEach((tx) => {
            const val = Math.abs(Number(tx.amount) || 0);
            if (tx.type === 'expense') {
                expenses += val;
            } else {
                income += val;
            }
        });

        return {
            income,
            expenses,
            balance: income - expenses
        };
    }

    function formatTxDate(rawDate) {
        if (!rawDate) return '';
        const str = String(rawDate).trim();
        const isoMatch = str.match(/^(\d{4})-(\d{2})-(\d{2})/);
        if (isoMatch) {
            return `${isoMatch[3]}/${isoMatch[2]}/${isoMatch[1]}`;
        }
        const parsed = new Date(str);
        if (!Number.isNaN(parsed.getTime())) {
            return parsed.toLocaleDateString('pt-BR');
        }
        return str;
    }

    function renderModalBalance(balance) {
        const balanceEl = document.getElementById('finance-modal-balance');
        if (!balanceEl) return;

        balanceEl.textContent = formatEuro(balance);
        balanceEl.classList.remove('finance-positive', 'finance-negative');
        balanceEl.classList.add(balance < 0 ? 'finance-negative' : 'finance-positive');
    }

    function renderTransactionHistory(transactions) {
        const listEl = document.getElementById('transaction-history');
        if (!listEl) return;

        if (!Array.isArray(transactions) || transactions.length === 0) {
            listEl.innerHTML = `
                <div class="empty-state compact">
                    <p>Nenhuma movimentação registrada.</p>
                </div>
            `;
            return;
        }

        const sorted = [...transactions].sort((a, b) => {
            const dA = a.transaction_date ? new Date(a.transaction_date).getTime() : 0;
            const dB = b.transaction_date ? new Date(b.transaction_date).getTime() : 0;
            if (dB !== dA) return dB - dA;
            const cA = a.created_at ? new Date(a.created_at).getTime() : 0;
            const cB = b.created_at ? new Date(b.created_at).getTime() : 0;
            if (cB !== cA) return cB - cA;
            return (Number(b.id) || 0) - (Number(a.id) || 0);
        });

        listEl.innerHTML = sorted
            .map((tx) => {
                const idAttr = escapeHtml(tx.id);
                const isExpense = tx.type === 'expense';
                const safeDesc = escapeHtml(tx.description || (isExpense ? 'Saída financeira' : 'Entrada financeira'));
                const dateLabel = formatTxDate(tx.transaction_date || tx.created_at);
                const typeBadge = isExpense ? '📉 Saída' : '📈 Entrada';
                const absVal = Math.abs(Number(tx.amount) || 0);
                const valueFormatted = isExpense
                    ? `-${formatEuro(absVal, { signedNegative: false })}`
                    : `+${formatEuro(absVal, { signedNegative: false })}`;
                const valueClass = isExpense ? 'expense' : 'income';

                return `
                    <div class="transaction-item" data-transaction-id="${idAttr}">
                        <div class="transaction-item-info">
                            <strong>${safeDesc}</strong>
                            <span>${typeBadge}${dateLabel ? ` • ${escapeHtml(dateLabel)}` : ''}</span>
                        </div>
                        <div style="display:flex;align-items:center;gap:8px;">
                            <span class="transaction-item-value ${valueClass}">${valueFormatted}</span>
                            <button type="button"
                                class="icon-button admin-only"
                                data-tx-action="delete"
                                data-id="${idAttr}"
                                title="Excluir movimentação"
                                aria-label="Excluir ${safeDesc}"
                                style="width:28px;height:28px;">
                                <i data-lucide="trash-2"></i>
                            </button>
                        </div>
                    </div>
                `;
            })
            .join('');
    }

    function render(state = {}) {
        const transactions = getTransactionsFromState(state);
        const totals = calculateTotals(transactions);

        renderModalBalance(totals.balance);
        renderTransactionHistory(transactions);

        if (window.FlamengoApp && typeof window.FlamengoApp.refreshIcons === 'function') {
            window.FlamengoApp.refreshIcons();
        }
    }

    function openModal() {
        if (window.FlamengoAuth && typeof window.FlamengoAuth.requireAdmin === 'function') {
            if (!window.FlamengoAuth.requireAdmin('gerenciar o caixa do Flamengo')) return;
        }

        const form = document.getElementById('transaction-form');
        if (form) form.reset();

        const dateInput = document.getElementById('transaction-date');
        if (dateInput && !dateInput.value) {
            dateInput.value = new Date().toISOString().slice(0, 10);
        }

        render();

        if (window.FlamengoApp && typeof window.FlamengoApp.openModal === 'function') {
            window.FlamengoApp.openModal('finance-modal');
        }
    }

    async function handleTransactionSubmit(event) {
        event.preventDefault();
        if (isSubmittingTx) return;

        if (window.FlamengoAuth && typeof window.FlamengoAuth.requireAdmin === 'function') {
            if (!window.FlamengoAuth.requireAdmin('registrar movimentações financeiras')) return;
        }

        const typeVal = (document.getElementById('transaction-type')?.value || 'income').trim();
        const descVal = (document.getElementById('transaction-description')?.value || '').trim();
        const rawAmount = Number(document.getElementById('transaction-amount')?.value);
        const dateVal = (document.getElementById('transaction-date')?.value || '').trim();

        if (!descVal || Number.isNaN(rawAmount) || rawAmount <= 0) {
            if (window.FlamengoApp && typeof window.FlamengoApp.showToast === 'function') {
                window.FlamengoApp.showToast('Preencha a descrição e um valor válido em euros.', 'warning');
            }
            return;
        }

        const seasonCode =
            window.FlamengoApp && typeof window.FlamengoApp.getCurrentSeasonCode === 'function'
                ? window.FlamengoApp.getCurrentSeasonCode()
                : 'S1';

        const payload = {
            type: typeVal === 'expense' ? 'expense' : 'income',
            description: descVal,
            amount: Math.abs(rawAmount),
            currency: 'EUR',
            transaction_date: dateVal || new Date().toISOString().slice(0, 10),
            season_code: seasonCode
        };

        isSubmittingTx = true;
        try {
            await FlamengoDB.createTransaction(payload);

            const form = document.getElementById('transaction-form');
            if (form) form.reset();
            const dateInput = document.getElementById('transaction-date');
            if (dateInput) dateInput.value = new Date().toISOString().slice(0, 10);

            if (window.FlamengoApp && typeof window.FlamengoApp.showToast === 'function') {
                const label = payload.type === 'expense' ? 'Saída' : 'Entrada';
                window.FlamengoApp.showToast(`${label} de ${formatEuro(payload.amount)} registrada!`, 'success');
            }

            if (window.FlamengoApp && typeof window.FlamengoApp.loadAllData === 'function') {
                await window.FlamengoApp.loadAllData({ silent: true });
            }
        } catch (err) {
            console.error('[FlamengoFinance] Erro ao registrar movimentação:', err);
            if (window.FlamengoApp && typeof window.FlamengoApp.showToast === 'function') {
                window.FlamengoApp.showToast('Erro ao salvar movimentação financeira.', 'error');
            }
        } finally {
            isSubmittingTx = false;
        }
    }

    function handleDeleteTransaction(txId) {
        if (busyTxId) return;

        if (window.FlamengoAuth && typeof window.FlamengoAuth.requireAdmin === 'function') {
            if (!window.FlamengoAuth.requireAdmin('excluir movimentações financeiras')) return;
        }

        const transactions = getTransactionsFromState();
        const tx = transactions.find((item) => String(item.id) === String(txId));
        const desc = tx ? tx.description : 'esta movimentação';

        const executeDelete = async () => {
            busyTxId = String(txId);
            try {
                await FlamengoDB.deleteTransaction(txId);
                if (window.FlamengoApp && typeof window.FlamengoApp.showToast === 'function') {
                    window.FlamengoApp.showToast(`Movimentação "${desc}" removida.`, 'success');
                }
                if (window.FlamengoApp && typeof window.FlamengoApp.loadAllData === 'function') {
                    await window.FlamengoApp.loadAllData({ silent: true });
                }
            } catch (err) {
                console.error('[FlamengoFinance] Erro ao excluir movimentação:', err);
                if (window.FlamengoApp && typeof window.FlamengoApp.showToast === 'function') {
                    window.FlamengoApp.showToast('Erro ao excluir movimentação.', 'error');
                }
            } finally {
                busyTxId = null;
            }
        };

        if (window.FlamengoApp && typeof window.FlamengoApp.confirmAction === 'function') {
            window.FlamengoApp.confirmAction(
                'Excluir movimentação',
                `Deseja realmente remover "${desc}" do caixa?`,
                executeDelete
            );
        } else {
            executeDelete();
        }
    }

    function bindEvents() {
        const form = document.getElementById('transaction-form');
        const historyEl = document.getElementById('transaction-history');

        if (form) {
            form.addEventListener('submit', handleTransactionSubmit);
        }

        if (historyEl) {
            historyEl.addEventListener('click', (e) => {
                const btn = e.target.closest('button[data-tx-action="delete"][data-id]');
                if (!btn) return;
                const txId = btn.getAttribute('data-id');
                handleDeleteTransaction(txId);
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
        openModal,
        formatEuro
    };
})();

window.FlamengoFinance = FlamengoFinance;