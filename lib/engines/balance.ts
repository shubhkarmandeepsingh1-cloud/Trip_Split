import type { Expense, MemberBalance, TripMember } from "@/types/tripsplit";

/**
 * Deterministic Balance Engine operating in integer cents/paise.
 * Computes amountPaid, amountConsumed, and netBalance for every trip member.
 *   netBalance > 0 -> Receives Money
 *   netBalance < 0 -> Owes Money
 */
export function calculateMemberBalances(
  members: TripMember[],
  expenses: Expense[]
): MemberBalance[] {
  const paidCentsMap = new Map<string, number>();
  const consumedCentsMap = new Map<string, number>();

  for (const m of members) {
    paidCentsMap.set(m.userId, 0);
    consumedCentsMap.set(m.userId, 0);
  }

  for (const expense of expenses) {
    const paidCents = Math.round(expense.amount * 100);
    paidCentsMap.set(
      expense.paidBy,
      (paidCentsMap.get(expense.paidBy) ?? 0) + paidCents
    );

    for (const participant of expense.participants) {
      const shareCents = Math.round(participant.shareAmount * 100);
      consumedCentsMap.set(
        participant.userId,
        (consumedCentsMap.get(participant.userId) ?? 0) + shareCents
      );
    }
  }

  return members
    .map((member) => {
      const amountPaidCents = paidCentsMap.get(member.userId) ?? 0;
      const amountConsumedCents = consumedCentsMap.get(member.userId) ?? 0;
      const netCents = amountPaidCents - amountConsumedCents;

      return {
        userId: member.userId,
        name: member.profile.name,
        avatar: member.profile.avatar,
        role: member.role,
        isActive: member.isActive,
        amountPaid: amountPaidCents / 100,
        amountConsumed: amountConsumedCents / 100,
        netBalance: netCents / 100,
      };
    })
    .sort((a, b) => b.netBalance - a.netBalance || a.userId.localeCompare(b.userId));
}
