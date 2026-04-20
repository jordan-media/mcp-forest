import type { ForestHandle } from "./sketch/forest";

// A tiny module-level bridge so non-canvas components (e.g. PromptPanel)
// can call into the forest without threading refs through props.
let current: ForestHandle | null = null;

export const forestBridge = {
  set(handle: ForestHandle | null): void {
    current = handle;
  },
  flashPrompt(text: string): void {
    current?.flashPrompt(text);
  },
};
