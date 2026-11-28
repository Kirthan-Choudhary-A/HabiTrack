import type { CSSProperties } from "react";

/** Per-category accent colour, cycling through the four palette colours. */
export const accent = (i: number): CSSProperties => ({ ["--accent" as string]: `var(--c${i % 4})` });
