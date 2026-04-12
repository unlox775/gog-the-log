// Telemetry System - The Observer
// Logs cross-module communication, state transitions, and debug metrics.

class TelemetrySystem {
    constructor() {
        this.version = '2.1.0';
        this.logs = [];
        this.maxLogs = 3000; // in-memory cap for current session
        this.listeners = [];
        this.configListeners = [];
        this.enabled = true;
        this.logLevel = 'info';
        this.levelWeights = { debug: 10, info: 20, warn: 30, error: 40 };
        this.typeSettings = {
            call: true,
            event: true,
            state: true,
            metric: true,
            error: true
        };
        this.moduleSettings = new Map();
        this.knownModules = new Set();

        this.storageKey = 'tyrian.telemetry.sessions.v2';
        this.maxSessions = 20;
        this.persistDebounceMs = 500;
        this.persistTimer = null;
        this.entryId = 1;

        this.restoreConfigFromLatestSession();
        this.startSession({
            reason: 'constructor',
            build: this.getBuildMarker(),
            userAgent: navigator.userAgent
        });
    }

    startSession(meta = {}) {
        this.sessionId = this.generateSessionId();
        this.sessionStartedAt = new Date().toISOString();
        this.startTime = Date.now();
        this.logs = [];
        this.entryId = 1;
        this.sessionMeta = {
            ...meta,
            startedAt: this.sessionStartedAt,
            sessionId: this.sessionId
        };
        this.notifyConfigListeners();
        this.queuePersist(true);
    }

    getCurrentSessionId() {
        return this.sessionId;
    }

    generateSessionId() {
        const rand = Math.random().toString(36).slice(2, 10);
        return `session_${Date.now()}_${rand}`;
    }

    getBuildMarker() {
        try {
            return window.__tyrianBuild || null;
        } catch (_err) {
            return null;
        }
    }

    restoreConfigFromLatestSession() {
        const sessions = this.getStoredSessions();
        if (!sessions.length) return;
        const latest = sessions
            .slice()
            .sort((a, b) => String(b.updatedAt || b.startedAt).localeCompare(String(a.updatedAt || a.startedAt)))[0];
        const config = latest?.config;
        if (!config) return;

        if (typeof config.enabled === 'boolean') {
            this.enabled = config.enabled;
        }
        if (config.logLevel && this.levelWeights[config.logLevel]) {
            this.logLevel = config.logLevel;
        }
        if (config.typeSettings && typeof config.typeSettings === 'object') {
            Object.keys(this.typeSettings).forEach(type => {
                if (type in config.typeSettings) {
                    this.typeSettings[type] = !!config.typeSettings[type];
                }
            });
        }
        if (config.moduleSettings && typeof config.moduleSettings === 'object') {
            Object.keys(config.moduleSettings).forEach(moduleName => {
                this.moduleSettings.set(moduleName, !!config.moduleSettings[moduleName]);
                this.knownModules.add(moduleName);
            });
        }
    }

    registerModule(moduleName) {
        if (!moduleName) return;
        this.knownModules.add(moduleName);
        if (!this.moduleSettings.has(moduleName)) {
            this.moduleSettings.set(moduleName, true);
            this.notifyConfigListeners();
        }
    }

    getKnownModules() {
        const names = new Set([...this.knownModules, ...this.moduleSettings.keys()]);
        return [...names].sort();
    }

    setModuleEnabled(moduleName, enabled) {
        if (!moduleName) return;
        this.moduleSettings.set(moduleName, !!enabled);
        this.knownModules.add(moduleName);
        this.queuePersist();
        this.notifyConfigListeners();
    }

    isModuleEnabled(moduleName) {
        if (!moduleName) return true;
        if (!this.moduleSettings.has(moduleName)) return true;
        return !!this.moduleSettings.get(moduleName);
    }

    getModuleSettings() {
        const out = {};
        for (const name of this.getKnownModules()) {
            out[name] = this.isModuleEnabled(name);
        }
        return out;
    }

    setTypeEnabled(type, enabled) {
        if (!(type in this.typeSettings)) return;
        this.typeSettings[type] = !!enabled;
        this.queuePersist();
        this.notifyConfigListeners();
    }

