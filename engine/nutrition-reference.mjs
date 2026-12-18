export const vitamins = {
  vitaminA: 770, vitaminD: 10, vitaminK: 80, folate: 400, vitaminB12: 2.4,
  vitaminE: 14, vitaminB1: 1.4, vitaminB2: 1.4, niacin: 15, vitaminB6: 1.4, vitaminC: 100
}
export const minerals = {
  calcium: 800, phosphorus: 720, potassium: 2000, magnesium: 330,
  iron: 12, zinc: 12.5, copper: 0.8, iodine: 120, selenium: 60
}

export const units = {
  supplementBeta: 'μg', foodBeta: 'μg', otherProvitaminA: 'μg', naturalFolate: 'μg',
  alphaTocopherol: 'mg', betaTocopherol: 'mg', gammaTocopherol: 'mg', deltaTocopherol: 'mg',
  alphaTocotrienol: 'mg', niacinMg: 'mg', tryptophan: 'mg',
  retinol: 'μg', syntheticFolate: 'μg', nicotinicAcid: 'mg', nicotinamide: 'mg',
  totalCarbs: 'g', n3: 'g', n6: 'g', dhaEpa: 'mg', water: 'mL', totalWater: 'mL',
  pantothenicAcid: 'mg', biotin: 'μg', choline: 'mg', chloride: 'mg', fluoride: 'mg',
  chromium: 'μg', manganese: 'mg', molybdenum: 'μg', salt: 'g', totalSugar: 'g',
  energy: 'kcal', protein: 'g', qualityProtein: 'g', sourceProtein: 'g', fat: 'g', carbs: 'g',
  saturatedFat: 'g', linoleic: 'g', ala: 'g', fiber: 'g', addedSugar: 'g', oil: 'g', transFat: 'g',
  sodium: 'mg', calcium: 'mg', phosphorus: 'mg', potassium: 'mg', magnesium: 'mg', iron: 'mg',
  zinc: 'mg', copper: 'mg', iodine: 'μg', selenium: 'μg',
  vitaminA: 'μg RAE', vitaminD: 'μg', vitaminK: 'μg', folate: 'μg DFE', vitaminB12: 'μg',
  vitaminE: 'mg α-TE', vitaminB1: 'mg', vitaminB2: 'mg', niacin: 'mg NE', vitaminB6: 'mg', vitaminC: 'mg'
}
export const groups = {
  count: '种', grains: 'g', wholeGrains: 'g', tubers: 'g', vegetables: 'g', darkVegetables: 'g',
  fruit: 'g', milk: 'mL', soy: 'g', nuts: 'g', fish: 'g', eggs: 'g', meat: 'g'
}

export const references = {
  protein: { name: '蛋白质', ear: 60, rni: 65 },
  totalCarbs: { name: '总碳水化合物', ear: 120 },
  fiber: { name: '膳食纤维', ai: 25, range: [25, 30] },
  n3: { name: '总 n-3', percent: [0.5, 2] },
  n6: { name: '总 n-6', percent: [2.5, 9] },
  dhaEpa: { name: 'DHA＋EPA', range: [250, 2000] },
  water: { name: '饮水', target: 1700 },
  totalWater: { name: '总水', target: 3000 },
  calcium: { name: '钙', ear: 650, rni: minerals.calcium, ul: 2000 },
  phosphorus: { name: '磷', ear: 600, rni: minerals.phosphorus, ul: 3500 },
  potassium: { name: '钾', ai: minerals.potassium, pi: 3600 },
  sodium: { name: '钠', ai: 1500, piMax: 2000 },
  magnesium: { name: '镁', ear: 270, rni: minerals.magnesium },
  chloride: { name: '氯', ai: 2300 },
  iron: { name: '铁', ear: 9, rni: minerals.iron, ul: 42 },
  iodine: { name: '碘', ear: 85, rni: minerals.iodine, ul: 600 },
  zinc: { name: '锌', ear: 10.1, rni: minerals.zinc, ul: 40 },
  selenium: { name: '硒', ear: 50, rni: minerals.selenium, ul: 400 },
  copper: { name: '铜', ear: 0.62, rni: minerals.copper, ul: 8 },
  fluoride: { name: '氟', ai: 1.5, ul: 3.5 },
  chromium: { name: '铬', ai: 35 },
  manganese: { name: '锰', ai: 4.5, ul: 11 },
  molybdenum: { name: '钼', ear: 20, rni: 25, ul: 900 },
  vitaminA: { name: '维生素 A', ear: 550, rni: vitamins.vitaminA },
  retinol: { name: '视黄醇（不含维生素 A 原类胡萝卜素）', ul: 3000 },
  vitaminD: { name: '维生素 D', ear: 8, rni: vitamins.vitaminD, ul: 50 },
  vitaminE: { name: '维生素 E', ai: vitamins.vitaminE, ul: 700 },
  vitaminK: { name: '维生素 K', ai: vitamins.vitaminK },
  vitaminB1: { name: '维生素 B1', ear: 1.2, rni: vitamins.vitaminB1 },
  vitaminB2: { name: '维生素 B2', ear: 1.2, rni: vitamins.vitaminB2 },
  niacin: { name: '烟酸当量', ear: 12, rni: vitamins.niacin },
  nicotinicAcid: { name: '烟酸', ul: 35 },
  nicotinamide: { name: '烟酰胺', ul: 310 },
  vitaminB6: { name: '维生素 B6', ear: 1.2, rni: vitamins.vitaminB6, ul: 60 },
  folate: { name: '叶酸', ear: 320, rni: vitamins.folate },
  syntheticFolate: { name: '合成叶酸', ul: 1000 },
  vitaminB12: { name: '维生素 B12', ear: 2, rni: vitamins.vitaminB12 },
  pantothenicAcid: { name: '泛酸', ai: 5 },
  biotin: { name: '生物素', ai: 40 },
  choline: { name: '胆碱', target: 450, ul: 3000 },
  vitaminC: { name: '维生素 C', ear: 85, rni: vitamins.vitaminC, pi: 200, ul: 2000 }
}

export const equivalents = {
  vitaminA: { retinol: 1, supplementBeta: 1/2, foodBeta: 1/12, otherProvitaminA: 1/24 },
  vitaminE: { alphaTocopherol: 1, betaTocopherol: 0.5, gammaTocopherol: 0.1,
    deltaTocopherol: 0.02, alphaTocotrienol: 0.3 },
  folate: { naturalFolate: 1, syntheticFolate: 1.7 },
  niacin: { niacinMg: 1, tryptophan: 1/60 }
}
