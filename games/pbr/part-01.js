        // =========================================================================
        // 1. RETRO 8-BIT CHIPTUNE SOUND SYNTHESIZER (WEB AUDIO API)
        // =========================================================================
        class ChiptuneAudio {
            constructor() {
                this.ctx = null;
                this.muted = false;
            }
            init() {
                if (!this.ctx) {
                    const AudioCtx = window.AudioContext || window.webkitAudioContext;
                    if (AudioCtx) this.ctx = new AudioCtx();
                }
                if (this.ctx && this.ctx.state === 'suspended') {
                    this.ctx.resume();
                }
            }
            playTone(freq, type = 'square', duration = 0.12, vol = 0.12, slideFreq = null) {
                if (this.muted) return;
                this.init();
                if (!this.ctx) return;
                const now = this.ctx.currentTime;
                const osc = this.ctx.createOscillator();
                const gain = this.ctx.createGain();
                osc.type = type;
                osc.frequency.setValueAtTime(freq, now);
                if (slideFreq) {
                    osc.frequency.exponentialRampToValueAtTime(Math.max(20, slideFreq), now + duration);
                }
                gain.gain.setValueAtTime(vol, now);
                gain.gain.exponentialRampToValueAtTime(0.001, now + duration);
                osc.connect(gain);
                gain.connect(this.ctx.destination);
                osc.start(now);
                osc.stop(now + duration);
            }
            swing() { this.playTone(320, 'sawtooth', 0.11, 0.10, 110); }
            shootArrow() { this.playTone(620, 'triangle', 0.09, 0.11, 240); }
            magicCast() { this.playTone(540, 'sine', 0.18, 0.13, 880); }
            natureCast() { this.playTone(420, 'triangle', 0.16, 0.12, 660); }
            jump() { this.playTone(210, 'square', 0.11, 0.08, 460); }
            hit() { this.playTone(140, 'sawtooth', 0.08, 0.10, 55); }
            playerHurt() { this.playTone(180, 'square', 0.22, 0.16, 65); }
            heal() {
                this.playTone(523.25, 'sine', 0.12, 0.12);
                setTimeout(() => this.playTone(659.25, 'sine', 0.15, 0.12), 70);
            }
            bossRoar() {
                this.playTone(110, 'sawtooth', 0.45, 0.18, 42);
                setTimeout(() => this.playTone(85, 'square', 0.45, 0.15, 36), 90);
            }
            victory() {
                const notes = [523.25, 659.25, 783.99, 1046.5];
                notes.forEach((n, idx) => {
                    setTimeout(() => this.playTone(n, 'square', 0.22, 0.14), idx * 110);
                });
            }
        }
        const sfx = new ChiptuneAudio();

        // =========================================================================
        // 2. CLASS & BOSS DEFINITIONS (4 CLASSES, 10 UNIQUE BOSSES)
        // =========================================================================
        const CLASSES = {
            warrior: {
                id: 'warrior',
                name: 'Warrior',
                role: 'Tank / Melee Bruiser',
                color: '#ef4444',
                accent: '#fca5a5',
                maxHp: 220,
                speed: 310,
                armor: 0.28,
                primaryName: 'Broadsword Arc',
                primaryCd: 0.34,
                desc: 'High armor melee juggernaut. Cleaves enemies up close, stuns bosses, and empowers the entire party.',
                abilities: {
                    Q: { name: 'Shield Bash', cd: 5.0, desc: 'Dash forward with shield, stunning & damaging boss.' },
                    E: { name: 'Whirlwind', cd: 6.5, desc: 'Spin blade vortex hitting all nearby enemies.' },
                    R: { name: 'Titan Warcry', cd: 14.0, desc: 'Grants +35% DMG & shield to all nearby allies.' }
                }
            },
            mage: {
                id: 'mage',
                name: 'Mage',
                role: 'Arcane Burst Caster',
                color: '#3b82f6',
                accent: '#93c5fd',
                maxHp: 135,
                speed: 305,
                armor: 0.08,
                primaryName: 'Arcane Bolt',
                primaryCd: 0.28,
                desc: 'Master of destructive sorcery. Calls down blazing meteors and teleports out of danger.',
                abilities: {
                    Q: { name: 'Meteor Strike', cd: 5.5, desc: 'Summons a massive meteor at cursor location.' },
                    E: { name: 'Blink Step', cd: 4.5, desc: 'Teleport toward cursor with brief invulnerability.' },
                    R: { name: 'Arcane Nova', cd: 12.0, desc: 'Unleashes 16 piercing star-bolts in all directions.' }
                }
            },
            archer: {
                id: 'archer',
                name: 'Archer',
                role: 'Ranged Marksman',
                color: '#f59e0b',
                accent: '#fcd34d',
                maxHp: 150,
                speed: 355,
                armor: 0.12,
                primaryName: 'Piercing Arrow',
                primaryCd: 0.24,
                desc: 'Agile sharpshooter with high speed, backflip dodges, and devastating arrow volleys.',
                abilities: {
                    Q: { name: 'Multi-Shot', cd: 4.2, desc: 'Fires a 5-arrow fan burst with high crit chance.' },
                    E: { name: 'Acrobat Flip', cd: 4.0, desc: 'Vault backward while firing 3 downward arrows.' },
                    R: { name: 'Arrow Storm', cd: 12.5, desc: 'Rains 24 high-velocity arrows from the sky.' }
                }
            },
            nature: {
                id: 'nature',
                name: 'Nature Druid',
                role: 'Support / Summoner',
                color: '#10b981',
                accent: '#6ee7b7',
                maxHp: 165,
                speed: 320,
                armor: 0.16,
                primaryName: 'Thorn Darts',
                primaryCd: 0.27,
                desc: 'Guardian of the wilds. Places healing totems for teammates, roots bosses, and summons forest spirits.',
                abilities: {
                    Q: { name: 'Healing Bloom', cd: 7.5, desc: 'Plants a glowing flower totem that heals allies.' },
                    E: { name: 'Briar Roots', cd: 6.0, desc: 'Erupts thorny vines that slow & poison the boss.' },
                    R: { name: 'Wrath of Gaia', cd: 13.5, desc: 'Summons 4 homing forest spirits & heals party.' }
                }
            }
        };

        const BOSSES = [
            {
                stage: 1, id: 'king_slime', name: 'KING SLIME', title: 'Gelatinous Monarch',
                maxHp: 1800, radius: 46, color: '#22c55e', secondary: '#86efac',
                themeBg: ['#064e3b', '#022c22'], gravity: true,
                desc: 'Leaps across the arena, rains slime globules, and splits into mini-slimes.'
            },
            {
                stage: 2, id: 'eye_of_terror', name: 'EYE OF TERROR', title: 'Watchful Nightmare',
                maxHp: 2400, radius: 42, color: '#ef4444', secondary: '#fca5a5',
                themeBg: ['#3f0d12', '#170507'], gravity: false,
                desc: 'Hovers relentlessly, fires crimson lasers, and enters a frenzy dash below 50% HP.'
            },
            {
                stage: 3, id: 'skeletal_warden', name: 'SKELETAL WARDEN', title: 'Cursed Dungeon Lord',
                maxHp: 3100, radius: 44, color: '#e2e8f0', secondary: '#94a3b8',
                themeBg: ['#1e1b4b', '#09081c'], gravity: false,
                desc: 'Commands floating bone hands that slam platforms and hurls spinning skulls.'
            },
            {
                stage: 4, id: 'magma_golem', name: 'MAGMA GOLEM', title: 'Core of the Volcano',
                maxHp: 3900, radius: 52, color: '#f97316', secondary: '#fde047',
                themeBg: ['#431407', '#1c0702'], gravity: true,
                desc: 'Triggers erupting lava geysers from the floor and hurls molten boulders.'
            },
            {
                stage: 5, id: 'frost_wyvern', name: 'FROST WYVERN', title: 'Blizzard Sovereign',
                maxHp: 4600, radius: 40, color: '#38bdf8', secondary: '#e0f2fe',
                themeBg: ['#0c4a6e', '#041d2c'], gravity: false,
                desc: 'Swoops in serpentine arcs, breathes freezing shards, and drops giant icicles.'
            },
            {
                stage: 6, id: 'clockwork_overlord', name: 'CLOCKWORK OVERLORD', title: 'Mecha-Automaton',
                maxHp: 5400, radius: 48, color: '#eab308', secondary: '#fef08a',
                themeBg: ['#292524', '#141110'], gravity: false,
                desc: 'Launches bouncing cogwheels, sweeping laser beams, and repair drones.'
            },
            {
                stage: 7, id: 'abyssal_leviathan', name: 'ABYSSAL LEVIATHAN', title: 'Terror of the Deep',
                maxHp: 6300, radius: 46, color: '#06b6d4', secondary: '#67e8f9',
                themeBg: ['#083344', '#02131a'], gravity: false,
                desc: 'Summons surging tidal waves, floating bubble traps, and storm lightning.'
            },
            {
                stage: 8, id: 'shadow_assassin', name: 'SHADOW ASSASSIN', title: 'Phantom Blade',
                maxHp: 7100, radius: 36, color: '#a855f7', secondary: '#e9d5ff',
                themeBg: ['#2e1065', '#100426'], gravity: false,
                desc: 'Blinks behind heroes, spawns shadow decoys, and throws fan volleys of kunai.'
            },
            {
                stage: 9, id: 'celestial_seraph', name: 'CELESTIAL SERAPH', title: 'Radiant Arbiter',
                maxHp: 8200, radius: 46, color: '#fde047', secondary: '#ffffff',
                themeBg: ['#422006', '#1a0c02'], gravity: false,
                desc: 'Weaves geometric bullet-hell feather rings and calls down blinding sunbeams.'
            },
            {
                stage: 10, id: 'void_emperor', name: 'VOID EMPEROR', title: 'Architect of Oblivion',
                maxHp: 10000, radius: 54, color: '#ec4899', secondary: '#8b5cf6',
                themeBg: ['#1e1b4b', '#05020d'], gravity: false,
                desc: 'Final Boss: Manipulates gravity wells, dimensional rifts, and cosmic barrages.'
            }
        ];

        // =========================================================================
        // 3. FIREBASE MULTIPLAYER & ROOM SHARING SETUP
        // =========================================================================
        const appId = typeof __app_id !== 'undefined' ? __app_id : 'pixel-boss-rush-coop';
        let db = null;
        let auth = null;
        let currentUser = null;
        let isOnlineReady = false;

        // Parse room code from URL query (?room=XXXX)
        const urlParams = new URLSearchParams(window.location.search);
        let roomCode = (urlParams.get('room') || '').toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 8);
        if (!roomCode) {
            roomCode = Math.random().toString(36).substring(2, 7).toUpperCase();
        }

        function updateShareUrl(code) {
            roomCode = code;
            const url = new URL(window.location.href);
            url.searchParams.set('room', roomCode);
            try {
                window.history.replaceState({}, '', url.toString());
            } catch (e) {}
            document.getElementById('roomCodeDisplay').textContent = `ROOM: ${roomCode}`;
            document.getElementById('inviteLinkInput').value = url.toString();
        }
        updateShareUrl(roomCode);

        async function initFirebase() {
            const statusBadge = document.getElementById('netStatusBadge');
            try {
                if (typeof __firebase_config === 'undefined') {
                    throw new Error("Offline/Local mode");
                }
                const firebaseConfig = JSON.parse(__firebase_config);
                const app = initializeApp(firebaseConfig);
                auth = getAuth(app);
                db = getFirestore(app);

                if (typeof __initial_auth_token !== 'undefined' && __initial_auth_token) {
                    await signInWithCustomToken(auth, __initial_auth_token);
                } else {
                    await signInAnonymously(auth);
                }
                currentUser = auth.currentUser;
                isOnlineReady = true;
                statusBadge.innerHTML = `<span class="w-2 h-2 rounded-full bg-emerald-400"></span> Online Co-Op Ready`;
                statusBadge.className = "inline-flex items-center gap-1.5 text-xs font-semibold text-emerald-400";
                connectToRoom(roomCode);
            } catch (err) {
                console.warn("Running in Local/Solo + AI Co-Op mode:", err.message);
                currentUser = { uid: 'local-' + Math.random().toString(36).slice(2, 8) };
                isOnlineReady = false;
                statusBadge.innerHTML = `<span class="w-2 h-2 rounded-full bg-amber-400"></span> Local + AI Allies Mode`;
                statusBadge.className = "inline-flex items-center gap-1.5 text-xs font-semibold text-amber-400";
                syncLocalPlayerToParty();
            }
        }

        // =========================================================================
        // 4. GAME STATE & ARENA GEOMETRY
        // =========================================================================
        const ARENA = {
            width: 1280,
            height: 720,
            floorY: 650,
            platforms: [
                { x: 140, y: 510, w: 280, h: 18 },
                { x: 860, y: 510, w: 280, h: 18 },
                { x: 470, y: 390, w: 340, h: 18 },
                { x: 110, y: 275, w: 230, h: 18 },
                { x: 940, y: 275, w: 230, h: 18 }
            ],
            torches: [180, 420, 640, 860, 1100]
        };

        const state = {
            mode: 'lobby', // 'lobby' | 'playing' | 'victory' | 'defeat'
            selectedClass: 'warrior',
            playerName: 'Hero' + Math.floor(10 + Math.random() * 89),
            selectedStage: 0,
            fillBots: true,
            isHost: true,
            partyMembers: {}, // uid -> { uid, name, classId, isHost, lastSeen, x, y, vx, vy, hp, maxHp, facing, animTimer, dead }
            boss: null,
            players: [], // Active combatants in arena (local + remote + AI bots)
            projectiles: [], // { x, y, vx, vy, radius, color, damage, fromPlayer, ownerId, piercing, life, type, gravity }
            zones: [], // { x, y, radius, color, type: 'heal'|'roots'|'lava'|'sunbeam'|'gravity', life, maxLife, tickTimer }
            minions: [], // { x, y, vx, vy, radius, hp, maxHp, color, type }
            particles: [],
            floatingTexts: [],
            screenShake: 0,
            stageTransitionTimer: 0,
            keys: {},
            mouse: { x: 640, y: 360, down: false },
            cooldowns: { primary: 0, Q: 0, E: 0, R: 0 },
            localBuffs: { warcry: 0, invuln: 0, slow: 0 }
        };

        document.getElementById('playerNameInput').value = state.playerName;

        // =========================================================================
        // 5. LOBBY UI & FIRESTORE SYNC LOGIC
        // =========================================================================
        let unsubscribeRoom = null;
        let syncInterval = null;

        function showToast(msg) {
            const banner = document.getElementById('toastBanner');
            banner.textContent = msg;
            banner.style.opacity = '1';
            setTimeout(() => { banner.style.opacity = '0'; }, 2400);
        }

        function renderClassCards() {
            const grid = document.getElementById('classGrid');
            grid.innerHTML = '';
            Object.values(CLASSES).forEach(cls => {
                const active = state.selectedClass === cls.id;
                const btn = document.createElement('button');
                btn.className = `p-2.5 rounded-xl border-2 text-left transition-all flex flex-col items-center gap-1.5 ${
                    active 
                    ? 'bg-slate-800 border-amber-400 shadow-lg scale-[1.02]' 
                    : 'bg-slate-950/80 border-slate-800 hover:border-slate-600'
                }`;
                btn.innerHTML = `
                    <canvas width="40" height="40" data-preview="${cls.id}" class="w-10 h-10"></canvas>
                    <span class="pixel-font text-[10px] text-white">${cls.name.split(' ')[0]}</span>
                    <span class="text-[10px] font-semibold" style="color:${cls.accent}">${cls.maxHp} HP</span>
                `;
                btn.onclick = () => {
                    state.selectedClass = cls.id;
                    sfx.playTone(440, 'triangle', 0.08, 0.09);
                    renderClassCards();
                    renderClassDetails();
                    syncLocalPlayerToParty();
                };
                grid.appendChild(btn);

                // Draw miniature pixel sprite on preview canvas
                const pCanvas = btn.querySelector('canvas');
                const pCtx = pCanvas.getContext('2d');
                pCtx.imageSmoothingEnabled = false;
                drawPixelHeroSprite(pCtx, 20, 34, cls.id, 1, 0, false);
            });
        }

        function renderClassDetails() {
            const cls = CLASSES[state.selectedClass];
            const box = document.getElementById('classDetailsBox');
            box.innerHTML = `
                <div class="flex items-center justify-between">
                    <div>
                        <span class="pixel-font text-xs sm:text-sm" style="color:${cls.accent}">${cls.name}</span>
                        <span class="ml-2 text-xs text-slate-400 font-semibold">• ${cls.role}</span>
                    </div>
                    <span class="text-xs font-mono text-slate-300">Armor: ${Math.round(cls.armor * 100)}%</span>
                </div>
                <p class="text-xs text-slate-300 leading-relaxed">${cls.desc}</p>
                <div class="grid grid-cols-1 sm:grid-cols-3 gap-2 mt-1">
                    <div class="bg-slate-900 border border-slate-800 rounded-lg p-2">
                        <div class="text-[10px] font-bold text-cyan-300">[Q] ${cls.abilities.Q.name} (${cls.abilities.Q.cd}s)</div>
                        <div class="text-[11px] text-slate-400 mt-0.5">${cls.abilities.Q.desc}</div>
                    </div>
                    <div class="bg-slate-900 border border-slate-800 rounded-lg p-2">
                        <div class="text-[10px] font-bold text-emerald-300">[E] ${cls.abilities.E.name} (${cls.abilities.E.cd}s)</div>
                        <div class="text-[11px] text-slate-400 mt-0.5">${cls.abilities.E.desc}</div>
                    </div>
                    <div class="bg-slate-900 border border-slate-800 rounded-lg p-2">
                        <div class="text-[10px] font-bold text-purple-300">[R] ${cls.abilities.R.name} (${cls.abilities.R.cd}s)</div>
                        <div class="text-[11px] text-slate-400 mt-0.5">${cls.abilities.R.desc}</div>
                    </div>
                </div>
            `;
        }

        function populateBossDropdown() {
            const select = document.getElementById('bossSelectDropdown');
            select.innerHTML = '';
            BOSSES.forEach((b, idx) => {
                const opt = document.createElement('option');
                opt.value = idx;
                opt.textContent = `Stage ${b.stage}: ${b.name} (${b.maxHp.toLocaleString()} HP)`;
                select.appendChild(opt);
            });
            select.onchange = () => {
                state.selectedStage = parseInt(select.value, 10);
                document.getElementById('bossDifficultyBadge').textContent = `Stage ${state.selectedStage + 1} / 10`;
                if (isOnlineReady && state.isHost) {
                    pushRoomMeta({ stage: state.selectedStage });
                }
            };
        }

        function renderPartyList() {
            const list = document.getElementById('partyList');
            list.innerHTML = '';
            const members = Object.values(state.partyMembers);
            const botClasses = ['warrior', 'mage', 'archer', 'nature'];
            let slotIndex = 0;

            members.forEach(m => {
                const cls = CLASSES[m.classId] || CLASSES.warrior;
                const isMe = currentUser && m.uid === currentUser.uid;
                const row = document.createElement('div');
                row.className = 'flex items-center justify-between bg-slate-950 border border-slate-800 rounded-lg px-3 py-1.5 text-xs';
                row.innerHTML = `
                    <div class="flex items-center gap-2">
                        <span class="w-2.5 h-2.5 rounded-full" style="background:${cls.color}"></span>
                        <span class="font-bold text-white">${escapeHtml(m.name)}</span>
                        ${isMe ? '<span class="text-[10px] px-1.5 py-0.5 rounded bg-amber-500/20 text-amber-300 font-bold">YOU</span>' : ''}
                        ${m.isHost ? '<span class="text-[10px] text-amber-400">👑</span>' : ''}
                    </div>
                    <span class="font-semibold" style="color:${cls.accent}">${cls.name}</span>
                `;
                list.appendChild(row);
                slotIndex++;
            });

            while (slotIndex < 4) {
                const botClsId = botClasses[slotIndex % 4];
                const botCls = CLASSES[botClsId];
                const row = document.createElement('div');
                row.className = 'flex items-center justify-between bg-slate-950/50 border border-dashed border-slate-800 rounded-lg px-3 py-1.5 text-xs text-slate-500';
                if (state.fillBots) {
                    row.innerHTML = `
                        <div class="flex items-center gap-2">
                            <span class="w-2 h-2 rounded-full bg-emerald-500/60"></span>
                            <span>AI Ally (${botCls.name})</span>
                        </div>
                        <span class="text-[10px] text-emerald-400/80 font-semibold">BOT READY</span>
                    `;
                } else {
                    row.innerHTML = `<span>Empty Slot — Share Link to Invite</span><span class="text-[10px]">OPEN</span>`;
                }
                list.appendChild(row);
                slotIndex++;
            }
        }

        function escapeHtml(str) {
            return String(str).replace(/[&<>"']/g, s => ({
                '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'
            }[s]));
        }

        // Firestore Room Connection
        function connectToRoom(code) {
            if (unsubscribeRoom) {
                unsubscribeRoom();
                unsubscribeRoom = null;
            }
            if (syncInterval) {
                clearInterval(syncInterval);
                syncInterval = null;
            }
            updateShareUrl(code);

            if (!isOnlineReady || !db || !currentUser) {
                syncLocalPlayerToParty();
                return;
            }

            const roomRef = doc(db, 'artifacts', appId, 'public', 'data', 'rooms', code);

            // Listen to room state
            unsubscribeRoom = onSnapshot(roomRef, (snap) => {
                const now = Date.now();
                if (!snap.exists()) {
                    // Create room as host
                    state.isHost = true;
                    const initialData = {
                        hostUid: currentUser.uid,
                        status: 'lobby',
                        stage: state.selectedStage,
                        fillBots: state.fillBots,
                        members: {
                            [currentUser.uid]: buildMyNetworkPayload()
                        }
                    };
                    setDoc(roomRef, initialData).catch(console.error);
                    return;
                }

                const data = snap.data();
                state.isHost = (data.hostUid === currentUser.uid);
                const rawMembers = data.members || {};

                // Prune stale members (> 15 seconds inactive)
                const activeMembers = {};
                Object.entries(rawMembers).forEach(([uid, m]) => {
                    if (uid === currentUser.uid || (now - (m.lastSeen || 0) < 15000)) {
                        activeMembers[uid] = m;
                    }
                });
                if (!activeMembers[currentUser.uid]) {
                    activeMembers[currentUser.uid] = buildMyNetworkPayload();
                }
                state.partyMembers = activeMembers;

                // Sync non-host lobby settings
                if (!state.isHost) {
                    if (typeof data.stage === 'number' && data.stage !== state.selectedStage) {
                        state.selectedStage = data.stage;
                        document.getElementById('bossSelectDropdown').value = data.stage;
                        document.getElementById('bossDifficultyBadge').textContent = `Stage ${data.stage + 1} / 10`;
                    }
                    if (typeof data.fillBots === 'boolean') {
                        state.fillBots = data.fillBots;
                        document.getElementById('toggleBotsCheckbox').checked = data.fillBots;
                    }
                    // If host started the match, follow host into arena!
                    if (data.status === 'playing' && state.mode === 'lobby') {
                        startMatch(data.stage || 0, false);
                    }
                    // Sync boss HP from host during battle
                    if (data.status === 'playing' && state.mode === 'playing' && state.boss && data.bossSync) {
                        if (data.bossSync.stage === state.selectedStage) {
                            state.boss.hp = Math.min(state.boss.hp, data.bossSync.hp);
                            state.boss.x = state.boss.x * 0.7 + data.bossSync.x * 0.3;
                            state.boss.y = state.boss.y * 0.7 + data.bossSync.y * 0.3;
                        } else if (data.bossSync.stage > state.selectedStage) {
                            // Host advanced to next stage
                            spawnBoss(data.bossSync.stage);
                        }
                    }
                }

                // Update remote players positions in arena
                if (state.mode === 'playing') {
                    Object.values(activeMembers).forEach(m => {
                        if (m.uid === currentUser.uid) return;
                        let p = state.players.find(pl => pl.uid === m.uid);
                        if (!p) {
                            p = createPlayerEntity(m.uid, m.name, m.classId, false, false);
                            state.players.push(p);
                        }
                        p.targetX = m.x ?? p.x;
                        p.targetY = m.y ?? p.y;
                        p.facing = m.facing ?? p.facing;
                        p.hp = m.hp ?? p.hp;
                        p.maxHp = m.maxHp ?? p.maxHp;
                        p.dead = !!m.dead;
                        p.classId = m.classId || p.classId;
                        p.name = m.name || p.name;
                    });
                }

                renderPartyList();
            }, (err) => {
                console.warn("Room snapshot error:", err);
            });

            // Heartbeat / position sync every 160ms
            syncInterval = setInterval(() => {
                if (!isOnlineReady || !db || !currentUser) return;
                const roomRef = doc(db, 'artifacts', appId, 'public', 'data', 'rooms', roomCode);
                const updatePayload = {
                    [`members.${currentUser.uid}`]: buildMyNetworkPayload()
                };
                if (state.isHost && state.mode === 'playing' && state.boss) {
                    updatePayload.bossSync = {
                        stage: state.selectedStage,
                        hp: Math.max(0, Math.round(state.boss.hp)),
                        x: Math.round(state.boss.x),
                        y: Math.round(state.boss.y)
                    };
                }
                updateDoc(roomRef, updatePayload).catch(() => {});
            }, 160);
        }

        function buildMyNetworkPayload() {
            const me = state.players.find(p => p.isLocal);
            return {
                uid: currentUser ? currentUser.uid : 'local',
                name: state.playerName,
                classId: state.selectedClass,
                isHost: state.isHost,
                lastSeen: Date.now(),
                x: me ? Math.round(me.x) : 300,
                y: me ? Math.round(me.y) : 500,
                facing: me ? me.facing : 1,
                hp: me ? Math.round(me.hp) : CLASSES[state.selectedClass].maxHp,
                maxHp: CLASSES[state.selectedClass].maxHp,
                dead: me ? me.dead : false
            };
        }

        function pushRoomMeta(fields) {
            if (!isOnlineReady || !db || !currentUser) return;
            const roomRef = doc(db, 'artifacts', appId, 'public', 'data', 'rooms', roomCode);
            updateDoc(roomRef, fields).catch(() => {});
        }

        function syncLocalPlayerToParty() {
            const uid = currentUser ? currentUser.uid : 'local';
            state.partyMembers[uid] = buildMyNetworkPayload();
            renderPartyList();
        }

        // =========================================================================
        // 6. ENTITY CREATION & ARENA INITIALIZATION
        // =========================================================================
        function createPlayerEntity(uid, name, classId, isLocal = false, isBot = false) {
            const cls = CLASSES[classId] || CLASSES.warrior;
            return {
                uid,
                name,
                classId,
                isLocal,
                isBot,
                x: 240 + Math.random() * 180,
                y: ARENA.floorY,
                targetX: 300,
                targetY: ARENA.floorY,
                vx: 0,
                vy: 0,
                w: 26,
                h: 38,
                hp: cls.maxHp,
                maxHp: cls.maxHp,
                resource: 100,
                maxResource: 100,
                facing: 1,
                grounded: false,
                jumpsLeft: 2,
                dead: false,
                reviveProgress: 0,
                animTimer: 0,
                swingTimer: 0,
                whirlwindTimer: 0,
                botCooldowns: { primary: 0.4, Q: 2.0, E: 3.0, R: 6.0 },
                botJumpTimer: 1.2
            };
        }
