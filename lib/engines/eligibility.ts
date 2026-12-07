import type { TripMember } from "@/types/tripsplit";

/**
 * Determines whether a member should be automatically included in an expense
 * based on Late Joiner / Early Exit rules:
 *   joinedAt <= expenseDate AND (leftAt IS NULL OR leftAt >= expenseDate)
 *
 * Pre-trip Fixed Costs (hotels, flights, rentals, advance tickets) include active
 * or planned travelers by default unless manually overridden by the Admin.
 */
export function isMemberEligibleForExpense(
  member: Pick<TripMember, "joinedAt" | "leftAt" | "isActive">,
  expenseDateIso: string,
  isFixedCost = false
): boolean {
  if (isFixedCost) {
    return true;
  }

  const expenseTs = new Date(expenseDateIso).getTime();
  const joinedTs = new Date(member.joinedAt).getTime();

  if (Number.isNaN(expenseTs) || Number.isNaN(joinedTs)) {
    return member.isActive;
  }

  if (joinedTs > expenseTs) {
    return false;
  }

  if (member.leftAt) {
    const leftTs = new Date(member.leftAt).getTime();
    if (!Number.isNaN(leftTs) && leftTs < expenseTs) {
      return false;
    }
  }

  return true;
}

export function getEligibleMemberIds(
  members: TripMember[],
  expenseDateIso: string,
  isFixedCost = false
): string[] {
  return members
    .filter((m) => isMemberEligibleForExpense(m, expenseDateIso, isFixedCost))
    .map((m) => m.userId);
}

export function describeMemberWindow(
  member: Pick<TripMember, "joinedAt" | "leftAt" | "isActive">,
  expenseDateIso: string
): "ELIGIBLE" | "LATE_JOINER" | "EXITED_EARLY" {
  const expenseTs = new Date(expenseDateIso).getTime();
  const joinedTs = new Date(member.joinedAt).getTime();
  if (!Number.isNaN(expenseTs) && !Number.isNaN(joinedTs) && joinedTs > expenseTs) {
    return "LATE_JOINER";
  }
  if (member.leftAt) {
    const leftTs = new Date(member.leftAt).getTime();
    if (!Number.isNaN(expenseTs) && !Number.isNaN(leftTs) && leftTs < expenseTs) {
      return "EXITED_EARLY";
    }
  }
  return "ELIGIBLE";
}
