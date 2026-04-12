// Debug Panel UI
// Provides visual interface for telemetry logs and screenshots

class DebugPanel {
    constructor(telemetrySystem, gameInstance) {
        this.telemetry = telemetrySystem;
        this.game = gameInstance;
        
        // Load saved panel state from localStorage
        const savedState = localStorage.getItem('debugPanelOpen');
        this.isOpen = savedState === 'true';
        
        this.screenshots = [];
        this.screenshotInterval = null;
        this.screenshotIntervalMs = 3000; // 3 seconds
        this.pausedScreenshot = null;
        this.autoScrollLogs = true;
        this.autoScrollScreenshots = true;
        this.logFilter = {
            sessionId: this.telemetry.getCurrentSessionId ? this.telemetry.getCurrentSessionId() : null,
            module: 'all',
            type: 'all',
            severity: 'all',
            search: ''
        };
        this.objectInspectorInterval = null;
        this.activeSessionId = this.logFilter.sessionId;
        this.logEntriesInDom = 0;
        
        this.createUI();
        this.setupEventListeners();
        this.startScreenshotCapture();
        this.startObjectInspectorRefresh();
        
        // Restore panel state after UI is created
        this.restorePanelState();
    }
    
    createUI() {
        // Create container
        const container = document.createElement('div');
        container.id = 'debugPanel';
        container.style.cssText = `
            position: fixed;
            bottom: 20px;
            right: 20px;
            z-index: 10000;
            font-family: 'Courier New', monospace;
            font-size: 12px;
        `;
        
        // Bug icon button
        const bugButton = document.createElement('button');
        bugButton.id = 'debugBugButton';
        bugButton.innerHTML = '🐛';
        bugButton.title = 'Open Debug Panel';
        bugButton.style.cssText = `
            width: 50px;
            height: 50px;
            border-radius: 50%;
            border: 2px solid #ff4444;
            background: rgba(0, 0, 0, 0.8);
            color: #ff4444;
            font-size: 24px;
            cursor: pointer;
            box-shadow: 0 2px 10px rgba(0,0,0,0.5);
            transition: all 0.3s;
            outline: none;
        `;
        // Prevent button from receiving keyboard focus
        bugButton.setAttribute('tabindex', '-1');
        bugButton.onmouseover = () => {
            bugButton.style.transform = 'scale(1.1)';
            bugButton.style.background = 'rgba(255, 68, 68, 0.2)';
        };
        bugButton.onmouseout = () => {
            bugButton.style.transform = 'scale(1)';
            bugButton.style.background = 'rgba(0, 0, 0, 0.8)';
        };
        
        // Panel (hidden by default)
        const panel = document.createElement('div');
        panel.id = 'debugPanelContent';
        panel.style.cssText = `
            position: fixed;
            top: 0;
            right: -400px;
            width: 400px;
            height: 100vh;
            background: rgba(20, 20, 20, 0.95);
            border-left: 2px solid #444;
            transition: right 0.3s ease;
            overflow: hidden; /* the panel itself never scrolls */
            color: #fff;
            box-shadow: -2px 0 10px rgba(0,0,0,0.5);
            z-index: 9999;
            display: flex;
            flex-direction: column;
        `;
        // Don't allow keyboard focus to land here (spacebar scrolling)
        panel.setAttribute('tabindex', '-1');
        
        // Panel header
        const header = document.createElement('div');
        header.style.cssText = `
            padding: 15px;
            border-bottom: 2px solid #444;
            background: rgba(0, 0, 0, 0.5);
            display: flex;
            justify-content: space-between;
            align-items: center;
        `;
        
        const title = document.createElement('h3');
        title.textContent = '🐛 Debug Panel';
        title.style.cssText = 'margin: 0; color: #ff4444;';
        
        const closeBtn = document.createElement('button');
        closeBtn.textContent = '✕';
        closeBtn.style.cssText = `
            background: transparent;
            border: 1px solid #666;
            color: #fff;
            width: 30px;
            height: 30px;
            cursor: pointer;
            border-radius: 4px;
        `;
        closeBtn.onclick = () => this.toggle();
        
        header.appendChild(title);
        header.appendChild(closeBtn);
        
        // Controls section
        const controls = document.createElement('div');
        controls.style.cssText = 'padding: 15px; border-bottom: 2px solid #444;';
        
        const pauseBtn = document.createElement('button');
        pauseBtn.id = 'debugPauseBtn';
        pauseBtn.textContent = '⏸ Pause';
        pauseBtn.style.cssText = `
            padding: 8px 15px;
            margin-right: 10px;
            background: #444;
            border: 1px solid #666;
            color: #fff;
            cursor: pointer;
            border-radius: 4px;
            outline: none;
        `;
        // Prevent pause button from keeping focus and reacting to space/enter repeatedly
        pauseBtn.onclick = (e) => {
            e.preventDefault();
            e.stopPropagation();
            this.togglePause();
            pauseBtn.blur();
        };
        pauseBtn.onkeydown = (e) => {
            // Block space/enter toggling from keyboard focus
            if (e.key === ' ' || e.key === 'Spacebar' || e.key === 'Enter') {
                e.preventDefault();
                e.stopPropagation();
                this.togglePause();
                pauseBtn.blur();
            }
        };
        
        const exportLogBtn = document.createElement('button');
        exportLogBtn.textContent = '📥 Export Log';
        exportLogBtn.style.cssText = `
            padding: 8px 15px;
            margin-right: 10px;
            background: #444;
            border: 1px solid #666;
            color: #fff;
            cursor: pointer;
            border-radius: 4px;
        `;
        exportLogBtn.onclick = () => this.exportLogs();

        const copyCompactBtn = document.createElement('button');
        copyCompactBtn.textContent = '📋 Copy Compact';
        copyCompactBtn.style.cssText = `
            padding: 8px 15px;
            margin-right: 10px;
            background: #444;
            border: 1px solid #666;
            color: #fff;
            cursor: pointer;
            border-radius: 4px;
        `;
        copyCompactBtn.onclick = () => this.copyCompactLogs();
        
        const clearBtn = document.createElement('button');
        clearBtn.textContent = '🗑 Clear';
        clearBtn.style.cssText = `
            padding: 8px 15px;
            background: #444;
            border: 1px solid #666;
            color: #fff;
            cursor: pointer;
            border-radius: 4px;
        `;
        clearBtn.onclick = () => this.clearLogs();
        
        controls.appendChild(pauseBtn);
        controls.appendChild(exportLogBtn);
        controls.appendChild(copyCompactBtn);
        controls.appendChild(clearBtn);

        // Visibility settings section
        const settings = document.createElement('div');
        settings.style.cssText = 'padding: 12px 15px; border-bottom: 2px solid #444; display: grid; gap: 8px;';

        const sessionRow = document.createElement('div');
        sessionRow.style.cssText = 'display: grid; grid-template-columns: 90px 1fr; align-items: center; gap: 8px;';
        const sessionLabel = document.createElement('label');
        sessionLabel.textContent = 'Session';
        sessionLabel.style.color = '#9aa8ba';
        const sessionSelect = document.createElement('select');
        sessionSelect.id = 'debugSessionSelect';
        sessionSelect.style.cssText = 'background:#1f2833;color:#fff;border:1px solid #666;padding:6px;border-radius:4px;';
        sessionRow.appendChild(sessionLabel);
        sessionRow.appendChild(sessionSelect);

        const enabledRow = document.createElement('div');
        enabledRow.style.cssText = 'display: grid; grid-template-columns: 90px 1fr; align-items: center; gap: 8px;';
        const enabledLabel = document.createElement('label');
        enabledLabel.textContent = 'Telemetry';
        enabledLabel.style.color = '#9aa8ba';
        const enabledWrap = document.createElement('label');
        enabledWrap.style.cssText = 'display:flex;align-items:center;gap:8px;color:#d2dbe7;';
        const enabledCheckbox = document.createElement('input');
        enabledCheckbox.type = 'checkbox';
        enabledCheckbox.id = 'debugTelemetryEnabled';
        enabledWrap.appendChild(enabledCheckbox);
        enabledWrap.appendChild(document.createTextNode('enabled'));
        enabledRow.appendChild(enabledLabel);
        enabledRow.appendChild(enabledWrap);

        const levelRow = document.createElement('div');
        levelRow.style.cssText = 'display: grid; grid-template-columns: 90px 1fr; align-items: center; gap: 8px;';
        const levelLabel = document.createElement('label');
        levelLabel.textContent = 'Log Level';
        levelLabel.style.color = '#9aa8ba';
        const levelSelect = document.createElement('select');
        levelSelect.id = 'debugLogLevelSelect';
        levelSelect.style.cssText = 'background:#1f2833;color:#fff;border:1px solid #666;padding:6px;border-radius:4px;';
        ['debug', 'info', 'warn', 'error'].forEach(level => {
            const opt = document.createElement('option');
            opt.value = level;
            opt.textContent = level;
            levelSelect.appendChild(opt);
        });
        levelRow.appendChild(levelLabel);
        levelRow.appendChild(levelSelect);

        const filterRow1 = document.createElement('div');
        filterRow1.style.cssText = 'display:grid; grid-template-columns: 1fr 1fr; gap:8px;';
        const moduleSelect = document.createElement('select');
        moduleSelect.id = 'debugModuleFilter';
        moduleSelect.style.cssText = 'background:#1f2833;color:#fff;border:1px solid #666;padding:6px;border-radius:4px;';
        const typeSelect = document.createElement('select');
        typeSelect.id = 'debugTypeFilter';
        typeSelect.style.cssText = 'background:#1f2833;color:#fff;border:1px solid #666;padding:6px;border-radius:4px;';
        ['all', 'call', 'event', 'state', 'metric', 'error'].forEach(type => {
            const opt = document.createElement('option');
            opt.value = type;
            opt.textContent = `type:${type}`;
            typeSelect.appendChild(opt);
        });
        filterRow1.appendChild(moduleSelect);
        filterRow1.appendChild(typeSelect);

        const filterRow2 = document.createElement('div');
        filterRow2.style.cssText = 'display:grid; grid-template-columns: 1fr 1fr; gap:8px;';
        const severitySelect = document.createElement('select');
        severitySelect.id = 'debugSeverityFilter';
        severitySelect.style.cssText = 'background:#1f2833;color:#fff;border:1px solid #666;padding:6px;border-radius:4px;';
        ['all', 'debug', 'info', 'warn', 'error'].forEach(level => {
            const opt = document.createElement('option');
            opt.value = level;
            opt.textContent = `sev:${level}`;
            severitySelect.appendChild(opt);
        });
        const searchInput = document.createElement('input');
        searchInput.id = 'debugSearchFilter';
        searchInput.placeholder = 'search logs...';
        searchInput.style.cssText = 'background:#1f2833;color:#fff;border:1px solid #666;padding:6px;border-radius:4px;';
        filterRow2.appendChild(severitySelect);
        filterRow2.appendChild(searchInput);

        const modulesWrap = document.createElement('div');
        modulesWrap.id = 'debugModuleToggles';
        modulesWrap.style.cssText = 'max-height:90px;overflow:auto;border:1px solid #333;border-radius:4px;padding:6px;background:#121a22;';

        const typesWrap = document.createElement('div');
        typesWrap.style.cssText = 'display:flex;gap:8px;flex-wrap:wrap;';
        ['call', 'event', 'state', 'metric', 'error'].forEach(type => {
            const label = document.createElement('label');
            label.style.cssText = 'display:flex;align-items:center;gap:4px;color:#bfc9d4;';
            const checkbox = document.createElement('input');
            checkbox.type = 'checkbox';
            checkbox.dataset.logType = type;
            checkbox.checked = true;
            label.appendChild(checkbox);
            label.appendChild(document.createTextNode(type));
            typesWrap.appendChild(label);
        });

        settings.appendChild(sessionRow);
        settings.appendChild(enabledRow);
        settings.appendChild(levelRow);
        settings.appendChild(filterRow1);
        settings.appendChild(filterRow2);
        settings.appendChild(typesWrap);
        settings.appendChild(modulesWrap);
        
        // Screenshots section
        const screenshotsSection = document.createElement('div');
        screenshotsSection.id = 'debugScreenshots';
        screenshotsSection.style.cssText = 'padding: 15px; border-bottom: 2px solid #444; flex: 0 0 auto;';
        
        const screenshotsTitle = document.createElement('h4');
        screenshotsTitle.textContent = '📸 Screenshots';
        screenshotsTitle.style.cssText = 'margin: 0 0 10px 0; color: #ffaa00;';
        screenshotsSection.appendChild(screenshotsTitle);
        
        const screenshotsContainer = document.createElement('div');
        screenshotsContainer.id = 'debugScreenshotsContainer';
        screenshotsContainer.style.cssText = `
            display: grid;
            grid-template-columns: repeat(2, 1fr);
            gap: 10px;
            max-height: 260px;
            overflow-y: auto;
            padding-right: 6px;
        `;
        screenshotsSection.appendChild(screenshotsContainer);

        // Object inspector section
        const objectsSection = document.createElement('div');
        objectsSection.id = 'debugObjects';
        objectsSection.style.cssText = 'padding: 12px 15px; border-bottom: 2px solid #444; flex: 0 0 auto;';
        const objectsTitle = document.createElement('h4');
        objectsTitle.textContent = '🧩 Objects';
        objectsTitle.style.cssText = 'margin: 0 0 8px 0; color: #7fd1ff;';
        const objectControls = document.createElement('div');
        objectControls.style.cssText = 'display:grid; grid-template-columns: 1fr auto; gap: 8px; margin-bottom:8px;';
        const objectSelect = document.createElement('select');
        objectSelect.id = 'debugObjectType';
        objectSelect.style.cssText = 'background:#1f2833;color:#fff;border:1px solid #666;padding:6px;border-radius:4px;';
        [
            ['player', 'player'],
            ['enemies', 'enemies'],
            ['bullets', 'bullets'],
            ['powerUps', 'powerUps'],
            ['config', 'config']
        ].forEach(([value, label]) => {
            const opt = document.createElement('option');
            opt.value = value;
            opt.textContent = label;
            objectSelect.appendChild(opt);
        });
        const refreshObjBtn = document.createElement('button');
        refreshObjBtn.textContent = 'Refresh';
        refreshObjBtn.style.cssText = 'background:#444;border:1px solid #666;color:#fff;padding:6px 10px;border-radius:4px;cursor:pointer;';
        objectControls.appendChild(objectSelect);
        objectControls.appendChild(refreshObjBtn);
        const objectContainer = document.createElement('div');
        objectContainer.id = 'debugObjectContainer';
        objectContainer.style.cssText = 'max-height: 150px; overflow:auto; background:#121a22; border:1px solid #333; border-radius:4px; padding:6px; color:#d2dbe7; font-size:11px;';
        objectsSection.appendChild(objectsTitle);
        objectsSection.appendChild(objectControls);
        objectsSection.appendChild(objectContainer);
        
        // Logs section
        const logsSection = document.createElement('div');
        logsSection.style.cssText = 'padding: 15px; flex: 1 1 auto; min-height: 0;';
        
        const logsTitle = document.createElement('h4');
        logsTitle.textContent = '📋 Logs';
        logsTitle.style.cssText = 'margin: 0 0 10px 0; color: #00ff00;';
        logsSection.appendChild(logsTitle);
        
        const logsContainer = document.createElement('div');
        logsContainer.id = 'debugLogsContainer';
        logsContainer.style.cssText = `
            height: 100%;
            overflow-y: auto;
            padding-right: 6px;
            font-size: 11px;
        `;
        logsSection.appendChild(logsContainer);
        
        // Assemble panel
        panel.appendChild(header);
        panel.appendChild(controls);
        panel.appendChild(settings);
        panel.appendChild(screenshotsSection);
        panel.appendChild(objectsSection);
        panel.appendChild(logsSection);
        
        container.appendChild(bugButton);
        container.appendChild(panel);
        
        document.body.appendChild(container);
        
        this.bugButton = bugButton;
        this.panel = panel;
        this.logsContainer = logsContainer;
        this.screenshotsContainer = screenshotsContainer;
        this.pauseBtn = pauseBtn;
        this.copyCompactBtn = copyCompactBtn;
        this.sessionSelect = sessionSelect;
        this.enabledCheckbox = enabledCheckbox;
        this.logLevelSelect = levelSelect;
        this.moduleFilterSelect = moduleSelect;
        this.typeFilterSelect = typeSelect;
        this.severityFilterSelect = severitySelect;
        this.searchInput = searchInput;
        this.moduleToggles = modulesWrap;
        this.typeToggleWrap = typesWrap;
        this.objectTypeSelect = objectSelect;
        this.objectContainer = objectContainer;
        this.refreshObjBtn = refreshObjBtn;
        this.telemetryEnabledCheckbox = telemetryEnabledCheckbox;

        this.populateSessionSelect();
        this.populateModuleOptions();
        this.renderModuleToggles();
        this.syncControlStateFromTelemetry();
        this.renderObjectInspector();
    }
    
