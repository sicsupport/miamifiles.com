import type { Data } from "@puckeditor/core";
import { config } from "./config";

export function isPageData(value: unknown): value is Data {
  const draft = value as Data | null;
  return Boolean(
    draft?.root &&
    typeof draft.root === "object" &&
    !Array.isArray(draft.root) &&
    Array.isArray(draft.content) &&
    draft.content.every((block) =>
      block &&
      Object.hasOwn(config.components, block.type) &&
      typeof block.props?.id === "string"
    )
  );
}
