export const riceMeal = {
  id: 'rice', origin: 'game', scope: 'meal', targetKcal: 1950, share: 1 / 3,
  days: [{ meals: [{
    id: 'lunch', slot: 'lunch', complete: true, versionId: 'rice', portions: 1,
    nutrition: {
      foodIds: ['rice', 'chicken', 'carrot', 'broccoli'],
      energy: 650, protein: 26, qualityProtein: 18, sourceProtein: 18, fat: 18,
      carbs: 96, saturatedFat: 4, fiber: 6, sodium: 800, addedSugar: 0, oil: 5,
      grains: 90, tubers: 0, vegetables: 180, fruit: 0, wholeGrains: 0, milk: 0
    },
    burden: {
      weightedMin: 4, costs: [{ kind: 'other', yuan: 5, unsplit: true }],
      operation: [true, true, true, false], decision: [true, true, false],
      wash: { items: ['内胆', '锅盖', '一套餐具'], difficulty: ['oil'], areas: [] }
    }
  }] }],
  procurement: [true, true, true],
  versions: { rice: { tastings: [] } },
  evidence: {
    'days[0].meals[0].burden.costs[0].yuan': {
      kind: 'estimated', source: '第 9 节例一', unit: '元', basis: '仅知每份总价，食材费用待拆分'
    }
  }
}
