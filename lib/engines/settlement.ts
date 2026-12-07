import type {
  MemberBalance,
  SettlementRecord,
  SimplifiedTransaction,
} from "@/types/tripsplit";

interface RawTransfer {
  fromUserId: string;
  toUserId: string;
  cents: number;
}

interface Party {
  userId: string;
  cents: number;
}

/**
 * Strictly Bipartite Deterministic Min Cash Flow Solver in integer cents.
 * - Debtors (net < 0) only send money up to |net|.
 * - Creditors (net > 0) only receive money up to net.
 * - Never routes money through a debtor or creditor as an intermediary.
 * 1. Cancels exact opposite pairs (+X / -X) first.
 * 2. For <= 12 remaining non-zero nodes, executes exact bipartite Min Cash Flow
 *    recursive search with branch-and-bound pruning to find minimum transactions.
 * 3. For larger groups (> 12), uses deterministic Max-Creditor <-> Max-Debtor greedy.
 */
function solveBipartiteMinCashFlow(
  debtorsInput: Party[],
  creditorsInput: Party[]
): RawTransfer[] {
  const debtors = debtorsInput
    .filter((d) => d.cents > 0)
    .sort((a, b) => b.cents - a.cents || a.userId.localeCompare(b.userId));
  const creditors = creditorsInput
    .filter((c) => c.cents > 0)
    .sort((a, b) => b.cents - a.cents || a.userId.localeCompare(b.userId));

  const matchedTransfers: RawTransfer[] = [];

  // Step 1: Match exact opposing pairs deterministically (each eliminates 2 nodes in 1 tx)
  const usedDebtors = new Set<number>();
  const usedCreditors = new Set<number>();

  for (let i = 0; i < debtors.length; i += 1) {
    if (usedDebtors.has(i)) continue;
    for (let j = 0; j < creditors.length; j += 1) {
      if (usedCreditors.has(j)) continue;
      if (debtors[i].cents === creditors[j].cents) {
        matchedTransfers.push({
          fromUserId: debtors[i].userId,
          toUserId: creditors[j].userId,
          cents: debtors[i].cents,
        });
        usedDebtors.add(i);
        usedCreditors.add(j);
        break;
      }
    }
  }

  const remDebtors = debtors
    .filter((_, i) => !usedDebtors.has(i))
    .map((d) => ({ ...d }));
  const remCreditors = creditors
    .filter((_, j) => !usedCreditors.has(j))
    .map((c) => ({ ...c }));

  if (remDebtors.length === 0 || remCreditors.length === 0) {
    return matchedTransfers;
  }

  // Step 2: Large-group scalable deterministic greedy fallback
  if (remDebtors.length + remCreditors.length > 12) {
    return [
      ...matchedTransfers,
      ...solveGreedy(remDebtors, remCreditors),
    ];
  }

  // Step 3: Exact bipartite branch-and-bound search
  let bestTail: RawTransfer[] | null = null;
  const current: RawTransfer[] = [];

  function search(dIdx: number) {
    while (dIdx < remDebtors.length && remDebtors[dIdx].cents === 0) {
      dIdx += 1;
    }

    if (dIdx === remDebtors.length) {
      if (bestTail === null || current.length < bestTail.length) {
        bestTail = [...current];
      }
      return;
    }

    const activeCreditorsLeft = remCreditors.filter((c) => c.cents > 0).length;
    const activeDebtorsLeft = remDebtors
      .slice(dIdx)
      .filter((d) => d.cents > 0).length;
    const lowerBound = Math.max(activeCreditorsLeft, activeDebtorsLeft);

    if (bestTail !== null && current.length + lowerBound >= bestTail.length) {
      return;
    }

    const debtor = remDebtors[dIdx];

    // Prefer exact matches first, then largest creditors deterministically
    const candidateIndices = remCreditors
      .map((c, idx) => ({ idx, cents: c.cents }))
      .filter((c) => c.cents > 0)
      .sort((a, b) => {
        const aExact = a.cents === debtor.cents ? 1 : 0;
        const bExact = b.cents === debtor.cents ? 1 : 0;
        if (aExact !== bExact) return bExact - aExact;
        return b.cents - a.cents;
      })
      .map((c) => c.idx);

    for (const cIdx of candidateIndices) {
      const creditor = remCreditors[cIdx];
      const settleCents = Math.min(debtor.cents, creditor.cents);
      if (settleCents <= 0) continue;

      debtor.cents -= settleCents;
      creditor.cents -= settleCents;
      current.push({
        fromUserId: debtor.userId,
        toUserId: creditor.userId,
        cents: settleCents,
      });

      search(debtor.cents === 0 ? dIdx + 1 : dIdx);

      current.pop();
      debtor.cents += settleCents;
      creditor.cents += settleCents;
    }
  }

  search(0);

  return [
    ...matchedTransfers,
    ...(bestTail ?? solveGreedy(remDebtors, remCreditors)),
  ];
}

