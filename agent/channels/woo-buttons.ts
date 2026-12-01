// agent/channels/woo-buttons.ts: Lets the app run the top_orders tool directly for the fixed buttons, with the same sign-in as the Eve chat.
import { defineChannel, POST } from "eve/channels";

const APP_AUTH = {
  attributes: { client: "woo-buttons" },
  authenticator: "woo-buttons",
  principalId: "woo-buttons-app",
  principalType: "service",
};

// Checks the Basic sign-in header against EVE_USERNAME and EVE_PASSWORD.
function signedIn(request: Request): boolean {
  const expected = `Basic ${btoa(`${process.env.EVE_USERNAME}:${process.env.EVE_PASSWORD}`)}`;
  return request.headers.get("authorization") === expected;
}

export default defineChannel({
  routes: [
    POST("/woo/orders", async (request, { invokeTool }) => {
      if (!signedIn(request)) return Response.json({ error: "Unauthorized" }, { status: 401 });
      const input = await request.json();
      const result = await invokeTool("top_orders", input, { auth: APP_AUTH });
      if (result.outcome !== "completed") return Response.json(result, { status: 502 });
      return Response.json(result.output);
    }),
  ],
});