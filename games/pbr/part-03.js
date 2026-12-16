        // =========================================================================
        // 8. UNIQUE BOSS AI BEHAVIORS (ALL 10 BOSSES)
        // =========================================================================
        function updateBossAI(dt) {
            const b = state.boss;
            if (!b || b.hp <= 0) return;

            if (b.flashTimer > 0) b.flashTimer -= dt;
            if (b.stunTimer > 0) {
                b.stunTimer -= dt;
                return;
            }
            const speedMult = (b.rootTimer > 0 ? 0.5 : 1.0) * (b.phase2 ? 1.35 : 1.0);
            if (b.rootTimer > 0) b.rootTimer -= dt;

            // Find closest living player
            const livingPlayers = state.players.filter(p => !p.dead);
            if (livingPlayers.length === 0) {
                if (state.mode === 'playing') {
                    state.mode = 'defeat';
                    showCenterBanner(
                        'PARTY WIPED OUT',
                        `${b.name} stands victorious. Regroup and try again!`,
                        [
                            { label: 'Retry Boss', cls: 'bg-amber-500 text-slate-950', fn: () => startMatch(state.selectedStage, true) },
                            { label: 'Lobby', cls: 'bg-slate-700 text-white', fn: returnToLobby }
                        ]
                    );
                }
                return;
            }

            const target = livingPlayers.reduce((best, p) =>
                dist(b.x, b.y, p.x, p.y) < dist(b.x, b.y, best.x, best.y) ? p : best
            , livingPlayers[0]);

            b.aiTimer -= dt * speedMult;
            b.angle += dt * 2.5;

            // Gravity-based bosses (King Slime, Magma Golem)
            if (b.gravity) {
                b.vy += 1250 * dt;
                b.x += b.vx * dt * speedMult;
                b.y += b.vy * dt;

                if (b.y >= ARENA.floorY - b.radius) {
                    if (b.vy > 300) {
                        state.screenShake = 8;
                        spawnBurstParticles(b.x, ARENA.floorY, b.color, 14);
                        // Magma Golem creates lava pillars on stomp
                        if (b.id === 'magma_golem') {
                            [-180, 0, 180].forEach(off => {
                                state.zones.push({
                                    x: clamp(b.x + off, 60, ARENA.width - 60),
                                    y: ARENA.floorY,
                                    radius: 45,
                                    color: '#f97316',
                                    type: 'lava',
                                    life: 2.2,
                                    maxLife: 2.2,
                                    tickTimer: 0.35
                                });
                            });
                        }
                    }
                    b.y = ARENA.floorY - b.radius;
                    b.vy = 0;
                    b.vx *= 0.8;
                }
                if (b.x < b.radius + 20) { b.x = b.radius + 20; b.vx = Math.abs(b.vx); }
                if (b.x > ARENA.width - b.radius - 20) { b.x = ARENA.width - b.radius - 20; b.vx = -Math.abs(b.vx); }
            } else {
                // Flying / Hovering bosses smooth tracking
                const desiredX = clamp(target.x + Math.cos(b.angle * 0.7) * 280, 100, ARENA.width - 100);
                const desiredY = clamp(210 + Math.sin(b.angle * 1.1) * 110, 90, 440);
                b.x += (desiredX - b.x) * 1.6 * dt * speedMult;
                b.y += (desiredY - b.y) * 1.6 * dt * speedMult;
            }

            // Contact damage check
            livingPlayers.forEach(p => {
                if (dist(b.x, b.y, p.x, p.y - 20) < b.radius + 16) {
                    damagePlayer(p, 18 + state.selectedStage * 2);
                }
            });

            // Attack Patterns when timer triggers
            if (b.aiTimer <= 0) {
                b.attackIndex = (b.attackIndex + 1) % 3;
                const aimAngle = Math.atan2((target.y - 20) - b.y, target.x - b.x);

                switch (b.id) {
                    case 'king_slime':
                        b.aiTimer = 1.9;
                        if (b.attackIndex === 0) {
                            // High leap toward player
                            b.vy = -680;
                            b.vx = (target.x - b.x) * 1.2;
                        } else if (b.attackIndex === 1) {
                            // Slime volley
                            for (let i = -2; i <= 2; i++) {
                                spawnBossProj(b.x, b.y, aimAngle + i * 0.25, 360, 10, '#4ade80', 18);
                            }
                        } else if (state.minions.length < 4) {
                            // Spawn Mini Slime
                            state.minions.push({ x: b.x, y: b.y, vx: (Math.random() - 0.5) * 300, vy: -350, radius: 18, hp: 90, maxHp: 90, color: '#22c55e' });
                        }
                        break;

                    case 'eye_of_terror':
                        b.aiTimer = 1.65;
                        if (b.attackIndex === 0) {
                            // Triple laser burst
                            [-0.16, 0, 0.16].forEach(off => spawnBossProj(b.x, b.y, aimAngle + off, 520, 8, '#f43f5e', 22));
                        } else if (b.attackIndex === 1) {
                            // Rapid dash toward target
                            b.x += Math.cos(aimAngle) * 190;
                            b.y += Math.sin(aimAngle) * 140;
                            spawnBurstParticles(b.x, b.y, '#ef4444', 15);
                        } else {
                            // Radial blood ring
                            for (let i = 0; i < 10; i++) {
                                spawnBossProj(b.x, b.y, (Math.PI * 2 * i) / 10, 340, 8, '#fb7185', 20);
                            }
                        }
                        break;

                    case 'skeletal_warden':
                        b.aiTimer = 1.75;
                        if (b.attackIndex === 0) {
                            // Spinning bone spiral
                            for (let i = 0; i < 8; i++) {
                                spawnBossProj(b.x, b.y, b.angle + (Math.PI * 2 * i) / 8, 380, 9, '#f1f5f9', 24);
                            }
                        } else {
                            // Dual hand slam projectiles
                            [-85, 85].forEach(hx => {
                                spawnBossProj(b.x + hx, b.y + 40, aimAngle, 490, 12, '#cbd5e1', 26);
                            });
                        }
                        break;

                    case 'magma_golem':
                        b.aiTimer = 2.0;
                        if (b.attackIndex === 0) {
                            b.vy = -590;
                            b.vx = (target.x - b.x) * 1.0;
                        } else {
                            // Arcing molten boulders
                            [-260, 0, 260].forEach(vx => {
                                state.projectiles.push({
                                    x: b.x, y: b.y - 20, vx, vy: -520, radius: 14,
                                    color: '#fb923c', damage: 28, fromPlayer: false, gravity: true, life: 3.5
                                });
                            });
                        }
                        break;

                    case 'frost_wyvern':
                        b.aiTimer = 1.5;
                        if (b.attackIndex === 0) {
                            // Ice breath cone
                            for (let i = -3; i <= 3; i++) {
                                spawnBossProj(b.x, b.y, aimAngle + i * 0.12, 480, 7, '#7dd3fc', 26);
                            }
                        } else {
                            // Falling icicles across arena
                            for (let i = 0; i < 7; i++) {
                                spawnBossProj(120 + i * 175, 20, Math.PI / 2, 460, 9, '#e0f2fe', 28);
                            }
                        }
                        break;

                    case 'clockwork_overlord':
                        b.aiTimer = 1.6;
                        if (b.attackIndex === 0) {
                            // Gear barrage
                            for (let i = 0; i < 12; i++) {
                                spawnBossProj(b.x, b.y, (Math.PI * 2 * i) / 12 + b.angle, 410, 10, '#facc15', 30);
                            }
                        } else {
                            // High-speed railgun beam burst
                            for (let k = 0; k < 4; k++) {
                                setTimeout(() => {
                                    if (state.mode === 'playing' && state.boss) {
                                        spawnBossProj(state.boss.x, state.boss.y, aimAngle, 680, 8, '#fef08a', 26);
                                    }
                                }, k * 90);
                            }
                        }
                        break;

                    case 'abyssal_leviathan':
                        b.aiTimer = 1.55;
                        if (b.attackIndex === 0) {
                            // Tidal wave sweep from side
                            const fromLeft = Math.random() < 0.5;
                            for (let row = 0; row < 4; row++) {
                                spawnBossProj(fromLeft ? 20 : ARENA.width - 20, ARENA.floorY - 30 - row * 48, fromLeft ? 0 : Math.PI, 430, 12, '#22d3ee', 30);
                            }
                        } else {
                            // Lightning bolts from sky onto player X
                            state.zones.push({
                                x: target.x, y: ARENA.floorY - 120, radius: 55,
                                color: '#38bdf8', type: 'sunbeam', life: 1.3, maxLife: 1.3, tickTimer: 0.3
                            });
                        }
                        break;

                    case 'shadow_assassin':
                        b.aiTimer = 1.35;
                        // Blink behind player and throw kunai fan
                        spawnBurstParticles(b.x, b.y, '#a855f7', 16);
                        b.x = clamp(target.x - target.facing * 150, 80, ARENA.width - 80);
                        b.y = clamp(target.y - 70, 90, 500);
                        spawnBurstParticles(b.x, b.y, '#e9d5ff', 16);
                        const newAim = Math.atan2((target.y - 20) - b.y, target.x - b.x);
                        for (let i = -3; i <= 3; i++) {
                            spawnBossProj(b.x, b.y, newAim + i * 0.16, 560, 7, '#c084fc', 32);
                        }
                        break;

                    case 'celestial_seraph':
                        b.aiTimer = 1.45;
                        if (b.attackIndex === 0) {
                            // Sacred bullet-hell feather ring
                            for (let i = 0; i < 16; i++) {
                                spawnBossProj(b.x, b.y, (Math.PI * 2 * i) / 16 + b.angle, 370, 8, '#fde047', 32);
                            }
                        } else {
                            // Twin radiant pillars
                            [-160, 160].forEach(off => {
                                state.zones.push({
                                    x: clamp(target.x + off, 70, ARENA.width - 70),
                                    y: ARENA.floorY - 150, radius: 52,
                                    color: '#fef08a', type: 'sunbeam', life: 1.5, maxLife: 1.5, tickTimer: 0.25
                                });
                            });
                        }
                        break;

                    case 'void_emperor':
                        b.aiTimer = 1.3;
                        if (b.attackIndex === 0) {
                            // Dimensional rift spiral (20 projectiles)
                            for (let i = 0; i < 20; i++) {
                                spawnBossProj(b.x, b.y, (Math.PI * 2 * i) / 20 + b.angle, 420, 9, '#ec4899', 35);
                            }
                        } else if (b.attackIndex === 1) {
                            // Void gravity singularity
                            state.zones.push({
                                x: 640 + (Math.random() - 0.5) * 300,
                                y: 360,
                                radius: 180,
                                color: '#8b5cf6',
                                type: 'gravity',
                                life: 3.5,
                                maxLife: 3.5,
                                tickTimer: 0.4
                            });
                        } else {
                            // Meteor + Laser crossfire
                            for (let i = -2; i <= 2; i++) {
                                spawnBossProj(b.x, b.y, aimAngle + i * 0.18, 600, 9, '#a855f7', 36);
                            }
                        }
                        break;
                }
            }
        }

        function spawnBossProj(x, y, angle, speed, radius, color, damage) {
            state.projectiles.push({
                x, y,
                vx: Math.cos(angle) * speed,
                vy: Math.sin(angle) * speed,
                radius,
                color,
                damage,
                fromPlayer: false,
                life: 4.0
            });
        }

        function damagePlayer(player, rawDmg) {
            if (player.dead) return;
            if (player.isLocal && state.localBuffs.invuln > 0) return;

            const cls = CLASSES[player.classId];
            const mitigated = Math.max(4, Math.round(rawDmg * (1 - cls.armor)));
            player.hp = Math.max(0, player.hp - mitigated);

            if (player.isLocal) {
                state.localBuffs.invuln = 0.65;
                state.screenShake = 9;
                sfx.playerHurt();
            }
            addFloatingText(player.x, player.y - 42, `-${mitigated}`, '#f87171', 12);
            spawnBurstParticles(player.x, player.y - 20, '#ef4444', 8);

            if (player.hp <= 0) {
                player.dead = true;
                player.reviveProgress = 0;
                addFloatingText(player.x, player.y - 55, 'FALLEN! (Stand near to Revive)', '#fca5a5', 11);
            }
        }
