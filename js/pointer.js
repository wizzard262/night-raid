// Night Raid: the thin pointer from the menu (top left) to the man it's for. Only the shape: no page, tested in Node.
const Pointer = (() => {
  // The nearest point on a box's edge to a spot outside it
  function nearestEdge(box, to) {
    // clamp the spot into the box: outside it, that lands on the edge
    const x = Math.max(box.left, Math.min(box.left + box.width, to.x));
    const y = Math.max(box.top, Math.min(box.top + box.height, to.y));
    return { x, y };
  }

  // Is the spot inside the box (the man is under the menu)?
  function inside(box, to) {
    const inX = to.x >= box.left && to.x <= box.left + box.width;
    const inY = to.y >= box.top && to.y <= box.top + box.height;
    return inX && inY;
  }

  // The wedge as an SVG path: its wide end tucked under the menu's edge, its point just short of the man.
  // Gives null when there's no room for one (he's under the menu, or right beside it).
  function wedge(box, to, opts) {
    // how far short of him the point stops, and how wide the wide end is
    const tipGap = opts.tipGap;
    const halfWidth = opts.halfWidth;
    // he's under the menu: no pointer
    if (inside(box, to)) return null;
    // from the menu's nearest edge towards him
    const from = nearestEdge(box, to);
    const dx = to.x - from.x;
    const dy = to.y - from.y;
    const length = Math.hypot(dx, dy);
    // too close for a pointer to show
    if (length <= tipGap + 6) return null;
    // a unit step along the line, and one across it
    const ux = dx / length;
    const uy = dy / length;
    const px = -uy;
    const py = ux;
    // the wide end starts a few pixels inside the menu, so it looks joined on
    const tuck = 6;
    const baseX = from.x - ux * tuck;
    const baseY = from.y - uy * tuck;
    // the point stops short of him
    const tipX = to.x - ux * tipGap;
    const tipY = to.y - uy * tipGap;
    // the three corners
    const a = [baseX + px * halfWidth, baseY + py * halfWidth];
    const b = [baseX - px * halfWidth, baseY - py * halfWidth];
    const c = [tipX, tipY];
    return "M" + [a, c, b].map(p => p[0].toFixed(1) + "," + p[1].toFixed(1)).join(" L") + " Z";
  }

  // How much two boxes overlap, in square pixels
  function overlapArea(a, b) {
    const w = Math.min(a.left + a.width, b.left + b.width) - Math.max(a.left, b.left);
    const h = Math.min(a.top + a.height, b.top + b.height) - Math.max(a.top, b.top);
    if (w <= 0 || h <= 0) return 0;
    return w * h;
  }

  // The places a bubble could go: in a ring round the target, nearest first, starting straight above him
  const DISTANCES = [70, 110, 160, 220, 290];
  const ANGLES = [-90, -50, -130, 0, 180, -20, -160, 40, 140, 90];

  // Where a bubble of this size goes for a target at "to": near him, but covering no one and nothing in "avoid",
  // and inside the board ("bounds": its width and height). Gives the bubble's box.
  function placeBubble(to, size, avoid, bounds) {
    const margin = 8;
    let best = null;
    // for each distance out, and each direction round him
    DISTANCES.forEach(distance => {
      ANGLES.forEach(angle => {
        // the bubble centred on that spot
        const rad = angle * Math.PI / 180;
        const cx = to.x + Math.cos(rad) * distance;
        const cy = to.y + Math.sin(rad) * distance;
        const box = { left: cx - size.width / 2, top: cy - size.height / 2, width: size.width, height: size.height };
        // it must fit on the board
        const fits = box.left >= margin && box.top >= margin &&
          box.left + box.width <= bounds.width - margin && box.top + box.height <= bounds.height - margin;
        if (!fits) return;
        // the cost: anything it covers counts heavily, then how far its pointer has to reach
        const covered = avoid.reduce((sum, other) => sum + overlapArea(box, other), 0);
        const cost = covered * 10 + distance;
        if (!best || cost < best.cost) best = { box, cost };
      });
    });
    // nowhere fits (a tiny board): just above him, kept on the board
    if (!best) {
      const left = Math.max(margin, Math.min(bounds.width - size.width - margin, to.x - size.width / 2));
      const top = Math.max(margin, to.y - 70 - size.height / 2);
      return { left, top, width: size.width, height: size.height };
    }
    return best.box;
  }

  return { wedge, placeBubble, _test: { nearestEdge, inside, overlapArea } };
})();

if (typeof module !== "undefined") module.exports = Pointer;
