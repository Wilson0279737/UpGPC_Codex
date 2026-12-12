export const MAX_COMPARE: 3;
export function toggleComparison(ids: string[], id: string, allowedIds: string[]): string[];
export function comparisonProducts<T extends {id:string;status:string}>(products:T[], ids:string[]):T[];
