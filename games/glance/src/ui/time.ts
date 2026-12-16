import { clock, type Report } from '../sim/dam.ts';

/** The time he wrote beside the figure. A figure copied from the book keeps its old time. */
export const readingTime = (r: Report): string => `read ${clock(r.wrote)}`;
