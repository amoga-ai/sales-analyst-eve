// Uses the company LocalAI model for Atomic Chat, any OpenAI-compatible API set in the environment when present, and OpenRouter otherwise.
import { createOpenAICompatible } from "@ai-sdk/openai-compatible";
import { defineAgent } from "eve";
import { defineDynamic } from "eve/models";

const openrouter = createOpenAICompatible({
  name: "openrouter",
  baseURL: "https://openrouter.ai/api/v1",
  apiKey: process.env.OPENROUTER_API_KEY,
});

const litellm = createOpenAICompatible({
  name: "litellm",
  baseURL: process.env.LITELLM_BASE_URL!,
  apiKey: process.env.LITELLM_API_KEY,
  transformRequestBody: (body) => ({ ...body, chat_template_kwargs: { enable_thinking: false } }),
});

const llm = process.env.LLM_BASE_URL
  ? createOpenAICompatible({
      name: "llm",
      baseURL: process.env.LLM_BASE_URL,
      apiKey: process.env.LLM_API_KEY,
      transformRequestBody: (body) =>
        process.env.LLM_DISABLE_THINKING === "true" ? { ...body, chat_template_kwargs: { enable_thinking: false } } : body,
    })
  : null;

export default defineAgent({
  model: defineDynamic((ctx) => {
    if (ctx.session.auth.initiator?.attributes.client === "atomic-chat") {
      return {
        model: litellm("qwen3.8-4b-q4"),
        modelContextWindowTokens: 32_768,
        modelOptions: { providerOptions: { litellm: { chat_template_kwargs: { enable_thinking: false } } } },
      };
    }
    if (llm) {
      return {
        model: llm(process.env.LLM_MODEL!),
        modelContextWindowTokens: Number(process.env.LLM_CONTEXT_TOKENS ?? 32768),
      };
    }
    return { model: openrouter("qwen/qwen3.6-flash"), modelContextWindowTokens: 128_000 };
  }),
});