import { ExpenseEntry } from '../types';

export interface MemberBalance {
  name: string;
  paidKRW: number;
  shareKRW: number;
  /** Positive means others owe this member; negative means this member owes others */
  netKRW: number;
}

export interface SettlementTransfer {
  from: string;
  to: string;
  amountKRW: number;
}

export interface SettlementResult {
  totalKRW: number;
  balances: MemberBalance[];
  transfers: SettlementTransfer[];
}

/**
 * Computes each companion's paid total, fair share, net balance, and the minimum
 * number of transfers needed to settle all group expenses cleanly.
 */
export function computeSettlement(
  expenses: ExpenseEntry[],
  companions: string[]
): SettlementResult {
  const memberSet = new Set<string>(
    companions.map((c) => c.trim()).filter(Boolean)
  );
  if (memberSet.size === 0) {
    memberSet.add('나');
  }

  for (const e of expenses) {
    if (e.paidBy?.trim()) memberSet.add(e.paidBy.trim());
    for (const s of e.splitAmong ?? []) {
      if (s.trim()) memberSet.add(s.trim());
    }
  }

  const members = Array.from(memberSet);
  const paidMap = new Map<string, number>();
  const shareMap = new Map<string, number>();
  for (const m of members) {
    paidMap.set(m, 0);
    shareMap.set(m, 0);
  }

  let totalKRW = 0;

  for (const e of expenses) {
    const amount = Math.max(0, Math.round(e.amountKRW || 0));
    if (amount <= 0) continue;
    totalKRW += amount;

    const payer = e.paidBy?.trim() || members[0];
    paidMap.set(payer, (paidMap.get(payer) ?? 0) + amount);

    const targets =
      e.splitAmong && e.splitAmong.length > 0
        ? e.splitAmong.map((s) => s.trim()).filter(Boolean)
        : members;
    const perHead = amount / targets.length;
    for (const t of targets) {
      shareMap.set(t, (shareMap.get(t) ?? 0) + perHead);
    }
  }

  const balances: MemberBalance[] = members.map((name) => {
    const paidKRW = Math.round(paidMap.get(name) ?? 0);
    const shareKRW = Math.round(shareMap.get(name) ?? 0);
    return {
      name,
      paidKRW,
      shareKRW,
      netKRW: paidKRW - shareKRW,
    };
  });

  // Greedy minimum-transfer matching
  const debtors = balances
    .filter((b) => b.netKRW < -10)
    .map((b) => ({ name: b.name, remain: -b.netKRW }))
    .sort((a, b) => b.remain - a.remain);

  const creditors = balances
    .filter((b) => b.netKRW > 10)
    .map((b) => ({ name: b.name, remain: b.netKRW }))
    .sort((a, b) => b.remain - a.remain);

  const transfers: SettlementTransfer[] = [];
  let i = 0;
  let j = 0;

  while (i < debtors.length && j < creditors.length) {
    const debtor = debtors[i];
    const creditor = creditors[j];
    const amount = Math.min(debtor.remain, creditor.remain);
    if (amount >= 10) {
      transfers.push({
        from: debtor.name,
        to: creditor.name,
        amountKRW: Math.round(amount),
      });
    }
    debtor.remain -= amount;
    creditor.remain -= amount;
    if (debtor.remain < 10) i++;
    if (creditor.remain < 10) j++;
  }

  return {
    totalKRW,
    balances,
    transfers,
  };
}
