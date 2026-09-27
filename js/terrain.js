const M = Matter;

class Terrain {
  constructor(engine, world, seed) {
    this.engine = engine;
    this.world = world;
    this.seed = seed >>> 0;
    this.chunks = new Map();
    this.collected = new Set();
    this.S = CFG.TERRAIN.SPACING;
  }

  authoredOffset(x) {
    const T = CFG.TERRAIN;
    if (x < T.AUTHORED_START - 240) return 0;
    const guess = Math.floor((x - T.AUTHORED_START) / T.AUTHORED_SPACING);
    let offset = 0;
    for (let i = Math.max(0, guess - 2); i <= guess + 3; i++) {
      const spacingJitter = (hash1(i * 17.7 + this.seed * 1.9) - 0.5) * 180;
      const center = T.AUTHORED_START + i * T.AUTHORED_SPACING + (i === 0 ? 0 : spacingJitter);
      const width = 210 + hash1(i * 23.1 + this.seed * 2.3) * 160;
      const t = (x - (center - width / 2)) / width;
      if (t <= 0 || t >= 1) continue;
      const progress = 0.78 + 0.22 * smoothstep(T.DIFFICULTY_START, T.DIFFICULTY_END, center);
      const difficulty = lerp(T.MIN_HILL_SCALE, T.MAX_HILL_SCALE, smoothstep(T.DIFFICULTY_START, T.DIFFICULTY_END, center));
      const type = Math.floor(hash1(i * 41.3 + this.seed * 0.7) * 7);
      const variation = 0.85 + hash1(i * 29.7 + this.seed * 3.1) * 0.3;
      const envelope = smoothstep(0, 0.10, t) * (1 - smoothstep(0.90, 1, t));
      let contribution = 0;
      if (type === 0) {
        // Single punchy launch bump / kicker
        const amp = (12 + hash1(i * 7.9 + this.seed) * 10) * progress;
        contribution -= Math.sin(t * Math.PI) * amp * variation;
      } else if (type === 1) {
        const amp = (10 + hash1(i * 11.3 + this.seed) * 10) * progress;
        const compression = Math.exp(-Math.pow((t - 0.28) / 0.11, 2));
        const crest = Math.exp(-Math.pow((t - 0.66) / 0.14, 2));
        contribution += (compression * amp * 0.22 - crest * amp) * variation;
      } else if (type === 2) {
        const amp = (14 + hash1(i * 13.7 + this.seed) * 12) * progress;
        contribution += (-amp * smoothstep(0, 0.52, t) + amp * smoothstep(0.72, 1, t)) * variation;
      } else if (type === 3) {
        const amp = (11 + hash1(i * 19.1 + this.seed) * 11) * progress;
        contribution += (-amp * smoothstep(0.08, 0.48, t) + amp * smoothstep(0.74, 1, t)) * variation;
      } else if (type === 4) {
        const amp = (8 + hash1(i * 31.7 + this.seed) * 12) * progress;
        const compression = Math.exp(-Math.pow((t - 0.22) / 0.12, 2));
        const runout = -amp * smoothstep(0.38, 0.58, t) + amp * smoothstep(0.88, 1, t);
        contribution += (compression * amp * 0.18 + runout) * variation;
      } else if (type === 5) {
        // Double Whoops (two rhythmic rolling mounds in succession)
        const amp = (12 + hash1(i * 27.1 + this.seed) * 10) * progress;
        const whoop = Math.abs(Math.sin(t * Math.PI * 2));
        contribution -= whoop * amp * variation * envelope;
      } else {
        // Rhythm Mogul bumps (3 successive rolling whoops)
        const amp = (10 + hash1(i * 37.3 + this.seed) * 8) * progress;
        const whoop3 = Math.abs(Math.sin(t * Math.PI * 3));
        contribution -= whoop3 * amp * variation * envelope;
      }
      offset += contribution * difficulty;
    }
    return offset;
  }

