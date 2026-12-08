import { Check, ChevronDown, Cpu, Search, Trash2 } from 'lucide-react';
import { useId, useState } from 'react';
import { categories, formatMoney, getOptions, getPart, parts, type CategoryId, type Selection } from './catalog';
import type { BuilderDraft } from './BuilderDraft';
import type { GpuPrices } from './gpuPrices';

export const builderFieldClass = 'min-h-12 w-full rounded-xl border border-purple-200/35 bg-slate-950/60 px-3.5 py-2 text-white placeholder:text-purple-200/65';

type PartPickerProps = {
  category: CategoryId;
  label: string;
  selection: Selection;
  gpuPrices: GpuPrices;
  customModel?: string;
  onSelect: (partId: string) => void;
  onSpecialOrder: (model: string) => void;
  onClear: () => void;
};

function PartPicker({ category, label, selection, gpuPrices, customModel, onSelect, onSpecialOrder, onClear }: PartPickerProps) {
  const prefix = useId();
  const [search, setSearch] = useState('');
  const [showAll, setShowAll] = useState(false);
  const [requestedModel, setRequestedModel] = useState(customModel ?? '');
  const [modelError, setModelError] = useState('');
  const compatible = getOptions(category, selection);
  const currentPrice = category === 'gpu' ? gpuPrices[selection.gpu ?? '']?.priceCents : undefined;
  const searchTerm = search.trim().toLowerCase();
  const matches = compatible.filter((part) => part.name.toLowerCase().includes(searchTerm));
  const visibleMatches = showAll || searchTerm ? matches : matches.slice(0, 3);

  function addSpecialOrder() {
    const model = requestedModel.trim();
    if (!model || (model.length > 160 && !/^https?:\/\//i.test(model))) {
      setModelError('Enter an exact model of up to 160 characters or a product URL.');
      return;
    }
    const knownPart = parts.find((part) => part.category === category && part.name.toLowerCase() === model.toLowerCase());
    if (knownPart && !compatible.some((part) => part.id === knownPart.id)) {
      setModelError('This catalog part conflicts with another selection. Change the conflicting part or let the shop choose it.');
      return;
    }
    setModelError('');
    if (knownPart) onSelect(knownPart.id);
    else onSpecialOrder(model);
  }

  return (
    <div className="border-t border-purple-200/15 px-4 pb-4 pt-4 sm:px-5">
      <label htmlFor={`${prefix}-search`} className="block text-sm font-semibold text-purple-50">Search {label.toLowerCase()} options</label>
      <div className="relative mt-2">
        <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-purple-200" aria-hidden="true" />
        <input
          id={`${prefix}-search`}
          type="search"
          className={`${builderFieldClass} pl-10`}
          placeholder="Brand or model"
          value={search}
          onChange={(event) => setSearch(event.target.value)}
        />
      </div>

      {visibleMatches.length ? (
        <div className="mt-3 grid gap-2">
          {visibleMatches.map((part) => {
            const selected = selection[category] === part.id;
            const price = category === 'gpu' ? gpuPrices[part.id]?.priceCents : undefined;
            const difference = currentPrice !== undefined && price !== undefined ? price - currentPrice : undefined;
            return (
              <button
                key={part.id}
                type="button"
                aria-pressed={selected}
                onClick={() => onSelect(part.id)}
                className={`grid w-full grid-cols-[minmax(0,1fr)_auto] gap-2 rounded-xl border px-3.5 py-3 text-left transition-colors ${selected ? 'border-purple-300/75 bg-purple-700/35' : 'border-purple-200/20 bg-white/5 hover:bg-white/10'}`}
              >
                <span className="min-w-0">
                  <span className="block break-words font-semibold text-white">{part.name}</span>
                  <span className="mt-1 block text-sm leading-relaxed text-purple-100">{part.summary}</span>
                </span>
                <span className="text-right text-sm font-semibold text-purple-50">
                  {price !== undefined ? `${formatMoney(price)} est.` : 'Quote price'}
                  {selected && <span className="mt-1 flex items-center justify-end gap-1 text-xs text-purple-100"><Check className="h-3.5 w-3.5" aria-hidden="true" /> Selected</span>}
                  {!selected && difference !== undefined && <span className="mt-1 block text-xs text-purple-100">{difference === 0 ? 'Same price' : `${difference > 0 ? '+' : '−'}${formatMoney(Math.abs(difference))} vs. current`}</span>}
                </span>
              </button>
            );
          })}
        </div>
      ) : (
        <p className="mt-3 text-sm text-purple-100">
          {searchTerm ? 'No compatible catalog models match. Try another search or request the exact model below.' : 'Change another component to see compatible catalog options, or request a model for review.'}
        </p>
      )}

      {!searchTerm && matches.length > 3 && (
        <button type="button" className="mt-2 min-h-11 text-sm font-semibold text-purple-100 underline underline-offset-4 hover:text-white" onClick={() => setShowAll(!showAll)}>
          {showAll ? 'Show recommended choices' : 'Show all compatible choices'}
        </button>
      )}

      <div className="mt-4 border-t border-purple-200/15 pt-4">
        <label htmlFor={`${prefix}-model`} className="block text-sm font-semibold text-white">Request a specific model or product link</label>
        <div className="mt-2 flex flex-col gap-2 sm:flex-row">
          <input
            id={`${prefix}-model`}
            className={`${builderFieldClass} min-w-0`}
            maxLength={1800}
            value={requestedModel}
            aria-invalid={modelError ? true : undefined}
            aria-describedby={modelError ? `${prefix}-model-error` : undefined}
            onChange={(event) => { setRequestedModel(event.target.value); setModelError(''); }}
            onKeyDown={(event) => { if (event.key === 'Enter') { event.preventDefault(); addSpecialOrder(); } }}
          />
          <button type="button" onClick={addSpecialOrder} className="min-h-12 shrink-0 rounded-xl border border-purple-200/35 bg-purple-500/15 px-3.5 py-2 text-sm font-semibold text-white hover:bg-purple-500/25">Add to build</button>
        </div>
        {modelError && <p id={`${prefix}-model-error`} role="alert" className="mt-2 text-sm text-rose-200">{modelError}</p>}
        {(selection[category] || customModel) && (
          <button
            type="button"
            className="mt-2 inline-flex min-h-11 items-center gap-2 text-sm font-semibold text-purple-100 underline underline-offset-4 hover:text-white"
            onClick={() => { onClear(); setRequestedModel(''); setModelError(''); }}
          >
            <Trash2 className="h-4 w-4" aria-hidden="true" /> Let the shop choose
          </button>
        )}
      </div>
    </div>
  );
}

type BuilderPartsProps = {
  draft: BuilderDraft;
  issues: string[];
  gpuPrices: GpuPrices;
  onPartChange: (category: CategoryId, value?: { partId: string } | { model: string }) => void;
};

export default function BuilderParts({ draft, issues, gpuPrices, onPartChange }: BuilderPartsProps) {
  const [openCategory, setOpenCategory] = useState<CategoryId>();

  return (
    <section className="mt-7" aria-labelledby="build-parts-heading">
      <div className="flex items-center gap-2.5">
        <Cpu className="h-5 w-5 text-purple-300" aria-hidden="true" />
        <h2 id="build-parts-heading" className="text-xl font-bold text-white sm:text-2xl">Customize your parts</h2>
      </div>
      <p className="mt-2 text-sm leading-relaxed text-purple-100">Choose a catalog part or request an exact model. The shop verifies the final parts list and availability.</p>

      <div className="mt-4 space-y-2.5">
        {categories.map(({ id, label }) => {
          const part = getPart(draft.selection[id]);
          const customModel = draft.specialParts[id];
          const estimate = id === 'gpu' && part ? gpuPrices[part.id] : undefined;
          const isOpen = openCategory === id;
          return (
            <div key={id} className="rounded-2xl border border-purple-200/25 bg-slate-950/40">
              <button
                type="button"
                className="grid w-full grid-cols-[minmax(0,1fr)_auto] items-center gap-3 rounded-2xl px-4 py-3.5 text-left hover:bg-white/5 sm:px-5"
                onClick={() => setOpenCategory(isOpen ? undefined : id)}
                aria-expanded={isOpen}
                aria-controls={`builder-category-${id}`}
              >
                <span className="min-w-0">
                  <span className="block text-sm font-semibold text-purple-200">{label}</span>
                  <span className="mt-1 block break-words text-sm font-semibold text-white sm:text-base">{customModel ?? part?.name ?? 'Let the shop choose'}</span>
                </span>
                <span className="flex items-center gap-2 text-right text-xs font-semibold text-purple-100 sm:gap-3 sm:text-sm">
                  {estimate ? formatMoney(estimate.priceCents) : part || customModel ? 'Quote price' : 'Choose'}
                  <ChevronDown className={`h-4 w-4 shrink-0 transition-transform ${isOpen ? 'rotate-180' : ''}`} aria-hidden="true" />
                </span>
              </button>
              <div id={`builder-category-${id}`} hidden={!isOpen}>
                {isOpen && (
                  <PartPicker
                    category={id}
                    label={label}
                    selection={draft.selection}
                    gpuPrices={gpuPrices}
                    customModel={customModel}
                    onSelect={(partId) => onPartChange(id, { partId })}
                    onSpecialOrder={(model) => onPartChange(id, { model })}
                    onClear={() => onPartChange(id)}
                  />
                )}
              </div>
            </div>
          );
        })}
      </div>
      {!!issues.length && (
        <div className="mt-4 rounded-xl border border-amber-300/40 bg-amber-900/30 p-4 text-sm leading-relaxed text-amber-50" role="status">
          <p className="font-semibold">Update your build to resolve these fit issues</p>
          <ul className="mt-1 list-disc space-y-1 pl-5">{issues.map((issue) => <li key={issue}>{issue}</li>)}</ul>
        </div>
      )}
    </section>
  );
}