    setupEventListeners() {
        this.bugButton.onclick = (e) => {
            e.preventDefault();
            e.stopPropagation();
            this.toggle();
            // Remove focus immediately after click
            this.bugButton.blur();
        };
        
        // Prevent keyboard events from triggering the button
        this.bugButton.onkeydown = (e) => {
            e.preventDefault();
            e.stopPropagation();
            if (e.key === 'Enter' || e.key === ' ') {
                this.toggle();
                this.bugButton.blur();
            }
        };
        
        // Subscribe to telemetry logs
        this.telemetry.subscribe((logEntry) => {
            if (this.activeSessionId && this.activeSessionId !== logEntry.sessionId) return;
            this.addLogEntry(logEntry);
        });

        if (typeof this.telemetry.subscribeConfig === 'function') {
            this.telemetry.subscribeConfig(() => {
                this.populateSessionSelect();
                this.populateModuleOptions();
                this.renderModuleToggles();
                this.syncControlStateFromTelemetry();
                this.refreshLogsFromFilter();
            });
        }
        
        // Load existing logs
        this.refreshLogsFromFilter();

        // If the user scrolls the logs away from the bottom, stop auto-scroll until they return near bottom
        this.logsContainer.addEventListener('scroll', () => {
            this.autoScrollLogs = this.isNearBottom(this.logsContainer, 24);
        });
        this.screenshotsContainer.addEventListener('scroll', () => {
            this.autoScrollScreenshots = this.isNearBottom(this.screenshotsContainer, 24);
        });

        this.sessionSelect.addEventListener('change', () => {
            this.activeSessionId = this.sessionSelect.value;
            this.logFilter.sessionId = this.activeSessionId;
            this.refreshLogsFromFilter();
        });

        this.logLevelSelect.addEventListener('change', () => {
            if (typeof this.telemetry.setLogLevel === 'function') {
                this.telemetry.setLogLevel(this.logLevelSelect.value);
                if (this.telemetry.isModuleEnabled('DebugPanel')) {
                    this.telemetry.logEvent('telemetry_log_level_changed', 'DebugPanel', { level: this.logLevelSelect.value });
                }
            }
        });

        this.moduleFilterSelect.addEventListener('change', () => {
            this.logFilter.module = this.moduleFilterSelect.value;
            this.refreshLogsFromFilter();
        });
        this.typeFilterSelect.addEventListener('change', () => {
            this.logFilter.type = this.typeFilterSelect.value;
            this.refreshLogsFromFilter();
        });
        this.severityFilterSelect.addEventListener('change', () => {
            this.logFilter.severity = this.severityFilterSelect.value;
            this.refreshLogsFromFilter();
        });
        this.searchInput.addEventListener('input', () => {
            this.logFilter.search = this.searchInput.value.trim();
            this.refreshLogsFromFilter();
        });

        this.typeToggleWrap.querySelectorAll('input[type="checkbox"][data-log-type]').forEach(checkbox => {
            checkbox.addEventListener('change', () => {
                const type = checkbox.dataset.logType;
                if (type && typeof this.telemetry.setTypeEnabled === 'function') {
                    this.telemetry.setTypeEnabled(type, checkbox.checked);
                    if (this.telemetry.isModuleEnabled('DebugPanel')) {
                        this.telemetry.logEvent('telemetry_type_toggle_changed', 'DebugPanel', { type, enabled: checkbox.checked });
                    }
                }
            });
        });

        this.objectTypeSelect.addEventListener('change', () => this.renderObjectInspector());
        this.refreshObjBtn.addEventListener('click', () => this.renderObjectInspector());

        // Prevent Space from scrolling the page/debug panel. Space is for the game.
        // We only block when the active element isn't a text input.
        window.addEventListener('keydown', (e) => {
            if (e.code !== 'Space') return;
            const el = document.activeElement;
            const tag = el && el.tagName ? el.tagName.toUpperCase() : '';
            if (tag === 'INPUT' || tag === 'TEXTAREA' || (el && el.isContentEditable)) return;
            e.preventDefault();
        }, { passive: false });
    }
    
