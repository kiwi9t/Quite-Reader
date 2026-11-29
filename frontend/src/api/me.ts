import { requestJson } from "./client";

export interface UserSettings {
  readingLevel?: string;
  readingDifficulties?: string;
  lang?: "zh" | "en";
  provider?: string;
}

export interface MeResponse {
  userId: string;
  email: string | null;
  settings: UserSettings;
}

export function getMe(): Promise<MeResponse> {
  return requestJson<MeResponse>("/api/me");
}

export function updateMySettings(patch: UserSettings): Promise<{ settings: UserSettings }> {
  return requestJson<{ settings: UserSettings }>("/api/me/settings", {
    method: "PUT",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(patch),
  });
}
