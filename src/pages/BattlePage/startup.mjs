/** Independent account reads; none needs to wait for the opponent ticket. */
export async function loadBattleInputs({ claim, config, team }) {
  const [pick, autoCfg, playerTeam] = await Promise.all([claim(), config(), team()])
  return { pick, autoCfg, team: playerTeam }
}
