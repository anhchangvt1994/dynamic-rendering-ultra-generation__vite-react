export function resultView(over, opponentName) {
  if (over?.winner === 'draw') return { title: 'TRẬN HOÀ!', message: 'Hai bên đều kiệt sức.' }
  if (over?.winner === 0) return { title: 'CHIẾN THẮNG!', message: `Bạn đã thắng ${opponentName}!` }
  return { title: 'THUA CUỘC', message: `${opponentName} đã thắng trận này.` }
}
