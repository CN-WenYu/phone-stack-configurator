// Approximate each split end as a cantilever loaded at the barb. The tip
// continues along the tangent beyond the load. All distances are in mm.
function createPinFlex(pinProfile, socketProfile) {
  function arm(sign, socket) {
    const side = pinProfile.map(([x, y]) => [x, sign * y]).filter(([x, d]) => x > 0 && d > 0);
    const tip = Math.max(...side.map(([, d]) => d));
    const slot = Math.min(...side.filter(([, d]) => d === tip).map(([x]) => x));
    const root = Math.min(...side.filter(([x]) => x === slot).map(([, d]) => d));
    const outer = side.filter(([, d]) => d > root);
    const width = Math.max(...outer.map(([x]) => x));
    const barb = Math.min(...outer.filter(([x]) => x === width).map(([, d]) => d));
    function weight(d) {
      const t = Math.max(0, (d - root) / (barb - root));
      return t < 1 ? t * t * (3 - t) / 2 : 1 + 1.5 * (t - 1);
    }
    // A ramp can touch the rim before the widest point reaches the throat.
    // Check both endpoints of every overlap between a pin and a socket edge.
    const contacts = [];
    for (let i = 0; i < pinProfile.length; i++) {
      const [x, y] = pinProfile[i];
      const [u, v] = pinProfile[(i + 1) % pinProfile.length];
      if (Math.min(y * sign, v * sign) <= root || Math.max(x, u) <= 0 || v === y) continue;
      const start = sign * y, end = sign * v;
      contacts.push({ start, end, x, slope:(u - x) / (end - start) });
    }
    function bend(gap) {
      let amount = 0;
      for (const { start, end, x, slope } of contacts) {
        for (let i = 1; i < socket.length; i++) {
          const [a, left] = socket[i - 1], [b, right] = socket[i];
          const low = Math.max(Math.min(start, end), gap + a);
          const high = Math.min(Math.max(start, end), gap + b);
          if (low > high) continue;
          for (const d of [low, high]) {
            const clearance = left + (right - left) * (d - gap - a) / (b - a);
            const excess = x + slope * (d - start) - clearance;
            if (excess > 0) amount = Math.max(amount, excess / weight(d));
          }
        }
      }
      return amount;
    }
    return { bend, weight, tip, barb };
  }
  const lower = arm(-1, socketProfile);
  const upper = arm(1, socketProfile);
  // Subdivide long straight edges, especially the inside of the slots.
  const contour = pinProfile.flatMap(([x, y], i) => {
    const [u, v] = pinProfile[(i + 1) % pinProfile.length];
    const n = Math.max(1, Math.ceil(Math.abs(v - y) / .25));
    return Array.from({ length:n }, (_, j) => [x + (u - x) * j / n, y + (v - y) * j / n]);
  });
  function offset(x, y, bottom, top) {
    const displacement = y < 0 ? lower.weight(-y) * bottom : upper.weight(y) * top;
    return -Math.sign(x) * displacement;
  }
  return { lower, upper, contour, offset };
}

// One independent mesh per moving layer. All four pins on it share the
// deformation, while the print mesh and the static views stay untouched.
function createMovingPin(THREE, flex, body) {
  const edges = new THREE.EdgesGeometry(body, 28);
  const parts = [body, edges].map(geometry => {
    const position = geometry.getAttribute('position');
    return { position, rest:position.array.slice() };
  });
  let bottom = 0, top = 0;
  function attach(group) {
    group.children[0].geometry = body;
    group.children[1].geometry = edges;
  }
  function update(pinY, upperY) {
    const nextBottom = flex.lower.bend(pinY);
    const nextTop = flex.upper.bend(upperY - pinY);
    if (nextBottom === bottom && nextTop === top) return;
    bottom = nextBottom;
    top = nextTop;
    for (const { position, rest } of parts) {
      for (let i = 0; i < rest.length; i += 3) {
        position.array[i] = rest[i] + flex.offset(rest[i], rest[i + 1], bottom, top);
      }
      position.needsUpdate = true;
    }
    body.computeVertexNormals();
  }
  function dispose() {
    body.dispose();
    edges.dispose();
  }
  return { attach, update, dispose };
}
