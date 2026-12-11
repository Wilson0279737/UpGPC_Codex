import { categories, getPart, presets, type CategoryId, type Selection } from './catalog';
import { shippingCountries } from './BuilderCountries';

const draftKey = 'upgpc-custom-build-v1';

export type BuilderDraft = {
  presetId: string;
  selection: Selection;
  specialParts: Partial<Record<CategoryId, string>>;
  fulfillment: 'pickup' | 'shipping';
  country: string;
  postalCode: string;
  allowTestedParts: boolean;
};

const startingPreset = presets.find((preset) => preset.id === 'balanced') ?? presets[0];

export const initialDraft: BuilderDraft = {
  presetId: startingPreset.id,
  selection: startingPreset.selection,
  specialParts: {},
  fulfillment: 'pickup',
  country: 'US',
  postalCode: '',
  allowTestedParts: false,
};

export function readBuildDraft(): BuilderDraft {
  try {
    const saved: Partial<BuilderDraft> | null = JSON.parse(localStorage.getItem(draftKey) ?? 'null');
    if (!saved || typeof saved !== 'object') return initialDraft;

    const selection: Selection = {};
    const specialParts: BuilderDraft['specialParts'] = {};
    for (const { id } of categories) {
      const savedPart = saved.selection?.[id];
      const part = typeof savedPart === 'string' ? getPart(savedPart) : undefined;
      const specialPart = saved.specialParts?.[id];
      if (typeof specialPart === 'string' && specialPart.trim() && specialPart.length <= 1800) {
        specialParts[id] = specialPart;
      } else if (part?.category === id) {
        selection[id] = part.id;
      }
    }

    return {
      presetId: presets.find((preset) => preset.id === saved.presetId)?.id ?? '',
      selection,
      specialParts,
      fulfillment: saved.fulfillment === 'shipping' ? 'shipping' : 'pickup',
      country: shippingCountries.find(({ code }) => code === saved.country)?.code ?? 'US',
      postalCode: typeof saved.postalCode === 'string' ? saved.postalCode.slice(0, 20) : '',
      allowTestedParts: saved.allowTestedParts === true,
    };
  } catch {
    return initialDraft;
  }
}

export function saveBuildDraft(draft: BuilderDraft) {
  try {
    localStorage.setItem(draftKey, JSON.stringify(draft));
  } catch {
    // The builder still works when browser storage is unavailable.
  }
}
