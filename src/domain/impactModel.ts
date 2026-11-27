/**
 * The scenario lab (V8b): pure arithmetic on the numbers in aggregates.json. Same inputs, same
 * output. It is a model of what would happen IF stage rates changed, not a measurement.
 *
 * Customers = leads x the five stage rates. Two sliders move a rate by removing a share of the
 * drops with named reasons; "KYC failure rate" is 100 minus the quote-to-KYC rate. The optional
 * GSTIN uplift closes part of the with/without-GSTIN conversion gap. That gap is a correlation,
 * so the uplift is an assumption: it is 0 in every preset.
 */

export interface ImpactBase {
  totalLeads: number;
  baselineCustomers: number;
  budgetInr: number;
  /** leadToContact, contactToNeeds, needsToQuote, quoteToKyc, kycToActive (percent). */
  stepRates: readonly number[];
  /** The most each named group of drops can add to its stage rate, in percentage points. */
  visitPoints: number;
  quotePoints: number;
  withoutGstinLeads: number;
  gstinGapPoints: number;
}

export interface ImpactInputs {
  contactRate: number;
  visitDropCutPct: number;
  quoteDropCutPct: number;
  kycFailurePct: number;
  activationRate: number;
  gstinGapClosedPct: number;
}

export interface ImpactResult {
  rates: number[];
  customers: number;
  gstinExtra: number;
  cacInr: number;
  lift: number;
  liftPct: number;
}

/** The part of aggregates.json the model reads. */
export interface ImpactSource {
  funnel: {
    totalLeads: number;
    counts: { contacted: number; needsAssessed: number; activated: number };
    stepRates: { leadToContact: number; contactToNeeds: number; needsToQuote: number; quoteToKyc: number; kycToActive: number };
  };
  avoidableLeaks: { groups: { category: string; total: number }[] };
  gstinEffect: { overall: { withGstin: { ratePercent: number }; withoutGstin: { leads: number; ratePercent: number } } };
  scenarioTable: { name: string; budgetInr: number; rates: number[] }[];
}

export function impactBase(a: ImpactSource): ImpactBase {
  const dropped = (category: string) => a.avoidableLeaks.groups.find((g) => g.category === category)?.total ?? 0;
  const r = a.funnel.stepRates;
  const { withGstin, withoutGstin } = a.gstinEffect.overall;
  return {
    totalLeads: a.funnel.totalLeads,
    baselineCustomers: a.funnel.counts.activated,
    budgetInr: a.scenarioTable[0].budgetInr,
    stepRates: [r.leadToContact, r.contactToNeeds, r.needsToQuote, r.quoteToKyc, r.kycToActive],
    visitPoints: (dropped("visits") / a.funnel.counts.contacted) * 100,
    quotePoints: (dropped("quote") / a.funnel.counts.needsAssessed) * 100,
    withoutGstinLeads: withoutGstin.leads,
    gstinGapPoints: withGstin.ratePercent - withoutGstin.ratePercent,
  };
}

/** Removes floating-point dust so a preset gives back exactly its published stage rate. */
const clean = (n: number) => Math.round(n * 1e8) / 1e8;

/** The slider positions that give these five stage rates. */
export function inputsForRates(base: ImpactBase, rates: readonly number[]): ImpactInputs {
  const [contact, needs, quote, kyc, active] = rates;
  return {
    contactRate: contact,
    visitDropCutPct: ((needs - base.stepRates[1]) / base.visitPoints) * 100,
    quoteDropCutPct: ((quote - base.stepRates[2]) / base.quotePoints) * 100,
    kycFailurePct: clean(100 - kyc),
    activationRate: active,
    gstinGapClosedPct: 0,
  };
}

export function runImpactModel(base: ImpactBase, i: ImpactInputs): ImpactResult {
  const rates = [
    i.contactRate,
    clean(base.stepRates[1] + (i.visitDropCutPct / 100) * base.visitPoints),
    clean(base.stepRates[2] + (i.quoteDropCutPct / 100) * base.quotePoints),
    clean(100 - i.kycFailurePct),
    i.activationRate,
  ];
  const funnel = rates.reduce((n, r) => (n * r) / 100, base.totalLeads);
  const extra = (i.gstinGapClosedPct / 100) * base.withoutGstinLeads * (base.gstinGapPoints / 100);
  const total = funnel + extra;
  const customers = Math.round(total);
  const lift = customers - base.baselineCustomers;
  return {
    rates,
    customers,
    gstinExtra: Math.round(extra),
    cacInr: total > 0 ? Math.round(base.budgetInr / total) : 0,
    lift,
    liftPct: Math.round((lift / base.baselineCustomers) * 1000) / 10,
  };
}