    restorePanelState() {
        // Restore panel state without toggling (for initialization)
        const gameContainer = document.getElementById('gameContainer');
        
        if (this.isOpen) {
            this.panel.style.right = '0';
            this.bugButton.innerHTML = '🐛';
            this.bugButton.title = 'Close Debug Panel';
            
            // Slide game container to the left to make room for panel
            if (gameContainer) {
                gameContainer.style.transition = 'margin-right 0.3s ease';
                gameContainer.style.marginRight = '400px';
            }
        } else {
            this.panel.style.right = '-400px';
            this.bugButton.innerHTML = '🐛';
            this.bugButton.title = 'Open Debug Panel';
            
            // Slide game container back to normal position
            if (gameContainer) {
                gameContainer.style.marginRight = '0';
            }
        }
    }
    
    toggle() {
        this.isOpen = !this.isOpen;
        
        // Update UI based on new state
        this.restorePanelState();
        if (this.isOpen) {
            this.refreshLogsFromFilter();
            this.renderObjectInspector();
        }
        
        // Save state to localStorage
        localStorage.setItem('debugPanelOpen', String(this.isOpen));
        
        // Always blur the button after toggling
        this.bugButton.blur();
    }
    
    addLogEntry(logEntry) {
        if (!this.matchesLogFilter(logEntry)) return;
        const shouldStickToBottom = !this.game?.isPaused && this.autoScrollLogs;

        const logDiv = document.createElement('div');
        logDiv.style.cssText = `
            padding: 8px;
            margin-bottom: 5px;
            border-left: 3px solid ${this.getLogColor(logEntry.type)};
            background: rgba(255, 255, 255, 0.05);
            word-wrap: break-word;
        `;
        
        const timestamp = document.createElement('span');
        timestamp.textContent = `[${(logEntry.timestamp / 1000).toFixed(2)}s][${logEntry.severity || 'info'}] `;
        timestamp.style.color = '#888';
        
        const content = document.createElement('span');
        
        if (logEntry.type === 'call') {
            const actionLabel = logEntry.action || `${logEntry.to || 'Unknown'}.${logEntry.method || 'unknownMethod'}`;
            content.innerHTML = `
                <span style="color: #00aaff;">${logEntry.from}</span> 
                → 
                <span style="color: #ffaa00;">${logEntry.to}</span>
                .<span style="color: #00ff00;">${logEntry.method}</span>()
                <span style="color:#a5b4c3;"> [${actionLabel}]</span>
                ${logEntry.data ? `<br>  <span style="color: #aaa;">Data: ${JSON.stringify(logEntry.data).substring(0, 100)}</span>` : ''}
            `;
        } else if (logEntry.type === 'event') {
            content.innerHTML = `
                <span style="color: #ff00ff;">[${logEntry.eventType}]</span> 
                from <span style="color: #00aaff;">${logEntry.source || logEntry.module}</span>
            `;
        } else if (logEntry.type === 'state') {
            content.innerHTML = `
                <span style="color: #00ffd0;">[state]</span>
                <span style="color: #00aaff;">${logEntry.module || logEntry.source}</span>
                <span style="color: #fff;">${logEntry.stateName || ''}</span>
                <span style="color: #aaa;">${JSON.stringify(logEntry.oldValue)} -> ${JSON.stringify(logEntry.newValue)}</span>
            `;
        } else if (logEntry.type === 'metric') {
            content.innerHTML = `
                <span style="color: #ffd166;">[metric]</span>
                <span style="color: #00aaff;">${logEntry.module || logEntry.source}</span>
                <span style="color: #fff;">${logEntry.metricName || ''}</span>
                <span style="color: #aaa;">=${JSON.stringify(logEntry.value)}</span>
            `;
        } else if (logEntry.type === 'error') {
            content.innerHTML = `
                <span style="color: #ff4444;">ERROR</span> in 
                <span style="color: #00aaff;">${logEntry.source}</span>: 
                <span style="color: #ff6666;">${logEntry.error}</span>
            `;
        }
        
        logDiv.appendChild(timestamp);
        logDiv.appendChild(content);
        
        this.logsContainer.appendChild(logDiv);
        
        // Auto-scroll to bottom only if not paused and user is at/near bottom
        if (shouldStickToBottom) {
            this.logsContainer.scrollTop = this.logsContainer.scrollHeight;
        }
        
        // Keep only last 250 visible logs in DOM
        while (this.logsContainer.children.length > 250) {
            this.logsContainer.removeChild(this.logsContainer.firstChild);
        }
        this.logEntriesInDom = this.logsContainer.children.length;
    }
    
