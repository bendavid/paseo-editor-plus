import type { WebModules } from "../web-contract";
import { mountDocumentPreview } from "./document-preview";
import { createEditor, createLanguageClient } from "./editor";
import { mountPdfPreview } from "./pdf/viewer";
import { mountPreview } from "./preview";
import { dockSplit, resizeSplit } from "./split";

/** Everything the panel needs from the DOM, loaded only on web. */
export const webModules: WebModules = {
  createEditor,
  createLanguageClient,
  isUtf8Text(bytes) {
    try {
      new TextDecoder("utf-8", { fatal: true }).decode(bytes);
      return true;
    } catch {
      return false;
    }
  },
  mountPreview,
  mountDocumentPreview,
  mountPdfPreview,
  resizeSplit,
  dockSplit,
};