  heightAt(x) {
    const T = CFG.TERRAIN;
    const p = x / this.S;
    const grow = 0.18 + 0.82 * smoothstep(T.GROW_START, T.GROW_END, x);
    let h = 0;
    h += (valueNoise(x / 4800, this.seed + 5) - 0.5) * 420;
    h += (valueNoise(p / 16, this.seed + 1) - 0.5) * 150;
    h += (valueNoise(p / 8, this.seed + 2) - 0.5) * 90;
    h += (valueNoise(p / 4, this.seed + 3) - 0.5) * 36;
    h += (valueNoise(p / 2, this.seed + 4) - 0.5) * 16;
    h += smoothstep(1000, 2400, x) * 58;
    const difficulty = lerp(T.MIN_HILL_SCALE, T.MAX_HILL_SCALE,
      smoothstep(T.DIFFICULTY_START, T.DIFFICULTY_END, x));
    // Dedicated road bumps layer: rolling mounds, chatter, and micro-ripples
    const roadBumps = (
      (valueNoise(p / 2.8, this.seed + 37) - 0.5) * 18 +
      (valueNoise(p / 1.6, this.seed + 11) - 0.5) * 14 +
      (valueNoise(p / 0.9, this.seed + 23) - 0.5) * 7
    ) * grow;
    let y = T.BASE_Y + h * grow * difficulty + roadBumps + smoothstep(600, 2600, x) * 65 * difficulty + this.authoredOffset(x);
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

  curvatureAt(x, sample = 12) {
    return (this.heightAt(x - sample) - 2 * this.heightAt(x) + this.heightAt(x + sample)) / (sample * sample);
  }

  biomeAt(x) {
    let index = 0;
    for (let i = 1; i < CFG.TERRAIN.BIOMES.length; i++) {
      if (x >= CFG.TERRAIN.BIOMES[i].start) index = i;
    }
    return { index, ...CFG.TERRAIN.BIOMES[index] };
  }

  pointX(i) { return i * this.S; }

  chunkIndexForX(x) {
    return Math.floor(x / (this.S * CFG.TERRAIN.POINTS_PER_CHUNK));
  }

  ensureAround(camX) {
    const S = this.S;
    const chunkW = S * CFG.TERRAIN.POINTS_PER_CHUNK;
    const center = Math.floor(camX / chunkW);
    const wanted = [];
    for (let k = center - 4; k <= center + 5; k++) wanted.push(k);
    for (const k of wanted) if (!this.chunks.has(k)) this.buildChunk(k);
    for (const k of Array.from(this.chunks.keys())) {
      if (!wanted.includes(k)) this.destroyChunk(k);
    }
  }

  clear() {
    for (const k of Array.from(this.chunks.keys())) this.destroyChunk(k);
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
      const seg = M.Bodies.rectangle(cx, cy, len + 1, TH, {
        isStatic: true,
        angle: angle,
        chamfer: { radius: 1 },
        friction: CFG.TERRAIN.FRICTION,
        frictionStatic: CFG.TERRAIN.STATIC_FRICTION,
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
        const arc = Math.sin((c / (count - 1)) * Math.PI) * 46;
        const cy = this.heightAt(cx) - 58 - arc;
        collectibles.push(this._makePickup(cx, cy, 'coin', id));
      }
    }
    if (index % 4 === 2 && hash1(index * 7.7 + this.seed) > 0.25) {
      const fx = index * chunkW + chunkW * 0.5;
      const id = `${index}_fuel`;
      if (!this.collected.has(id)) {
        collectibles.push(this._makePickup(fx, this.heightAt(fx) - 70, 'fuel', id));
      }
    }

    const all = bodies.concat(collectibles);
    M.Composite.add(this.world, all);
    this.chunks.set(index, { bodies, collectibles });
  }

  _makePickup(x, y, type, id) {
    const r = type === 'coin' ? CFG.COLLECT.COIN_R : CFG.COLLECT.FUEL_R;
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