    getLogColor(type) {
        switch (type) {
            case 'call': return '#00aaff';
            case 'event': return '#ff00ff';
            case 'error': return '#ff4444';
            default: return '#666';
        }
    }
    
    startScreenshotCapture() {
        this.screenshotInterval = setInterval(() => {
            if (this.game && this.game.gameState === 'playing' && !this.game.isPaused) {
                this.captureScreenshot();
            }
        }, this.screenshotIntervalMs);
    }
    
    captureScreenshot() {
        if (!this.game || !this.game.canvas) return;
        
        try {
            const dataURL = this.game.canvas.toDataURL('image/png');
            const timestamp = Date.now();
            
            const screenshot = {
                id: timestamp,
                dataURL: dataURL,
                timestamp: timestamp,
                time: new Date().toISOString()
            };
            
            this.screenshots.push(screenshot);
            
            // Keep only last 20 screenshots
            if (this.screenshots.length > 20) {
                this.screenshots.shift();
            }
            
            this.updateScreenshotsDisplay();
        } catch (e) {
            console.error('Failed to capture screenshot:', e);
        }
    }
    
    updateScreenshotsDisplay() {
        this.screenshotsContainer.innerHTML = '';
        
        // Show regular screenshots oldest -> newest (new ones added to bottom)
        this.screenshots.forEach(screenshot => {
            const thumb = this.createScreenshotThumbnail(screenshot, false);
            this.screenshotsContainer.appendChild(thumb);
        });

        // Add paused screenshot at the bottom (so newest stays at bottom)
        if (this.pausedScreenshot) {
            const pausedDiv = this.createScreenshotThumbnail(this.pausedScreenshot, true);
            this.screenshotsContainer.appendChild(pausedDiv);
        }

        // Keep screenshots scrolled to bottom unless paused or user scrolled up
        if (!this.game?.isPaused && this.autoScrollScreenshots) {
            this.screenshotsContainer.scrollTop = this.screenshotsContainer.scrollHeight;
        }
    }
    
