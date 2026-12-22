export function siteMark(
  where: string | Element | null,
  options?: { lang?: string | (() => string); variant?: number; avoid?: Element | null },
): HTMLSpanElement | null;
