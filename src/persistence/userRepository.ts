import { z } from "zod";

import { prisma } from "./prisma";

/**
 * Settings a signed-in reader keeps across devices.
 * 登录用户跨设备保存的设置。
 */
export const UserSettingsSchema = z.object({
  readingLevel: z.string().trim().max(200).optional(),
  readingDifficulties: z.string().max(2000).optional(),
  /** Interface language. */
  lang: z.enum(["zh", "en", "es"]).optional(),
  provider: z.string().trim().max(40).optional(),
  /** Reader profile, collected on the welcome screens. */
  nativeLanguage: z.enum(["zh", "es", "en", "other"]).optional(),
  englishLevel: z.enum(["a2b1", "b2", "c1"]).optional(),
  testScore: z.string().trim().max(80).optional(),
  goals: z
    .array(z.enum(["fun", "exam", "vocabulary", "work"]))
    .max(4)
    .optional(),
  /** Language the vocabulary and background explanations are written in. */
  explanationLanguage: z.enum(["zh", "en", "es"]).optional(),
  /** ISO time the reader finished the welcome screens. */
  onboardedAt: z.string().datetime().optional(),
});

export type UserSettings = z.infer<typeof UserSettingsSchema>;

export async function getUserSettings(userId: string): Promise<UserSettings> {
  const row = await prisma.userSettings.findUnique({ where: { userId } });
  if (!row) {
    return {};
  }

  const parsed = UserSettingsSchema.safeParse(JSON.parse(row.settingsJson));
  return parsed.success ? parsed.data : {};
}

/** Merge the given fields into the user's saved settings. */
export async function updateUserSettings(params: {
  userId: string;
  email?: string;
  patch: UserSettings;
}): Promise<UserSettings> {
  const current = await getUserSettings(params.userId);
  const next = UserSettingsSchema.parse({ ...current, ...params.patch });
  const settingsJson = JSON.stringify(next);

  await prisma.userSettings.upsert({
    where: { userId: params.userId },
    create: { userId: params.userId, email: params.email, settingsJson },
    update: { email: params.email, settingsJson },
  });

  return next;
}
