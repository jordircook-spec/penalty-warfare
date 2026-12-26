/**
 * What purchases unlock, worked out from the store's verified purchase records only.
 *
 * Pure functions (no storage, no plugins) so they can be unit-tested, and so nothing the player can edit
 * (web storage, the save file, a backup code) can unlock Remove Ads or the Premium Pass.
 */

/** A Premium Pass bought in the last few days of a season also covers the next season. */
export const PASS_GRACE_DAYS = 3;

const pad = (n: number) => String(n).padStart(2, '0');
/** The season a moment falls in: its calendar month in the phone's time zone, e.g. '2027-01' (as Season.ts). */
export const seasonOf = (d: Date) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}`;

/** The seasons one Premium Pass purchase covers. */
export function seasonsCovered(purchaseDate: string): string[] {
  const d = new Date(purchaseDate);
  if (Number.isNaN(d.getTime())) return [];
  const next = new Date(d.getFullYear(), d.getMonth() + 1, 1);
  const out = [seasonOf(d)];
  if (next.getTime() - d.getTime() <= PASS_GRACE_DAYS * 86_400_000) out.push(seasonOf(next));
  return out;
}

/** One purchase as RevenueCat reports it (CustomerInfo.nonSubscriptionTransactions). */
export interface StoreTx { productIdentifier: string; purchaseDate: string; }

/** Every season with a Premium Pass bought for it. */
export function premiumSeasons(txs: readonly StoreTx[] | null | undefined, productId: string): Set<string> {
  const out = new Set<string>();
  for (const t of txs ?? []) if (t?.productIdentifier === productId) for (const s of seasonsCovered(t.purchaseDate)) out.add(s);
  return out;
}

/** The parts of RevenueCat's CustomerInfo the game reads. */
export interface CustomerView {
  entitlements: { active: Record<string, unknown>; verification?: string };
  nonSubscriptionTransactions?: readonly StoreTx[];
}

/**
 * Remove Ads and Premium Pass seasons from one store answer. An answer whose signature check failed
 * (RevenueCat's Trusted Entitlements: someone altered it on the way) unlocks nothing.
 */
export function unlocksFrom(info: CustomerView, ids: { noAdsEntitlement: string; noAdsProduct: string; passProduct: string }) {
  if (info.entitlements.verification === 'FAILED') return { adsRemoved: false, seasons: new Set<string>(), tampered: true };
  const txs = info.nonSubscriptionTransactions ?? [];
  const adsRemoved = !!info.entitlements.active[ids.noAdsEntitlement] || txs.some((t) => t?.productIdentifier === ids.noAdsProduct);
  return { adsRemoved, seasons: premiumSeasons(txs, ids.passProduct), tampered: false };
}
