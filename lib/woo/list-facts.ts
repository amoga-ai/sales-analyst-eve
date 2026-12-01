    // lib/woo/list-facts.ts: Computes totals, averages, the highest and lowest orders, and status counts for a list, in whole cents, so the model never does the math.
export type ListRow = { order: string; status: string; total: number; currency: string; items: number };

export function listFacts(orders: ListRow[]) {
  const cents = orders.map((o) => Math.round(o.total * 100));
  const sum = cents.reduce((a, b) => a + b, 0);
  const statusCounts: Record<string, number> = {};
  for (const o of orders) statusCounts[o.status] = (statusCounts[o.status] ?? 0) + 1;
  const byTotal = [...orders].sort((a, b) => b.total - a.total);
  const top = byTotal[0];
  const low = byTotal[byTotal.length - 1];
  return {
    orderCount: orders.length,
    currency: orders[0]?.currency ?? null,
    totalAmount: sum / 100,
    averageAmount: orders.length ? Math.round(sum / orders.length) / 100 : 0,
    highest: top ? { order: top.order, total: top.total } : null,
    lowest: low ? { order: low.order, total: low.total } : null,
    statusCounts,
  };
}