    getTypeSettings() {
        return { ...this.typeSettings };
    }

    setLogLevel(level) {
        if (!(level in this.levelWeights)) return;
        this.logLevel = level;
        this.queuePersist();
        this.notifyConfigListeners();
    }

    setEnabled(enabled) {
        this.enabled = !!enabled;
        this.queuePersist();
        this.notifyConfigListeners();
    }

    shouldLog(moduleName, type, severity) {
        if (!this.enabled) return false;
        if (!this.typeSettings[type]) return false;
        this.registerModule(moduleName);
        if (!this.isModuleEnabled(moduleName)) return false;

        const sev = severity || 'info';
        const sevWeight = this.levelWeights[sev] ?? this.levelWeights.info;
        const threshold = this.levelWeights[this.logLevel] ?? this.levelWeights.info;
        return sevWeight >= threshold;
    }

    buildBaseEntry(type, moduleName, severity = 'info') {
        return {
            id: `log_${this.entryId++}`,
            sessionId: this.sessionId,
            timestamp: Date.now() - this.startTime,
            type,
            module: moduleName || 'Unknown',
            severity,
            time: new Date().toISOString()
        };
    }

    logCall(fromModule, toModule, method, data = null, result = null, options = {}) {
        const source = fromModule || 'Unknown';
        const severity = options.severity || 'debug';
        if (!this.shouldLog(source, 'call', severity)) return;

        const logEntry = {
            ...this.buildBaseEntry('call', source, severity),
            from: source,
            to: toModule || 'Unknown',
            method: method || 'unknownMethod',
            action: `${toModule || 'Unknown'}.${method || 'unknownMethod'}`,
            data: this.serializeData(data),
            result: this.serializeData(result),
            summary: `${source} -> ${toModule || 'Unknown'}.${method || 'unknownMethod'}`
        };

        this.addLog(logEntry, !!options.persistImmediately);
    }

    logEvent(eventType, source, data = null, options = {}) {
        const moduleName = source || 'Unknown';
        const severity = options.severity || 'info';
        if (!this.shouldLog(moduleName, 'event', severity)) return;

        const logEntry = {
            ...this.buildBaseEntry('event', moduleName, severity),
            eventType: eventType || 'unknown_event',
            source: moduleName,
            action: eventType || 'unknown_event',
            data: this.serializeData(data),
            summary: `${moduleName}:${eventType || 'unknown_event'}`
        };

        this.addLog(logEntry, !!options.persistImmediately);
    }

    logStateChange(moduleName, stateName, oldValue, newValue, trigger = '', options = {}) {
        const severity = options.severity || 'info';
        if (!this.shouldLog(moduleName, 'state', severity)) return;

        const logEntry = {
            ...this.buildBaseEntry('state', moduleName || 'Unknown', severity),
            action: `state:${stateName}`,
            stateName,
            oldValue: this.serializeData(oldValue),
            newValue: this.serializeData(newValue),
            trigger,
            summary: `${moduleName}.${stateName}: ${oldValue} -> ${newValue}`
        };

        this.addLog(logEntry, !!options.persistImmediately);
    }

    logMetric(moduleName, metricName, value, data = null, options = {}) {
        const severity = options.severity || 'debug';
        if (!this.shouldLog(moduleName, 'metric', severity)) return;

        const logEntry = {
            ...this.buildBaseEntry('metric', moduleName || 'Unknown', severity),
            action: `metric:${metricName}`,
            metricName,
            value: this.serializeData(value),
            data: this.serializeData(data),
            summary: `${moduleName}.${metricName}=${typeof value === 'number' ? value.toFixed(2) : value}`
        };

        this.addLog(logEntry, !!options.persistImmediately);
    }

    logError(source, error, data = null, options = {}) {
        const moduleName = source || 'Unknown';
        const severity = 'error';
        if (!this.shouldLog(moduleName, 'error', severity)) return;

        const logEntry = {
            ...this.buildBaseEntry('error', moduleName, severity),
            source: moduleName,
            action: 'error',
            error: error instanceof Error ? error.message : String(error),
            stack: error instanceof Error ? error.stack : null,
            data: this.serializeData(data),
            summary: `${moduleName} error: ${error instanceof Error ? error.message : String(error)}`
        };

        this.addLog(logEntry, !!options.persistImmediately);
    }