    createScreenshotThumbnail(screenshot, isPaused) {
        const div = document.createElement('div');
        div.style.cssText = `
            position: relative;
            cursor: pointer;
            border: 2px solid ${isPaused ? '#ff4444' : '#666'};
            border-radius: 4px;
            overflow: hidden;
        `;
        
        const img = document.createElement('img');
        img.src = screenshot.dataURL;
        img.style.cssText = 'width: 100%; height: auto; display: block;';
        
        const label = document.createElement('div');
        label.textContent = isPaused ? '⏸ PAUSED' : new Date(screenshot.timestamp).toLocaleTimeString();
        label.style.cssText = `
            position: absolute;
            bottom: 0;
            left: 0;
            right: 0;
            background: rgba(0, 0, 0, 0.8);
            color: ${isPaused ? '#ff4444' : '#fff'};
            padding: 4px;
            font-size: 10px;
            text-align: center;
        `;
        
        // Hover preview
        const preview = document.createElement('div');
        preview.style.cssText = `
            position: fixed;
            display: none;
            z-index: 10001;
            border: 2px solid #ffaa00;
            box-shadow: 0 4px 20px rgba(0,0,0,0.8);
            pointer-events: none;
        `;
        const previewImg = document.createElement('img');
        previewImg.src = screenshot.dataURL;
        previewImg.style.cssText = 'max-width: 400px; max-height: 300px; display: block;';
        preview.appendChild(previewImg);
        document.body.appendChild(preview);
        
        div.onmouseenter = (e) => {
            preview.style.display = 'block';
            // Show preview on the left side of cursor (since debug panel is on right)
            preview.style.left = (e.clientX - 420) + 'px';  // 400px image width + 20px offset
            preview.style.top = (e.clientY + 20) + 'px';
        };
        
        div.onmouseleave = () => {
            preview.style.display = 'none';
        };
        
        div.onmousemove = (e) => {
            // Show preview on the left side of cursor (since debug panel is on right)
            preview.style.left = (e.clientX - 420) + 'px';  // 400px image width + 20px offset
            preview.style.top = (e.clientY + 20) + 'px';
        };
        
        div.onclick = () => {
            this.downloadScreenshot(screenshot, isPaused);
        };
        
        div.appendChild(img);
        div.appendChild(label);
        
        return div;
    }
    
