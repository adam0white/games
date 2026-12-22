// The two 3D pages share the same ribbon, badges and stroke preview.
export const badgeWidth = label => 30 + label.length * 7.5;
export function onBadge(p, x, y, label) {
  // The drawn pill is 22 px tall and centred one pixel above its pole.
  const dx = Math.max(0, Math.abs(x - p.x) - badgeWidth(label) / 2 + 11);
  return dx * dx + (y - p.y + 1) ** 2 <= 11 ** 2;
}

export function pathPoints(path, at, length, width) {
  const pts = [];
  for (let j = at; j < at + length; j++) pts.push(path[j] % width, Math.floor(path[j] / width));
  return pts;
}

// Keep each point in the pose in which it was drawn, even when the preview is thinned.
export function takeStroke(world, points, toWorld) {
  if (points.length < world.length) world = world.filter((_, i) => i % 2 === 0);
  for (let i = world.length; i < points.length; i++) {
    const p = toWorld(...points[i]);
    world.push([p.x, p.y]);
  }
  return world;
}
