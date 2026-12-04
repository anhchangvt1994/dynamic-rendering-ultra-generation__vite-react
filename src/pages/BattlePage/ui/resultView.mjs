const WHY = 'Không bên nào gây được sát thương suốt nhiều lượt nên trận kết thúc.'

export function resultView(over, opponentName) {
  const view = over?.winner === 'draw'
    ? { title: 'TRẬN HOÀ!', message: 'Hai bên đều kiệt sức.' }
    : over?.winner === 0
      ? { title: 'CHIẾN THẮNG!', message: `Bạn đã thắng ${opponentName}!` }
      : { title: 'THUA CUỘC', message: `${opponentName} đã thắng trận này.` }
  if (!over?.stalemate) return view
  const lead = over.winner === 'draw' ? 'HP hai bên ngang nhau.' : over.winner === 0 ? 'Bạn còn nhiều HP hơn.' : `${opponentName} còn nhiều HP hơn.`
  return { ...view, reason: `${WHY} ${lead}` }
}
