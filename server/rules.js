function calcDamage(attackerAtk, defenderDef) {
  const a = Number(attackerAtk) || 0;
  const d = Number(defenderDef) || 0;
  return Math.max(0, a - d);
}

module.exports = { calcDamage };