/* ==========================================================
   FLAMENGO TPS
   AUTENTICAÇÃO E CONTROLE ADMINISTRATIVO (LEMOS / 1234)
========================================================== */

const FlamengoAuth = (() => {
    const SESSION_STORAGE_KEY = 'flamengo_tps_admin_session_v1';
    const AUTHORIZED_USER = 'Lemos';
    const AUTHORIZED_PASS = '1234';

    const listeners = new Set();
    let isAdmin = false;
    let adminUser = null;

    function notify() {
        const state = getSession();
        listeners.forEach((cb) => {
            try {
                cb(state);
            } catch (err) {
                console.error('[FlamengoAuth] Erro no listener:', err);
            }
        });
    }

    function onChange(callback) {
        listeners.add(callback);
        return () => listeners.delete(callback);
    }

    function applyAdminUI() {
        document.body.classList.toggle('is-admin', isAdmin);

        const labelText = isAdmin ? `Admin: ${adminUser || AUTHORIZED_USER} (Sair)` : 'Acesso administrativo';
        const titleText = isAdmin ? 'Encerrar sessão administrativa' : 'Acesso administrativo';

        const sidebarBtn = document.getElementById('admin-access-button');
        if (sidebarBtn) {
            const span = sidebarBtn.querySelector('span');
            if (span) span.textContent = labelText;
            sidebarBtn.title = titleText;
            sidebarBtn.classList.toggle('authenticated', isAdmin);
        }

        const mobileBtn = document.getElementById('mobile-admin-button');
        if (mobileBtn) {
            const textNode = Array.from(mobileBtn.childNodes).find(
                (n) => n.nodeType === Node.TEXT_NODE && n.textContent.trim().length > 0
            );
            if (textNode) {
                textNode.textContent = ` ${labelText}`;
            } else if (mobileBtn.lastChild) {
                mobileBtn.lastChild.textContent = labelText;
            }
            mobileBtn.title = titleText;
            mobileBtn.classList.toggle('authenticated', isAdmin);
        }

        const topbarBtn = document.getElementById('topbar-admin-button');
        if (topbarBtn) {
            topbarBtn.title = isAdmin ? `Sessão ativa (${adminUser || AUTHORIZED_USER}) - Clique para sair` : 'Acesso administrativo';
            topbarBtn.classList.toggle('authenticated', isAdmin);
        }

        if (window.lucide && typeof window.lucide.createIcons === 'function') {
            window.lucide.createIcons();
        }
    }

    function saveSession() {
        try {
            if (isAdmin) {
                sessionStorage.setItem(SESSION_STORAGE_KEY, JSON.stringify({
                    user: adminUser || AUTHORIZED_USER,
                    loggedAt: Date.now()
                }));
            } else {
                sessionStorage.removeItem(SESSION_STORAGE_KEY);
            }
        } catch (_) {
            // ignora erro de storage bloqueado
        }
    }

    function restoreSession() {
        try {
            const raw = sessionStorage.getItem(SESSION_STORAGE_KEY);
            if (!raw) {
                isAdmin = false;
                adminUser = null;
                applyAdminUI();
                return false;
            }
            const parsed = JSON.parse(raw);
            if (parsed && parsed.user === AUTHORIZED_USER && typeof parsed.loggedAt === 'number') {
                isAdmin = true;
                adminUser = AUTHORIZED_USER;
                applyAdminUI();
                return true;
            }
        } catch (_) {
            // ignora JSON inválido
        }
        isAdmin = false;
        adminUser = null;
        applyAdminUI();
        return false;
    }

    function getSession() {
        return {
            isAdmin,
            user: isAdmin ? adminUser : null
        };
    }

    function requireAdmin(actionLabel = 'realizar esta ação') {
        if (isAdmin) return true;
        if (window.FlamengoApp && typeof window.FlamengoApp.showToast === 'function') {
            window.FlamengoApp.showToast(`Apenas o Lemos pode ${actionLabel}.`, 'warning');
        }
        openLoginModal();
        return false;
    }

    function setErrorMessage(message) {
        const errorEl = document.getElementById('admin-login-error');
        if (!errorEl) return;
        errorEl.textContent = message || '';
    }

    function openLoginModal() {
        const modal = document.getElementById('admin-login-modal');
        const form = document.getElementById('admin-login-form');
        const userInput = document.getElementById('admin-username');
        const passInput = document.getElementById('admin-password');

        setErrorMessage('');
        if (form) form.reset();
        if (passInput) passInput.type = 'password';

        if (window.FlamengoApp && typeof window.FlamengoApp.openModal === 'function') {
            window.FlamengoApp.openModal('admin-login-modal');
        } else if (modal) {
            modal.classList.add('active');
            modal.setAttribute('aria-hidden', 'false');
            document.body.classList.add('modal-open');
        }

        setTimeout(() => {
            if (userInput) userInput.focus();
        }, 120);
    }

    function closeLoginModal() {
        setErrorMessage('');
        if (window.FlamengoApp && typeof window.FlamengoApp.closeModal === 'function') {
            window.FlamengoApp.closeModal('admin-login-modal');
        } else {
            const modal = document.getElementById('admin-login-modal');
            if (modal) {
                modal.classList.remove('active');
                modal.setAttribute('aria-hidden', 'true');
                document.body.classList.remove('modal-open');
            }
        }
    }

    function login(username, password) {
        const cleanUser = String(username || '').trim();
        const cleanPass = String(password || '');

        if (cleanUser === AUTHORIZED_USER && cleanPass === AUTHORIZED_PASS) {
            isAdmin = true;
            adminUser = AUTHORIZED_USER;
            saveSession();
            applyAdminUI();
            closeLoginModal();
            notify();

            if (window.FlamengoApp && typeof window.FlamengoApp.showToast === 'function') {
                window.FlamengoApp.showToast('Bem-vindo, Lemos! Modo administrador ativado.', 'success');
            }
            return { ok: true };
        }

        const msg = 'Credenciais inválidas. Acesso exclusivo do administrador.';
        setErrorMessage(msg);
        return { ok: false, error: msg };
    }

    function logout() {
        isAdmin = false;
        adminUser = null;
        saveSession();
        applyAdminUI();
        notify();

        if (window.FlamengoApp && typeof window.FlamengoApp.showToast === 'function') {
            window.FlamengoApp.showToast('Sessão administrativa encerrada.', 'success');
        }
    }

    function handleAccessButtonClick(event) {
        if (event) event.preventDefault();
        if (isAdmin) {
            if (window.FlamengoApp && typeof window.FlamengoApp.confirmAction === 'function') {
                window.FlamengoApp.confirmAction(
                    'Sair da administração',
                    'Deseja encerrar sua sessão administrativa?',
                    () => logout()
                );
            } else {
                logout();
            }
        } else {
            openLoginModal();
        }
    }

    function bindEvents() {
        const sidebarBtn = document.getElementById('admin-access-button');
        const topbarBtn = document.getElementById('topbar-admin-button');
        const mobileBtn = document.getElementById('mobile-admin-button');
        const loginForm = document.getElementById('admin-login-form');
        const togglePassBtn = document.getElementById('toggle-admin-password');
        const passInput = document.getElementById('admin-password');
        const userInput = document.getElementById('admin-username');

        if (sidebarBtn) {
            sidebarBtn.addEventListener('click', handleAccessButtonClick);
        }

        if (topbarBtn) {
            topbarBtn.addEventListener('click', handleAccessButtonClick);
        }

        if (mobileBtn) {
            mobileBtn.addEventListener('click', (e) => {
                if (window.FlamengoApp && typeof window.FlamengoApp.closeMobileMenu === 'function') {
                    window.FlamengoApp.closeMobileMenu();
                }
                handleAccessButtonClick(e);
            });
        }

        if (togglePassBtn && passInput) {
            togglePassBtn.addEventListener('click', () => {
                const isHidden = passInput.type === 'password';
                passInput.type = isHidden ? 'text' : 'password';
                const icon = togglePassBtn.querySelector('i, svg');
                if (icon) {
                    icon.setAttribute('data-lucide', isHidden ? 'eye-off' : 'eye');
                    if (window.lucide && typeof window.lucide.createIcons === 'function') {
                        window.lucide.createIcons();
                    }
                }
            });
        }

        if (userInput) {
            userInput.addEventListener('input', () => setErrorMessage(''));
        }

        if (passInput) {
            passInput.addEventListener('input', () => setErrorMessage(''));
        }

        if (loginForm) {
            loginForm.addEventListener('submit', (e) => {
                e.preventDefault();
                const usernameVal = userInput ? userInput.value : '';
                const passwordVal = passInput ? passInput.value : '';
                login(usernameVal, passwordVal);
            });
        }
    }

    function init() {
        restoreSession();
        bindEvents();
    }

    if (document.readyState === 'loading') {
        document.addEventListener('DOMContentLoaded', init);
    } else {
        init();
    }

    return {
        init,
        getSession,
        isAdmin: () => isAdmin,
        requireAdmin,
        openLoginModal,
        closeLoginModal,
        login,
        logout,
        onChange
    };
})();

window.FlamengoAuth = FlamengoAuth;