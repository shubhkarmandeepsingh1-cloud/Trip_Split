/**
 * Deterministic Equal Split & Exact Split validation in integer cents/paise.
 * Guarantees sum(shares) === totalAmount with zero floating point loss.
 */
export function computeEqualShares(
  totalAmount: number,
  participantIds: string[]
): Array<{ userId: string; shareAmount: number }> {
  if (participantIds.length === 0) return [];

  const uniqueOrdered = Array.from(new Set(participantIds)).sort((a, b) =>
    a.localeCompare(b)
  );
  const totalCents = Math.round(totalAmount * 100);
  const count = uniqueOrdered.length;
  const baseCents = Math.floor(totalCents / count);
  const remainder = totalCents - baseCents * count;

  const sharesByUser = new Map<string, number>();
  uniqueOrdered.forEach((userId, index) => {
    const cents = baseCents + (index < remainder ? 1 : 0);
    sharesByUser.set(userId, cents / 100);
  });

  // Preserve original participant order for UI consistency
  return Array.from(new Set(participantIds)).map((userId) => ({
    userId,
    shareAmount: sharesByUser.get(userId) ?? 0,
  }));
}

export function validateExactShares(
  totalAmount: number,
  shares: Array<{ userId: string; shareAmount: number }>
): { valid: boolean; difference: number; totalCents: number; sumCents: number } {
  const totalCents = Math.round(totalAmount * 100);
  const sumCents = shares.reduce(
    (acc, item) => acc + Math.round((item.shareAmount || 0) * 100),
    0
  );
  return {
    valid: totalCents === sumCents && totalCents > 0,
    difference: (totalCents - sumCents) / 100,
    totalCents,
    sumCents,
  };
}
