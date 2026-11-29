import {
  CropPlan,
  FarmPurchase,
  FarmActivity,
  InventoryItem,
  PlanVsActualEvaluation,
  LanguageCode
} from '../../types';

export class FarmEvaluationService {
  /**
   * Evaluate Planned vs Actual Performance for a Crop
   */
  public evaluate(
    plan: CropPlan,
    purchases: FarmPurchase[],
    activities: FarmActivity[],
    inventory: InventoryItem[]
  ): PlanVsActualEvaluation {
    const cropPurchases = purchases.filter((p) =>
      p.crop.toLowerCase().includes(plan.crop.toLowerCase())
    );
    const cropActivities = activities.filter((a) =>
      a.crop.toLowerCase().includes(plan.crop.toLowerCase())
    );

    // 1. Seed Evaluation
    const seedPurchased = cropPurchases
      .filter((p) => p.category === 'seeds')
      .reduce((sum, p) => sum + p.quantity, 0);

    const plannedSeed = plan.seedRequirement.totalRequired;
    const isSeedSufficient = seedPurchased >= plannedSeed;

    const seedStatus = isSeedSufficient
      ? 'fully_purchased'
      : seedPurchased > 0
      ? 'partially_purchased'
      : 'not_purchased';

    // 2. Fertilizer Evaluation
    const plannedFertTotal = plan.plannedInputs
      .filter((i) => i.category === 'fertilizer')
      .reduce((sum, i) => sum + i.totalEstimated, 0);

    const actualFertApplied = cropActivities
      .filter((a) => a.activityType === 'fertilizer_application' && a.quantity)
      .reduce((sum, a) => sum + (a.quantity || 0), 0);

    const fertInventory = inventory.filter((i) => i.category === 'fertilizer');
    const fertRemaining = fertInventory.reduce((sum, i) => sum + i.recordedStock, 0);

    const fertilizerStatus = `${actualFertApplied} kg applied of planned ${plannedFertTotal} kg. ${fertRemaining} kg remaining in recorded stock.`;

    // 3. Financial Budget Evaluation
    const actualSpent = cropPurchases.reduce((sum, p) => sum + p.totalCost, 0) +
      cropActivities.reduce((sum, a) => sum + (a.cost || 0), 0);

    const budgetEstimated = plan.estimatedExpenses.total;
    const budgetStatus = `₹${actualSpent} spent of estimated ₹${budgetEstimated} budget.`;

    // 4. Current Stage & Upcoming Tasks
    const daysSinceSowing = Math.max(
      0,
      Math.floor((Date.now() - new Date(plan.sowingDate).getTime()) / (1000 * 60 * 60 * 24))
    );

    let currentStage = plan.stages[0]?.name.en || 'Vegetative';
    for (const stage of plan.stages) {
      const parts = stage.daysFromSowing.split('-').map(Number);
      if (parts.length === 2 && daysSinceSowing >= parts[0] && daysSinceSowing <= parts[1]) {
        currentStage = stage.name.en;
        break;
      }
    }

    // Multilingual spoken summary
    const summaryMessage = {
      en: `For your ${plan.area} ${plan.areaUnit} of ${plan.crop}: You planned ${plannedSeed} ${plan.seedRequirement.unit} seed and purchased ${seedPurchased} ${plan.seedRequirement.unit}. You have applied ${actualFertApplied} kg fertilizer with ${fertRemaining} kg in recorded stock. Total expenses are ₹${actualSpent} against the ₹${budgetEstimated} estimated budget.`,
      te: `మీ ${plan.area} ${plan.areaUnit}ల ${plan.crop} పంటకు: ప్రణాళిక ప్రకారం విత్తనాలు ${plannedSeed} ${plan.seedRequirement.unit}, కొనుగోలు చేసింది ${seedPurchased} ${plan.seedRequirement.unit}. ఉపయోగించిన ఎరువు ${actualFertApplied} కేజీలు, మిగిలిన నిల్వ ${fertRemaining} కేజీలు. అంచనా బడ్జెట్ ₹${budgetEstimated} లో ఇప్పటివరకు మొత్తం ఖర్చు ₹${actualSpent}.`,
      hi: `आपकी ${plan.area} ${plan.areaUnit} ${plan.crop} की खेती के लिए: योजना अनुसार बीज ${plannedSeed} ${plan.seedRequirement.unit}, खरीदा गया ${seedPurchased} ${plan.seedRequirement.unit}. खाद का उपयोग ${actualFertApplied} किलो, शेष स्टॉक ${fertRemaining} किलो. अनुमानित ₹${budgetEstimated} बजट में कुल खर्च ₹${actualSpent} हुआ है।`
    };

    return {
      crop: plan.crop,
      area: plan.area,
      areaUnit: plan.areaUnit,
      plannedSeedQty: plannedSeed,
      purchasedSeedQty: seedPurchased,
      seedStatus,
      plannedFertilizerDoseTotal: plannedFertTotal,
      actualFertilizerApplied: actualFertApplied,
      fertilizerStockRemaining: fertRemaining,
      fertilizerStatus,
      budgetEstimated,
      actualSpent,
      budgetStatus,
      completedActivitiesCount: cropActivities.length,
      pendingActivitiesCount: Math.max(0, 8 - cropActivities.length),
      currentCropStage: currentStage,
      summaryMessage
    };
  }

  /**
   * Get Next Steps based on crop stage and activities
   */
  public getNextSteps(plan: CropPlan, activities: FarmActivity[], lang: LanguageCode): string {
    const activeStage = plan.stages.find((s) => s.status === 'in_progress') || plan.stages[0];

    if (!activeStage) {
      if (lang === 'te') {
        return 'మీ పంట ప్రణాళిక పూర్తయింది. కోత వివరాలను నమోదు చేయండి.';
      } else if (lang === 'hi') {
        return 'आपकी फसल योजना पूरी हो चुकी है। कटाई का विवरण दर्ज करें।';
      }
      return 'Your cultivation cycle is progressing well. Proceed with post-harvest storage.';
    }

    if (lang === 'te') {
      const task = activeStage.tasks.te[0] || activeStage.tasks.en[0];
      return `ప్రస్తుతం ${plan.crop} పంట "${activeStage.name.te}" దశలో ఉంది. తదుపరి ముఖ్యమైన పని: ${task}. తేమను పర్యవేక్షిస్తూ కలుపు నియంత్రించండి.`;
    } else if (lang === 'hi') {
      const task = activeStage.tasks.hi[0] || activeStage.tasks.en[0];
      return `वर्तमान में ${plan.crop} फसल "${activeStage.name.hi}" अवस्था में है। अगला मुख्य कार्य: ${task}. उचित नमी बनाए रखें।`;
    }

    const task = activeStage.tasks.en[0];
    return `Currently your ${plan.crop} crop is in "${activeStage.name.en}" stage. Your next recommended task is: ${task}. Monitor soil moisture and pest thresholds.`;
  }
}

export const farmEvaluationService = new FarmEvaluationService();
