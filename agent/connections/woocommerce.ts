// Connects the Eve agent to the WooCommerce MCP server, using its URL and token from the environment.
import { defineMcpClientConnection } from "eve/connections";

export default defineMcpClientConnection({
  url: process.env.WOO_MCP_URL!,
  description:
    "WooCommerce store data: list orders sorted by total or date, sales by period, order counts by status, product, customer, and coupon counts.",
  headers: { Authorization: `Bearer ${process.env.WOO_MCP_TOKEN}` },
  tools: {
    allow: [
      "list_orders",
      "get_sales_report",
      "get_orders_report",
      "get_products_report",
      "get_customers_report",
      "get_coupons_report",
    ],
  },
});