    downloadScreenshot(screenshot, isPaused) {
        const link = document.createElement('a');
        link.download = `tyrian-${isPaused ? 'paused' : 'screenshot'}-${screenshot.id}.png`;
        link.href = screenshot.dataURL;
        link.click();
    }
    
    togglePause() {
        if (!this.game) return;
        
        if (this.game.isPaused) {
            // Resume
            this.game.isPaused = false;
            // Don't change gameState if it was already paused by the game itself
            if (this.game.gameState === 'paused' && this.game.wasPausedByDebug) {
                this.game.gameState = this.game.previousGameState || 'playing';
                this.game.wasPausedByDebug = false;
            }
            this.pauseBtn.textContent = '⏸ Pause';
            this.pausedScreenshot = null;
            this.updateScreenshotsDisplay();
            // On resume, snap logs/screenshots to bottom again
            this.autoScrollLogs = true;
            this.autoScrollScreenshots = true;
            this.logsContainer.scrollTop = this.logsContainer.scrollHeight;
            this.screenshotsContainer.scrollTop = this.screenshotsContainer.scrollHeight;
        } else {
            // Pause
            this.game.previousGameState = this.game.gameState;
            this.game.isPaused = true;
            this.game.wasPausedByDebug = true;
            this.game.gameState = 'paused';
            
            // Capture paused screenshot
            setTimeout(() => {
                if (this.game && this.game.canvas) {
                    const dataURL = this.game.canvas.toDataURL('image/png');
                    this.pausedScreenshot = {
                        id: Date.now(),
                        dataURL: dataURL,
                        timestamp: Date.now(),
                        time: new Date().toISOString()
                    };
                    this.updateScreenshotsDisplay();
                }
            }, 100);
            
            this.pauseBtn.textContent = '▶ Resume';
            // While paused, stop auto-scroll so user can inspect history
            this.autoScrollLogs = false;
            this.autoScrollScreenshots = false;
        }
    }

