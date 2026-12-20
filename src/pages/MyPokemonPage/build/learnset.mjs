/** Project database rows into the learnset available to a player. */
export function projectLearnset(rows, machines) {
  const itemOf = Object.fromEntries(machines.map(row => [row.move, row.item_id]))
  return rows.map(row => ({
    move: row.move,
    method: row.method,
    level: row.level,
    item: row.method === 'machine' ? itemOf[row.move] : undefined,
  })).filter(row => row.method !== 'machine' || row.item)
}
