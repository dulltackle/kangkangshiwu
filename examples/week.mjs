const burden = {
  activeMin: 10, autoMin: 20, ingredientYuan: 13, otherYuan: 2,
  operation: 3, procurement: 3, decision: 2, washCount: 3, difficulty: 1, areas: 0
}

export const rotation = {
  id: 'rotation', scope: 'week', origin: 'game', targetKcal: 1950,
  review: { status: 'pass', needsImprovement: true, reasons: ['周轮换存在可修正偏差'] },
  summary: {
    nutrition: {
      full: ['energy', 'protein', 'macros', 'groups', 'addedSugar', 'oil', 'transFat'],
      fiber: 20, sodium: 2200, vitaminRatios: [0.89, 0.89, 1, 1, 1, 1, 1, 1, 1, 1, 1],
      calcium: 656, otherMineralsFull: true, dailyCount: 9, weeklyCount: 20
    },
    burden,
    experience: {
      safety: { status: 'pass' }, tasteGate: { status: 'pass' },
      taste: 8, comfort: 8, acceptance: 7
    }
  }
}

export const improved = {
  id: 'improved', scope: 'week', origin: 'game', targetKcal: 1950,
  review: { status: 'pass', reasons: ['题设假定营养达标，实际份量仍需复核'] },
  summary: {
    nutrition: { full: ['energy', 'protein', 'macros', 'fiber', 'vitamins', 'minerals', 'structure', 'limits'] },
    burden: { ...burden, activeMin: 12, ingredientYuan: 14.5 },
    experience: { safety: { status: 'pass' } }
  }
}
