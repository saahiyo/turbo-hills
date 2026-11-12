class Car {
  constructor(engine, world, terrain, x, y, vehicleSpec) {
    this.engine = engine;
    this.world = world;
    this.terrain = terrain;

    const vId = (typeof vehicleSpec === 'string') ? vehicleSpec : (vehicleSpec && vehicleSpec.id);
    const spec = (typeof vehicleSpec === 'object' && vehicleSpec && vehicleSpec.WIDTH)
      ? vehicleSpec
      : (vId && typeof CFG.getVehicle === 'function' ? CFG.getVehicle(vId) : (CFG.CAR || (CFG.VEHICLES && CFG.VEHICLES[0])));

    this.spec = { ...CFG.CAR, ...spec, SUSPENSION: { ...CFG.CAR.SUSPENSION, ...((spec && spec.SUSPENSION) || {}) } };
    const c = this.spec;
    const group = -1;
    // Air drag for every body of the rig. Low drag lets TOP_SPEED (not drag) cap
    // flat-ground speed, so engine power can stay below the vehicle's weight.
    const airDrag = c.AIR_DRAG != null ? c.AIR_DRAG : 0.012;
    const base = M.Bodies.rectangle(x, y, c.WIDTH, c.HEIGHT, {
      chamfer: { radius: 8 },
      density: c.CHASSIS_DENSITY || 0.0017,
      friction: 0.4,
      frictionStatic: 0.7,
      frictionAir: airDrag,
      restitution: c.CHASSIS_RESTITUTION != null ? c.CHASSIS_RESTITUTION : 0.02,
      collisionFilter: { group },
      label: 'chassis',
    });

    const cabinDef = c.CABIN || {
      w: c.WIDTH * 0.55,
      h: (c.ROOF_HEIGHT || 40) * 0.65,
      x: -4,
      y: -((c.ROOF_HEIGHT || 40) * 0.55),
    };

    const cabin = M.Bodies.rectangle(
      x + (cabinDef.x || 0),
      y + (cabinDef.y || -24),
      cabinDef.w,
      cabinDef.h,
      {
        chamfer: { radius: 6 },
        density: 0.0001,
        friction: 0.4,
        frictionStatic: 0.7,
        frictionAir: airDrag,
        restitution: c.CHASSIS_RESTITUTION != null ? c.CHASSIS_RESTITUTION : 0.02,
        collisionFilter: { group },
        label: 'cabin',
      }
    );

    this.chassis = M.Body.create({
      parts: [base, cabin],
      // Compound bodies use the parent's drag; 0.01 is Matter's default.
      frictionAir: c.AIR_DRAG != null ? airDrag : 0.01,
      collisionFilter: { group },
      label: 'chassis',
    });
    M.Body.setPosition(this.chassis, { x, y });

    const wopts = {
      density: c.WHEEL_DENSITY || 0.0024,
      friction: c.TIRE_FRICTION,
      frictionStatic: c.TIRE_STATIC_FRICTION,
      frictionAir: airDrag,
      restitution: c.TIRE_RESTITUTION != null ? c.TIRE_RESTITUTION : 0.015,
      collisionFilter: { group },
      label: 'wheel',
    };
    const suspensionLevel = (typeof Game !== 'undefined' && Game.upgrades) ? Game.upgrades.suspension : 0;
    const stiffness = c.SUSPENSION.stiffness * (1 + suspensionLevel * 0.08);
    const damping = c.SUSPENSION.damping * (1 + suspensionLevel * 0.12);
    const restLength = c.SUSPENSION.restLength + suspensionLevel * 2.0;
    const minLength = c.SUSPENSION.minLength;
    const maxLength = c.SUSPENSION.maxLength + suspensionLevel * 3.0;
    this.suspension = {
      stiffness,
      damping,
      restLength,
      minLength,
      maxLength,
    };
    const wheelY = c.WHEEL_Y - restLength;
    this.wheelRear = M.Bodies.circle(x - c.WHEEL_X, y + wheelY, c.WHEEL_R, wopts);
    this.wheelFront = M.Bodies.circle(x + c.WHEEL_X, y + wheelY, c.WHEEL_R, wopts);
    this.axles = [
      M.Constraint.create({
        bodyA: this.chassis,
        pointA: { x: -c.WHEEL_X, y: c.WHEEL_Y },
        bodyB: this.wheelRear,
        stiffness,
        damping,
        length: restLength,
      }),
      M.Constraint.create({
        bodyA: this.chassis,
        pointA: { x: c.WHEEL_X, y: c.WHEEL_Y },
        bodyB: this.wheelFront,
        stiffness,
        damping,
        length: restLength,
      }),
    ];

    this.parts = [this.chassis, this.wheelRear, this.wheelFront, this.axles[0], this.axles[1]];
    M.Composite.add(this.world, this.parts);

    this.spawnX = x;
    this.cabinContact = false;
    this.headTimer = 0;
    this.rollTimer = 0;
    this.stallTimer = 0;
    this.inLoop = false;
    this.loopState = null;
    this.loopCooldown = 0;
    this.dead = false;
    this.wheelSpin = 0;
    this.throttle = 0;
    this.brakeCommand = 0;
    // Braking is deliberately a two-stage action: shed forward speed first,
    // then select reverse after a short stopped/deadband hold.  Keeping this
    // state separate from throttle makes the transition predictable on hills.
    this.brakeHoldTimer = 0;
    this.spool = 0.9;
    this.boostGlow = 0;
    this.launchLevel = 0;
    this.driveState = 0;
    this.coyoteTimer = 0;
    this.landingTransient = 0;
    this.invertTimer = 0;
    this.driveForce = { x: 0, y: 0 };
    this.driveVelocity = { x: 0, y: 0 };
    this.suspensionState = {
      rear: { travel: this.suspension.restLength, compression: 0, damperVelocity: 0, springForce: 0, impactOffset: 0, impactVelocity: 0, grounded: false, bottoming: false, lastLength: this.suspension.restLength },
      front: { travel: this.suspension.restLength, compression: 0, damperVelocity: 0, springForce: 0, impactOffset: 0, impactVelocity: 0, grounded: false, bottoming: false, lastLength: this.suspension.restLength },
    };
    this.suspensionState.left = this.suspensionState.rear;
    this.suspensionState.right = this.suspensionState.front;
    this.updateTelemetry(1 / 60);
  }

  destroy() {
    M.Composite.remove(this.world, this.parts);
  }

  get x() { return this.chassis.position.x; }
  get y() { return this.chassis.position.y; }
  get angle() { return this.chassis.angle; }

  speedKmh() {
    return Math.abs(this.forwardSpeed()) * 60 / CFG.WORLD.PX_PER_M * 3.6;
  }

  forwardSpeed() {
    return this.chassis.velocity.x * Math.cos(this.chassis.angle) +
      this.chassis.velocity.y * Math.sin(this.chassis.angle);
  }

  isGrounded(wheel) {
    const pairs = this.engine.pairs && this.engine.pairs.list;
    if (pairs) {
      for (const pair of pairs) {
        if (!pair.isActive || !pair.collision || !pair.collision.supports.length) continue;
        const other = pair.bodyA === wheel ? pair.bodyB : (pair.bodyB === wheel ? pair.bodyA : null);
        if (other && (other.label === 'terrain' || other.label === 'bridge-plank')) return true;
      }
      return false;
    }
    const surface = this.terrain.surfaceAt(wheel.position.x);
    const wr = (this.spec && this.spec.WHEEL_R) || CFG.CAR.WHEEL_R;
    return (wheel.position.y + wr) >= surface - 5;
  }

  hasGroundContact() {
    return this.isGrounded(this.wheelRear) || this.isGrounded(this.wheelFront);
  }

  rearWheelGrounded() {
    return this.isGrounded(this.wheelRear);
  }

  frontWheelGrounded() {
    return this.isGrounded(this.wheelFront);
  }

  airborne() {
    return this.coyoteTimer <= 0;
  }

  applySuspensionForces(dt = CFG.PHYSICS.STEP / 1000) {
    if (this.inLoop) return;
    const a = this.chassis.angle;
    const cos = Math.cos(a), sin = Math.sin(a);

    for (let i = 0; i < this.axles.length; i++) {
      const state = this.suspensionState[i === 0 ? 'rear' : 'front'];
      const wheel = i === 0 ? this.wheelRear : this.wheelFront;

      // Box2D b2WheelJoint lateral damping parity (Item 13):
      // Dampens transverse wheel shudder relative to the chassis anchor only
      // during hard impact compression (impactOffset < -0.8px) so launch acceleration
      // and hill climbing are untouched, while heavy drops land planted without lateral wobble.
      if (state && state.impactOffset < -0.8) {
        const anchorLocalX = i === 0 ? -this.spec.WHEEL_X : this.spec.WHEEL_X;
        const anchorLocalY = this.spec.WHEEL_Y;
        const rx = anchorLocalX * cos - anchorLocalY * sin;
        const ry = anchorLocalX * sin + anchorLocalY * cos;
        const anchorVx = this.chassis.velocity.x - this.chassis.angularVelocity * ry;
        const anchorVy = this.chassis.velocity.y + this.chassis.angularVelocity * rx;

        const relVx = wheel.velocity.x - anchorVx;
        const relVy = wheel.velocity.y - anchorVy;
        const relLateralV = relVx * cos + relVy * sin;

        if (Math.abs(relLateralV) > 0.2) {
          const dampF = -relLateralV * 0.00004;
          M.Body.applyForce(wheel, wheel.position, { x: cos * dampF, y: sin * dampF });
        }
      }
      // Wider impact band than the old -3.2..1.4 so a hard landing visibly
      // compresses the springs instead of instantly bottoming them out.
      state.impactVelocity += (-state.impactOffset * 105 - state.impactVelocity * 15) * dt;
      state.impactOffset = clamp(state.impactOffset + state.impactVelocity * dt, -4.4, 2.0);
      const travel = state.travel;
      const atStop = travel < this.suspension.minLength || travel > this.suspension.maxLength;
      this.axles[i].stiffness = atStop ? 1 : this.suspension.stiffness;
      this.axles[i].length = travel < this.suspension.minLength
        ? this.suspension.minLength
        : travel > this.suspension.maxLength
          ? this.suspension.maxLength
          : clamp(this.suspension.restLength + state.impactOffset, this.suspension.minLength, this.suspension.maxLength);
    }
  }

  applySuspensionImpact(wheel, severity) {
    const rear = this.suspensionState.rear;
    const front = this.suspensionState.front;
    const primary = wheel === this.wheelRear ? rear : front;
    const secondary = primary === rear ? front : rear;
    const suspLevel = (typeof Game !== 'undefined' && Game.upgrades) ? Game.upgrades.suspension : 0;
    const absorb = 1 - suspLevel * 0.08;
    const compression = clamp(severity, 0, 1) * 3.2 * absorb;
    primary.impactOffset = Math.min(primary.impactOffset, -compression);
    primary.impactVelocity -= severity * 2.2 * absorb;
    secondary.impactOffset = Math.min(secondary.impactOffset, -compression * 0.65);
    secondary.impactVelocity -= severity * 1.4 * absorb;
  }

  rescueSubmergedWheels() {
    if (this.dead || this.inLoop || !this.terrain || typeof this.terrain.heightAt !== 'function') return;
    const c = this.spec;
    const r = (c && c.WHEEL_R) || 19;
    const chassisGroundY = this.terrain.heightAt(this.chassis.position.x);
    // Only rescue if the chassis itself is above the terrain surface
    if (this.chassis.position.y > chassisGroundY + 10) return;
    const wheels = [this.wheelRear, this.wheelFront];
    for (let i = 0; i < wheels.length; i++) {
      const w = wheels[i];
      if (!w) continue;
      const wx = w.position.x;
      if (typeof this.terrain.bridgeAt === 'function' && this.terrain.bridgeAt(wx)) continue;
      const gy = this.terrain.heightAt(wx);
      // If wheel center has tunneled below the terrain surface line, pop it back onto the surface
      if (w.position.y > gy - r * 0.25) {
        M.Body.setPosition(w, { x: wx, y: gy - r - 2 });
        if (w.velocity.y > 0) {
          M.Body.setVelocity(w, { x: w.velocity.x, y: 0 });
        }
      }
    }
  }

  updateTelemetry(dt) {
    this.rescueSubmergedWheels();
    const c = this.spec;
    const a = this.chassis.angle;
    const cos = Math.cos(a), sin = Math.sin(a);
    this.updateSuspensionState('rear', -c.WHEEL_X, c.WHEEL_Y, cos, sin, dt);
    this.updateSuspensionState('front', c.WHEEL_X, c.WHEEL_Y, cos, sin, dt);
    const contact = this.suspensionState.rear.grounded || this.suspensionState.front.grounded;
    if (contact) this.coyoteTimer = 0.12;
    else this.coyoteTimer = Math.max(0, this.coyoteTimer - dt);
    const damperVelocity = Math.max(Math.abs(this.suspensionState.rear.damperVelocity), Math.abs(this.suspensionState.front.damperVelocity));
    this.landingTransient = Math.max(this.landingTransient - dt * 2.8, Math.min(1, damperVelocity / 5));
  }

  updateSuspensionState(name, anchorX, anchorY, cos, sin, dt) {
    const wheel = name === 'rear' ? this.wheelRear : this.wheelFront;
    const state = this.suspensionState[name];
    const px = this.chassis.position.x + anchorX * cos - anchorY * sin;
    const py = this.chassis.position.y + anchorX * sin + anchorY * cos;
    const dx = wheel.position.x - px;
    const dy = wheel.position.y - py;
    const travel = Math.hypot(dx, dy);
    state.damperVelocity = dt > 0 ? (travel - state.lastLength) / dt : 0;
    state.lastLength = travel;
    state.travel = travel;
    state.compression = this.suspension.restLength - travel;
    state.springForce = -state.compression * this.suspension.stiffness;
    state.grounded = this.isGrounded(wheel);
    state.bottoming = travel <= this.suspension.minLength + 0.6 || travel >= this.suspension.maxLength - 0.6;
  }


  updateLoop(dt = CFG.PHYSICS.STEP / 1000) {
    if (this.dead) return;
    if (this.loopCooldown > 0) {
      this.loopCooldown = Math.max(0, this.loopCooldown - dt);
    }

    if (!this.inLoop && this.loopCooldown <= 0) {
      const loop = this.terrain && typeof this.terrain.loopAt === 'function' ? this.terrain.loopAt(this.chassis.position.x) : null;
      if (loop) {
        const dx = this.chassis.position.x - loop.xc;
        const vx = this.chassis.velocity.x;
        // Vehicle enters when approaching loop center from the left with forward speed
        if (dx >= -50 && dx <= 10 && vx >= 3.5) {
          this.inLoop = true;
          const entrySpeed = Math.max(vx, 8.5);
          this.loopState = {
            loop,
            theta: -Math.PI / 2, // 6 o'clock (bottom entrance)
            speed: entrySpeed,
            radius: loop.radius,
            xc: loop.xc,
            yc: loop.yc
          };
        }
      }
    }

    if (this.inLoop && this.loopState) {
      const ls = this.loopState;
      const R = ls.radius;
      // Realistic speed modulation with motorized assist: slightly faster at bottom, controlled at apex
      const speed = Math.max(7.5, ls.speed - 1.5 * Math.sin(ls.theta));
      ls.theta += (speed * 60 * dt) / R;

      if (ls.theta >= 3 * Math.PI / 2) {
        // Loop successfully completed!
        this.inLoop = false;
        this.loopCooldown = 2.0;
        const exitSpeed = Math.max(ls.speed, 9.5);
        const exitX = ls.xc + 45;
        const c = this.spec;
        const wheelR = c.WHEEL_R || 19;
        const wheelY = c.WHEEL_Y || 30;
        const gRear = this.terrain.heightAt(exitX - c.WHEEL_X);
        const gCenter = this.terrain.heightAt(exitX);
        const gFront = this.terrain.heightAt(exitX + c.WHEEL_X);
        const highestGround = Math.min(gRear, gCenter, gFront);
        const exitY = highestGround - (wheelY + wheelR + 6);

        M.Body.setPosition(this.chassis, { x: exitX, y: exitY });
        M.Body.setAngle(this.chassis, 0);
        M.Body.setVelocity(this.chassis, { x: exitSpeed, y: -0.5 });
        M.Body.setAngularVelocity(this.chassis, 0);

        M.Body.setPosition(this.wheelRear, { x: exitX - c.WHEEL_X, y: Math.min(exitY + wheelY, gRear - wheelR - 4) });
        M.Body.setPosition(this.wheelFront, { x: exitX + c.WHEEL_X, y: Math.min(exitY + wheelY, gFront - wheelR - 4) });
        M.Body.setVelocity(this.wheelRear, { x: exitSpeed, y: -0.5 });
        M.Body.setVelocity(this.wheelFront, { x: exitSpeed, y: -0.5 });

        this.stuntJustCompleted = '360_LOOP';
        if (typeof Game !== 'undefined' && typeof Game.triggerStunt === 'function') {
          Game.triggerStunt('360_LOOP', 500, '★ 360° STUNT LOOP! ⚡ +500 PTS ★');
        }
        this.loopState = null;
        return;
      }

      // In loop guide trajectory:
      const c = this.spec;
      const wheelR = c.WHEEL_R || 19;
      const wheelY = c.WHEEL_Y || 30;
      const theta = ls.theta;
      const x = ls.xc + R * Math.cos(theta);
      // Offset loop center upward by wheel reach so wheels ride on the loop rail instead of digging below ground
      const loopCenterY = ls.yc - (wheelY + wheelR - 10);
      const y = loopCenterY - R * Math.sin(theta);
      const alpha = -theta - Math.PI / 2;

      // Tangential velocity
      const vx = -speed * Math.sin(theta);
      const vy = -speed * Math.cos(theta);

      M.Body.setPosition(this.chassis, { x, y });
      M.Body.setAngle(this.chassis, alpha);
      M.Body.setVelocity(this.chassis, { x: vx, y: vy });
      M.Body.setAngularVelocity(this.chassis, -(speed * 60 * dt) / R);

      // Position wheels to match rotated chassis orientation (clamped above ground surface)
      const cosA = Math.cos(alpha), sinA = Math.sin(alpha);
      const wxRear = x - c.WHEEL_X * cosA - wheelY * sinA;
      const wyRear = Math.min(y - c.WHEEL_X * sinA + wheelY * cosA, this.terrain.heightAt(wxRear) - wheelR - 2);
      const wxFront = x + c.WHEEL_X * cosA - wheelY * sinA;
      const wyFront = Math.min(y + c.WHEEL_X * sinA + wheelY * cosA, this.terrain.heightAt(wxFront) - wheelR - 2);

      M.Body.setPosition(this.wheelRear, { x: wxRear, y: wyRear });
      M.Body.setVelocity(this.wheelRear, { x: vx, y: vy });
      M.Body.setAngle(this.wheelRear, alpha);
      this.wheelRear.angularVelocity = speed / wheelR;

      M.Body.setPosition(this.wheelFront, { x: wxFront, y: wyFront });
      M.Body.setVelocity(this.wheelFront, { x: vx, y: vy });
      M.Body.setAngle(this.wheelFront, alpha);
      this.wheelFront.angularVelocity = speed / wheelR;
    }
  }

  smoothCommand(current, target, seconds, dt) {
    if (seconds <= 0) return target;
    return current + (target - current) * clamp(dt / seconds, 0, 1);
  }

  applyControls(input, dt = CFG.PHYSICS.STEP / 1000) {
    if (this.dead) return;
    this.updateLoop(dt);
    if (this.inLoop) {
      if (input && input.gas) {
        this.throttle = this.smoothCommand(this.throttle, 1, 0.1, dt);
        this.wheelSpin = 1;
      }
      return;
    }
    const c = this.spec;
    const upgradeEngine = (typeof Game !== 'undefined' && Game.upgrades) ? Game.upgrades.engine : 0;
    const engineTorque = c.ENGINE_TORQUE * (1 + upgradeEngine * 0.12);
    const reverseTorque = c.REVERSE_TORQUE * (1 + upgradeEngine * 0.10);
    const gas = input.gas && input.fuel > 0;
    const brake = input.brake;
    this.throttle = this.smoothCommand(this.throttle, gas ? 1 : 0, gas ? c.THROTTLE_ATTACK : c.THROTTLE_RELEASE, dt);
    this.brakeCommand = this.smoothCommand(this.brakeCommand, brake ? 1 : 0, c.BRAKE_ATTACK, dt);
    this.spool = this.smoothCommand(this.spool, this.throttle, gas ? 0.45 : 0.18, dt);
    this.launchLevel = clamp(this.launchLevel + (gas ? dt / 2.4 : -dt / 0.5), 0, 1);

    const rearGrounded = this.isGrounded(this.wheelRear);
    const frontGrounded = this.isGrounded(this.wheelFront);
    const groundedCount = Number(rearGrounded) + Number(frontGrounded);
    const forwardSpeed = this.forwardSpeed();
    let driveTorque = 0;
    let driveTaper = 1;
    let traction = 1;
    this.driveState = 0;
    this.driveForce.x = 0;
    this.driveForce.y = 0;

    if (gas && groundedCount) {
      this.brakeHoldTimer = 0;
      const reversing = forwardSpeed < -0.35;
      const speedLimit = c.TOP_SPEED * (reversing ? 0.5 : (input.boosting ? (CFG.NITRO.BOOST_TOP_MULT || 1.65) : 1));
      const speedRatio = Math.abs(forwardSpeed) / speedLimit;
      const taper = 1 - smoothstep(0.64, 1.04, speedRatio);
      const launch = 0.90 + this.spool * 0.16;
      driveTaper = taper;
      driveTorque = (reversing ? reverseTorque : engineTorque) * this.throttle * taper * launch;
      const rearAV = Math.abs(this.wheelRear.angularVelocity) * c.WHEEL_R;
      const frontAV = Math.abs(this.wheelFront.angularVelocity) * c.WHEEL_R;
      const slip = (rearAV + frontAV) * 0.5 - Math.abs(forwardSpeed);
      traction = 1 - clamp((Math.max(0, slip) - 1.5) / 12, 0, 0.68);
      this.driveState = this.throttle * (reversing ? -0.6 : 1);
    } else if (brake && groundedCount) {
      // Do not apply reverse torque while the vehicle is still travelling
      // forwards.  The old behaviour selected reverse at 0.45px/frame,
      // making a tap of the brake cause an abrupt gear kick on slopes.
      const stopBand = 0.12;
      if (forwardSpeed > stopBand) {
        this.brakeHoldTimer = 0;
        this.driveState = -this.brakeCommand * 0.35;
        const cos = Math.cos(this.chassis.angle), sin = Math.sin(this.chassis.angle);
        const decel = Math.min(0.20 * this.brakeCommand * dt * 60, forwardSpeed);
        this.driveVelocity.x = this.chassis.velocity.x - cos * decel;
        this.driveVelocity.y = this.chassis.velocity.y - sin * decel;
        M.Body.setVelocity(this.chassis, this.driveVelocity);
      } else if (forwardSpeed > -stopBand) {
        // Hold the car in neutral briefly at zero so braking never flips the
        // sign of velocity in one frame.  Continued brake input then engages
        // reverse intentionally.
        this.brakeHoldTimer += dt;
        this.driveState = 0;
        const cos = Math.cos(this.chassis.angle), sin = Math.sin(this.chassis.angle);
        const along = this.chassis.velocity.x * cos + this.chassis.velocity.y * sin;
        if (Math.abs(along) > 0.01) {
          this.driveVelocity.x = this.chassis.velocity.x - cos * along;
          this.driveVelocity.y = this.chassis.velocity.y - sin * along;
          M.Body.setVelocity(this.chassis, this.driveVelocity);
        }
        if (this.brakeHoldTimer < 0.10) driveTorque = 0;
      }

      if (forwardSpeed <= -stopBand || this.brakeHoldTimer >= 0.10) {
        // Reverse gear is available only after the neutral hold (or when the
        // car is already rolling backward).
        const reverseLimit = c.TOP_SPEED * 0.48; // Max reverse speed ~28 km/h
        const speedRatio = Math.abs(forwardSpeed) / reverseLimit;
        const taper = 1 - smoothstep(0.70, 1.05, speedRatio);
        driveTaper = taper;
        driveTorque = -reverseTorque * this.brakeCommand * taper;
        const rearAV = Math.abs(this.wheelRear.angularVelocity) * c.WHEEL_R;
        const frontAV = Math.abs(this.wheelFront.angularVelocity) * c.WHEEL_R;
        const slip = (rearAV + frontAV) * 0.5 - Math.abs(forwardSpeed);
        traction = 1 - clamp((Math.max(0, slip) - 1.5) / 12, 0, 0.68);
        this.driveState = -this.brakeCommand * 0.75;
      }
    } else {
      this.brakeHoldTimer = 0;
    }

    if (driveTorque) {
      const driveSign = driveTorque < 0 ? -1 : 1;
      // Both grounded wheels receive drive torque with traction scaling
      if (rearGrounded) this.wheelRear.torque += driveTorque * (0.92 + 0.08 * traction);
      if (frontGrounded) this.wheelFront.torque += driveTorque * (0.92 + 0.08 * traction);
      this.chassis.torque -= driveTorque * c.PITCH_COMP * (groundedCount / 2);

      if (gas && forwardSpeed >= -0.35) {
        // Forward assist thrust
        const baseForce = c.FORWARD_FORCE || 0.016;
        const launch = 0.1 + 0.9 * smoothstep(0, 1, this.launchLevel);
        const forwardForce = baseForce * this.throttle * launch * driveTaper * (0.65 + 0.35 * groundedCount / 2);
        this.driveForce.x = Math.cos(this.chassis.angle) * forwardForce;
        this.driveForce.y = Math.sin(this.chassis.angle) * forwardForce;
        M.Body.applyForce(this.chassis, this.chassis.position, this.driveForce);
      } else if (brake && (forwardSpeed <= -0.12 || this.brakeHoldTimer >= 0.10)) {
        // Reverse assist thrust (enables reversing up hills and over obstacles)
        const baseRevForce = c.REVERSE_FORCE || -0.018;
        const reverseForce = baseRevForce * this.brakeCommand * driveTaper * (0.65 + 0.35 * groundedCount / 2);
        this.driveForce.x = Math.cos(this.chassis.angle) * reverseForce;
        this.driveForce.y = Math.sin(this.chassis.angle) * reverseForce;
        M.Body.applyForce(this.chassis, this.chassis.position, this.driveForce);
      } else if (brake && forwardSpeed > 0.12) {
        // Forward braking is handled above without powered wheel torque.
      } else if (gas && forwardSpeed < -0.35) {
        // Gas applied while rolling backward halts reverse quickly
        const deltaForward = Math.min(0.04 * this.throttle, Math.abs(forwardSpeed));
        const cos = Math.cos(this.chassis.angle), sin = Math.sin(this.chassis.angle);
        this.driveVelocity.x = this.chassis.velocity.x + cos * deltaForward;
        this.driveVelocity.y = this.chassis.velocity.y + sin * deltaForward;
        M.Body.setVelocity(this.chassis, this.driveVelocity);
      }
      this.wheelSpin = Math.max(this.wheelSpin, Math.abs(driveSign) * (gas ? this.throttle : this.brakeCommand));
    } else {
      this.wheelSpin *= Math.pow(0.9, dt * 60);
    }

    if (groundedCount) {
      const x = this.chassis.position.x;
      const slope = this.terrain.slopeAt(x, 18);
      const dev = Math.atan2(
        Math.sin(this.chassis.angle - slope),
        Math.cos(this.chassis.angle - slope));
      const deadzone = 0.11;
      if (Math.abs(dev) > deadzone) {
        const excess = dev > 0 ? dev - deadzone : dev + deadzone;
        let fade = clamp(1 - Math.abs(this.chassis.angularVelocity) / 0.22, 0, 1);
        // The landing transient used to *cancel* the levelling assist, which is
        // exactly when the car needs it most: every landing became a nose-dive
        // that either scraped the roof or rolled the rig. Instead the assist
        // gets a small boost while the springs are still rebounding.
        fade = clamp(fade * (1 + this.landingTransient * 0.45), 0, 1.25);
        if ((input.left && excess < 0) || (input.right && excess > 0)) {
          fade = 0;
        }
        const contactScale = groundedCount === 1 ? 0.45 : 1;
        this.chassis.torque -= excess * c.LEVEL_ASSIST * fade * contactScale;
      }
    }

    if (!groundedCount) {
      if (input.left) this.chassis.torque -= c.AIR_TORQUE;
      if (input.right) this.chassis.torque += c.AIR_TORQUE;
      // Mid-air free wheel spinning (visual/audio HCR feel without ground propulsion):
      if (gas) {
        this.wheelRear.angularVelocity = clamp(this.wheelRear.angularVelocity + 0.35 * dt * 60, -2, 18);
        this.wheelFront.angularVelocity = clamp(this.wheelFront.angularVelocity + 0.35 * dt * 60, -2, 18);
        this.wheelSpin = Math.max(this.wheelSpin, this.throttle * 0.7);
      } else if (brake) {
        this.wheelRear.angularVelocity *= 0.88;
        this.wheelFront.angularVelocity *= 0.88;
      }
      if (!input.left && !input.right && c.AIR_LEVEL_ASSIST) {
        const slope = this.terrain.slopeAt(this.chassis.position.x, 18);
        const dv = Math.atan2(Math.sin(this.chassis.angle - slope), Math.cos(this.chassis.angle - slope));
        const airH = this.terrain.heightAt(this.chassis.position.x) - this.chassis.position.y;
        // A small landing assist is useful near the ground, but applying it
        // throughout a jump acts like invisible glue and flattens honest air
        // time.  Only assist while descending into a plausible landing zone.
        if (airH > 28 && airH < 190 && this.chassis.velocity.y > 0.1 && Math.abs(dv) < 2.5) {
          this.chassis.torque -= dv * 0.055;
          this.chassis.torque -= this.chassis.angularVelocity * 0.02;
        }
      }
    } else {
      // Ground Weight Shifting & Wheelies (Both Wheels or Single-Wheel Contact)
      const groundTorque = c.GROUND_TORQUE || (c.AIR_TORQUE * 2.5);

      if (input.left) {
        // Lean Back / Pop a Wheelie
        this.chassis.torque -= groundTorque;
        if (rearGrounded) {
          const rearState = this.suspensionState.rear;
          rearState.impactOffset = Math.min(rearState.impactOffset, -0.35);
          rearState.impactVelocity -= 0.25;
        }
      }
      if (input.right) {
        // Lean Forward / Nose Down (Climb traction / Stoppie)
        this.chassis.torque += groundTorque;
        if (frontGrounded) {
          const frontState = this.suspensionState.front;
          frontState.impactOffset = Math.min(frontState.impactOffset, -0.35);
          frontState.impactVelocity -= 0.25;
        }
      }
    }
  }

  checkCrash(dt) {
    if (this.dead || this.inLoop) return null;
    const c = this.spec;
    const h = c.HEAD;
    const a = this.chassis.angle;
    const cos = Math.cos(a), sin = Math.sin(a);
    const roofH = c.ROOF_HEIGHT || 42;
    const cabinDef = c.CABIN || { w: c.WIDTH * 0.5, h: roofH * 0.6, x: 0, y: -roofH * 0.5 };
    const halfW = (cabinDef.w || 40) * 0.45;
    const cabinX = cabinDef.x || 0;

    // Multi-point roof & head sampling to prevent wedging or sinking into crevices
    const samplePoints = [
      { x: h.x, y: h.y },
      { x: cabinX, y: -roofH + 2 },
      { x: cabinX + halfW, y: -roofH + 4 },
      { x: cabinX - halfW, y: -roofH + 4 },
    ];

    let roofContact = !!this.cabinContact;
    this.cabinContact = false;

    if (!roofContact) {
      for (let i = 0; i < samplePoints.length; i++) {
        const pt = samplePoints[i];
        const wx = this.chassis.position.x + pt.x * cos - pt.y * sin;
        const wy = this.chassis.position.y + pt.x * sin + pt.y * cos;
        const ground = this.terrain.surfaceAt(wx);
        if (wy > ground - 2) {
          roofContact = true;
          break;
        }
      }
    }

    if (roofContact) {
      this.headTimer += dt;
      if (this.headTimer >= c.HEAD_GRACE) {
        this.dead = true;
        this.crashReason = 'roof';
        return 'crash';
      }
    } else {
      this.headTimer = 0;
    }

    const px = this.chassis.position.x, py = this.chassis.position.y;
    const surf = this.terrain.heightAt(px);
    const slope = this.terrain.slopeAt(px, 18);
    const dev0 = Math.abs(Math.atan2(Math.sin(a - slope), Math.cos(a - slope)));
    const absAngle = Math.abs(Math.atan2(Math.sin(a), Math.cos(a)));

    // Inverted on ground (accounting for vehicle roof height so tall vehicles like Monster Truck crash reliably).
    // A brief flip is recoverable: only kill the run if the car stays
    // upside-down near the ground past INVERT_GRACE, so a boost wobble or
    // stunt landing gets a second chance instead of an instant game over.
    if ((dev0 > Math.PI / 2 || absAngle > 1.85) && py > surf - (roofH + 16)) {
      const grace = (CFG.NITRO && CFG.NITRO.INVERT_GRACE) || 0.6;
      this.invertTimer = (this.invertTimer || 0) + dt;
      if (this.invertTimer >= grace) {
        this.dead = true;
        this.crashReason = 'inverted';
        return 'crash';
      }
    } else {
      this.invertTimer = 0;
    }

    // Fell off world
    if (py > surf + c.FALL_MARGIN) {
      this.dead = true;
      this.crashReason = 'fall';
      return 'crash';
    }

    // Extended rollover angle
    const dev = Math.abs(Math.atan2(Math.sin(a - slope), Math.cos(a - slope)));
    if (dev > c.ROLL_ANGLE || (absAngle > 1.60 && py > surf - (roofH + 20))) {
      this.rollTimer += dt;
      if (this.rollTimer >= c.ROLL_GRACE) {
        this.dead = true;
        this.crashReason = 'rollover';
        return 'crash';
      }
    } else {
      this.rollTimer = 0;
    }
    return null;
  }

  checkStall(dt, fuel) {
    if (this.dead || this.inLoop) return null;
    if (fuel <= 0 && Math.abs(this.forwardSpeed()) < 0.4) {
      this.stallTimer += dt;
      if (this.stallTimer >= CFG.FUEL.STOP_TIME) {
        this.dead = true;
        this.crashReason = 'stalled';
        return 'stalled';
      }
    } else {
      this.stallTimer = 0;
    }
    return null;
  }
}
