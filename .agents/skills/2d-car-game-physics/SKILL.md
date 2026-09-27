---
name: 2d-car-game-physics
description: Comprehensive reference, formulas, and best practices for 2D physics-based vehicle games, Matter.js vehicle suspension rigging, procedural terrain generation, air stunts & flip detection, nitro boost mechanics, and zero-allocation canvas rendering.
---

# 2D Car Game Physics & Mechanics Guide

This skill provides design patterns, formulas, and implementation runbooks for 2D arcade hill-climb car games built with **Matter.js**, **p5.js / HTML5 Canvas**, and **Web Audio API**.

---

## 1. Vehicle Suspension & Rigging Architecture

### Chassis & Wheel Setup
A responsive 2D vehicle consists of:
- **Chassis Body**: Rigid rectangle/polygon with chamfered corners, moderate density, and air friction matching wheels.
- **Wheels (2 or 4)**: Circles with high tire friction and static friction.
- **Axle Constraints**: Spring constraints (`Matter.Constraint`) connecting chassis anchor points to wheel centers with `length: 0`, tuned stiffness, and damping.

```js
// Suspension spring formula
const mkAxle = (wx, wy, wheelBody, stiffness, damping) => Matter.Constraint.create({
  bodyA: chassisBody,
  pointA: { x: wx, y: wy },
  bodyB: wheelBody,
  stiffness: stiffness, // 0.50 - 0.70
  damping: damping,     // 0.40 - 0.60
  length: 0,
});
```

### Eliminating High-Speed Jitter & Torque Oscillations
- **Sub-Step Camera Interpolation**: Render camera must track the interpolated chassis pose ($t_0 + \alpha(t_1 - t_0)$) rather than discrete post-step physics coordinates.
- **Continuous Deadzone Controller**: Stability assist should never use hard step thresholds (`if (abs(dev) > limit)`). Instead, apply continuous deadzone damping:
  ```js
  const deadzone = 0.08;
  if (Math.abs(dev) > deadzone) {
    const excess = dev > 0 ? (dev - deadzone) : (dev + deadzone);
    chassis.torque -= excess * LEVEL_ASSIST;
  }
  ```

---

## 2. Air Stunt & Flip Detection System

Detect backflips and frontflips by tracking continuous angle delta $\Delta\theta$ while airborne:

```js
class StuntTracker {
  constructor() {
    this.airAngle = 0;
    this.airTime = 0;
    this.lastAngle = 0;
  }

  update(car, dt, isGrounded) {
    if (!isGrounded) {
      this.airTime += dt;
      const angle = car.chassis.angle;
      let dTheta = angle - this.lastAngle;
      // normalize wrapped delta to [-PI, PI]
      dTheta = Math.atan2(Math.sin(dTheta), Math.cos(dTheta));
      this.airAngle += dTheta;
      this.lastAngle = angle;

      // Check full 360 degree rotation (2 * PI)
      if (this.airAngle >= Math.PI * 2) {
        this.airAngle -= Math.PI * 2;
        return { type: 'frontflip', score: 500, label: 'FRONT FLIP! +500' };
      } else if (this.airAngle <= -Math.PI * 2) {
        this.airAngle += Math.PI * 2;
        return { type: 'backflip', score: 500, label: 'BACK FLIP! +500' };
      }
    } else {
      let reward = null;
      if (this.airTime > 1.2) {
        const pts = Math.floor(this.airTime * 150);
        reward = { type: 'airtime', score: pts, label: `AIR TIME ${this.airTime.toFixed(1)}s! +${pts}` };
      }
      this.airAngle = 0;
      this.airTime = 0;
      this.lastAngle = car.chassis.angle;
      return reward;
    }
    return null;
  }
}
```

---

## 3. Nitro / Turbo Boost Surge

Apply a directional thrust force along the car's orientation vector with speed-capped force scaling:

```js
function applyNitroBoost(car, power = 0.08) {
  const angle = car.chassis.angle;
  const forceX = Math.cos(angle) * power;
  const forceY = Math.sin(angle) * power;
  Matter.Body.applyForce(car.chassis, car.chassis.position, { x: forceX, y: forceY });
}
```

---

## 4. Multi-Vehicle Physics Presets

| Vehicle | Wheel Radius | Wheel Offset | Stiffness | Damping | Engine Torque | Max Speed |
|---|---|---|---|---|---|---|
| **Hill Climber (Standard)** | 14px | 38px | 0.60 | 0.50 | 0.40 | 16 |
| **Monster Truck** | 24px | 44px | 0.45 | 0.65 | 0.55 | 15 |
| **Motocross Bike** | 15px | 32px | 0.70 | 0.40 | 0.38 | 18 |
| **Dune Buggy** | 16px | 42px | 0.55 | 0.55 | 0.48 | 19 |

---

## 5. High-Performance Canvas Rendering

- **Zero-Allocation Pools**: Never allocate new array objects (`pts.push({x, y})`) inside the `draw()` loop. Keep a reusable vertex buffer array.
- **Seamless Segment Joints**: Ensure static collision rectangle segments use tight lengths (`len + 1`) and slight chamfer radius (`chamfer: { radius: 1 }`) to eliminate vertex collision spikes.
- **Dynamic Parallax**: Layered procedural noise hills rendered using `valueNoise(x / wavelength)` with distance-scaled scroll rates.
