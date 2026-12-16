        // =========================================================================
        // 11. PARTICLE HELPERS & HUD UPDATES
        // =========================================================================
        function spawnBurstParticles(x, y, color, count) {
            for (let i = 0; i < count; i++) {
                const a = Math.random() * Math.PI * 2;
                const spd = 60 + Math.random() * 260;
                state.particles.push({
                    x, y,
                    vx: Math.cos(a) * spd,
                    vy: Math.sin(a) * spd - 60,
                    size: 4 + Math.random() * 5,
                    color,
                    life: 0.35 + Math.random() * 0.35
                });
            }
        }

        function spawnSlashParticles(x, y, angle, color) {
            for (let i = -3; i <= 3; i++) {
                const a = angle + i * 0.25;
                state.particles.push({
                    x: x + Math.cos(a) * 24,
                    y: y + Math.sin(a) * 24,
                    vx: Math.cos(a) * 140,
                    vy: Math.sin(a) * 140,
                    size: 6,
                    color,
                    life: 0.22
                });
            }
        }

        function addFloatingText(x, y, text, color = '#fff', size = 12) {
            state.floatingTexts.push({ x, y, text, color, size, life: 0.95 });
        }

        function renderAbilityHud() {
            const cls = CLASSES[state.selectedClass];
            const bar = document.getElementById('hudAbilitiesBar');
            const slots = [
                { key: 'LMB', name: cls.primaryName, cdKey: 'primary', maxCd: cls.primaryCd, color: 'border-slate-500' },
                { key: 'Q', name: cls.abilities.Q.name, cdKey: 'Q', maxCd: cls.abilities.Q.cd, color: 'border-cyan-400' },
                { key: 'E', name: cls.abilities.E.name, cdKey: 'E', maxCd: cls.abilities.E.cd, color: 'border-emerald-400' },
                { key: 'R', name: cls.abilities.R.name, cdKey: 'R', maxCd: cls.abilities.R.cd, color: 'border-purple-400' }
            ];
            bar.innerHTML = slots.map(s => `
                <button data-skill="${s.cdKey}" class="relative overflow-hidden bg-slate-950/90 border-2 ${s.color} rounded-xl px-2.5 py-2 w-20 sm:w-24 text-left shadow-lg active:scale-95">
                    <div class="flex justify-between items-center">
                        <span class="pixel-font text-[10px] text-amber-300">${s.key}</span>
                        <span id="cdText_${s.cdKey}" class="text-[10px] font-mono text-slate-300">READY</span>
                    </div>
                    <div class="text-[10px] font-bold text-white truncate mt-1">${s.name}</div>
                    <div id="cdOverlay_${s.cdKey}" class="absolute inset-0 bg-slate-950/75 pointer-events-none transition-all duration-75" style="height: 0%"></div>
                </button>
            `).join('');

            // Allow clicking/tapping ability buttons directly on touch devices
            bar.querySelectorAll('button').forEach(btn => {
                btn.onclick = () => {
                    const sk = btn.getAttribute('data-skill');
                    const me = state.players.find(p => p.isLocal);
                    if (!me || me.dead) return;
                    const aimX = state.boss ? state.boss.x : state.mouse.x;
                    const aimY = state.boss ? state.boss.y : state.mouse.y;
                    if (sk === 'primary' && state.cooldowns.primary <= 0) {
                        state.cooldowns.primary = cls.primaryCd;
                        triggerPrimaryAttack(me, aimX, aimY);
                    } else if (['Q', 'E', 'R'].includes(sk) && state.cooldowns[sk] <= 0) {
                        state.cooldowns[sk] = cls.abilities[sk].cd;
                        triggerAbility(me, sk, aimX, aimY);
                    }
                };
            });
        }

        function updateHudDom() {
            const me = state.players.find(p => p.isLocal);
            if (me) {
                document.getElementById('hudLocalName').textContent = `${me.name} (${CLASSES[me.classId].name})`;
                document.getElementById('hudLocalHpText').textContent = `${Math.ceil(me.hp)}/${me.maxHp}`;
                document.getElementById('hudLocalHpBar').style.width = `${(me.hp / me.maxHp) * 100}%`;
                const buffActive = state.localBuffs.warcry > 0;
                document.getElementById('hudLocalResourceLabel').textContent = buffActive ? '🔥 WARCRY BUFF ACTIVE' : 'Combat Focus';
                document.getElementById('hudLocalResourceBar').style.width = buffActive ? `${(state.localBuffs.warcry / 7) * 100}%` : '100%';
            }

            if (state.boss) {
                document.getElementById('hudBossHpText').textContent = `${Math.ceil(state.boss.hp).toLocaleString()} / ${state.boss.maxHp.toLocaleString()}`;
                document.getElementById('hudBossHpBar').style.width = `${(state.boss.hp / state.boss.maxHp) * 100}%`;
            }

            // Cooldown overlays
            const cls = CLASSES[state.selectedClass];
            const maxMap = { primary: cls.primaryCd, Q: cls.abilities.Q.cd, E: cls.abilities.E.cd, R: cls.abilities.R.cd };
            ['primary', 'Q', 'E', 'R'].forEach(k => {
                const rem = state.cooldowns[k];
                const txt = document.getElementById(`cdText_${k}`);
                const ov = document.getElementById(`cdOverlay_${k}`);
                if (txt && ov) {
                    txt.textContent = rem > 0 ? `${rem.toFixed(1)}s` : 'READY';
                    ov.style.height = rem > 0 ? `${Math.min(100, (rem / maxMap[k]) * 100)}%` : '0%';
                }
            });

            // Party mini-frames
            const partyHud = document.getElementById('hudPartyContainer');
            partyHud.innerHTML = state.players.map(p => {
                const pCls = CLASSES[p.classId];
                const pct = Math.max(0, (p.hp / p.maxHp) * 100);
                return `
                    <div class="bg-slate-950/85 border ${p.dead ? 'border-rose-500' : 'border-slate-700'} rounded-lg px-2.5 py-1.5 min-w-[125px]">
                        <div class="flex justify-between text-[10px] font-bold">
                            <span class="text-white truncate max-w-[75px]">${escapeHtml(p.name)}</span>
                            <span style="color:${pCls.accent}">${p.dead ? 'DEAD' : Math.ceil(p.hp)}</span>
                        </div>
                        <div class="w-full h-1.5 bg-slate-800 rounded mt-1 overflow-hidden">
                            <div class="h-full ${p.dead ? 'bg-rose-600' : 'bg-emerald-400'}" style="width:${pct}%"></div>
                        </div>
                    </div>
                `;
            }).join('');
        }

        function showCenterBanner(title, sub, buttons) {
            const banner = document.getElementById('centerBanner');
            document.getElementById('centerBannerTitle').textContent = title;
            document.getElementById('centerBannerSub').textContent = sub;
            const act = document.getElementById('centerBannerActions');
            act.innerHTML = '';
            buttons.forEach(b => {
                const btn = document.createElement('button');
                btn.className = `pixel-btn px-4 py-2 rounded-lg text-xs font-bold ${b.cls}`;
                btn.textContent = b.label;
                btn.onclick = b.fn;
                act.appendChild(btn);
            });
            banner.classList.remove('hidden');
        }

        // =========================================================================
        // 12. INPUT LISTENERS & UI EVENTS
        // =========================================================================
        window.addEventListener('keydown', e => {
            state.keys[e.code] = true;
            if (state.mode !== 'playing') return;
            const me = state.players.find(p => p.isLocal);
            if (!me || me.dead) return;

            if ((e.code === 'Space' || e.code === 'KeyW' || e.code === 'ArrowUp') && me.jumpsLeft > 0) {
                me.vy = -590;
                me.jumpsLeft--;
                sfx.jump();
                spawnBurstParticles(me.x, me.y, '#cbd5e1', 5);
            }

            const cls = CLASSES[me.classId];
            if (e.code === 'KeyQ' && state.cooldowns.Q <= 0) {
                state.cooldowns.Q = cls.abilities.Q.cd;
                triggerAbility(me, 'Q', state.mouse.x, state.mouse.y);
            }
            if (e.code === 'KeyE' && state.cooldowns.E <= 0) {
                state.cooldowns.E = cls.abilities.E.cd;
                triggerAbility(me, 'E', state.mouse.x, state.mouse.y);
            }
            if (e.code === 'KeyR' && state.cooldowns.R <= 0) {
                state.cooldowns.R = cls.abilities.R.cd;
                triggerAbility(me, 'R', state.mouse.x, state.mouse.y);
            }
        });

        window.addEventListener('keyup', e => { state.keys[e.code] = false; });

        canvas.addEventListener('mousemove', e => {
            const pos = screenToArena(e.clientX, e.clientY);
            state.mouse.x = pos.x;
            state.mouse.y = pos.y;
        });

        canvas.addEventListener('mousedown', e => {
            if (e.button === 0) {
                state.mouse.down = true;
                const pos = screenToArena(e.clientX, e.clientY);
                state.mouse.x = pos.x;
                state.mouse.y = pos.y;
            }
        });
        window.addEventListener('mouseup', () => { state.mouse.down = false; });

        // Touch controls for mobile devices
        const bindHold = (id, keyCode) => {
            const el = document.getElementById(id);
            if (!el) return;
            el.addEventListener('touchstart', e => { e.preventDefault(); state.keys[keyCode] = true; });
            el.addEventListener('touchend', e => { e.preventDefault(); state.keys[keyCode] = false; });
        };
        bindHold('touchLeft', 'KeyA');
        bindHold('touchRight', 'KeyD');
        document.getElementById('touchJump')?.addEventListener('touchstart', e => {
            e.preventDefault();
            const me = state.players.find(p => p.isLocal);
            if (me && !me.dead && me.jumpsLeft > 0) {
                me.vy = -590;
                me.jumpsLeft--;
                sfx.jump();
            }
        });
        document.getElementById('touchAtk')?.addEventListener('touchstart', e => {
            e.preventDefault();
            const me = state.players.find(p => p.isLocal);
            if (me && !me.dead && state.boss) {
                state.mouse.x = state.boss.x;
                state.mouse.y = state.boss.y;
                state.mouse.down = true;
            }
        });
        document.getElementById('touchAtk')?.addEventListener('touchend', () => { state.mouse.down = false; });

        // Lobby Controls
        document.getElementById('playerNameInput').addEventListener('input', e => {
            state.playerName = e.target.value.trim() || 'Hero';
            syncLocalPlayerToParty();
        });

        document.getElementById('toggleBotsCheckbox').addEventListener('change', e => {
            state.fillBots = e.target.checked;
            renderPartyList();
            if (isOnlineReady && state.isHost) pushRoomMeta({ fillBots: state.fillBots });
        });

        document.getElementById('btnCopyLink').addEventListener('click', () => {
            const input = document.getElementById('inviteLinkInput');
            input.select();
            input.setSelectionRange(0, 99999);
            try {
                document.execCommand('copy');
                showToast('Invite Link Copied! Send to up to 3 friends.');
            } catch (err) {
                showToast('Copy the URL from your address bar!');
            }
        });

        document.getElementById('btnJoinRoom').addEventListener('click', () => {
            const code = document.getElementById('joinCodeInput').value.trim().toUpperCase().replace(/[^A-Z0-9]/g, '');
            if (code.length >= 3) {
                connectToRoom(code);
                showToast(`Joined Room ${code}!`);
            }
        });

        document.getElementById('btnStartGame').addEventListener('click', () => {
            startMatch(state.selectedStage, true);
        });

        document.getElementById('btnLeaveMatch').addEventListener('click', returnToLobby);

        document.getElementById('btnAudioToggle').addEventListener('click', () => {
            sfx.muted = !sfx.muted;
            document.getElementById('audioIcon').textContent = sfx.muted ? '🔇' : '🔊';
        });

        // Math Helpers
        function dist(x1, y1, x2, y2) { return Math.hypot(x2 - x1, y2 - y1); }
        function clamp(v, min, max) { return Math.max(min, Math.min(max, v)); }

        // =========================================================================
        // 13. MAIN ANIMATION LOOP
        // =========================================================================
        let lastTime = performance.now();
        function gameLoop(now) {
            const dt = Math.min(0.05, (now - lastTime) / 1000);
            lastTime = now;
            update(dt);
            render();
            requestAnimationFrame(gameLoop);
        }

        window.onload = () => {
            renderClassCards();
            renderClassDetails();
            populateBossDropdown();
            initFirebase();
            requestAnimationFrame(gameLoop);
        };
