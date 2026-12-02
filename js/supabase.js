/* ==========================================================
   FLAMENGO TPS
   CAMADA DE CONEXÃO E DADOS EM TEMPO REAL (SUPABASE)
========================================================== */

const SUPABASE_CONFIG = {
    url: 'https://semgmyrqwfpsahrlobjr.supabase.co',
    publishableKey: 'sb_publishable_MwyvnaUglEUqgZaMDiTgmQ_ZqU9hmUy',
    storageBucket: 'trophies'
};

const FlamengoDB = (() => {
    const restBaseUrl = `${SUPABASE_CONFIG.url.replace(/\/+$/, '')}/rest/v1`;
    const storageBaseUrl = `${SUPABASE_CONFIG.url.replace(/\/+$/, '')}/storage/v1`;
    const realtimeWsUrl = `${SUPABASE_CONFIG.url.replace(/^http/i, 'ws').replace(/\/+$/, '')}/realtime/v1/websocket?apikey=${encodeURIComponent(SUPABASE_CONFIG.publishableKey)}&vsn=1.0.0`;

    function isJwtToken(key) {
        return typeof key === 'string' && key.split('.').length === 3 && key.startsWith('eyJ');
    }

    function buildBaseHeaders(includeJson = true) {
        const headers = {
            apikey: SUPABASE_CONFIG.publishableKey
        };

        if (isJwtToken(SUPABASE_CONFIG.publishableKey)) {
            headers.Authorization = `Bearer ${SUPABASE_CONFIG.publishableKey}`;
        }

        if (includeJson) {
            headers['Content-Type'] = 'application/json';
        }

        return headers;
    }

    const listeners = new Map();
    let ws = null;
    let heartbeatTimer = null;
    let reconnectTimer = null;
    let refCounter = 1;
    let isConnected = false;
    let isManualDisconnect = false;

    function nextRef() {
        refCounter += 1;
        return String(refCounter);
    }

    function setConnectionStatus(status, labelText) {
        const statusEl = document.getElementById('connection-status');
        if (!statusEl) return;

        statusEl.classList.remove('connected', 'disconnected');

        if (status) {
            statusEl.classList.add(status);
        }

        const spans = statusEl.querySelectorAll('span');
        const textEl = spans.length > 1 ? spans[spans.length - 1] : null;

        if (textEl && labelText) {
            textEl.textContent = labelText;
        }
    }

    function emit(eventName, payload) {
        const callbacks = listeners.get(eventName);
        if (!callbacks || callbacks.size === 0) return;

        callbacks.forEach((cb) => {
            try {
                cb(payload);
            } catch (err) {
                console.error(`[FlamengoDB] Erro no listener "${eventName}":`, err);
            }
        });
    }

    function on(eventName, callback) {
        if (!listeners.has(eventName)) {
            listeners.set(eventName, new Set());
        }

        listeners.get(eventName).add(callback);

        return () => off(eventName, callback);
    }

    function off(eventName, callback) {
        const callbacks = listeners.get(eventName);
        if (!callbacks) return;

        callbacks.delete(callback);
    }

    async function request(path, options = {}) {
        const {
            method = 'GET',
            body = undefined,
            params = null,
            prefer = null,
            customHeaders = {}
        } = options;

        let url = `${restBaseUrl}${path.startsWith('/') ? path : `/${path}`}`;

        if (params && typeof params === 'object') {
            const searchParams = new URLSearchParams();

            Object.entries(params).forEach(([key, value]) => {
                if (value !== undefined && value !== null && value !== '') {
                    searchParams.append(key, String(value));
                }
            });

            const queryString = searchParams.toString();

            if (queryString) {
                url += (url.includes('?') ? '&' : '?') + queryString;
            }
        }

        const headers = {
            ...buildBaseHeaders(body !== undefined),
            ...customHeaders
        };

        if (prefer) {
            headers.Prefer = prefer;
        }

        const fetchOptions = {
            method,
            headers
        };

        if (body !== undefined && method !== 'GET' && method !== 'HEAD') {
            fetchOptions.body = typeof body === 'string'
                ? body
                : JSON.stringify(body);
        }

        const response = await fetch(url, fetchOptions);

        if (!response.ok) {
            let errorMessage = `Erro HTTP ${response.status} (${response.statusText})`;

            try {
                const errJson = await response.json();
                errorMessage = errJson.message || errJson.details || errJson.hint || errorMessage;
            } catch (_) {
                // Ignora erro de parse em resposta vazia.
            }

            const error = new Error(errorMessage);
            error.status = response.status;

            throw error;
        }

        if (response.status === 204) {
            return null;
        }

        const rawText = await response.text();

        if (!rawText) {
            return null;
        }

        try {
            return JSON.parse(rawText);
        } catch (_) {
            return rawText;
        }
    }

    // ======================================================
    // OPERAÇÕES GENÉRICAS DE TABELA
    // ======================================================

    async function select(table, {
        select = '*',
        filters = {},
        order = null,
        limit = null,
        single = false
    } = {}) {
        const params = { select };

        Object.entries(filters).forEach(([column, filterSpec]) => {
            if (filterSpec === undefined || filterSpec === null) return;

            if (
                typeof filterSpec === 'object' &&
                filterSpec.op &&
                filterSpec.value !== undefined
            ) {
                params[column] = `${filterSpec.op}.${filterSpec.value}`;
            } else {
                params[column] = `eq.${filterSpec}`;
            }
        });

        if (order) {
            params.order = order;
        }

        if (limit) {
            params.limit = limit;
        }

        const headers = single
            ? { Accept: 'application/vnd.pgrst.object+json' }
            : {};

        return request(`/${table}`, {
            method: 'GET',
            params,
            customHeaders: headers
        });
    }

    async function insert(table, data, { returning = 'representation' } = {}) {
        return request(`/${table}`, {
            method: 'POST',
            body: data,
            prefer: `return=${returning}`
        });
    }

    async function update(table, id, data, {
        idColumn = 'id',
        returning = 'representation'
    } = {}) {
        return request(`/${table}`, {
            method: 'PATCH',
            params: {
                [idColumn]: `eq.${encodeURIComponent(id)}`
            },
            body: data,
            prefer: `return=${returning}`
        });
    }

    async function remove(table, id, { idColumn = 'id' } = {}) {
        return request(`/${table}`, {
            method: 'DELETE',
            params: {
                [idColumn]: `eq.${encodeURIComponent(id)}`
            },
            prefer: 'return=minimal'
        });
    }

    async function upsert(table, data, {
        onConflict = 'id',
        returning = 'representation'
    } = {}) {
        return request(`/${table}`, {
            method: 'POST',
            params: { on_conflict: onConflict },
            body: data,
            prefer: `resolution=merge-duplicates,return=${returning}`
        });
    }

    // ======================================================
    // MÉTODOS DO DOMÍNIO FLAMENGO TPS
    // ======================================================

    // 1. Configurações / Temporada Atual

    async function getClubSettings() {
        const rows = await select('club_settings', {
            select: '*',
            order: 'id.asc',
            limit: 1
        });

        return Array.isArray(rows) && rows.length > 0
            ? rows[0]
            : null;
    }

    async function updateClubSettings(patchData) {
        const current = await getClubSettings();

        if (current && current.id !== undefined) {
            const updated = await update('club_settings', current.id, {
                ...patchData,
                updated_at: new Date().toISOString()
            });

            return Array.isArray(updated) ? updated[0] : updated;
        }

        const inserted = await insert('club_settings', {
            club_name: 'Clube de Regatas do Flamengo',
            president_nick: 'Koee_annaa',
            modality: 'TPS Futebol de Rua',
            country: 'Brasil',
            founder: 'Dark',
            current_season: 'S1',
            ...patchData
        });

        return Array.isArray(inserted) ? inserted[0] : inserted;
    }

    // 2. Elenco / Jogadores

    async function getPlayers() {
        return select('players', {
            select: '*',
            order: 'shirt_number.asc'
        });
    }

    async function createPlayer(playerData) {
        const payload = {
            name: playerData.name,
            shirt_number: Number(playerData.shirt_number ?? playerData.number ?? 0),
            position: playerData.position,
            category: playerData.category || 'professional',
            games: Number(playerData.games ?? 0),
            goals: Number(playerData.goals ?? 0),
            assists: Number(playerData.assists ?? 0),
            status: playerData.status || 'active',
            season_code: playerData.season_code || null
        };

        const created = await insert('players', payload);

        return Array.isArray(created) ? created[0] : created;
    }

    async function updatePlayer(id, playerData) {
        const payload = {
            ...playerData,
            updated_at: new Date().toISOString()
        };

        if (payload.shirt_number !== undefined) {
            payload.shirt_number = Number(payload.shirt_number);
        }

        if (payload.games !== undefined) {
            payload.games = Number(payload.games);
        }

        if (payload.goals !== undefined) {
            payload.goals = Number(payload.goals);
        }

        if (payload.assists !== undefined) {
            payload.assists = Number(payload.assists);
        }

        const updated = await update('players', id, payload);

        return Array.isArray(updated) ? updated[0] : updated;
    }

    async function deletePlayer(id) {
        return remove('players', id);
    }

    // 3. Estatísticas Coletivas da Temporada

    async function getTeamStatistics(seasonCode = null) {
        const filters = seasonCode
            ? { season_code: seasonCode }
            : {};

        const rows = await select('team_statistics', {
            select: '*',
            filters,
            order: 'updated_at.desc',
            limit: 1
        });

        if (Array.isArray(rows) && rows.length > 0) {
            return rows[0];
        }

        if (seasonCode) {
            const fallback = await select('team_statistics', {
                select: '*',
                order: 'updated_at.desc',
                limit: 1
            });

            return Array.isArray(fallback) && fallback.length > 0
                ? fallback[0]
                : null;
        }

        return null;
    }

    async function saveTeamStatistics(statsData) {
        const seasonCode = statsData.season_code || 'S1';

        const existingRows = await select('team_statistics', {
            select: '*',
            filters: { season_code: seasonCode },
            limit: 1
        });

        const payload = {
            season_code: seasonCode,
            games_played: Number(statsData.games_played ?? statsData.games ?? 0),
            goals_scored: Number(statsData.goals_scored ?? 0),
            goals_conceded: Number(statsData.goals_conceded ?? 0),
            updated_at: new Date().toISOString()
        };

        if (Array.isArray(existingRows) && existingRows.length > 0) {
            const updated = await update(
                'team_statistics',
                existingRows[0].id,
                payload
            );

            return Array.isArray(updated) ? updated[0] : updated;
        }

        const inserted = await insert('team_statistics', payload);

        return Array.isArray(inserted) ? inserted[0] : inserted;
    }

    // 4. Financeiro (tabela: transactions, moeda: EUR)

    async function getTransactions() {
        return select('transactions', {
            select: '*',
            order: 'transaction_date.desc'
        });
    }

    async function createTransaction(txData) {
        const payload = {
            type: txData.type,
            description: txData.description,
            amount: Math.abs(Number(txData.amount)),
            currency: 'EUR',
            transaction_date: txData.transaction_date || new Date().toISOString().slice(0, 10),
            season_code: txData.season_code || null
        };

        const created = await insert('transactions', payload);

        return Array.isArray(created) ? created[0] : created;
    }

    async function deleteTransaction(id) {
        return remove('transactions', id);
    }

    // 5. Temporadas e Competições

    async function getSeasons() {
        return select('seasons', {
            select: '*',
            order: 'created_at.desc'
        });
    }

    async function createSeason(seasonData) {
        const payload = {
            code: seasonData.code,
            name: seasonData.name || `Temporada ${seasonData.code}`,
            status: seasonData.status || 'active',
            result_type: seasonData.result_type || 'other',
            summary: seasonData.summary || '',
            top_scorer: seasonData.top_scorer || null,
            top_assister: seasonData.top_assister || null,
            best_goalkeeper: seasonData.best_goalkeeper || null,
            snapshot: seasonData.snapshot || null,
            finished_at: seasonData.finished_at || null
        };

        const created = await insert('seasons', payload);

        return Array.isArray(created) ? created[0] : created;
    }

    async function updateSeason(id, seasonData) {
        const updated = await update('seasons', id, {
            ...seasonData,
            updated_at: new Date().toISOString()
        });

        return Array.isArray(updated) ? updated[0] : updated;
    }

    async function getCompetitions(seasonCode = null) {
        const filters = seasonCode
            ? { season_code: seasonCode }
            : {};

        return select('competitions', {
            select: '*',
            filters,
            order: 'created_at.asc'
        });
    }

    async function createCompetition(compData) {
        const payload = {
            season_code: compData.season_code,
            name: compData.name,
            result: compData.result || 'other',
            summary: compData.summary || ''
        };

        const created = await insert('competitions', payload);

        return Array.isArray(created) ? created[0] : created;
    }

    async function updateCompetition(id, compData) {
        const updated = await update('competitions', id, {
            ...compData,
            updated_at: new Date().toISOString()
        });

        return Array.isArray(updated) ? updated[0] : updated;
    }

    async function deleteCompetition(id) {
        return remove('competitions', id);
    }

    // 6. Sala de Troféus

    async function getTrophies() {
        return select('trophies', {
            select: '*',
            order: 'created_at.asc'
        });
    }

    async function createTrophy(trophyData) {
        const payload = {
            competition_name: trophyData.competition_name,
            image_url: trophyData.image_url || null,
            titles_count: Number(trophyData.titles_count ?? 1),
            seasons_won: trophyData.seasons_won || ''
        };

        const created = await insert('trophies', payload);

        return Array.isArray(created) ? created[0] : created;
    }

    async function updateTrophy(id, trophyData) {
        const payload = {
            ...trophyData,
            updated_at: new Date().toISOString()
        };

        if (payload.titles_count !== undefined) {
            payload.titles_count = Number(payload.titles_count);
        }

        const updated = await update('trophies', id, payload);

        return Array.isArray(updated) ? updated[0] : updated;
    }

    async function deleteTrophy(id) {
        return remove('trophies', id);
    }

    // ======================================================
    // UPLOAD DE IMAGEM DE TROFÉU
    // ======================================================

    function fileToDataUrl(file) {
        return new Promise((resolve, reject) => {
            const reader = new FileReader();

            reader.onload = () => resolve(reader.result);

            reader.onerror = () => {
                reject(new Error('Falha ao ler o arquivo de imagem.'));
            };

            reader.readAsDataURL(file);
        });
    }

    async function uploadTrophyImage(file) {
        if (!file) return null;

        const ext = (file.name.split('.').pop() || 'png')
            .toLowerCase()
            .replace(/[^a-z0-9]/g, '');

        const fileName = `trophy-${Date.now()}-${Math.random().toString(36).slice(2, 8)}.${ext || 'png'}`;

        const uploadUrl = `${storageBaseUrl}/object/${encodeURIComponent(SUPABASE_CONFIG.storageBucket)}/${encodeURIComponent(fileName)}`;

        try {
            const headers = {
                ...buildBaseHeaders(false),
                'Content-Type': file.type || 'application/octet-stream',
                'x-upsert': 'true'
            };

            const res = await fetch(uploadUrl, {
                method: 'POST',
                headers,
                body: file
            });

            if (res.ok) {
                return `${storageBaseUrl}/object/public/${encodeURIComponent(SUPABASE_CONFIG.storageBucket)}/${encodeURIComponent(fileName)}`;
            }

            const errorText = await res.text();

            console.error(
                '[FlamengoDB] Erro no upload:',
                res.status,
                errorText
            );
        } catch (err) {
            console.warn(
                '[FlamengoDB] Storage indisponível, usando fallback em Data URL:',
                err
            );
        }

        return fileToDataUrl(file);
    }

    // ======================================================
    // REALTIME (WEBSOCKET + POLLING DE SEGURANÇA)
    // ======================================================

    const watchedTables = [
        'club_settings',
        'players',
        'team_statistics',
        'transactions',
        'seasons',
        'competitions',
        'trophies'
    ];

    function startHeartbeat() {
        stopHeartbeat();

        heartbeatTimer = setInterval(() => {
            if (ws && ws.readyState === WebSocket.OPEN) {
                ws.send(JSON.stringify({
                    topic: 'phoenix',
                    event: 'heartbeat',
                    payload: {},
                    ref: nextRef()
                }));
            }
        }, 25000);
    }

    function stopHeartbeat() {
        if (heartbeatTimer) {
            clearInterval(heartbeatTimer);
            heartbeatTimer = null;
        }
    }

    function subscribeRealtimeTables() {
        if (!ws || ws.readyState !== WebSocket.OPEN) return;

        watchedTables.forEach((table) => {
            const joinRef = nextRef();

            ws.send(JSON.stringify({
                topic: `realtime:public:${table}`,
                event: 'phx_join',
                payload: {
                    config: {
                        broadcast: {
                            ack: false,
                            self: false
                        },
                        presence: {
                            key: ''
                        },
                        postgres_changes: [
                            {
                                event: '*',
                                schema: 'public',
                                table
                            }
                        ]
                    }
                },
                ref: joinRef
            }));
        });
    }

    function connectRealtime() {
        if (typeof WebSocket === 'undefined') return;

        isManualDisconnect = false;

        if (reconnectTimer) {
            clearTimeout(reconnectTimer);
            reconnectTimer = null;
        }

        try {
            ws = new WebSocket(realtimeWsUrl);

            ws.onopen = () => {
                isConnected = true;

                setConnectionStatus(
                    'connected',
                    'Online • Tempo real'
                );

                startHeartbeat();
                subscribeRealtimeTables();

                emit('connection', {
                    connected: true
                });
            };

            ws.onmessage = (event) => {
                try {
                    const msg = JSON.parse(event.data);

                    if (msg.event === 'postgres_changes' && msg.payload) {
                        const changeData = msg.payload.data || msg.payload;

                        const tableName = changeData.table ||
                            (msg.topic || '').replace('realtime:public:', '');

                        const eventType = changeData.type || 'UPDATE';

                        emit('change', {
                            table: tableName,
                            type: eventType,
                            record: changeData.record || null,
                            old_record: changeData.old_record || null
                        });

                        if (tableName) {
                            emit(`table:${tableName}`, {
                                type: eventType,
                                record: changeData.record || null,
                                old_record: changeData.old_record || null
                            });
                        }
                    }
                } catch (err) {
                    console.error(
                        '[FlamengoDB] Falha ao processar mensagem Realtime:',
                        err
                    );
                }
            };

            ws.onerror = () => {
                // onclose fará o tratamento de reconexão.
            };

            ws.onclose = () => {
                isConnected = false;

                stopHeartbeat();

                setConnectionStatus(
                    'disconnected',
                    'Reconectando...'
                );

                emit('connection', {
                    connected: false
                });

                if (!isManualDisconnect) {
                    reconnectTimer = setTimeout(() => {
                        connectRealtime();
                    }, 4000);
                }
            };
        } catch (err) {
            console.warn(
                '[FlamengoDB] WebSocket indisponível:',
                err
            );

            setConnectionStatus(
                'disconnected',
                'Modo offline'
            );
        }
    }

    function disconnectRealtime() {
        isManualDisconnect = true;

        stopHeartbeat();

        if (reconnectTimer) {
            clearTimeout(reconnectTimer);
            reconnectTimer = null;
        }

        if (ws) {
            ws.close();
            ws = null;
        }
    }

    async function checkConnection() {
        try {
            await select('club_settings', {
                select: 'id',
                limit: 1
            });

            setConnectionStatus(
                'connected',
                isConnected ? 'Online • Tempo real' : 'Conectado'
            );

            return true;
        } catch (err) {
            console.error(
                '[FlamengoDB] Falha ao conectar ao Supabase:',
                err
            );

            setConnectionStatus(
                'disconnected',
                'Sem conexão'
            );

            return false;
        }
    }

    // ======================================================
    // EXPORTAÇÃO DOS MÉTODOS
    // ======================================================

    return {
        config: SUPABASE_CONFIG,

        request,
        select,
        insert,
        update,
        remove,
        upsert,

        on,
        off,

        checkConnection,
        connectRealtime,
        disconnectRealtime,

        // Configurações
        getClubSettings,
        updateClubSettings,

        // Jogadores
        getPlayers,
        createPlayer,
        updatePlayer,
        deletePlayer,

        // Estatísticas
        getTeamStatistics,
        saveTeamStatistics,

        // Financeiro
        getTransactions,
        createTransaction,
        deleteTransaction,

        // Temporadas
        getSeasons,
        createSeason,
        updateSeason,

        // Competições
        getCompetitions,
        createCompetition,
        updateCompetition,
        deleteCompetition,

        // Troféus
        getTrophies,
        createTrophy,
        updateTrophy,
        deleteTrophy,

        // Upload
        uploadTrophyImage
    };
})();

window.FlamengoDB = FlamengoDB;