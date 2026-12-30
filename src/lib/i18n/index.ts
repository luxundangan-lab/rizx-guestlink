import { idDictionary, type Dictionary } from "./id";
import { enDictionary } from "./en";

export type { Dictionary };
export type Locale = "id" | "en";

export function getDictionary(locale: Locale | string | undefined): Dictionary {
  return locale === "en" ? (enDictionary as unknown as Dictionary) : idDictionary;
}
