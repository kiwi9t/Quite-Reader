// src/llm/lumenLLM.ts
//
// Lumen (University of Illinois) exposes an OpenAI-compatible API at
// https://lumen.computes.illinois.edu/v1. Keys look like "sk_…" and are
// created on the Lumen profile page. Models are listed at /models on the site.
//
// Lumen（伊利诺伊大学）提供 OpenAI 兼容接口，base URL 为
// https://lumen.computes.illinois.edu/v1。key 形如 "sk_…"，在 Lumen 个人页创建。

import type {
  LLMInvokeOptions,
  LLMMessage,
  LLMResponse,
  MinimalLLMClient,
} from "./types";
import { LLMRateLimitError } from "./guardedLLM";

export const LUMEN_DEFAULT_BASE_URL = "https://lumen.computes.illinois.edu/v1";
export const LUMEN_DEFAULT_MODEL = "deepseek-v4-flash";

interface LumenLLMOptions {
  apiKey: string;
  model: string;
  /** Defaults to https://lumen.computes.illinois.edu/v1 */
  baseUrl?: string;
}

interface ChatCompletionResponseBody {
  choices?: Array<{
    message?: {
      content?: string | null;
    };
  }>;
  error?: {
    message?: string;
  } | string;
  detail?: string;
}

export class LumenLLM implements MinimalLLMClient {
  private readonly baseUrl: string;
  /**
   * Whether to send response_format: json_object. Turned off for this client
   * after the first request the server rejects because of it.
   * 是否发送 JSON 模式；若服务端因该参数拒绝请求，则本客户端之后不再发送。
   */
  private jsonMode = true;

  constructor(private readonly options: LumenLLMOptions) {
    this.baseUrl = (options.baseUrl ?? LUMEN_DEFAULT_BASE_URL).replace(/\/$/, "");
  }

  async invoke(
    messages: LLMMessage[],
    options: LLMInvokeOptions = {}
  ): Promise<LLMResponse> {
    let { response, body } = await this.post(messages, options);

    if (
      response.status === 400 &&
      this.jsonMode &&
      /response_format|json_object|json mode/i.test(errorMessage(body))
    ) {
      this.jsonMode = false;
      ({ response, body } = await this.post(messages, options));
    }

    if (response.status === 429) {
      const retryAfterRaw = response.headers.get("Retry-After");
      const retryAfterSec = retryAfterRaw ? parseInt(retryAfterRaw, 10) : 15;
      const retryAfterMs = (isNaN(retryAfterSec) ? 15 : retryAfterSec) * 1_000;
      throw new LLMRateLimitError(retryAfterMs);
    }

    if (!response.ok) {
      throw new Error(
        `Lumen request failed (${response.status}): ${
          errorMessage(body) || response.statusText
        }`
      );
    }

    const content = body.choices?.[0]?.message?.content?.trim();

    if (!content) {
      throw new Error("Lumen response did not contain text output.");
    }

    return { content };
  }

  private async post(messages: LLMMessage[], options: LLMInvokeOptions) {
    const response = await fetch(`${this.baseUrl}/chat/completions`, {
      method: "POST",
      headers: {
        Authorization: `Bearer ${this.options.apiKey}`,
        "Content-Type": "application/json",
      },
      signal: options.signal,
      body: JSON.stringify({
        model: this.options.model,
        messages: messages.map((m) => ({ role: m.role, content: m.content })),
        ...(this.jsonMode ? { response_format: { type: "json_object" } } : {}),
      }),
    });
    const body = await readJsonSafely<ChatCompletionResponseBody>(response);
    return { response, body };
  }
}

function errorMessage(body: Partial<ChatCompletionResponseBody>): string {
  if (typeof body.error === "string") return body.error;
  return body.error?.message ?? body.detail ?? "";
}

async function readJsonSafely<T extends object>(response: Response): Promise<Partial<T>> {
  try {
    return (await response.json()) as Partial<T>;
  } catch {
    return {};
  }
}
