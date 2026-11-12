class Terrain {
  constructor(engine, world, seed) {
    this.engine = engine;
    this.world = world;
    this.seed = seed >>> 0;
    this.chunks = new Map();
    this.bridges = new Map();
    this.loops = new Map();
    this.collected = new Set();
    this.S = CFG.TERRAIN.SPACING;
  }

  // Named hill archetypes. Each returns a contribution to the ground offset in
  // pixels (positive = lower ground = valley, negative = hill), for a feature
  // that spans t in [0,1] and has already been faded in/out by the envelope.
  static hillShape(type, t, amp, envelope) {
    if (type === 0) {
      // Broad rounded hill: the bread-and-butter Hill Climb crest. The 0.72
      // exponent widens the top so the hill reads as a dome you can crest and
      // launch off instead of a pointy spike.
      return -amp * Math.pow(Math.sin(t * Math.PI), 0.72) * envelope;
    }
    if (type === 1) {
      // Launch ramp into a deep valley with a long run-out: the main air
      // generator. The lip is smoothed so the car is thrown forward, not up.
      return amp * (smoothstep(0.02, 0.50, t) - smoothstep(0.66, 0.99, t)) * envelope;
    }
    if (type === 2) {
      // Shallow bowl you drop into and climb back out of.
      return amp * (Math.cos(t * Math.PI * 2) * 0.5 - 0.5) * envelope;
    }
    if (type === 3) {
      // A single wide crest. The envelope is required: the sine is not zero at
      // the window edges, so without it a newly entering feature would snap the
      // ground by ~0.37*amp in one pixel (an invisible wall).
      return amp * 0.72 * Math.sin((t - 0.18) * Math.PI) * envelope;
    }
    if (type === 4) {
      // Double bump: two rounded humps with a soft saddle between them.
      const s = Math.sin(t * Math.PI * 2);
      return -amp * 0.62 * (Math.pow(Math.abs(s), 0.7) * (s < 0 ? -1 : 1)) * envelope;
    }
    // Rolling terrace: a stepped shelf that gives the climb a mid-air break.
    return amp * (smoothstep(0.05, 0.35, t) - 0.62 * smoothstep(0.42, 0.72, t) - 0.38 * smoothstep(0.80, 1.0, t)) * envelope;
  }

  authoredOffset(x) {
    const T = CFG.TERRAIN;
    // Fade the whole authored layer in near the flat zone. A hard cutoff here
    // used to clip the first ramp mid-slope and punch an ~87deg one-pixel step
    // into the ground just past the spawn (see CFG.TERRAIN.FLAT_RADIUS).
    const fade = smoothstep(T.AUTHORED_START - 300, T.AUTHORED_START - 60, x);
    if (fade <= 0) return 0;
    const guess = Math.floor((x - T.AUTHORED_START) / T.AUTHORED_SPACING);
    let offset = 0;
    for (let i = Math.max(0, guess - 2); i <= guess + 3; i++) {
      const center = T.AUTHORED_START + i * T.AUTHORED_SPACING
        + (i === 0 ? 0 : (hash1(i * 17.7 + this.seed * 1.9) - 0.5) * 120);
      const width = 520 + hash1(i * 23.1 + this.seed * 2.3) * 300;
      const t = (x - (center - width / 2)) / width;
      if (t <= 0 || t >= 1) continue;
      const difficulty = lerp(T.MIN_HILL_SCALE, T.MAX_HILL_SCALE, smoothstep(T.DIFFICULTY_START, T.DIFFICULTY_END, center));
      const type = Math.floor(hash1(i * 41.3 + this.seed * 0.7) * 6);
      const envelope = smoothstep(0, 0.12, t) * (1 - smoothstep(0.88, 1, t));
      const amp = (44 + hash1(i * 7.9 + this.seed) * 52) * difficulty;
      offset += Terrain.hillShape(type, t, amp, envelope);
    }
    return offset * fade;
  }

  heightAt(x) {
    const T = CFG.TERRAIN;
    const grow = 0.18 + 0.82 * smoothstep(T.GROW_START, T.GROW_END, x);
    // Only three octaves, all at wavelengths the player can actually read as a
    // whole hill at the current zoom. The old build carried extra 460/230px
    // "chop" that barely moved the silhouette but stacked slope on top of the
    // authored ramps, which is what made the course feel jagged and unfair.
    //   swell  3400px - where the whole region sits vertically
    //   hills  1250px - the profile that reads as a hill on screen
    //   bumps   620px - rounded secondary detail riding on those hills
    let h = (valueNoise(x / 3400, this.seed + 5) - 0.5) * 520;
    h += (valueNoise(x / 1250, this.seed + 1) - 0.5) * 340;
    h += (valueNoise(x / 620, this.seed + 2) - 0.5) * 110;
    // Rise away from the spawn so the opening ramp is a launch, not a step.
    h += smoothstep(1200, 5200, x) * 60;
    const difficulty = lerp(T.MIN_HILL_SCALE, T.MAX_HILL_SCALE,
      smoothstep(T.DIFFICULTY_START, T.DIFFICULTY_END, x));
    let y = T.BASE_Y + h * grow * difficulty + this.authoredOffset(x);
    const br = this.bridgeAt(x);
    if (br) {
      // Carve deep gorge/chasm directly under the suspension bridge
      const gorgeDepth = 140 * Math.sin(br.t * Math.PI);
      y += gorgeDepth;
    }
    const flat = smoothstep(T.FLAT_RADIUS * 0.72, T.FLAT_RADIUS, x);
    y = T.BASE_Y + (y - T.BASE_Y) * flat;
    return y;
  }

  normalAt(x, sample = 8) {
    const dx = sample * 2;
    const dy = this.heightAt(x + sample) - this.heightAt(x - sample);
    const length = Math.hypot(dx, dy) || 1;
    return { x: -dy / length, y: dx / length };
  }

  slopeAt(x, sample = 8) {
    return Math.atan2(this.heightAt(x + sample) - this.heightAt(x - sample), sample * 2);
  }

  // Ground height as the physics actually sees it: the collision bodies are
  // straight chords between points SPACING px apart, so interpolate linearly
  // between them instead of using the smooth analytic heightAt().
  surfaceAt(x) {
    const S = this.S;
    const i = Math.floor(x / S);
    const t = (x - i * S) / S;
    const y1 = this.heightAt(i * S);
    const y2 = this.heightAt((i + 1) * S);
    return y1 + (y2 - y1) * t;
  }

  curvatureAt(x, sample = 12) {
    return (this.heightAt(x - sample) - 2 * this.heightAt(x) + this.heightAt(x + sample)) / (sample * sample);
  }


  loopAt(x) {
    // HCR LoopBlock: 360° vertical stunt loop every 16 chunks (~200m interval) starting at chunk 44 (~560m)
    const S = this.S;
    const chunkW = S * CFG.TERRAIN.POINTS_PER_CHUNK;
    const period = 16 * chunkW;
    const offset = 44 * chunkW + 2 * S;
    if (x < offset) return null;
    const span = 300;
    const radius = 85;
    const rel = ((x - offset) % period + period) % period;
    if (rel < span) {
      const startX = x - rel;
      const xc = startX + span / 2;
      const baseGroundY = this.heightAt(xc);
      const yc = baseGroundY - radius - 8;
      return {
        startX,
        endX: startX + span,
        xc,
        yc,
        radius,
        t: rel / span,
        span
      };
    }
    return null;
  }

  bridgeAt(x) {
    // Bridge occurs every 12 chunks (~150m interval) starting at chunk 6
    const S = this.S;
    const chunkW = S * CFG.TERRAIN.POINTS_PER_CHUNK;
    const period = 12 * chunkW;
    const offset = 6 * chunkW + 2 * S;
    const span = 4 * S; // 256px, exactly 4 grid steps for seamless cliff transition
    const rel = ((x - offset) % period + period) % period;
    if (rel < span) {
      return { startX: x - rel, endX: x - rel + span, t: rel / span, span };
    }
    return null;
  }

  biomeAt(x) {
    let index = 0;
    for (let i = 1; i < CFG.TERRAIN.BIOMES.length; i++) {
      if (x >= CFG.TERRAIN.BIOMES[i].start) index = i;
    }
    return { index, ...CFG.TERRAIN.BIOMES[index] };
  }

  frictionAt(x) {
    const b = this.biomeAt(x);
    return b.friction != null ? b.friction : CFG.TERRAIN.FRICTION;
  }

  pointX(i) { return i * this.S; }

  chunkIndexForX(x) {
    return Math.floor(x / (this.S * CFG.TERRAIN.POINTS_PER_CHUNK));
  }

  ensureAround(camX) {
    const S = this.S;
    const chunkW = S * CFG.TERRAIN.POINTS_PER_CHUNK;
    const center = Math.floor(camX / chunkW);
    if (this._lastCenterChunk === center && this.chunks.size === 10) return;
    this._lastCenterChunk = center;
    for (let k = center - 4; k <= center + 5; k++) {
      if (!this.chunks.has(k)) this.buildChunk(k);
    }
    for (const k of Array.from(this.chunks.keys())) {
      if (k < center - 4 || k > center + 5) this.destroyChunk(k);
    }
  }

  clear() {
    for (const k of Array.from(this.chunks.keys())) this.destroyChunk(k);
    this.loops.clear();
    this.chunks.clear();
    this.collected.clear();
  }

  buildChunk(index) {
    const S = this.S;
    const N = CFG.TERRAIN.POINTS_PER_CHUNK;
    const i0 = index * N;
    const bodies = [];
    const collectibles = [];

    for (let i = i0; i < i0 + N; i++) {
      const x1 = this.pointX(i), x2 = this.pointX(i + 1);
      const y1 = this.heightAt(x1), y2 = this.heightAt(x2);
      const dx = x2 - x1, dy = y2 - y1;
      const len = Math.hypot(dx, dy);
      const angle = Math.atan2(dy, dx);
      const nx = -dy / len, ny = dx / len;
      const TH = CFG.TERRAIN.THICKNESS;
      const cx = (x1 + x2) / 2 + nx * TH / 2;
      const cy = (y1 + y2) / 2 + ny * TH / 2;
      const b = this.biomeAt(cx);
      const segFriction = b.friction != null ? b.friction : CFG.TERRAIN.FRICTION;
      const segStaticFriction = b.staticFriction != null ? b.staticFriction : CFG.TERRAIN.STATIC_FRICTION;
      const seg = M.Bodies.rectangle(cx, cy, len + 1, TH, {
        isStatic: true,
        angle: angle,
        chamfer: { radius: 1 },
        friction: segFriction,
        frictionStatic: segStaticFriction,
        restitution: 0,
        label: 'terrain',
      });
      bodies.push(seg);
    }

    const rnd = hash1(index * 31.7 + this.seed * 3.1);
    const chunkW = S * N;

    if (rnd > 0.25) {
      const count = rnd > 0.72 ? 5 : 3;
      const startX = index * chunkW + (chunkW - count * 70) / 2;
      for (let c = 0; c < count; c++) {
        const cx = startX + c * 70;
        const id = `${index}_c${c}`;
        if (this.collected.has(id)) continue;
        const cy = this.heightAt(cx) - 58;
        collectibles.push(this._makePickup(cx, cy, 'coin', id));
      }
    }
    // Fuel cans follow a distance ramp: frequent early, scarce once you are deep
    // in. Each band is a chunk cadence plus spawn odds (see CFG.FUEL.SPAWN).
    const bands = CFG.FUEL.SPAWN;
    const fx = index * chunkW + chunkW * 0.5;
    let band = bands[0];
    const fxMetres = fx / CFG.WORLD.PX_PER_M;
    for (let b = bands.length - 1; b >= 0; b--) {
      if (fxMetres >= bands[b].from) { band = bands[b]; break; }
    }
    if (index % band.every === band.phase && hash1(index * 7.7 + this.seed) > 1 - band.chance) {
      const id = `${index}_fuel`;
      if (!this.collected.has(id)) {
        collectibles.push(this._makePickup(fx, this.heightAt(fx) - 70, 'fuel', id));
      }
    }

    // Rare Gem spawn cadence: gleaming emerald/diamond high in the air above jumps
    // (Every 4 chunks starting at chunk 2, ~480m apart, HCR gem placement)
    if (index >= 2 && index % 4 === 2 && hash1(index * 7.9 + this.seed) < 0.85) {
      const gx = index * chunkW + chunkW * 0.55;
      const id = `${index}_gem`;
      if (!this.collected.has(id)) {
        collectibles.push(this._makePickup(gx, this.heightAt(gx) - 95, 'gem', id));
      }
    }

    // Breakable Coin Crate cadence: wooden supply crate resting on the trail
    if (index >= 1 && index % 3 === 1 && hash1(index * 19.3 + this.seed) < 0.78) {
      const crateX = index * chunkW + chunkW * 0.78;
      if (!this.bridgeAt(crateX) && !this.loopAt(crateX)) {
        const id = `${index}_crate`;
        if (!this.collected.has(id)) {
          collectibles.push(this._makePickup(crateX, this.heightAt(crateX) - 18, 'crate', id));
        }
      }
    }

    // HCR LoopBlock: 360° vertical stunt loop tracking
    const loop = this.loopAt(index * chunkW + chunkW * 0.5);
    if (loop && !this.loops.has(index)) {
      const loopChunk = this.chunkIndexForX(loop.xc);
      if (loopChunk === index) {
        this.loops.set(index, loop);
      }
    }

    // HCR BridgeBlock: Dynamic articulated wooden suspension bridge
    const br = this.bridgeAt(index * chunkW + chunkW * 0.5);
    let bridgeObj = null;
    if (br && !this.bridges.has(index)) {
      // Create 12 linked wooden planks across the gorge
      const numPlanks = 12;
      const plankW = br.span / numPlanks;
      const plankH = 10;
      const startY = this.heightAt(br.startX) - 4;
      const endY = this.heightAt(br.endX) - 4;
      const planks = [];
      const constraints = [];

      for (let p = 0; p < numPlanks; p++) {
        const u = (p + 0.5) / numPlanks;
        const px = br.startX + u * br.span;
        // Natural catenary sag in rest position
        const sag = Math.sin(u * Math.PI) * 12;
        const py = lerp(startY, endY, u) + sag;
        const plank = M.Bodies.rectangle(px, py, plankW + 2, plankH, {
          collisionFilter: { group: 0 },
          density: 0.003,
          friction: 0.9,
          frictionStatic: 1.2,
          restitution: 0.02,
          chamfer: { radius: 2 },
          label: 'bridge-plank'
        });
        planks.push(plank);
      }

      // Anchor left plank to left cliff
      constraints.push(M.Constraint.create({
        pointA: { x: br.startX, y: startY },
        bodyB: planks[0],
        pointB: { x: -plankW / 2, y: 0 },
        stiffness: 0.95,
        damping: 0.15,
        length: 1
      }));

      // Link consecutive planks with tight revolute pin joints
      for (let p = 0; p < numPlanks - 1; p++) {
        constraints.push(M.Constraint.create({
          bodyA: planks[p],
          pointA: { x: plankW / 2, y: 0 },
          bodyB: planks[p + 1],
          pointB: { x: -plankW / 2, y: 0 },
          stiffness: 0.95,
          damping: 0.15,
          length: 1
        }));
      }

      // Anchor right plank to right cliff
      constraints.push(M.Constraint.create({
        bodyA: planks[numPlanks - 1],
        pointA: { x: plankW / 2, y: 0 },
        pointB: { x: br.endX, y: endY },
        stiffness: 0.95,
        damping: 0.15,
        length: 1
      }));

      // Bending stiffness constraints across alternating planks (prevents sharp folding)
      for (let p = 0; p < numPlanks - 2; p++) {
        constraints.push(M.Constraint.create({
          bodyA: planks[p],
          bodyB: planks[p + 2],
          stiffness: 0.55,
          damping: 0.15,
          length: plankW * 2
        }));
      }

      // Suspension cable hanger stays from overhead catenary to planks
      for (let p = 0; p < numPlanks; p++) {
        const u = (p + 0.5) / numPlanks;
        const cableY = lerp(startY, endY, u) - 75 + Math.sin(u * Math.PI) * 18;
        constraints.push(M.Constraint.create({
          pointA: { x: planks[p].position.x, y: cableY },
          bodyB: planks[p],
          pointB: { x: 0, y: 0 },
          stiffness: 0.22,
          damping: 0.10,
          length: Math.abs(planks[p].position.y - cableY)
        }));
      }

      bridgeObj = { planks, constraints, startX: br.startX, endX: br.endX, startY, endY };
      this.bridges.set(index, bridgeObj);
      M.Composite.add(this.world, [...planks, ...constraints]);
    }

    const all = bodies.concat(collectibles);
    M.Composite.add(this.world, all);
    this.chunks.set(index, { bodies, collectibles });
  }

  _makePickup(x, y, type, id) {
    const r = type === 'coin'
      ? CFG.COLLECT.COIN_R
      : (type === 'gem'
        ? (CFG.COLLECT.GEM_R || 14)
        : (type === 'crate' ? (CFG.COLLECT.CRATE_R || 18) : CFG.COLLECT.FUEL_R));
    const body = M.Bodies.circle(x, y, r + 4, {
      isStatic: true,
      isSensor: true,
      label: type,
    });
    body.plugin = { type, id, baseY: y, phase: hash1(x * 0.37) * Math.PI * 2 };
    return body;
  }

  destroyChunk(index) {
    const chunk = this.chunks.get(index);
    if (!chunk) return;
    M.Composite.remove(this.world, chunk.bodies);
    M.Composite.remove(this.world, chunk.collectibles);
    const br = this.bridges.get(index);
    if (br) {
      M.Composite.remove(this.world, br.planks);
      M.Composite.remove(this.world, br.constraints);
      this.bridges.delete(index);
    }
    this.loops.delete(index);
    this.chunks.delete(index);
  }

  removeCollectible(body) {
    const id = body.plugin && body.plugin.id;
    if (id) this.collected.add(id);
    for (const chunk of this.chunks.values()) {
      const k = chunk.collectibles.indexOf(body);
      if (k >= 0) { chunk.collectibles.splice(k, 1); break; }
    }
    M.Composite.remove(this.world, body);
  }

  *activeCollectibles() {
    for (const chunk of this.chunks.values()) {
      yield* chunk.collectibles;
    }
  }

  forEachPoint(x0, x1, cb) {
    const S = this.S;
    let i = Math.floor(x0 / S) - 1;
    const iEnd = Math.ceil(x1 / S) + 1;
    for (; i <= iEnd; i++) cb(this.pointX(i), this.heightAt(this.pointX(i)), i);
  }
}