    isNearBottom(container, thresholdPx = 24) {
        const distance = container.scrollHeight - container.scrollTop - container.clientHeight;
        return distance <= thresholdPx;
    }
    
    exportLogs() {
        const logs = this.telemetry.exportLogs(this.activeSessionId);
        const blob = new Blob([logs], { type: 'application/json' });
        const link = document.createElement('a');
        const suffix = this.activeSessionId ? this.activeSessionId : Date.now();
        link.download = `tyrian-debug-log-${suffix}.json`;
        link.href = URL.createObjectURL(blob);
        link.click();
    }
    
    clearLogs() {
        this.telemetry.clearLogs();
        this.populateSessionSelect();
        this.populateModuleOptions();
        this.renderModuleToggles();
        this.refreshLogsFromFilter();
    }

    copyCompactLogs() {
        try {
            const compact = this.telemetry.exportCompact({
                sessionId: this.activeSessionId,
                filter: this.logFilter
            });
            if (navigator.clipboard && navigator.clipboard.writeText) {
                navigator.clipboard.writeText(compact);
            } else {
                const ta = document.createElement('textarea');
                ta.value = compact;
                document.body.appendChild(ta);
                ta.select();
                document.execCommand('copy');
                document.body.removeChild(ta);
            }
            if (this.telemetry.isModuleEnabled('DebugPanel')) {
                this.telemetry.logEvent('telemetry_compact_copied', 'DebugPanel', {
                    sessionId: this.activeSessionId,
                    chars: compact.length
                });
            }
        } catch (err) {
            this.telemetry.logError('DebugPanel', err, { action: 'copyCompactLogs' });
        }
    }

    populateSessionSelect() {
        if (!this.sessionSelect) return;
        const current = this.activeSessionId;
        const summaries = typeof this.telemetry.getSessionSummaries === 'function'
            ? this.telemetry.getSessionSummaries()
            : [];
        this.sessionSelect.innerHTML = '';
        summaries.forEach(s => {
            const opt = document.createElement('option');
            opt.value = s.id;
            const started = s.startedAt ? new Date(s.startedAt).toLocaleTimeString() : s.id;
            opt.textContent = `${started} (${s.totalLogs})`;
            this.sessionSelect.appendChild(opt);
        });
        if (!summaries.length && this.telemetry.getCurrentSessionId) {
            const id = this.telemetry.getCurrentSessionId();
            const opt = document.createElement('option');
            opt.value = id;
            opt.textContent = `current (${id})`;
            this.sessionSelect.appendChild(opt);
        }
        if (current && [...this.sessionSelect.options].some(o => o.value === current)) {
            this.sessionSelect.value = current;
        } else if (this.sessionSelect.options.length) {
            this.sessionSelect.selectedIndex = 0;
            this.activeSessionId = this.sessionSelect.value;
            this.logFilter.sessionId = this.activeSessionId;
        }
    }

    populateModuleOptions() {
        const modules = ['all', ...(typeof this.telemetry.getKnownModules === 'function' ? this.telemetry.getKnownModules() : [])];
        this.moduleFilterSelect.innerHTML = '';
        modules.forEach(m => {
            const opt = document.createElement('option');
            opt.value = m;
            opt.textContent = `module:${m}`;
            this.moduleFilterSelect.appendChild(opt);
        });
        const desired = this.logFilter.module || 'all';
        const hasDesired = [...this.moduleFilterSelect.options].some(opt => opt.value === desired);
        this.moduleFilterSelect.value = hasDesired ? desired : 'all';
        this.logFilter.module = this.moduleFilterSelect.value;
    }

