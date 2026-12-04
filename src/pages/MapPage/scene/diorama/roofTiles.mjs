// Staggered overlapping courses, adapted to existing gables from dao-giay's clay roof construction.
export function roofTiles(width, depth, height) {
  const half = width / 2, length = Math.hypot(half, height), rows = Math.ceil(length / 1.3), columns = Math.ceil(depth / 1.25)
  const tiles = [], spacing = length / rows, cell = depth / columns
  for (const side of [-1, 1]) for (let row = 0; row < rows; row++) {
    const along = (row + 0.5) * half / rows
    for (let column = 0; column <= columns; column++) {
      const left = Math.max(0, (column - (row % 2) * 0.5) * cell), right = Math.min(depth, (column + 1 - (row % 2) * 0.5) * cell)
      if (right - left < 0.1) continue
      tiles.push({ x: side * along, y: height - along * height / half + 0.12, z: (left + right - depth) / 2,
        size: [spacing * 1.16, 0.18, right - left - 0.06], angle: -side * Math.atan2(height, half), row, spacing, tint: (row * 7 + column * 3) % 5 })
    }
  }
  return tiles
}
