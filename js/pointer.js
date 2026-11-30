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

  return { wedge, _test: { nearestEdge, inside } };
})();

if (typeof module !== "undefined") module.exports = Pointer;
