// agent/tools/top_orders.ts: Lists the top orders by total, or the latest orders, with their line items, straight from WooCommerce.
import { defineTool } from "eve/tools";
import { z } from "zod";
import { fetchWooOrders } from "../../lib/woo/orders";

export default defineTool({
  description: "List the top orders by total, or the latest orders, with their line items.",
  inputSchema: z.object({
    sort: z.enum(["total", "date"]).default("total"),
    status: z.string().default("any").describe("Order status such as pending or processing, or any"),
    limit: z.number().int().min(1).max(50).default(10),
  }),
  async execute({ sort, status, limit }) {
    const today = new Date().toISOString().slice(0, 10);
    const orders = await fetchWooOrders("2000-01-01", today);
    const filtered = status === "any" ? orders : orders.filter((o) => o.status === status);
    const sorted = [...filtered].sort((a, b) =>
      sort === "total"
        ? Number(b.total) - Number(a.total)
        : Date.parse(b.date_created) - Date.parse(a.date_created),
    );
    return sorted.slice(0, limit).map((o) => ({
      order: String(o.id),
      date: o.date_created,
      status: o.status,
      total: Number(o.total),
      currency: o.currency,
      items: o.line_items.reduce((sum, item) => sum + item.quantity, 0),
      lineItems: o.line_items.map((item) => ({
        name: item.name,
        quantity: item.quantity,
        total: Number(item.total),
      })),
    }));
  },
});