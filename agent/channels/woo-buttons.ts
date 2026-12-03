// agent/channels/woo-buttons.ts: Serves the fixed buttons: the top orders from the tool, follow-up questions and answers from the model using only the list's facts.
import { createOpenAICompatible } from "@ai-sdk/openai-compatible";
import { generateText } from "ai";
import { defineChannel, POST } from "eve/channels";
import { spawn } from "node:child_process";
import path from "node:path";
type ListRow = { order: string; lineItems?: unknown[];[key: string]: unknown };

const APP_AUTH = {
    attributes: { client: "woo-buttons" },
    authenticator: "woo-buttons",
    principalId: "woo-buttons-app",
    principalType: "service",
};

const llm = createOpenAICompatible({
    name: "llm",
    baseURL: process.env.LLM_BASE_URL ?? "https://openrouter.ai/api/v1",
    apiKey: process.env.LLM_BASE_URL ? process.env.LLM_API_KEY : process.env.OPENROUTER_API_KEY,
    transformRequestBody: (body) =>
        process.env.LLM_DISABLE_THINKING === "true" ? { ...body, chat_template_kwargs: { enable_thinking: false } } : body,
});

const SUGGEST_PROMPT =
    "You write three short follow-up questions a store manager can ask about this order list. " +
    "Every question must be answerable from the facts alone. Mix the types: one about totals or averages, " +
    "one about a specific order or its items, and one about statuses or counts. Do not repeat any question " +
    "in the list of already asked questions. Ask nothing outside this list.";

const ANSWER_PROMPT =
    "Answer the question using only the facts provided. Copy numbers and names exactly, and do not compute new values. " +
    "For the biggest or highest order, use the highest value. " +
    "Never invent product names, order numbers, or fields. " +
    "If the question names a product or order that is not in the facts, or the facts lack the value, reply exactly: This list does not have that information. " +
    "If the question asks about all orders, say the answer covers only the orders in this list. " +
    "Answer in one or two sentences. Never say 'based on', 'according to', 'the facts', 'the data', or any field name.";

// Checks the Basic sign-in header against EVE_USERNAME and EVE_PASSWORD.
function signedIn(request: Request): boolean {
    const expected = `Basic ${btoa(`${process.env.EVE_USERNAME}:${process.env.EVE_PASSWORD}`)}`;
    return request.headers.get("authorization") === expected;
}

function pythonFacts(orders: ListRow[]): Promise<Record<string, unknown>> {
    return new Promise((resolve, reject) => {
        const child = spawn(process.env.PYTHON_BIN ?? "python3", [path.join(process.cwd(), "agent", "python", "order_facts.py")]);
        let out = "";
        let err = "";
        child.stdout.on("data", (chunk) => (out += chunk));
        child.stderr.on("data", (chunk) => (err += chunk));
        child.on("error", reject);
        child.on("close", (code) => (code === 0 ? resolve(JSON.parse(out)) : reject(new Error(`Python facts failed: ${err}`))));
        child.stdin.end(JSON.stringify(orders));
    });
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
            const result = await generateText({
                model: llm(process.env.LLM_MODEL!),
                maxOutputTokens: 4000,
                system:
                    SUGGEST_PROMPT +
                    " Reply with exactly three questions, one per line, with no numbers, no bullets, and no other text.",
                prompt: `List: ${body.title}\nAlready asked, do not repeat: ${(body.avoid ?? []).join("; ") || "none"}\n\nFacts:\n${JSON.stringify(facts)}`,
            });
            const text = result.text;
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
                maxOutputTokens: 4000,
                system: ANSWER_PROMPT,
                prompt: `Question: ${body.question}\n\nFacts:\n${JSON.stringify(facts)}`,
            });
            return Response.json({ answer: text.trim() });
        }),
    ],
});