    renderModuleToggles() {
        const modules = typeof this.telemetry.getKnownModules === 'function' ? this.telemetry.getKnownModules() : [];
        this.moduleToggles.innerHTML = '';
        if (!modules.length) {
            const empty = document.createElement('div');
            empty.textContent = 'No modules discovered yet.';
            empty.style.color = '#7b8794';
            this.moduleToggles.appendChild(empty);
            return;
        }
        modules.forEach(moduleName => {
            const row = document.createElement('label');
            row.style.cssText = 'display:flex;align-items:center;gap:6px;margin-bottom:4px;color:#d2dbe7;';
            const checkbox = document.createElement('input');
            checkbox.type = 'checkbox';
            checkbox.checked = typeof this.telemetry.isModuleEnabled === 'function'
                ? this.telemetry.isModuleEnabled(moduleName)
                : true;
            checkbox.addEventListener('change', () => {
                if (typeof this.telemetry.setModuleEnabled === 'function') {
                    this.telemetry.setModuleEnabled(moduleName, checkbox.checked);
                    if (moduleName !== 'DebugPanel') {
                        this.telemetry.logEvent('telemetry_module_toggle_changed', 'DebugPanel', {
                            module: moduleName,
                            enabled: checkbox.checked
                        });
                    }
                }
            });
            row.appendChild(checkbox);
            row.appendChild(document.createTextNode(moduleName));
            this.moduleToggles.appendChild(row);
        });
    }

    syncControlStateFromTelemetry() {
        if (this.logLevelSelect && this.telemetry.logLevel) {
            this.logLevelSelect.value = this.telemetry.logLevel;
        }
        if (typeof this.telemetry.getTypeSettings === 'function') {
            const settings = this.telemetry.getTypeSettings();
            this.typeToggleWrap.querySelectorAll('input[type="checkbox"][data-log-type]').forEach(checkbox => {
                const type = checkbox.dataset.logType;
                checkbox.checked = !!settings[type];
            });
        }
    }

    refreshLogsFromFilter() {
        this.logsContainer.innerHTML = '';
        this.logEntriesInDom = 0;
        const logs = this.telemetry.getFilteredLogs({
            sessionId: this.activeSessionId,
            module: this.logFilter.module,
            type: this.logFilter.type,
            severity: this.logFilter.severity,
            search: this.logFilter.search
        });
        logs.forEach(log => this.addLogEntry(log));
        this.renderObjectInspector();
    }

    matchesLogFilter(logEntry) {
        if (this.logFilter.sessionId && logEntry.sessionId !== this.logFilter.sessionId) return false;
        if (this.logFilter.module && this.logFilter.module !== 'all') {
            const source = logEntry.module || logEntry.source || logEntry.from;
            if (source !== this.logFilter.module) return false;
        }
        if (this.logFilter.type && this.logFilter.type !== 'all' && logEntry.type !== this.logFilter.type) return false;
        if (this.logFilter.severity && this.logFilter.severity !== 'all' && logEntry.severity !== this.logFilter.severity) return false;
        if (this.logFilter.search) {
            const blob = JSON.stringify(logEntry).toLowerCase();
            if (!blob.includes(this.logFilter.search.toLowerCase())) return false;
        }
        return true;
    }

    renderObjectInspector() {
        if (!this.objectContainer) return;
        const type = this.objectTypeSelect ? this.objectTypeSelect.value : 'player';
        const snapshot = this.getObjectSnapshot(type);
        this.objectContainer.innerHTML = '';
        if (!snapshot) {
            this.objectContainer.textContent = 'No data available.';
            return;
        }
        const pre = document.createElement('pre');
        pre.style.cssText = 'margin:0; white-space:pre-wrap; word-break:break-word;';
        pre.textContent = JSON.stringify(snapshot, null, 2);
        this.objectContainer.appendChild(pre);
    }

    getObjectSnapshot(type) {
        if (!this.game) return null;
        if (type === 'player') {
            const player = this.game.player;
            if (!player) return null;
            return {
                x: player.x,
                y: player.y,
                health: player.health,
                maxHealth: player.maxHealth,
                weaponType: player.weaponType,
                weaponLevel: player.weaponLevel,
                upgrades: player.upgrades,
                specialWeaponCooldown: player.specialWeaponCooldown
            };
        }
        if (type === 'enemies') {
            return (this.game.enemies || []).slice(0, 25).map((enemy, index) => ({
                index,
                type: enemy.type,
                x: enemy.x,
                y: enemy.y,
                health: enemy.health,
                maxHealth: enemy.maxHealth,
                speed: enemy.speed
            }));
        }
        if (type === 'bullets') {
            return (this.game.bullets || []).slice(0, 40).map((bullet, index) => ({
                index,
                owner: bullet.owner,
                type: bullet.type,
                x: bullet.x,
                y: bullet.y,
                damage: bullet.damage,
                life: bullet.life
            }));
        }
        if (type === 'powerUps') {
            return (this.game.powerUps || []).slice(0, 20).map((powerUp, index) => ({
                index,
                type: powerUp.type,
                tier: powerUp.tier,
                x: powerUp.x,
                y: powerUp.y
            }));
        }
        if (type === 'config') {
            return {
                sessionId: this.telemetry.getCurrentSessionId ? this.telemetry.getCurrentSessionId() : null,
                gameState: this.game.gameState,
                score: this.game.score,
                level: this.game.level,
                enemySpawnRate: this.game.enemySpawnRate,
                counts: {
                    enemies: (this.game.enemies || []).length,
                    bullets: (this.game.bullets || []).length,
                    powerUps: (this.game.powerUps || []).length,
                    particles: (this.game.particles || []).length
                }
            };
        }
        return null;
    }
}

export { DebugPanel };

