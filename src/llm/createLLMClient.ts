import { getEnv, loadEnvFile, requireEnv } from "../config/env";
import { DeepSeekLLM } from "./deepseekLLM";
import { GeminiLLM } from "./geminiLLM";
import { LUMEN_DEFAULT_BASE_URL, LUMEN_DEFAULT_MODEL, LumenLLM } from "./lumenLLM";
import { withLLMGuards } from "./guardedLLM";
import { mockLLM } from "./mockLLM";
import { OpenAILLM } from "./openaiLLM";
import type { MinimalLLMClient } from "./types";

export type LLMProvider = "mock" | "openai" | "gemini" | "deepseek" | "lumen";

export interface CreatedLLMClient {
  provider: LLMProvider;
  client: MinimalLLMClient;
}

/**
 * All providers whose API keys are present in the environment.
 * Used by the server to support per-request provider switching without restart.
 *
 * 所有在环境变量中配置了 API key 的 provider。
 * 服务器用它支持无需重启的按请求切换 provider。
 */
export interface AvailableClients {
  /** Provider set via LLM_PROVIDER env var — the default when no ?provider= is given. */
  defaultProvider: LLMProvider;
  /** All providers that have a valid API key in .env. mock is always present. */
  availableProviders: LLMProvider[];
  /** Look up a ready-to-use client by provider name. */
  get(provider: LLMProvider): MinimalLLMClient | undefined;
  /** Providers that accept an API key supplied by the end user per request. */
  userKeyProviders: LLMProvider[];
  /**
   * Build a one-off client that uses the end user's own API key.
   * Returns undefined for providers that do not support user-supplied keys.
   *
   * 用终端用户自己提供的 API key 构建一次性客户端。
   * 不支持用户自带 key 的 provider 返回 undefined。
   */
  withUserApiKey(provider: LLMProvider, apiKey: string): MinimalLLMClient | undefined;
}

/**
 * Initialize every provider for which an API key exists in .env.
 * Call once at server startup; the returned object is safe to share across requests.
 *
 * 初始化所有在 .env 中有 API key 的 provider。
 * 服务器启动时调用一次，返回的对象可安全地在请求间共享。
 */
export function createAllAvailableClients(): AvailableClients {
  loadEnvFile();

  const timeoutMs = readPositiveIntEnv("LLM_TIMEOUT_MS", 45_000);
  const maxPromptChars = readPositiveIntEnv("LLM_MAX_PROMPT_CHARS", 90_000);
  const defaultProvider = normalizeProvider(getEnv("LLM_PROVIDER"));

  const clientMap = new Map<LLMProvider, MinimalLLMClient>();

  // mock — always available, no key required
  clientMap.set("mock", withLLMGuards(mockLLM, { timeoutMs, maxPromptChars }));

  const geminiKey = getEnv("GEMINI_API_KEY");
  if (geminiKey) {
    clientMap.set(
      "gemini",
      withLLMGuards(
        new GeminiLLM({
          apiKey: geminiKey,
          model: getEnv("GEMINI_MODEL") ?? "gemini-2.5-flash",
        }),
        { timeoutMs, maxPromptChars }
      )
    );
  }

  const deepseekKey = getEnv("DEEPSEEK_API_KEY");
  if (deepseekKey) {
    clientMap.set(
      "deepseek",
      withLLMGuards(createDeepSeekLLM(deepseekKey), { timeoutMs, maxPromptChars })
    );
  }

  const lumenKey = getEnv("LUMEN_API_KEY");
  if (lumenKey) {
    clientMap.set(
      "lumen",
      withLLMGuards(createLumenLLM(lumenKey), { timeoutMs, maxPromptChars })
    );
  }

  const openaiKey = getEnv("OPENAI_API_KEY");
  if (openaiKey) {
    clientMap.set(
      "openai",
      withLLMGuards(
        new OpenAILLM({
          apiKey: openaiKey,
          model: getEnv("OPENAI_MODEL") ?? "gpt-5-mini",
        }),
        { timeoutMs, maxPromptChars }
      )
    );
  }

  return {
    defaultProvider,
    availableProviders: [...clientMap.keys()],
    get(provider: LLMProvider) {
      return clientMap.get(provider);
    },
    userKeyProviders: ["deepseek"],
    withUserApiKey(provider: LLMProvider, apiKey: string) {
      if (provider !== "deepseek") return undefined;
      return withLLMGuards(createDeepSeekLLM(apiKey), { timeoutMs, maxPromptChars });
    },
  };
}

/**
 * DeepSeek client using the configured model/base URL and the given key.
 * The key may come from .env or from the end user.
 *
 * 使用配置的模型 / base URL 和给定 key 创建 DeepSeek 客户端。
 * key 可能来自 .env，也可能来自终端用户。
 */
export function createDeepSeekLLM(apiKey: string): DeepSeekLLM {
  return new DeepSeekLLM({
    apiKey,
    model: getEnv("DEEPSEEK_MODEL") ?? "deepseek-v4-flash",
    baseUrl: getEnv("DEEPSEEK_BASE_URL") ?? "https://api.deepseek.com",
  });
}

/**
 * Lumen (University of Illinois) client, OpenAI-compatible.
 * Lumen（伊利诺伊大学）客户端，OpenAI 兼容接口。
 */
export function createLumenLLM(apiKey: string): LumenLLM {
  return new LumenLLM({
    apiKey,
    model: getEnv("LUMEN_MODEL") ?? LUMEN_DEFAULT_MODEL,
    baseUrl: getEnv("LUMEN_BASE_URL") ?? LUMEN_DEFAULT_BASE_URL,
  });
}

/**
 * Legacy single-provider factory — kept for backward compatibility.
 * Prefer createAllAvailableClients() for new code.
 */
export function createLLMClient(): CreatedLLMClient {
  const all = createAllAvailableClients();
  const client = all.get(all.defaultProvider);
  if (!client) {
    throw new Error(
      `Default provider "${all.defaultProvider}" is not configured. Check your .env file.`
    );
  }
  return { provider: all.defaultProvider, client };
}

export function normalizeProvider(value: string | undefined): LLMProvider {
  if (
    value === "openai" ||
    value === "gemini" ||
    value === "deepseek" ||
    value === "lumen" ||
    value === "mock"
  ) {
    return value;
  }
  return "mock";
}

function readPositiveIntEnv(name: string, fallback: number): number {
  const raw = getEnv(name);
  if (!raw) return fallback;
  const value = Number(raw);
  return Number.isInteger(value) && value > 0 ? value : fallback;
}
