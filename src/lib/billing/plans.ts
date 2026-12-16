export type SubscriptionPlanKey = 'single_post' | 'growth_5' | 'scale_15';

export interface SubscriptionPlanConfig {
  key: SubscriptionPlanKey;
  name: string;
  shortName: string;
  amountCents: number;
  priceDisplay: string;
  perSlotDisplay: string;
  savingsBadge: string | null;
  activeSlots: number;
  monthlyHuntQuota: number;
  includesVerifiedBadge: boolean;
  includesFeaturedGlow: boolean;
  cycleDays: number;
}

export const SUBSCRIPTION_PLANS: Record<SubscriptionPlanKey, SubscriptionPlanConfig> = {
  single_post: {
    key: 'single_post',
    name: 'TalentStack Starter — 30-Day Plan',
    shortName: 'Starter',
    amountCents: 9900,
    priceDisplay: '$99',
    perSlotDisplay: '1 Active Job Slot',
    savingsBadge: null,
    activeSlots: 1,
    monthlyHuntQuota: 50,
    includesVerifiedBadge: false,
    includesFeaturedGlow: false,
    cycleDays: 30,
  },
  growth_5: {
    key: 'growth_5',
    name: 'TalentStack Growth — 30-Day Plan',
    shortName: 'Growth',
    amountCents: 34900,
    priceDisplay: '$349',
    perSlotDisplay: '5 Active Job Slots',
    savingsBadge: 'Save 30%',
    activeSlots: 5,
    monthlyHuntQuota: 250,
    includesVerifiedBadge: true,
    includesFeaturedGlow: false,
    cycleDays: 30,
  },
  scale_15: {
    key: 'scale_15',
    name: 'TalentStack Scale — 30-Day Plan',
    shortName: 'Scale',
    amountCents: 79900,
    priceDisplay: '$799',
    perSlotDisplay: '15 Active Job Slots',
    savingsBadge: 'Save 46%',
    activeSlots: 15,
    monthlyHuntQuota: 1000,
    includesVerifiedBadge: true,
    includesFeaturedGlow: true,
    cycleDays: 30,
  },
};

export const SHARED_PLAN_FEATURES: string[] = [
  'Pre-Vetted Candidate Shortlists',
  'Built-In Role Readiness Evaluation',
  'Executive Interview & Decision Workspace',
  'Branded Company Profile & Instant Alerts',
];
