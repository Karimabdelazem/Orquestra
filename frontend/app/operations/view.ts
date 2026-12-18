import type { Catalog, Role, Snapshot } from "./api";
import { useLocale } from "@/lib/locale";
export type ViewProps = {
  data: Snapshot;
  demo: Catalog;
  role: Role;
  write: (path: string, body?: unknown, method?: string) => Promise<boolean>;
};
export const inp = (form: HTMLFormElement, name: string) =>
  String(new FormData(form).get(name) ?? "").trim();
export function useCopy() {
  const { t, locale } = useLocale();
  const ar = locale === "ar";
  const tr = (en: string, arabic: string) => (ar ? arabic : en);

  return { tr, t, ar };
}
