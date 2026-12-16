        // =========================================================================
        // 9. PHYSICS, AI ALLIES & GAME LOOP UPDATE
        // =========================================================================
        function update(dt) {
            if (state.mode !== 'playing') return;

            // Stage transition countdown
            if (state.stageTransitionTimer > 0) {
                state.stageTransitionTimer -= dt;
                if (state.stageTransitionTimer <= 0) {
                    document.getElementById('centerBanner').classList.add('hidden');
                    const nextStage = state.selectedStage + 1;
                    spawnBoss(nextStage);
                    if (isOnlineReady && state.isHost) {
                        pushRoomMeta({
                            stage: nextStage,
                            bossSync: { stage: nextStage, hp: state.boss.hp, x: state.boss.x, y: state.boss.y }
                        });
                    }
                }
            }

            // Cooldowns & Buffs
            Object.keys(state.cooldowns).forEach(k => {
                if (state.cooldowns[k] > 0) state.cooldowns[k] = Math.max(0, state.cooldowns[k] - dt);
            });
            if (state.localBuffs.warcry > 0) state.localBuffs.warcry -= dt;
            if (state.localBuffs.invuln > 0) state.localBuffs.invuln -= dt;
            if (state.screenShake > 0) state.screenShake = Math.max(0, state.screenShake - dt * 38);

            // Update Players (Local, Remote, and AI Bots)
            state.players.forEach(p => {
                if (p.swingTimer > 0) p.swingTimer -= dt;
                if (p.whirlwindTimer > 0) p.whirlwindTimer -= dt;

                if (p.dead) {
                    // Check if any living ally stands near fallen soul orb to revive
                    const rescuer = state.players.find(ally => !ally.dead && dist(ally.x, ally.y, p.x, p.y) < 65);
                    if (rescuer) {
                        p.reviveProgress += dt;
                        if (p.reviveProgress >= 2.2) {
                            p.dead = false;
                            p.hp = Math.round(p.maxHp * 0.55);
                            p.reviveProgress = 0;
                            sfx.heal();
                            spawnBurstParticles(p.x, p.y - 20, '#fde047', 22);
                            addFloatingText(p.x, p.y - 45, 'REVIVED!', '#fde047', 14);
                        }
                    } else {
                        p.reviveProgress = Math.max(0, p.reviveProgress - dt * 0.5);
                    }
                    return;
                }

                if (p.isLocal) {
                    updateLocalPlayerPhysics(p, dt);
                } else if (p.isBot) {
                    updateAiBot(p, dt);
                } else {
                    // Smooth interpolation for online co-op teammates
                    p.x += (p.targetX - p.x) * 12 * dt;
                    p.y += (p.targetY - p.y) * 12 * dt;
                    p.animTimer += dt * 8;
                }
            });

            // Update Boss
            if (state.boss && state.boss.hp > 0) {
                updateBossAI(dt);
            }

            // Update Minions
            for (let i = state.minions.length - 1; i >= 0; i--) {
                const m = state.minions[i];
                m.vy += 1100 * dt;
                m.x += m.vx * dt;
                m.y += m.vy * dt;
                if (m.y >= ARENA.floorY - m.radius) {
                    m.y = ARENA.floorY - m.radius;
                    m.vy = -380;
                    const target = state.players.find(p => !p.dead);
                    if (target) m.vx = target.x > m.x ? 160 : -160;
                }
                state.players.forEach(p => {
                    if (!p.dead && dist(m.x, m.y, p.x, p.y - 20) < m.radius + 14) {
                        damagePlayer(p, 14);
                    }
                });
                if (m.hp <= 0) {
                    spawnBurstParticles(m.x, m.y, m.color, 12);
                    state.minions.splice(i, 1);
                }
            }

            // Update Zones (Healing Bloom, Briar Roots, Lava, Sunbeam, Gravity Well)
            for (let i = state.zones.length - 1; i >= 0; i--) {
                const z = state.zones[i];
                z.life -= dt;
                z.tickTimer -= dt;

                if (z.type === 'gravity') {
                    // Pull players gently toward singularity
                    state.players.forEach(p => {
                        if (!p.dead && dist(p.x, p.y, z.x, z.y) < z.radius * 1.8) {
                            const ang = Math.atan2(z.y - p.y, z.x - p.x);
                            p.vx += Math.cos(ang) * 480 * dt;
                            p.vy += Math.sin(ang) * 480 * dt;
                        }
                    });
                }

                if (z.tickTimer <= 0) {
                    z.tickTimer = 0.45;
                    if (z.type === 'heal') {
                        state.players.forEach(p => {
                            if (!p.dead && dist(p.x, p.y, z.x, z.y) <= z.radius) {
                                p.hp = Math.min(p.maxHp, p.hp + 14);
                                spawnBurstParticles(p.x, p.y - 20, '#34d399', 4);
                            }
                        });
                    } else if (z.type === 'roots') {
                        if (state.boss && dist(state.boss.x, state.boss.y, z.x, z.y) <= z.radius + state.boss.radius) {
                            damageBoss(22, state.players[0], false);
                        }
                    } else if (z.type === 'lava' || z.type === 'sunbeam') {
                        state.players.forEach(p => {
                            if (!p.dead && Math.abs(p.x - z.x) < z.radius && Math.abs(p.y - z.y) < 150) {
                                damagePlayer(p, 22);
                            }
                        });
                    }
                }
                if (z.life <= 0) state.zones.splice(i, 1);
            }

            // Update Projectiles
            for (let i = state.projectiles.length - 1; i >= 0; i--) {
                const pr = state.projectiles[i];
                pr.life -= dt;
                if (pr.gravity) pr.vy += 880 * dt;
                if (pr.homing && state.boss && state.boss.hp > 0) {
                    const ang = Math.atan2(state.boss.y - pr.y, state.boss.x - pr.x);
                    pr.vx += Math.cos(ang) * 1400 * dt;
                    pr.vy += Math.sin(ang) * 1400 * dt;
                    const spd = Math.hypot(pr.vx, pr.vy);
                    if (spd > 560) {
                        pr.vx = (pr.vx / spd) * 560;
                        pr.vy = (pr.vy / spd) * 560;
                    }
                }

                pr.x += pr.vx * dt;
                pr.y += pr.vy * dt;

                let remove = pr.life <= 0 || pr.x < -50 || pr.x > ARENA.width + 50 || pr.y > ARENA.floorY + 20;

                if (pr.fromPlayer) {
                    // Check collision with Boss
                    if (state.boss && state.boss.hp > 0 && dist(pr.x, pr.y, state.boss.x, state.boss.y) <= pr.radius + state.boss.radius) {
                        damageBoss(pr.damage, state.players[0], pr.type === 'meteor' || Math.random() < 0.15);
                        spawnBurstParticles(pr.x, pr.y, pr.color, pr.type === 'meteor' ? 24 : 7);
                        if (pr.type === 'meteor') state.screenShake = 11;
                        if (!pr.piercing) remove = true;
                    }
                    // Check collision with Minions
                    state.minions.forEach(m => {
                        if (dist(pr.x, pr.y, m.x, m.y) <= pr.radius + m.radius) {
                            m.hp -= pr.damage;
                            spawnBurstParticles(pr.x, pr.y, pr.color, 5);
                            if (!pr.piercing) remove = true;
                        }
                    });
                } else {
                    // Enemy projectile hitting players
                    state.players.forEach(p => {
                        if (!p.dead && dist(pr.x, pr.y, p.x, p.y - 20) <= pr.radius + 13) {
                            damagePlayer(p, pr.damage);
                            remove = true;
                        }
                    });
                }

                if (remove) state.projectiles.splice(i, 1);
            }

            // Update Particles & Floating Texts
            for (let i = state.particles.length - 1; i >= 0; i--) {
                const pt = state.particles[i];
                pt.x += pt.vx * dt;
                pt.y += pt.vy * dt;
                pt.vy += 320 * dt;
                pt.life -= dt;
                if (pt.life <= 0) state.particles.splice(i, 1);
            }
            for (let i = state.floatingTexts.length - 1; i >= 0; i--) {
                const ft = state.floatingTexts[i];
                ft.y -= 42 * dt;
                ft.life -= dt;
                if (ft.life <= 0) state.floatingTexts.splice(i, 1);
            }

            updateHudDom();
        }

        function updateLocalPlayerPhysics(p, dt) {
            const cls = CLASSES[p.classId];
            let moveDir = 0;
            if (state.keys['KeyA'] || state.keys['ArrowLeft']) moveDir -= 1;
            if (state.keys['KeyD'] || state.keys['ArrowRight']) moveDir += 1;

            if (moveDir !== 0) {
                p.vx = moveDir * cls.speed;
                p.facing = moveDir;
                p.animTimer += dt * 11;
            } else {
                p.vx *= 0.78;
            }

            // Gravity
            const prevY = p.y;
            p.vy += 1380 * dt;
            p.x += p.vx * dt;
            p.y += p.vy * dt;
            p.grounded = false;

            // Arena Walls
            p.x = clamp(p.x, 24, ARENA.width - 24);

            // One-way Platforms (drop down with S / ArrowDown)
            const dropping = state.keys['KeyS'] || state.keys['ArrowDown'];
            if (p.vy >= 0 && !dropping) {
                for (const plat of ARENA.platforms) {
                    if (p.x >= plat.x - 10 && p.x <= plat.x + plat.w + 10 && prevY <= plat.y + 4 && p.y >= plat.y) {
                        p.y = plat.y;
                        p.vy = 0;
                        p.grounded = true;
                        p.jumpsLeft = 2;
                        break;
                    }
                }
            }

            // Floor Collision
            if (p.y >= ARENA.floorY) {
                p.y = ARENA.floorY;
                p.vy = 0;
                p.grounded = true;
                p.jumpsLeft = 2;
            }

            // Continuous Primary Fire if holding mouse
            if (state.mouse.down && state.cooldowns.primary <= 0) {
                state.cooldowns.primary = cls.primaryCd;
                triggerPrimaryAttack(p, state.mouse.x, state.mouse.y);
            }
        }

        function updateAiBot(bot, dt) {
            if (!state.boss || state.boss.hp <= 0) return;
            const cls = CLASSES[bot.classId];
            const preferredDist = bot.classId === 'warrior' ? 75 : 310;
            const dx = state.boss.x - bot.x;

            // Movement AI: maintain preferred combat range & dodge
            if (Math.abs(dx) > preferredDist + 40) {
                bot.vx = Math.sign(dx) * cls.speed * 0.85;
                bot.facing = Math.sign(dx);
                bot.animTimer += dt * 9;
            } else if (Math.abs(dx) < preferredDist - 40) {
                bot.vx = -Math.sign(dx) * cls.speed * 0.85;
                bot.facing = Math.sign(dx);
                bot.animTimer += dt * 9;
            } else {
                bot.vx *= 0.8;
            }

            // Occasional platform jump
            bot.botJumpTimer -= dt;
            if (bot.botJumpTimer <= 0 && bot.grounded) {
                bot.vy = -560;
                bot.botJumpTimer = 1.8 + Math.random() * 2.2;
            }

            const prevY = bot.y;
            bot.vy += 1380 * dt;
            bot.x = clamp(bot.x + bot.vx * dt, 30, ARENA.width - 30);
            bot.y += bot.vy * dt;
            bot.grounded = false;

            if (bot.vy >= 0) {
                for (const plat of ARENA.platforms) {
                    if (bot.x >= plat.x && bot.x <= plat.x + plat.w && prevY <= plat.y + 4 && bot.y >= plat.y) {
                        bot.y = plat.y;
                        bot.vy = 0;
                        bot.grounded = true;
                        break;
                    }
                }
            }
            if (bot.y >= ARENA.floorY) {
                bot.y = ARENA.floorY;
                bot.vy = 0;
                bot.grounded = true;
            }

            // Bot combat cooldowns
            bot.botCooldowns.primary -= dt;
            bot.botCooldowns.Q -= dt;
            bot.botCooldowns.R -= dt;

            if (bot.botCooldowns.primary <= 0) {
                bot.botCooldowns.primary = cls.primaryCd * 1.45;
                triggerPrimaryAttack(bot, state.boss.x, state.boss.y);
            }
            if (bot.botCooldowns.Q <= 0) {
                bot.botCooldowns.Q = cls.abilities.Q.cd * 1.4;
                triggerAbility(bot, 'Q', state.boss.x, state.boss.y);
            }
            if (bot.botCooldowns.R <= 0) {
                bot.botCooldowns.R = cls.abilities.R.cd * 1.3;
                triggerAbility(bot, 'R', state.boss.x, state.boss.y);
            }
        }

        // =========================================================================
        // 10. PIXEL-ART PROCEDURAL RENDERER
        // =========================================================================
        const canvas = document.getElementById('gameCanvas');
        const ctx = canvas.getContext('2d');

        function resizeCanvas() {
            canvas.width = window.innerWidth;
            canvas.height = window.innerHeight;
            ctx.imageSmoothingEnabled = false;
        }
        window.addEventListener('resize', resizeCanvas);
        resizeCanvas();

        function screenToArena(clientX, clientY) {
            const scaleX = ARENA.width / canvas.width;
            const scaleY = ARENA.height / canvas.height;
            return { x: clientX * scaleX, y: clientY * scaleY };
        }

        function render() {
            ctx.save();
            ctx.imageSmoothingEnabled = false;

            // Scale virtual 1280x720 arena cleanly to full viewport
            const scaleX = canvas.width / ARENA.width;
            const scaleY = canvas.height / ARENA.height;
            ctx.scale(scaleX, scaleY);

            // Apply Screen Shake
            if (state.screenShake > 0) {
                const sx = (Math.random() - 0.5) * state.screenShake;
                const sy = (Math.random() - 0.5) * state.screenShake;
                ctx.translate(sx, sy);
            }

            // 1. Parallax Pixel Background (Themed per Boss)
            const currentBoss = state.boss || BOSSES[state.selectedStage];
            const grad = ctx.createLinearGradient(0, 0, 0, ARENA.height);
            grad.addColorStop(0, currentBoss.themeBg[0]);
            grad.addColorStop(1, currentBoss.themeBg[1]);
            ctx.fillStyle = grad;
            ctx.fillRect(0, 0, ARENA.width, ARENA.height);

            // Pixel Stars / Cavern Crystals
            ctx.fillStyle = 'rgba(255, 255, 255, 0.25)';
            for (let i = 0; i < 45; i++) {
                const sx = (i * 197) % ARENA.width;
                const sy = (i * 89) % 420;
                const sz = (i % 3 === 0) ? 4 : 2;
                ctx.fillRect(sx, sy, sz, sz);
            }

            // Distant Pixel Mountains / Cavern Pillars
            ctx.fillStyle = 'rgba(0, 0, 0, 0.28)';
            for (let m = 0; m < 8; m++) {
                const mx = m * 190 - 40;
                const mh = 180 + ((m * 53) % 140);
                ctx.beginPath();
                ctx.moveTo(mx, ARENA.floorY);
                ctx.lineTo(mx + 110, ARENA.floorY - mh);
                ctx.lineTo(mx + 220, ARENA.floorY);
                ctx.fill();
            }

            // 2. Arena Stone Floor & Floating Wooden Platforms
            // Subterranean dirt/stone tiles
            ctx.fillStyle = '#1e293b';
            ctx.fillRect(0, ARENA.floorY, ARENA.width, ARENA.height - ARENA.floorY);
            ctx.fillStyle = '#10b981'; // Terraria-style grass top layer
            ctx.fillRect(0, ARENA.floorY, ARENA.width, 8);
            ctx.fillStyle = '#059669';
            for (let gx = 0; gx < ARENA.width; gx += 16) {
                ctx.fillRect(gx, ARENA.floorY + 8, 8, 4);
            }

            // Floating Timber Platforms
            ARENA.platforms.forEach(plat => {
                ctx.fillStyle = '#78350f';
                ctx.fillRect(plat.x, plat.y, plat.w, plat.h);
                ctx.fillStyle = '#b45309';
                ctx.fillRect(plat.x, plat.y, plat.w, 5);
                ctx.fillStyle = '#451a03';
                for (let px = plat.x + 16; px < plat.x + plat.w; px += 32) {
                    ctx.fillRect(px, plat.y, 4, plat.h);
                }
            });

            // Flickering Wall Torches
            const time = performance.now() * 0.006;
            ARENA.torches.forEach((tx, idx) => {
                ctx.fillStyle = '#78350f';
                ctx.fillRect(tx - 3, ARENA.floorY - 28, 6, 28);
                const flicker = Math.sin(time + idx * 2) * 3;
                ctx.fillStyle = 'rgba(251, 191, 36, 0.18)';
                ctx.beginPath();
                ctx.arc(tx, ARENA.floorY - 34, 26 + flicker, 0, Math.PI * 2);
                ctx.fill();
                ctx.fillStyle = '#f59e0b';
                ctx.fillRect(tx - 5, ARENA.floorY - 36, 10, 10);
                ctx.fillStyle = '#fef08a';
                ctx.fillRect(tx - 3, ARENA.floorY - 34, 6, 6);
            });

            // 3. Active Zones (Healing Bloom, Briar Roots, Lava, Sunbeam, Gravity)
            state.zones.forEach(z => {
                ctx.save();
                ctx.globalAlpha = Math.min(0.65, z.life * 0.4);
                if (z.type === 'heal') {
                    ctx.fillStyle = '#10b981';
                    ctx.beginPath();
                    ctx.arc(z.x, z.y, z.radius, Math.PI, 0);
                    ctx.fill();
                    // Glowing pixel flower
                    ctx.fillStyle = '#fde047';
                    ctx.fillRect(z.x - 6, z.y - 18, 12, 12);
                } else if (z.type === 'roots') {
                    ctx.fillStyle = '#059669';
                    for (let r = -z.radius; r <= z.radius; r += 22) {
                        ctx.fillRect(z.x + r - 4, z.y - 24, 8, 48);
                    }
                } else if (z.type === 'sunbeam' || z.type === 'lava') {
                    ctx.fillStyle = z.color;
                    ctx.fillRect(z.x - z.radius, z.y - 150, z.radius * 2, 300);
                } else if (z.type === 'gravity') {
                    ctx.strokeStyle = '#c084fc';
                    ctx.lineWidth = 4;
                    ctx.beginPath();
                    ctx.arc(z.x, z.y, z.radius * (0.4 + 0.6 * Math.sin(time * 2)), 0, Math.PI * 2);
                    ctx.stroke();
                }
                ctx.restore();
            });

            // 4. Minions
            state.minions.forEach(m => {
                ctx.fillStyle = m.color;
                ctx.beginPath();
                ctx.arc(m.x, m.y, m.radius, Math.PI, 0);
                ctx.fill();
                ctx.fillStyle = '#000';
                ctx.fillRect(m.x - 6, m.y - 10, 4, 4);
                ctx.fillRect(m.x + 3, m.y - 10, 4, 4);
            });

            // 5. Boss Render
            if (state.boss && state.boss.hp > 0) {
                drawPixelBoss(ctx, state.boss, time);
            }

            // 6. Players (Local + Teammates + AI Bots)
            state.players.forEach(p => {
                if (p.dead) {
                    // Fallen Soul Orb + Revive Ring
                    ctx.save();
                    ctx.fillStyle = 'rgba(244, 63, 94, 0.35)';
                    ctx.beginPath();
                    ctx.arc(p.x, p.y - 20, 28, 0, Math.PI * 2);
                    ctx.fill();
                    ctx.fillStyle = '#fda4af';
                    ctx.fillRect(p.x - 8, p.y - 28, 16, 16);
                    if (p.reviveProgress > 0) {
                        ctx.strokeStyle = '#fde047';
                        ctx.lineWidth = 4;
                        ctx.beginPath();
                        ctx.arc(p.x, p.y - 20, 32, -Math.PI / 2, -Math.PI / 2 + (Math.PI * 2 * (p.reviveProgress / 2.2)));
                        ctx.stroke();
                    }
                    ctx.font = 'bold 11px Inter';
                    ctx.fillStyle = '#fecdd3';
                    ctx.textAlign = 'center';
                    ctx.fillText(`✚ ${p.name}`, p.x, p.y - 46);
                    ctx.restore();
                    return;
                }

                // Invulnerability blink
                if (p.isLocal && state.localBuffs.invuln > 0 && Math.floor(time * 10) % 2 === 0) {
                    ctx.globalAlpha = 0.5;
                }
                drawPixelHeroSprite(ctx, p.x, p.y, p.classId, p.facing, p.animTimer, p.swingTimer > 0);
                ctx.globalAlpha = 1.0;

                // Whirlwind visual ring
                if (p.whirlwindTimer > 0) {
                    ctx.strokeStyle = '#f87171';
                    ctx.lineWidth = 5;
                    ctx.beginPath();
                    ctx.arc(p.x, p.y - 20, 95, 0, Math.PI * 2);
                    ctx.stroke();
                }

                // Nameplate & Mini HP Bar above hero
                ctx.font = 'bold 11px Inter';
                ctx.textAlign = 'center';
                ctx.fillStyle = p.isLocal ? '#fde047' : '#e2e8f0';
                ctx.fillText(p.name, p.x, p.y - 52);

                const barW = 36;
                ctx.fillStyle = '#0f172a';
                ctx.fillRect(p.x - barW / 2, p.y - 47, barW, 4);
                ctx.fillStyle = '#10b981';
                ctx.fillRect(p.x - barW / 2, p.y - 47, barW * (p.hp / p.maxHp), 4);
            });

            // 7. Projectiles
            state.projectiles.forEach(pr => {
                ctx.fillStyle = pr.color;
                if (pr.type === 'arrow') {
                    ctx.save();
                    ctx.translate(pr.x, pr.y);
                    ctx.rotate(Math.atan2(pr.vy, pr.vx));
                    ctx.fillRect(-12, -2, 24, 4);
                    ctx.fillStyle = '#fff';
                    ctx.fillRect(8, -3, 5, 6);
                    ctx.restore();
                } else {
                    ctx.beginPath();
                    ctx.arc(pr.x, pr.y, pr.radius, 0, Math.PI * 2);
                    ctx.fill();
                    ctx.fillStyle = '#ffffff';
                    ctx.beginPath();
                    ctx.arc(pr.x, pr.y, pr.radius * 0.45, 0, Math.PI * 2);
                    ctx.fill();
                }
            });

            // 8. Particles & Floating Damage Numbers
            state.particles.forEach(pt => {
                ctx.fillStyle = pt.color;
                ctx.fillRect(pt.x - pt.size / 2, pt.y - pt.size / 2, pt.size, pt.size);
            });

            state.floatingTexts.forEach(ft => {
                ctx.font = `bold ${ft.size}px "Press Start 2P", monospace`;
                ctx.textAlign = 'center';
                ctx.fillStyle = '#000';
                ctx.fillText(ft.text, ft.x + 2, ft.y + 2);
                ctx.fillStyle = ft.color;
                ctx.fillText(ft.text, ft.x, ft.y);
            });

            ctx.restore();
        }

        function drawPixelHeroSprite(c, x, y, classId, facing, animTimer, attacking) {
            const cls = CLASSES[classId] || CLASSES.warrior;
            const walkBob = Math.sin(animTimer) * 2.5;

            c.save();
            c.translate(Math.round(x), Math.round(y));
            c.scale(facing, 1);

            // Legs
            c.fillStyle = '#1e293b';
            c.fillRect(-7, -14 + walkBob, 5, 14 - walkBob);
            c.fillRect(2, -14 - walkBob, 5, 14 + walkBob);

            // Torso / Armor
            c.fillStyle = cls.color;
            c.fillRect(-9, -30, 18, 17);
            c.fillStyle = cls.accent;
            c.fillRect(-5, -28, 10, 8);

            // Head
            c.fillStyle = '#fed7aa';
            c.fillRect(-7, -42, 14, 12);
            // Eye
            c.fillStyle = '#0f172a';
            c.fillRect(2, -38, 3, 3);

            // Class Headgear & Weapon
            if (classId === 'warrior') {
                // Steel Helmet Crest
                c.fillStyle = '#94a3b8';
                c.fillRect(-8, -45, 16, 5);
                c.fillStyle = '#ef4444';
                c.fillRect(-4, -49, 8, 4);
                // Broadsword
                c.save();
                c.translate(8, -22);
                c.rotate(attacking ? 0.9 : -0.4);
                c.fillStyle = '#e2e8f0';
                c.fillRect(0, -24, 5, 24);
                c.fillStyle = '#fbbf24';
                c.fillRect(-4, -4, 13, 4);
                c.restore();
            } else if (classId === 'mage') {
                // Pointed Wizard Hat
                c.fillStyle = '#2563eb';
                c.fillRect(-10, -44, 20, 4);
                c.fillRect(-6, -50, 12, 6);
                c.fillRect(-3, -55, 6, 5);
                // Arcane Staff
                c.fillStyle = '#78350f';
                c.fillRect(9, -36, 4, 34);
                c.fillStyle = '#60a5fa';
                c.fillRect(7, -41, 8, 8);
            } else if (classId === 'archer') {
                // Ranger Hood
                c.fillStyle = '#b45309';
                c.fillRect(-8, -44, 16, 6);
                // Pixel Bow
                c.strokeStyle = '#d97706';
                c.lineWidth = 3;
                c.beginPath();
                c.arc(8, -22, 13, -Math.PI / 2, Math.PI / 2);
                c.stroke();
            } else if (classId === 'nature') {
                // Leaf Antlers / Crown
                c.fillStyle = '#10b981';
                c.fillRect(-9, -46, 18, 5);
                c.fillRect(-11, -50, 4, 5);
                c.fillRect(7, -50, 4, 5);
                // Druid Totem Branch
                c.fillStyle = '#059669';
                c.fillRect(9, -34, 4, 32);
                c.fillStyle = '#6ee7b7';
                c.fillRect(7, -38, 8, 7);
            }

            c.restore();
        }

        function drawPixelBoss(c, b, time) {
            c.save();
            c.translate(Math.round(b.x), Math.round(b.y));

            const fillMain = b.flashTimer > 0 ? '#ffffff' : b.color;
            const fillSub = b.flashTimer > 0 ? '#ffffff' : b.secondary;

            // Aura glow
            c.fillStyle = b.color + '33';
            c.beginPath();
            c.arc(0, 0, b.radius + 14 + Math.sin(time * 3) * 4, 0, Math.PI * 2);
            c.fill();

            if (b.id === 'king_slime') {
                c.fillStyle = fillMain;
                c.beginPath();
                c.arc(0, 12, b.radius, Math.PI, 0);
                c.fill();
                // Golden Crown
                c.fillStyle = '#fde047';
                c.fillRect(-18, -b.radius + 4, 36, 10);
                c.fillRect(-18, -b.radius - 4, 8, 8);
                c.fillRect(-4, -b.radius - 6, 8, 10);
                c.fillRect(10, -b.radius - 4, 8, 8);
            } else if (b.id === 'eye_of_terror') {
                c.fillStyle = '#f8fafc';
                c.beginPath();
                c.arc(0, 0, b.radius, 0, Math.PI * 2);
                c.fill();
                c.fillStyle = fillMain;
                c.beginPath();
                c.arc(-10, 0, b.radius * 0.55, 0, Math.PI * 2);
                c.fill();
                c.fillStyle = '#090b10';
                c.beginPath();
                c.arc(-12, 0, b.radius * 0.25, 0, Math.PI * 2);
                c.fill();
            } else if (b.id === 'skeletal_warden') {
                // Skull + Floating Hands
                c.fillStyle = fillMain;
                c.fillRect(-30, -34, 60, 48);
                c.fillRect(-20, 14, 40, 16);
                c.fillStyle = '#090b10';
                c.fillRect(-18, -16, 12, 12);
                c.fillRect(6, -16, 12, 12);
                // Floating Bone Hands
                const handY = Math.sin(time * 4) * 16;
                c.fillStyle = fillSub;
                c.fillRect(-85, handY, 24, 24);
                c.fillRect(61, -handY, 24, 24);
            } else {
                // Geometric Pixel Boss Core with rotating armor plates
                c.fillStyle = fillMain;
                c.fillRect(-b.radius * 0.8, -b.radius * 0.8, b.radius * 1.6, b.radius * 1.6);
                c.fillStyle = fillSub;
                c.fillRect(-b.radius * 0.45, -b.radius * 0.45, b.radius * 0.9, b.radius * 0.9);
                // Glowing Boss Eyes
                c.fillStyle = '#090b10';
                c.fillRect(-18, -10, 10, 10);
                c.fillRect(8, -10, 10, 10);
            }

            // Rooted vines indicator
            if (b.rootTimer > 0) {
                c.strokeStyle = '#10b981';
                c.lineWidth = 4;
                c.strokeRect(-b.radius, -b.radius, b.radius * 2, b.radius * 2);
            }

            c.restore();
        }
