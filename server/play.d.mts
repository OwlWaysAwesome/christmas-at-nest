export function cleanLine(text: string, max?: number): string;
export function swingX(i: number): number;
export const swingZ: number;
type Heat = { mischief: number; cloud: number; crown: number; timeout: number };
export function strike(p: { state: object }, free: boolean, now?: number): Heat;
export function heat(p: { state: object }, now?: number): Heat;
