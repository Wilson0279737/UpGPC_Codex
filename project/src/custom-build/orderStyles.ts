import { additionalCategoryLabels } from './api';
import { categories } from './catalog';

export const sheetClass = 'min-w-0 rounded-2xl border border-purple-300/25 bg-[#1c1232] p-4 sm:p-6';
export const inputClass = 'min-h-11 w-full rounded-lg border border-purple-300/35 bg-[#130b23] px-3 py-2 text-white placeholder:text-purple-200/70';

export const categoryLabel = (category: string) =>
  categories.find(item => item.id === category)?.label ?? additionalCategoryLabels[category] ?? category;
