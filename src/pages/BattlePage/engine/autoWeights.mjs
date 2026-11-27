/**
 * Unified tunable weights for all 3 Auto AI decision layers (move scoring, positioning, and board evaluation).
 * Tuned offline across diverse 1v1 and 2v2 teams so they generalize without per-team retraining.
 */
export const AUTO_WEIGHTS = {
  // Move selection weights
  moveDmgScale: 95,
  moveKoMin: 130,
  moveKoAvg: 85,
  moveSetupBase: 72,
  moveSetupCover: 26,
  moveHealUrgent: 115,
  moveProtectThreat: 85,
  moveStatusBase: 74,
  moveStatusBurnPhys: 88,
  moveScreenBase: 92,

  // Positioning & movement weights
  posTankCol0: 32,
  posCover: 34,
  posFrontFollow: 20,
  posRangedCol2: 34,
  posMeleeProgress: 52,
  posDodgeRanged: 18,
  posDodgeOther: 10,
  riskScale: 90,
  riskLethalPenalty: 55,

  // Board evaluation & switching weights
  evalHp: 85,
  evalAlive: 42,
  evalType: 6,
  evalBoost: 1.1,
  evalScreen: 4,
  evalFormation: 3.5,
  evalSick: 2.5,
  evalSwitchPenalty: 12,
  minimaxWorst: 0.6,
}
