        function startMatch(stageIdx, broadcast = true) {
            sfx.init();
            sfx.bossRoar();
            state.selectedStage = stageIdx;
            state.mode = 'playing';
            state.projectiles = [];
            state.zones = [];
            state.minions = [];
            state.particles = [];
            state.floatingTexts = [];
            state.cooldowns = { primary: 0, Q: 0, E: 0, R: 0 };
            state.localBuffs = { warcry: 0, invuln: 0, slow: 0 };

            // Build party roster
            state.players = [];
            const myUid = currentUser ? currentUser.uid : 'local';
            state.players.push(createPlayerEntity(myUid, state.playerName, state.selectedClass, true, false));

            // Add connected remote players
            Object.values(state.partyMembers).forEach(m => {
                if (m.uid !== myUid && state.players.length < 4) {
                    state.players.push(createPlayerEntity(m.uid, m.name, m.classId, false, false));
                }
            });

            // Fill remaining slots with AI Allies if toggled
            if (state.fillBots) {
                const botPool = ['warrior', 'nature', 'mage', 'archer'].filter(c => c !== state.selectedClass);
                let bIdx = 0;
                while (state.players.length < 4) {
                    const bClass = botPool[bIdx % botPool.length];
                    const botNames = { warrior: 'Sir Roland', mage: 'Lyra', archer: 'Robin', nature: 'Sylva' };
                    state.players.push(createPlayerEntity('bot_' + bIdx, botNames[bClass], bClass, false, true));
                    bIdx++;
                }
            }

            spawnBoss(stageIdx);

            // Switch UI
            document.getElementById('lobbyOverlay').classList.add('hidden');
            document.getElementById('gameHud').classList.remove('hidden');
            document.getElementById('btnLeaveMatch').classList.remove('hidden');
            document.getElementById('centerBanner').classList.add('hidden');
            renderAbilityHud();

            if (broadcast && isOnlineReady && state.isHost) {
                pushRoomMeta({
                    status: 'playing',
                    stage: stageIdx,
                    bossSync: { stage: stageIdx, hp: state.boss.hp, x: state.boss.x, y: state.boss.y }
                });
            }
        }

        function spawnBoss(stageIdx) {
            const def = BOSSES[stageIdx];
            // Scale boss HP slightly based on player count so co-op feels balanced
            const partyScale = 1 + (state.players.length - 1) * 0.45;
            const scaledHp = Math.round(def.maxHp * partyScale);

            state.selectedStage = stageIdx;
            state.projectiles = [];
            state.zones = [];
            state.minions = [];

            state.boss = {
                ...def,
                hp: scaledHp,
                maxHp: scaledHp,
                x: 920,
                y: def.gravity ? ARENA.floorY - def.radius : 280,
                vx: 0,
                vy: 0,
                aiTimer: 1.5,
                attackIndex: 0,
                phase2: false,
                rootTimer: 0,
                stunTimer: 0,
                flashTimer: 0,
                angle: 0,
                // Extra appendages for Skeletal Warden / Clockwork
                hands: [
                    { x: 840, y: 340, vx: 0, vy: 0 },
                    { x: 1000, y: 340, vx: 0, vy: 0 }
                ]
            };

            // Revive any fallen allies on new stage transition with 60% HP
            state.players.forEach(p => {
                if (p.dead) {
                    p.dead = false;
                    p.hp = Math.round(p.maxHp * 0.6);
                } else {
                    p.hp = Math.min(p.maxHp, p.hp + Math.round(p.maxHp * 0.35));
                }
            });

            document.getElementById('hudBossStage').textContent = `BOSS ${def.stage}/10`;
            document.getElementById('hudBossName').textContent = def.name;
            addFloatingText(640, 200, `STAGE ${def.stage}: ${def.name}`, '#fde047', 18);
        }

        function returnToLobby() {
            state.mode = 'lobby';
            document.getElementById('lobbyOverlay').classList.remove('hidden');
            document.getElementById('gameHud').classList.add('hidden');
            document.getElementById('btnLeaveMatch').classList.add('hidden');
            document.getElementById('centerBanner').classList.add('hidden');
            if (isOnlineReady && state.isHost) {
                pushRoomMeta({ status: 'lobby' });
            }
        }

        // =========================================================================
        // 7. COMBAT ABILITIES & PROJECTILES
        // =========================================================================
        function triggerPrimaryAttack(player, aimX, aimY) {
            const cls = CLASSES[player.classId];
            const angle = Math.atan2(aimY - (player.y - 20), aimX - player.x);
            player.facing = Math.cos(angle) >= 0 ? 1 : -1;
            player.swingTimer = 0.22;

            const dmgMult = (player.isLocal && state.localBuffs.warcry > 0) ? 1.35 : 1.0;

            if (player.classId === 'warrior') {
                sfx.swing();
                // Broadsword melee arc + short energy wave
                const reach = 95;
                const hitX = player.x + Math.cos(angle) * 55;
                const hitY = (player.y - 20) + Math.sin(angle) * 55;
                spawnSlashParticles(hitX, hitY, angle, '#f87171');
                checkMeleeHit(hitX, hitY, reach, Math.round(48 * dmgMult), player);
            } else if (player.classId === 'mage') {
                sfx.magicCast();
                state.projectiles.push({
                    x: player.x + Math.cos(angle) * 18,
                    y: player.y - 22 + Math.sin(angle) * 18,
                    vx: Math.cos(angle) * 680,
                    vy: Math.sin(angle) * 680,
                    radius: 8,
                    color: '#60a5fa',
                    damage: Math.round(42 * dmgMult),
                    fromPlayer: true,
                    ownerId: player.uid,
                    life: 1.8,
                    type: 'arcane_bolt'
                });
            } else if (player.classId === 'archer') {
                sfx.shootArrow();
                state.projectiles.push({
                    x: player.x + Math.cos(angle) * 18,
                    y: player.y - 22 + Math.sin(angle) * 18,
                    vx: Math.cos(angle) * 860,
                    vy: Math.sin(angle) * 860,
                    radius: 6,
                    color: '#fbbf24',
                    damage: Math.round(36 * dmgMult),
                    fromPlayer: true,
                    ownerId: player.uid,
                    piercing: true,
                    life: 1.6,
                    type: 'arrow'
                });
            } else if (player.classId === 'nature') {
                sfx.natureCast();
                // Fires 2 spread thorn darts
                [-0.08, 0.08].forEach(offset => {
                    const a = angle + offset;
                    state.projectiles.push({
                        x: player.x + Math.cos(a) * 18,
                        y: player.y - 22 + Math.sin(a) * 18,
                        vx: Math.cos(a) * 640,
                        vy: Math.sin(a) * 640,
                        radius: 6,
                        color: '#34d399',
                        damage: Math.round(22 * dmgMult),
                        fromPlayer: true,
                        ownerId: player.uid,
                        life: 1.5,
                        type: 'thorn'
                    });
                });
            }
        }

        function triggerAbility(player, slot, aimX, aimY) {
            const angle = Math.atan2(aimY - (player.y - 20), aimX - player.x);
            const dmgMult = (player.isLocal && state.localBuffs.warcry > 0) ? 1.35 : 1.0;

            if (player.classId === 'warrior') {
                if (slot === 'Q') {
                    // Shield Bash: Dash toward aim, stun boss on impact
                    sfx.swing();
                    player.vx = Math.cos(angle) * 720;
                    player.vy = Math.sin(angle) * 420 - 120;
                    if (player.isLocal) state.localBuffs.invuln = 0.45;
                    spawnBurstParticles(player.x, player.y - 20, '#fca5a5', 14);
                    if (state.boss && dist(player.x, player.y - 20, state.boss.x, state.boss.y) < state.boss.radius + 95) {
                        damageBoss(Math.round(95 * dmgMult), player, true);
                        state.boss.stunTimer = 1.4;
                        addFloatingText(state.boss.x, state.boss.y - 40, 'STUNNED!', '#fde047', 14);
                    }
                } else if (slot === 'E') {
                    // Whirlwind Spin
                    sfx.swing();
                    player.whirlwindTimer = 0.85;
                    spawnBurstParticles(player.x, player.y - 20, '#ef4444', 18);
                    checkMeleeHit(player.x, player.y - 20, 125, Math.round(115 * dmgMult), player);
                } else if (slot === 'R') {
                    // Titan Warcry: Team buff + heal shield
                    sfx.heal();
                    if (player.isLocal) state.localBuffs.warcry = 7.0;
                    state.players.forEach(ally => {
                        if (!ally.dead) {
                            ally.hp = Math.min(ally.maxHp, ally.hp + 45);
                            spawnBurstParticles(ally.x, ally.y - 20, '#fbbf24', 14);
                        }
                    });
                    addFloatingText(player.x, player.y - 45, 'WARCRY! +DMG & SHIELD', '#fbbf24', 13);
                }
            } else if (player.classId === 'mage') {
                if (slot === 'Q') {
                    // Meteor Strike at cursor
                    sfx.magicCast();
                    const targetX = clamp(aimX, 80, ARENA.width - 80);
                    state.projectiles.push({
                        x: targetX - 140,
                        y: -40,
                        vx: 220,
                        vy: 780,
                        radius: 26,
                        color: '#f97316',
                        damage: Math.round(165 * dmgMult),
                        fromPlayer: true,
                        ownerId: player.uid,
                        life: 2.0,
                        type: 'meteor'
                    });
                } else if (slot === 'E') {
                    // Blink Teleport
                    sfx.magicCast();
                    spawnBurstParticles(player.x, player.y - 20, '#60a5fa', 16);
                    player.x = clamp(player.x + Math.cos(angle) * 210, 40, ARENA.width - 40);
                    player.y = clamp(player.y + Math.sin(angle) * 180, 60, ARENA.floorY);
                    player.vy = -80;
                    if (player.isLocal) state.localBuffs.invuln = 0.55;
                    spawnBurstParticles(player.x, player.y - 20, '#93c5fd', 16);
                } else if (slot === 'R') {
                    // Arcane Nova: 16 bolts radially
                    sfx.magicCast();
                    for (let i = 0; i < 16; i++) {
                        const a = (Math.PI * 2 * i) / 16;
                        state.projectiles.push({
                            x: player.x,
                            y: player.y - 20,
                            vx: Math.cos(a) * 620,
                            vy: Math.sin(a) * 620,
                            radius: 9,
                            color: '#c084fc',
                            damage: Math.round(68 * dmgMult),
                            fromPlayer: true,
                            ownerId: player.uid,
                            piercing: true,
                            life: 1.8,
                            type: 'arcane_bolt'
                        });
                    }
                }
            } else if (player.classId === 'archer') {
                if (slot === 'Q') {
                    // Multi-Shot 5-arrow fan
                    sfx.shootArrow();
                    for (let i = -2; i <= 2; i++) {
                        const a = angle + i * 0.11;
                        state.projectiles.push({
                            x: player.x,
                            y: player.y - 20,
                            vx: Math.cos(a) * 840,
                            vy: Math.sin(a) * 840,
                            radius: 6,
                            color: '#fde047',
                            damage: Math.round(44 * dmgMult),
                            fromPlayer: true,
                            ownerId: player.uid,
                            life: 1.6,
                            type: 'arrow'
                        });
                    }
                } else if (slot === 'E') {
                    // Acrobat Backflip + 3 downward arrows
                    sfx.jump();
                    player.vx = -player.facing * 480;
                    player.vy = -440;
                    player.jumpsLeft = 1;
                    if (player.isLocal) state.localBuffs.invuln = 0.45;
                    [-0.2, 0, 0.2].forEach(off => {
                        const a = angle + off;
                        state.projectiles.push({
                            x: player.x,
                            y: player.y - 20,
                            vx: Math.cos(a) * 800,
                            vy: Math.sin(a) * 800,
                            radius: 6,
                            color: '#fbbf24',
                            damage: Math.round(38 * dmgMult),
                            fromPlayer: true,
                            ownerId: player.uid,
                            life: 1.5,
                            type: 'arrow'
                        });
                    });
                } else if (slot === 'R') {
                    // Rain of Arrows at target X
                    sfx.shootArrow();
                    const centerX = clamp(aimX, 100, ARENA.width - 100);
                    for (let i = 0; i < 22; i++) {
                        setTimeout(() => {
                            if (state.mode !== 'playing') return;
                            state.projectiles.push({
                                x: centerX + (Math.random() - 0.5) * 240,
                                y: -20 - Math.random() * 80,
                                vx: (Math.random() - 0.5) * 40,
                                vy: 880,
                                radius: 6,
                                color: '#f59e0b',
                                damage: Math.round(34 * dmgMult),
                                fromPlayer: true,
                                ownerId: player.uid,
                                life: 1.4,
                                type: 'arrow'
                            });
                        }, i * 35);
                    }
                }
            } else if (player.classId === 'nature') {
                if (slot === 'Q') {
                    // Healing Bloom Totem
                    sfx.heal();
                    state.zones.push({
                        x: player.x,
                        y: player.y,
                        radius: 135,
                        color: '#10b981',
                        type: 'heal',
                        life: 7.0,
                        maxLife: 7.0,
                        tickTimer: 0.4
                    });
                    addFloatingText(player.x, player.y - 40, 'HEALING BLOOM', '#6ee7b7', 12);
                } else if (slot === 'E') {
                    // Briar Roots under boss or cursor
                    sfx.natureCast();
                    const rx = state.boss ? state.boss.x : aimX;
                    const ry = state.boss ? state.boss.y : aimY;
                    state.zones.push({
                        x: rx,
                        y: ry,
                        radius: 110,
                        color: '#059669',
                        type: 'roots',
                        life: 4.5,
                        maxLife: 4.5,
                        tickTimer: 0.45
                    });
                    if (state.boss) state.boss.rootTimer = 3.5;
                } else if (slot === 'R') {
                    // Wrath of Gaia: 4 Homing Forest Spirits + Party Heal
                    sfx.heal();
                    state.players.forEach(ally => {
                        if (!ally.dead) {
                            ally.hp = Math.min(ally.maxHp, ally.hp + 55);
                            spawnBurstParticles(ally.x, ally.y - 20, '#34d399', 12);
                        }
                    });
                    for (let i = 0; i < 5; i++) {
                        const a = -Math.PI / 2 + (i - 2) * 0.4;
                        state.projectiles.push({
                            x: player.x,
                            y: player.y - 25,
                            vx: Math.cos(a) * 420,
                            vy: Math.sin(a) * 420,
                            radius: 11,
                            color: '#6ee7b7',
                            damage: Math.round(85 * dmgMult),
                            fromPlayer: true,
                            ownerId: player.uid,
                            homing: true,
                            life: 3.2,
                            type: 'spirit'
                        });
                    }
                }
            }
        }

        function checkMeleeHit(cx, cy, radius, damage, player) {
            if (state.boss && dist(cx, cy, state.boss.x, state.boss.y) <= radius + state.boss.radius) {
                damageBoss(damage, player, Math.random() < 0.25);
            }
            state.minions.forEach(m => {
                if (dist(cx, cy, m.x, m.y) <= radius + m.radius) {
                    m.hp -= damage;
                    spawnBurstParticles(m.x, m.y, m.color, 6);
                }
            });
        }

        function damageBoss(amount, attacker, isCrit = false) {
            if (!state.boss || state.boss.hp <= 0) return;
            const finalDmg = isCrit ? Math.round(amount * 1.5) : amount;
            state.boss.hp = Math.max(0, state.boss.hp - finalDmg);
            state.boss.flashTimer = 0.08;
            sfx.hit();

            addFloatingText(
                state.boss.x + (Math.random() - 0.5) * 40,
                state.boss.y - state.boss.radius - 10,
                isCrit ? `${finalDmg}!` : `${finalDmg}`,
                isCrit ? '#fde047' : '#ffffff',
                isCrit ? 15 : 12
            );

            // Phase 2 transition at 50% HP
            if (!state.boss.phase2 && state.boss.hp <= state.boss.maxHp * 0.5) {
                state.boss.phase2 = true;
                state.screenShake = 14;
                sfx.bossRoar();
                spawnBurstParticles(state.boss.x, state.boss.y, state.boss.color, 35);
                addFloatingText(state.boss.x, state.boss.y - 60, 'ENRAGED PHASE 2!', '#f43f5e', 16);
            }

            // Boss Defeated!
            if (state.boss.hp <= 0) {
                onBossDefeated();
            }
        }

        function onBossDefeated() {
            state.screenShake = 20;
            sfx.victory();
            spawnBurstParticles(state.boss.x, state.boss.y, state.boss.color, 60);
            spawnBurstParticles(state.boss.x, state.boss.y, '#fde047', 40);
            state.minions = [];
            state.projectiles = state.projectiles.filter(p => p.fromPlayer);

            if (state.selectedStage < BOSSES.length - 1) {
                const nextStage = state.selectedStage + 1;
                showCenterBanner(
                    `${state.boss.name} SLAIN!`,
                    `Next up: Stage ${nextStage + 1} — ${BOSSES[nextStage].name}`,
                    []
                );
                state.stageTransitionTimer = 3.2;
            } else {
                state.mode = 'victory';
                showCenterBanner(
                    '🏆 CHAMPION OF REALMS!',
                    'All 10 Legendary Bosses have been vanquished!',
                    [
                        { label: 'Play Again', cls: 'bg-emerald-500 text-slate-950', fn: () => startMatch(0, true) },
                        { label: 'Return to Lobby', cls: 'bg-slate-700 text-white', fn: returnToLobby }
                    ]
                );
            }
        }