    addLog(logEntry, persistImmediately = false) {
        this.logs.push(logEntry);

        if (this.logs.length > this.maxLogs) {
            this.logs.shift();
        }

        this.listeners.forEach(listener => {
            try {
                listener(logEntry);
            } catch (e) {
                console.error('Telemetry listener error:', e);
            }
        });

        this.queuePersist(persistImmediately);
    }

    queuePersist(immediate = false) {
        if (immediate) {
            this.persistNow();
            return;
        }
        if (this.persistTimer) return;
        this.persistTimer = setTimeout(() => {
            this.persistTimer = null;
            this.persistNow();
        }, this.persistDebounceMs);
    }

    persistNow() {
        const sessions = this.getStoredSessions().filter(s => s.id !== this.sessionId);
        sessions.unshift(this.getCurrentSessionRecord());
        const trimmed = sessions.slice(0, this.maxSessions);
        this.writeStoredSessions(trimmed);
    }

    getCurrentSessionRecord() {
        return {
            id: this.sessionId,
            startedAt: this.sessionStartedAt,
            updatedAt: new Date().toISOString(),
            version: this.version,
            config: {
                enabled: this.enabled,
                logLevel: this.logLevel,
                typeSettings: this.getTypeSettings(),
                moduleSettings: this.getModuleSettings()
            },
            meta: this.sessionMeta,
            totalLogs: this.logs.length,
            logs: this.logs
        };
    }

    getStoredSessions() {
        try {
            const raw = localStorage.getItem(this.storageKey);
            if (!raw) return [];
            const parsed = JSON.parse(raw);
            return Array.isArray(parsed) ? parsed : [];
        } catch (_err) {
            return [];
        }
    }

    writeStoredSessions(sessions) {
        try {
            localStorage.setItem(this.storageKey, JSON.stringify(sessions));
        } catch (_err) {
            // Best-effort fallback: keep fewer sessions/logs if quota is exceeded.
            try {
                const reduced = sessions.slice(0, 5).map(session => ({
                    ...session,
                    logs: (session.logs || []).slice(-500),
                    totalLogs: Math.min(session.totalLogs || 0, 500)
                }));
                localStorage.setItem(this.storageKey, JSON.stringify(reduced));
            } catch (_innerErr) {
                // Do nothing if storage is unavailable.
            }
        }
    }

    getSessionSummaries() {
        const sessions = this.getStoredSessions().map(session => ({
            id: session.id,
            startedAt: session.startedAt,
            updatedAt: session.updatedAt,
            totalLogs: session.totalLogs || (session.logs ? session.logs.length : 0),
            enabled: session.config?.enabled ?? true,
            logLevel: session.config?.logLevel ?? 'info',
            build: session.meta?.build || null
        }));
        return sessions.sort((a, b) => String(b.updatedAt).localeCompare(String(a.updatedAt)));
    }

    getSessionLogs(sessionId) {
        if (!sessionId || sessionId === this.sessionId) {
            return [...this.logs];
        }
        const session = this.getStoredSessions().find(s => s.id === sessionId);
        return session && Array.isArray(session.logs) ? [...session.logs] : [];
    }

    clearSession(sessionId) {
        if (!sessionId) return;
        if (sessionId === this.sessionId) {
            this.clearLogs();
            return;
        }
        const sessions = this.getStoredSessions().filter(s => s.id !== sessionId);
        this.writeStoredSessions(sessions);
    }

    clearAllSessions() {
        this.writeStoredSessions([]);
        this.queuePersist(true);
    }

    getConfigSnapshot() {
        return {
            enabled: this.enabled,
            logLevel: this.logLevel,
            typeSettings: this.getTypeSettings(),
            moduleSettings: this.getModuleSettings()
        };
    }

