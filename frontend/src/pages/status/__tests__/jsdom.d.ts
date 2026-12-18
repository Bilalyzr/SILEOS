// Minimal typing for the one jsdom API the static-page test uses (the project has no @types/jsdom).
declare module "jsdom" {
  export class JSDOM {
    constructor(
      html: string,
      options?: {
        runScripts?: "dangerously" | "outside-only";
        pretendToBeVisual?: boolean;
        url?: string;
        beforeParse?: (window: Window & typeof globalThis) => void;
      },
    );
    window: Window & typeof globalThis;
  }
}
