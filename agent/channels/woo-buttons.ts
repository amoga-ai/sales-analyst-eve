// agent/channels/woo-buttons.ts: Serves the fixed buttons: the top orders from the tool, follow-up questions and answers from the model using only the list's facts.
import { createOpenAICompatible } from "@ai-sdk/openai-compatible";
import { generateText } from "ai";
import { defineChannel, POST } from "eve/channels";
type ListRow = { order: string; lineItems?: unknown[]; [key: string]: unknown };

const APP_AUTH = {
    attributes: { client: "woo-buttons" },
    authenticator: "woo-buttons",
    principalId: "woo-buttons-app",
    principalType: "service",
};

const llm = createOpenAICompatible({
    name: "llm",
    baseURL: process.env.LLM_BASE_URL!,
    apiKey: process.env.LLM_API_KEY,
    transformRequestBody: (body) =>
        process.env.LLM_DISABLE_THINKING === "true" ? { ...body, chat_template_kwargs: { enable_thinking: false } } : body,
});

const SUGGEST_PROMPT =
    "You write three short follow-up questions a store manager can ask about this order list. " +
    "Every question must be answerable from the facts alone. Mix the types: one about totals or averages, " +
    "one about a specific order or its items, and one about statuses or counts. Do not repeat any question " +
    "in the list of already asked questions. Ask nothing outside this list.";

const ANSWER_PROMPT =
  "You answer one question about an order list, using only the values provided. " +
  "Copy numbers and names exactly, and do not calculate anything new. " +
  "Use the highest value for questions about the biggest or highest order, and the total value only for the sum of all orders. " +
  "Never say 'based on', 'according to', 'the facts', 'the data', or any field name. " +
  "Answer in one or two sentences. " +
  "If the value needed is not provided, reply exactly: This list does not have that information.";

// Checks the Basic sign-in header against EVE_USERNAME and EVE_PASSWORD.
function signedIn(request: Request): boolean {
    const expected = `Basic ${btoa(`${process.env.EVE_USERNAME}:${process.env.EVE_PASSWORD}`)}`;
    return request.headers.get("authorization") === expected;
}

async function pythonFacts(orders: ListRow[]) {
    const res = await fetch(`${process.env.PY_SERVICE_URL}/facts`, {
        method: "POST",
        headers: { "Content-Type": "application/json", Authorization: `Bearer ${process.env.PY_SERVICE_TOKEN}` },
        body: JSON.stringify({ orders }),
    });
    return res.json();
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

        POST("/woo/suggest", async (request) => {
            if (!signedIn(request)) return Response.json({ error: "Unauthorized" }, { status: 401 });
            const body = (await request.json()) as { title: string; orders: ListRow[]; avoid?: string[] };
            const facts = { ...(await pythonFacts(body.orders)), rows: body.orders.map((o) => ({ order: o.order, lineItems: o.lineItems })) };
            const { text } = await generateText({
                model: llm(process.env.LLM_MODEL!),
                maxOutputTokens: 300,
                system:
                    SUGGEST_PROMPT +
                    " Reply with exactly three questions, one per line, with no numbers, no bullets, and no other text.",
                prompt: `List: ${body.title}\nAlready asked, do not repeat: ${(body.avoid ?? []).join("; ") || "none"}\n\nFacts:\n${JSON.stringify(facts)}`,
            });
            const questions = text
                .split("\n")
                .map((line) => line.replace(/^[\s\-*\d.)]+/, "").trim())
                .filter((line) => line.endsWith("?"))
                .slice(0, 3);
            return Response.json({ questions });
        }),

        POST("/woo/answer", async (request) => {
            if (!signedIn(request)) return Response.json({ error: "Unauthorized" }, { status: 401 });
            const body = (await request.json()) as { question: string; orders: ListRow[] };
            const facts = { ...(await pythonFacts(body.orders)), rows: body.orders.map((o) => ({ order: o.order, lineItems: o.lineItems })) };
            const { text } = await generateText({
                model: llm(process.env.LLM_MODEL!),
                maxOutputTokens: 300,
                system: ANSWER_PROMPT,
                prompt: `Question: ${body.question}\n\nFacts:\n${JSON.stringify(facts)}`,
            });
            return Response.json({ answer: text.trim() });
        }),
    ],
});