import { roundCurrency } from './orderMath';
import type { RewardData } from '../types';

export interface LoyaltyMilestoneTier {
  id: 'bronze' | 'silver' | 'gold' | 'platinum';
  name: string;
  minPoints: number;
  discountPercent: number;
  minOrderAmount: number;
  perksSummary: string;
}

export const LOYALTY_MILESTONE_TIERS: LoyaltyMilestoneTier[] = [
  {
    id: 'bronze',
    name: 'Bronze',
    minPoints: 0,
    discountPercent: 0,
    minOrderAmount: 0,
    perksSummary: 'Earn 10 pts per $1 on every signed-in order',
  },
  {
    id: 'silver',
    name: 'Silver',
    minPoints: 750,
    discountPercent: 5,
    minOrderAmount: 15,
    perksSummary: '5% automatic milestone discount on orders $15+',
  },
  {
    id: 'gold',
    name: 'Gold',
    minPoints: 2000,
    discountPercent: 10,
    minOrderAmount: 20,
    perksSummary: '10% automatic milestone discount on orders $20+',
  },
  {
    id: 'platinum',
    name: 'Platinum',
    minPoints: 5000,
    discountPercent: 15,
    minOrderAmount: 25,
    perksSummary: '15% automatic milestone discount on orders $25+',
  },
];

export function getUnlockedMilestone(totalPoints: number): LoyaltyMilestoneTier {
  const safePts = Math.max(0, Math.floor(totalPoints || 0));
  let matched = LOYALTY_MILESTONE_TIERS[0];
  for (const tier of LOYALTY_MILESTONE_TIERS) {
    if (safePts >= tier.minPoints) {
      matched = tier;
    }
  }
  return matched;
}

export interface NextMilestoneProgress {
  currentTier: LoyaltyMilestoneTier;
  nextTier: LoyaltyMilestoneTier | null;
  pointsToNext: number;
  progressPercent: number;
}

export function getMilestoneProgress(totalPoints: number): NextMilestoneProgress {
  const safePts = Math.max(0, Math.floor(totalPoints || 0));
  const currentTier = getUnlockedMilestone(safePts);
  const currentIdx = LOYALTY_MILESTONE_TIERS.findIndex((t) => t.id === currentTier.id);
  const nextTier =
    currentIdx >= 0 && currentIdx < LOYALTY_MILESTONE_TIERS.length - 1
      ? LOYALTY_MILESTONE_TIERS[currentIdx + 1]
      : null;

  if (!nextTier) {
    return {
      currentTier,
      nextTier: null,
      pointsToNext: 0,
      progressPercent: 100,
    };
  }

  const span = Math.max(1, nextTier.minPoints - currentTier.minPoints);
  const gainedInTier = Math.max(0, safePts - currentTier.minPoints);
  const progressPercent = Math.min(100, Math.max(0, Math.round((gainedInTier / span) * 100)));

  return {
    currentTier,
    nextTier,
    pointsToNext: Math.max(0, nextTier.minPoints - safePts),
    progressPercent,
  };
}

export function calculateMilestoneDiscountAmount(
  itemsSubtotal: number,
  totalPoints: number
): { tier: LoyaltyMilestoneTier; eligible: boolean; discountAmount: number } {
  const tier = getUnlockedMilestone(totalPoints);
  if (tier.discountPercent <= 0 || itemsSubtotal < tier.minOrderAmount) {
    return { tier, eligible: false, discountAmount: 0 };
  }
  const discountAmount = roundCurrency((Math.max(0, itemsSubtotal) * tier.discountPercent) / 100);
  return { tier, eligible: true, discountAmount };
}

export interface RewardProgressItem {
  reward: RewardData;
  unlocked: boolean;
  pointsMissing: number;
  progressPercent: number;
  estimatedSpendNeeded: number;
}

export function getFutureRewardsProgress(
  totalPoints: number,
  rewardsList: RewardData[],
  pointsPerDollar = 10
): RewardProgressItem[] {
  const safePts = Math.max(0, Math.floor(totalPoints || 0));
  const rate = Math.max(0, pointsPerDollar);
  return rewardsList
    .slice()
    .sort((a, b) => a.pointsCost - b.pointsCost)
    .map((reward) => {
      const cost = Math.max(1, reward.pointsCost);
      const unlocked = safePts >= cost;
      const pointsMissing = Math.max(0, cost - safePts);
      const progressPercent = Math.min(100, Math.round((safePts / cost) * 100));
      const estimatedSpendNeeded = rate > 0 ? Math.ceil(pointsMissing / rate) : 0;
      return {
        reward,
        unlocked,
        pointsMissing,
        progressPercent,
        estimatedSpendNeeded,
      };
    });
}

export function estimatePointsForSpend(amount: number, pointsPerDollar = 10): number {
  return Math.max(0, Math.floor(Math.max(0, amount) * Math.max(0, pointsPerDollar)));
}