function solveGreedy(debtors: Party[], creditors: Party[]): RawTransfer[] {
  const dList = debtors
    .map((d) => ({ ...d }))
    .sort((a, b) => b.cents - a.cents || a.userId.localeCompare(b.userId));
  const cList = creditors
    .map((c) => ({ ...c }))
    .sort((a, b) => b.cents - a.cents || a.userId.localeCompare(b.userId));

  const transfers: RawTransfer[] = [];
  let i = 0;
  let j = 0;

  while (i < dList.length && j < cList.length) {
    const debtor = dList[i];
    const creditor = cList[j];
    const settleCents = Math.min(debtor.cents, creditor.cents);

    if (settleCents > 0) {
      transfers.push({
        fromUserId: debtor.userId,
        toUserId: creditor.userId,
        cents: settleCents,
      });
    }

    debtor.cents -= settleCents;
    creditor.cents -= settleCents;

    if (debtor.cents === 0) i += 1;
    if (creditor.cents === 0) j += 1;
  }

  return transfers;
}

export function simplifyDebts(
  balances: MemberBalance[],
  persistedSettlements: SettlementRecord[] = []
): SimplifiedTransaction[] {
  const profileMap = new Map(balances.map((b) => [b.userId, b]));
  const statusMap = new Map(
    persistedSettlements.map((s) => [`${s.fromUserId}:${s.toUserId}`, s])
  );

  const debtors: Party[] = [];
  const creditors: Party[] = [];

  for (const b of balances) {
    const cents = Math.round(b.netBalance * 100);
    if (cents < 0) {
      debtors.push({ userId: b.userId, cents: Math.abs(cents) });
    } else if (cents > 0) {
      creditors.push({ userId: b.userId, cents });
    }
  }

  const rawTransfers = solveBipartiteMinCashFlow(debtors, creditors);

  return rawTransfers
    .map((tx) => {
      const from = profileMap.get(tx.fromUserId);
      const to = profileMap.get(tx.toUserId);
      const key = `${tx.fromUserId}:${tx.toUserId}`;
      const existing = statusMap.get(key);
      const isAmountMatched =
        existing && Math.round(existing.amount * 100) === tx.cents;

      return {
        key,
        fromUserId: tx.fromUserId,
        fromName: from?.name ?? "Traveler",
        fromAvatar: from?.avatar ?? "",
        toUserId: tx.toUserId,
        toName: to?.name ?? "Traveler",
        toAvatar: to?.avatar ?? "",
        amount: tx.cents / 100,
        status:
          isAmountMatched && existing?.status === "COMPLETED"
            ? ("COMPLETED" as const)
            : ("PENDING" as const),
        completedAt:
          isAmountMatched && existing?.status === "COMPLETED"
            ? existing.completedAt
            : null,
      };
    })
    .sort(
      (a, b) =>
        b.amount - a.amount ||
        a.fromName.localeCompare(b.fromName) ||
        a.toName.localeCompare(b.toName)
    );
}
