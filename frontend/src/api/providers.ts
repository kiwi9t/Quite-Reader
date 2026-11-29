import { requestJson } from "./client";

export interface ProvidersResponse {
  default: string;
  active?: string;
  available: string[];
  /** Providers that accept the reader's own API key. */
  userKeyProviders?: string[];
}

export interface DeepSeekKeyStatus {
  isAvailable: boolean;
  balances: Array<{ currency: string; totalBalance: string }>;
}

export const USER_DEEPSEEK_KEY_HEADER = "X-DeepSeek-Api-Key";

export async function getProviders(): Promise<ProvidersResponse> {
  return requestJson<ProvidersResponse>("/api/providers");
}

export async function verifyDeepSeekKey(apiKey: string): Promise<DeepSeekKeyStatus> {
  return requestJson<DeepSeekKeyStatus>("/api/providers/deepseek/verify", {
    method: "POST",
    headers: {
      [USER_DEEPSEEK_KEY_HEADER]: apiKey,
    },
  });
}
