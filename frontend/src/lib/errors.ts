import { ApiClientError } from "../types/api";
import type { Messages } from "../i18n";

export interface UiError {
  message: string;
  requestId?: string;
  code?: string;
}

/** Turn any thrown value into a message for the reader. */
export function toUiError(error: unknown, t: Messages): UiError {
  if (error instanceof ApiClientError) {
    return { message: error.message || t.common.errorGeneric, requestId: error.requestId, code: error.code };
  }
  if (error instanceof TypeError) return { message: t.common.errorNetwork };
  return { message: error instanceof Error && error.message ? error.message : t.common.errorGeneric };
}
