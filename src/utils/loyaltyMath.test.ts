import test from 'node:test';
import assert from 'node:assert/strict';
import {
  calculateMilestoneDiscountAmount,
  estimatePointsForSpend,
  getFutureRewardsProgress,
  getMilestoneProgress,
  getUnlockedMilestone,
} from './loyaltyMath';

test('resolves unlocked milestone tier and progress accurately', () => {
  assert.equal(getUnlockedMilestone(0).id, 'bronze');
  assert.equal(getUnlockedMilestone(749).id, 'bronze');
  assert.equal(getUnlockedMilestone(750).id, 'silver');
  assert.equal(getUnlockedMilestone(2340).id, 'gold');
  assert.equal(getUnlockedMilestone(5200).id, 'platinum');

  const goldProgress = getMilestoneProgress(2340);
  assert.equal(goldProgress.currentTier.discountPercent, 10);
  assert.equal(goldProgress.nextTier?.id, 'platinum');
  assert.equal(goldProgress.pointsToNext, 2660);

  const maxProgress = getMilestoneProgress(6000);
  assert.equal(maxProgress.nextTier, null);
  assert.equal(maxProgress.progressPercent, 100);
});

test('calculates milestone threshold discount respecting min order amount', () => {
  const ineligible = calculateMilestoneDiscountAmount(15, 2340);
  assert.equal(ineligible.eligible, false);
  assert.equal(ineligible.discountAmount, 0);

  const eligible = calculateMilestoneDiscountAmount(40, 2340);
  assert.equal(eligible.eligible, true);
  assert.equal(eligible.tier.discountPercent, 10);
  assert.equal(eligible.discountAmount, 4);
});

test('computes future rewards progress and estimated spend needed', () => {
  const sampleRewards = [
    {
      id: 1,
      title: '$5 Saffron Table Credit',
      description: 'Desc',
      pointsCost: 500,
      discountType: 'fixed',
      discountValue: 5,
      minOrderAmount: 15,
      voucherCode: 'REWARD5',
      isActive: true,
    },
    {
      id: 2,
      title: '$15 Signature Credit',
      description: 'Desc',
      pointsCost: 1400,
      discountType: 'fixed',
      discountValue: 15,
      minOrderAmount: 35,
      voucherCode: 'REWARD15',
      isActive: true,
    },
  ];
  const progress = getFutureRewardsProgress(800, sampleRewards, 10);
  assert.equal(progress[0].unlocked, true);
  assert.equal(progress[0].pointsMissing, 0);
  assert.equal(progress[1].unlocked, false);
  assert.equal(progress[1].pointsMissing, 600);
  assert.equal(progress[1].estimatedSpendNeeded, 60);
  assert.equal(estimatePointsForSpend(32.5, 10), 325);

  // Restaurant-configured 5 pts per $1 offer
  const fivePtsProgress = getFutureRewardsProgress(800, sampleRewards, 5);
  assert.equal(fivePtsProgress[1].estimatedSpendNeeded, 120);
  assert.equal(estimatePointsForSpend(20, 5), 100);
  assert.equal(estimatePointsForSpend(20, 0), 0);
});
