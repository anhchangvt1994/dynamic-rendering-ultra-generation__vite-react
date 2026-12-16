export async function readRankings(supabase, target) {
  if (typeof target !== 'string' || !/^[a-z0-9-]{1,64}$/.test(target)) throw new Error('bad_target')
  const { data, error } = await supabase.rpc('battle_rankings', { p_target: target, p_limit: 20 })
  if (error) throw error
  if (!Array.isArray(data)) throw new Error('bad_rankings')
  return data.slice(0, 20)
}
