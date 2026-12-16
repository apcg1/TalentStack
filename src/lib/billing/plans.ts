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
    name: 'TalentStack Single Slot — 30-Day Recurring Plan',
    shortName: 'Single Job Slot',
    amountCents: 9900,
    priceDisplay: '$99',
    perSlotDisplay: '$99.00 / active slot',
    savingsBadge: null,
    activeSlots: 1,
    monthlyHuntQuota: 50,
    includesVerifiedBadge: false,
    includesFeaturedGlow: false,
    cycleDays: 30,
  },
  growth_5: {
    key: 'growth_5',
    name: 'TalentStack Growth 5-Slot — 30-Day Recurring Plan',
    shortName: 'Growth 5-Slot Pack',
    amountCents: 34900,
    priceDisplay: '$349',
    perSlotDisplay: '$69.80 / active slot',
    savingsBadge: 'Save 30% ($146/mo)',
    activeSlots: 5,
    monthlyHuntQuota: 250,
    includesVerifiedBadge: true,
    includesFeaturedGlow: false,
    cycleDays: 30,
  },
  scale_15: {
    key: 'scale_15',
    name: 'TalentStack Scale 15-Slot — 30-Day Recurring Plan',
    shortName: 'Scale 15-Slot Pack',
    amountCents: 79900,
    priceDisplay: '$799',
    perSlotDisplay: '$53.27 / active slot',
    savingsBadge: 'Save 46% ($686/mo)',
    activeSlots: 15,
    monthlyHuntQuota: 1000,
    includesVerifiedBadge: true,
    includesFeaturedGlow: true,
    cycleDays: 30,
  },
};

export const SHARED_PLAN_FEATURES: string[] = [
  'AI Job Copywriter + NJ/NY Pay Transparency Check',
  'Adaptive Role Knowledge + Applied Logic Assessment Studio',
  'Autonomous AI Candidate Hunt (Web & LinkedIn Open-to-Work Signals)',
  '0–100 Resume, Knowledge & Logic Grading + Integrity Signals',
  'Editable Candidate-Specific AI Interview Toolkit',
  '10x Branded Company Hub (Logo, Hero Banner & QR Hiring Flyer)',
  'Candidate Rating & Review Vault + Instant Email Dossier Alerts',
  'Google for Jobs Schema + Multi-Board Outbound XML Syndication',
];
