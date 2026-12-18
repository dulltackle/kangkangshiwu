function work(yuan, minutes, items) {
  return {
    costs: [{ kind: 'ingredient', yuan }], time: [{ kind: 'active', minutes }],
    wash: { items, difficulty: [], areas: [] },
    operation: [true, true, true, true], decision: [true, true, false]
  }
}

export const batch = {
  eatenPortions: 4,
  burden: {
    ...work(20, 12, ['刀', '板', '内胆', '锅盖', '饭铲', '盆']),
    operation: [true, true, true, false]
  }
}

const base = {
  grains: 0, tubers: 0, vegetables: 0, darkVegetables: 0, fruit: 0, wholeGrains: 0,
  milk: 0, soy: 0, nuts: 0, fish: 0, eggs: 0, meat: 0, addedSugar: 0, transFat: 0
}
const rice = {
  ...base, foodIds: ['rice', 'chicken', 'broccoli', 'carrot'], grains: 90, vegetables: 180,
  darkVegetables: 120, meat: 80, energy: 650, protein: 26, qualityProtein: 18, fat: 18, carbs: 96,
  saturatedFat: 4, fiber: 8, sodium: 650, oil: 5
}

export const dishes = {
  oats: {
    slot: 'breakfast', burden: work(4, 3, ['碗', '勺']),
    nutrition: {
      ...base, foodIds: ['oats', 'milk', 'egg', 'nuts'], grains: 65, wholeGrains: 65, milk: 300, eggs: 45,
      nuts: 10, energy: 555, protein: 23, qualityProtein: 16, fat: 17, carbs: 75,
      saturatedFat: 6, fiber: 8, sodium: 300, oil: 0
    }
  },
  fresh: { slot: 'lunch', burden: work(5, 4, ['内胆', '锅盖', '餐具']), nutrition: rice },
  heated: {
    slot: 'lunch', versionId: '复热焖饭', batchId: 'rice', burden: work(0.2, 1, ['饭盒', '餐具']),
    nutrition: { ...rice, sodium: 1100 }
  },
  fish: {
    slot: 'dinner', burden: work(6, 5, ['锅', '碗', '餐具']),
    nutrition: {
      ...rice, foodIds: ['rice', 'salmon', 'greens'], fish: 70, meat: 0, sodium: 750, fiber: 9
    }
  },
  tofu: {
    slot: 'dinner', burden: work(4, 4, ['锅', '碗', '餐具']),
    nutrition: {
      ...rice, foodIds: ['rice', 'tofu', 'pepper'], meat: 0, soy: 35, vegetables: 100,
      darkVegetables: 50, sodium: 900, fiber: 10
    }
  },
  apple: {
    slot: 'snack', burden: work(1, 1, ['果盘']),
    nutrition: {
      ...base, foodIds: ['apple'], fruit: 200, energy: 95, protein: 0.5, qualityProtein: 0,
      fat: 0.2, carbs: 22, saturatedFat: 0, fiber: 4, sodium: 2, oil: 0
    }
  }
}

const tried = {
  safety: { status: 'pass' }, observedDays: 7, eatenCount: 3,
  tastings: [{ taste: 8, comfort: 8, acceptance: 7 }]
}

export const calendarPlan = {
  scope: 'week', origin: 'game', targetKcal: 1950, procurement: [true, true, true],
  batches: { rice: batch },
  versions: { oats: tried, fresh: tried, '复热焖饭': { safety: { status: 'pass' } }, apple: tried, fish: tried, tofu: tried }
}