    serializeData(data) {
        if (data === null || data === undefined) return null;

        try {
            if (typeof data === 'function') {
                return `[Function: ${data.name || 'anonymous'}]`;
            }
            if (typeof data !== 'object') return data;

            const serialized = JSON.stringify(data, (key, value) => {
                if (typeof value === 'function') {
                    return `[Function: ${value.name || 'anonymous'}]`;
                }
                if (value instanceof Error) {
                    return { message: value.message, stack: value.stack };
                }
                if (typeof value === 'string' && value.length > 300) {
                    return value.substring(0, 300) + '...';
                }
                return value;
            });

            if (serialized.length > 1500) {
                return {
                    _truncated: true,
                    byteLength: serialized.length,
                    preview: serialized.substring(0, 1500) + '...'
                };
            }
            return JSON.parse(serialized);
        } catch (e) {
            return `[Serialization Error: ${e.message}]`;
        }
    }

    subscribe(callback) {
        this.listeners.push(callback);
        return () => {
            const index = this.listeners.indexOf(callback);
            if (index > -1) this.listeners.splice(index, 1);
        };
    }

    subscribeConfig(callback) {
        this.configListeners.push(callback);
        return () => {
            const index = this.configListeners.indexOf(callback);
            if (index > -1) this.configListeners.splice(index, 1);
        };
    }

    notifyConfigListeners() {
        this.configListeners.forEach(listener => {
            try {
                listener({
                    enabled: this.enabled,
                    logLevel: this.logLevel,
                    moduleSettings: this.getModuleSettings(),
                    typeSettings: this.getTypeSettings()
                });
            } catch (_err) {
                // Keep config listener failures isolated.
            }
        });
    }

    getLogs() {
        return [...this.logs];
    }

    getFilteredLogs(filter = {}) {
        const sourceLogs = filter.sessionId ? this.getSessionLogs(filter.sessionId) : this.logs;
        const search = filter.search ? String(filter.search).toLowerCase() : '';

        let filtered = sourceLogs.filter(log => {
            if (filter.type && filter.type !== 'all' && log.type !== filter.type) return false;
            if (filter.module && filter.module !== 'all' && log.module !== filter.module && log.source !== filter.module && log.from !== filter.module) return false;
            if (filter.source && log.source !== filter.source) return false;
            if (filter.from && log.from !== filter.from) return false;
            if (filter.to && log.to !== filter.to) return false;
            if (filter.severity && filter.severity !== 'all' && log.severity !== filter.severity) return false;
            if (search) {
                const blob = JSON.stringify(log).toLowerCase();
                if (!blob.includes(search)) return false;
            }
            return true;
        });

        if (typeof filter.headLimit === 'number') {
            filtered = filtered.slice(0, Math.max(0, filter.headLimit));
        }
        return filtered;
    }

    clearLogs() {
        this.logs = [];
        this.startTime = Date.now();
        this.entryId = 1;
        this.queuePersist(true);
    }

    exportLogs(sessionId = this.sessionId) {
        const logs = this.getSessionLogs(sessionId);
        const sessionSummary = this.getSessionSummaries().find(s => s.id === sessionId) || {
            id: sessionId,
            startedAt: this.sessionStartedAt,
            updatedAt: new Date().toISOString(),
            totalLogs: logs.length
        };
        return JSON.stringify({
            exportedAt: new Date().toISOString(),
            session: sessionSummary,
            logs
        }, null, 2);
    }

    exportCompact(options = {}) {
        const sessionId = options.sessionId || this.sessionId;
        const filter = options.filter || {};
        const logs = this.getFilteredLogs({ ...filter, sessionId });
        const headLimit = options.headLimit || 200;
        const trimmed = logs.slice(-headLimit);

        const summary = {
            exportedAt: new Date().toISOString(),
            sessionId,
            logCount: logs.length,
            shownCount: trimmed.length,
            enabled: this.enabled,
            logLevel: this.logLevel,
            moduleSettings: this.getModuleSettings(),
            typeSettings: this.getTypeSettings(),
            warnings: logs.filter(l => l.severity === 'warn').length,
            errors: logs.filter(l => l.type === 'error' || l.severity === 'error').length,
            tail: trimmed.map(entry => ({
                t: entry.timestamp,
                sev: entry.severity,
                type: entry.type,
                module: entry.module || entry.source || entry.from,
                action: entry.action || entry.eventType || entry.method,
                summary: entry.summary || ''
            }))
        };
        return JSON.stringify(summary, null, 2);
    }
}

// Create global instance
const telemetry = new TelemetrySystem();

export { TelemetrySystem, telemetry };
