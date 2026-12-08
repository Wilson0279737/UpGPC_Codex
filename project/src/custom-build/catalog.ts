import policy from '../../shared/custom-build-terms.json';

export const categories = [
  { id: 'cpu', label: 'Processor' },
  { id: 'gpu', label: 'Graphics card' },
  { id: 'motherboard', label: 'Motherboard' },
  { id: 'memory', label: 'Memory' },
  { id: 'storage', label: 'Storage' },
  { id: 'power', label: 'Power supply' },
  { id: 'case', label: 'Case' },
  { id: 'cooler', label: 'CPU cooler' },
] as const;

export type CategoryId = typeof categories[number]['id'];
export type Selection = Partial<Record<CategoryId, string>>;

type Socket = 'AM4' | 'AM5';
type MemoryType = 'DDR4' | 'DDR5';
type BoardSize = 'ATX' | 'microATX';
type GpuPower = '8-pin' | '16-pin';
type StorageSize = 'M.2 2280';

type PartDetails = {
  cpu: { socket: Socket; memory: MemoryType };
  gpu: { lengthMm: number; slots: number; minimumPowerWatts: number; connector: GpuPower };
  motherboard: { socket: Socket; memory: MemoryType; size: BoardSize; storage: readonly StorageSize[] };
  memory: { memory: MemoryType };
  storage: { size: StorageSize };
  power: { watts: number; lengthMm: number; connectors: readonly GpuPower[] };
  case: { boards: readonly BoardSize[]; gpuLengthMm: number; gpuSlots: number; powerLengthMm: number; coolerHeightMm: number };
  cooler: { sockets: readonly Socket[]; heightMm: number };
};

type CatalogPart<C extends CategoryId> = {
  id: string;
  category: C;
  name: string;
  estimateCents: number;
  summary: string;
} & PartDetails[C];

export type Part = { [C in CategoryId]: CatalogPart<C> }[CategoryId];

// Planning estimates, never supplier quotes or inventory. Review retail pricing and
// exact model or revision before quoting. Fit data is based on manufacturer specs.
export const parts: Part[] = [
  { id: 'ryzen-5-5600', category: 'cpu', name: 'AMD Ryzen 5 5600', estimateCents: 11900,
    summary: 'Six cores on the lower-cost AM4 platform.', socket: 'AM4', memory: 'DDR4' },
  { id: 'ryzen-5-9600x', category: 'cpu', name: 'AMD Ryzen 5 9600X', estimateCents: 18400,
    summary: 'A six-core AM5 pick for a gaming-focused build.', socket: 'AM5', memory: 'DDR5' },
  { id: 'ryzen-7-9700x', category: 'cpu', name: 'AMD Ryzen 7 9700X', estimateCents: 28900,
    summary: 'Eight cores for games and more work in the background.', socket: 'AM5', memory: 'DDR5' },
  { id: 'ryzen-7-9800x3d', category: 'cpu', name: 'AMD Ryzen 7 9800X3D', estimateCents: 44900,
    summary: 'Eight cores with extra cache for CPU-heavy games.', socket: 'AM5', memory: 'DDR5' },

  { id: 'msi-rtx-5060-ventus', category: 'gpu', name: 'MSI GeForce RTX 5060 Ventus 2X OC 8GB', estimateCents: 34500,
    summary: 'A compact option for a 1080p gaming build.', lengthMm: 197, slots: 3, minimumPowerWatts: 550, connector: '8-pin' },
  { id: 'sapphire-rx-9060-xt-pulse', category: 'gpu', name: 'Sapphire Pulse Radeon RX 9060 XT OC 16GB', estimateCents: 46500,
    summary: 'Extra video memory for larger textures and more demanding games.', lengthMm: 240, slots: 3, minimumPowerWatts: 450, connector: '8-pin' },
  { id: 'msi-rtx-5070-ventus', category: 'gpu', name: 'MSI GeForce RTX 5070 Ventus 2X OC 12GB', estimateCents: 67900,
    summary: 'A 1440p starting point with room for higher graphics settings.', lengthMm: 236, slots: 3, minimumPowerWatts: 650, connector: '16-pin' },
  { id: 'msi-rtx-5070-ti-ventus', category: 'gpu', name: 'MSI GeForce RTX 5070 Ti Ventus 3X OC 16GB', estimateCents: 114900,
    summary: 'More graphics headroom for high-refresh 1440p or a 4K build.', lengthMm: 303, slots: 3, minimumPowerWatts: 750, connector: '16-pin' },

  { id: 'msi-b550m-pro-vdh-wifi', category: 'motherboard', name: 'MSI B550M PRO-VDH WiFi', estimateCents: 10900,
    summary: 'Compact AM4 board with Wi-Fi and DDR4 support.', socket: 'AM4', memory: 'DDR4', size: 'microATX', storage: ['M.2 2280'] },
  { id: 'msi-pro-b650m-a-wifi', category: 'motherboard', name: 'MSI PRO B650M-A WiFi', estimateCents: 15500,
    summary: 'Compact AM5 board with Wi-Fi 6E and two M.2 slots.', socket: 'AM5', memory: 'DDR5', size: 'microATX', storage: ['M.2 2280'] },
  { id: 'msi-b850-gaming-plus-wifi', category: 'motherboard', name: 'MSI B850 Gaming Plus WiFi', estimateCents: 19400,
    summary: 'Full-size AM5 board with additional expansion room.', socket: 'AM5', memory: 'DDR5', size: 'ATX', storage: ['M.2 2280'] },

  { id: 'gskill-ripjaws-v-16', category: 'memory', name: 'G.Skill Ripjaws V 16GB DDR4-3200', estimateCents: 10500,
    summary: 'A matched 2 × 8GB kit for cost-conscious AM4 builds.', memory: 'DDR4' },
  { id: 'gskill-ripjaws-v-32', category: 'memory', name: 'G.Skill Ripjaws V 32GB DDR4-3200', estimateCents: 16900,
    summary: 'A matched 2 × 16GB kit for larger games and multitasking.', memory: 'DDR4' },
  { id: 'gskill-flare-x5-32', category: 'memory', name: 'G.Skill Flare X5 32GB DDR5-6000', estimateCents: 25400,
    summary: 'A low-profile 2 × 16GB AMD EXPO kit for AM5 builds.', memory: 'DDR5' },

  { id: 'wd-blue-sn5100-1tb', category: 'storage', name: 'WD Blue SN5100 1TB NVMe SSD', estimateCents: 15900,
    summary: 'A starting drive for Windows, apps, and a game library.', size: 'M.2 2280' },
  { id: 'wd-black-sn7100-2tb', category: 'storage', name: 'WD Black SN7100 2TB NVMe SSD', estimateCents: 34900,
    summary: 'More room for large games and local files.', size: 'M.2 2280' },

  { id: 'corsair-cx550', category: 'power', name: 'Corsair CX550 550W', estimateCents: 6900,
    summary: 'A compact power supply for lower-draw graphics cards.', watts: 550, lengthMm: 125, connectors: ['8-pin'] },
  { id: 'corsair-rm750e-2025', category: 'power', name: 'Corsair RM750e 750W (2025)', estimateCents: 10600,
    summary: 'Modular power with a native 16-pin graphics connector.', watts: 750, lengthMm: 140, connectors: ['8-pin', '16-pin'] },
  { id: 'corsair-rm850e-2025', category: 'power', name: 'Corsair RM850e 850W (2025)', estimateCents: 13900,
    summary: 'Extra power headroom in a compact modular unit.', watts: 850, lengthMm: 140, connectors: ['8-pin', '16-pin'] },

  { id: 'cooler-master-q300l', category: 'case', name: 'Cooler Master MasterBox Q300L', estimateCents: 6600,
    summary: 'A compact case for a microATX motherboard.', boards: ['microATX'], gpuLengthMm: 360, gpuSlots: 4, powerLengthMm: 160, coolerHeightMm: 159 },
  { id: 'fractal-pop-mini-air', category: 'case', name: 'Fractal Design Pop Mini Air', estimateCents: 9900,
    summary: 'A smaller mesh-front case with room for a full-length graphics card.', boards: ['microATX'], gpuLengthMm: 365, gpuSlots: 4, powerLengthMm: 150, coolerHeightMm: 170 },
  { id: 'montech-air-903-base', category: 'case', name: 'Montech Air 903 Base', estimateCents: 8700,
    summary: 'A roomy mesh-front case with space for larger parts.', boards: ['microATX', 'ATX'], gpuLengthMm: 400, gpuSlots: 7, powerLengthMm: 240, coolerHeightMm: 180 },
  { id: 'fractal-pop-air', category: 'case', name: 'Fractal Design Pop Air', estimateCents: 11900,
    summary: 'A full-size mesh-front case with space for longer graphics cards.', boards: ['microATX', 'ATX'], gpuLengthMm: 405, gpuSlots: 7, powerLengthMm: 170, coolerHeightMm: 170 },

  { id: 'thermalright-assassin-x-120', category: 'cooler', name: 'Thermalright Assassin X 120 Refined SE', estimateCents: 3400,
    summary: 'A straightforward single-tower air cooler.', sockets: ['AM4', 'AM5'], heightMm: 148 },
  { id: 'thermalright-peerless-assassin-120-se', category: 'cooler', name: 'Thermalright Peerless Assassin 120 SE', estimateCents: 4700,
    summary: 'A dual-tower air cooler with more cooling surface.', sockets: ['AM4', 'AM5'], heightMm: 155 },
  { id: 'noctua-nh-u14s', category: 'cooler', name: 'Noctua NH-U14S', estimateCents: 9900,
    summary: 'A taller single-tower cooler with a 140mm fan.', sockets: ['AM4', 'AM5'], heightMm: 165 },
];

export const presets = [
  {
    id: 'value', name: '1080p Value', summary: 'Start here for a first gaming PC or competitive games at 1080p.',
    selection: { cpu: 'ryzen-5-5600', gpu: 'msi-rtx-5060-ventus', motherboard: 'msi-b550m-pro-vdh-wifi',
      memory: 'gskill-ripjaws-v-16', storage: 'wd-blue-sn5100-1tb', power: 'corsair-cx550', case: 'fractal-pop-mini-air', cooler: 'thermalright-assassin-x-120' },
  },
  {
    id: 'balanced', name: '1440p All-Rounder', summary: 'A balanced starting point for higher-detail gaming and everyday use.',
    selection: { cpu: 'ryzen-5-9600x', gpu: 'msi-rtx-5070-ventus', motherboard: 'msi-pro-b650m-a-wifi',
      memory: 'gskill-flare-x5-32', storage: 'wd-blue-sn5100-1tb', power: 'corsair-rm750e-2025', case: 'montech-air-903-base', cooler: 'thermalright-peerless-assassin-120-se' },
  },
  {
    id: 'premium', name: 'Premium Gaming', summary: 'More graphics and processing headroom for high-refresh 1440p or 4K.',
    selection: { cpu: 'ryzen-7-9800x3d', gpu: 'msi-rtx-5070-ti-ventus', motherboard: 'msi-b850-gaming-plus-wifi',
      memory: 'gskill-flare-x5-32', storage: 'wd-black-sn7100-2tb', power: 'corsair-rm850e-2025', case: 'fractal-pop-air', cooler: 'thermalright-peerless-assassin-120-se' },
  },
] satisfies { id: 'value' | 'balanced' | 'premium'; name: string; summary: string; selection: Selection }[];

export const buildFeeCents = policy.buildFeeCents;
const money = new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD' });
export const formatMoney = (cents: number) => money.format(cents / 100);

const partsById = new Map(parts.map(part => [part.id, part]));

export const getPart = (id?: string): Part | undefined => id ? partsById.get(id) : undefined;

type CompatibilityIssue = { categories: CategoryId[]; message: string };

function compatibilityIssues(selection: Selection): CompatibilityIssue[] {
  function selected<C extends CategoryId>(category: C): Extract<Part, { category: C }> | undefined {
    const part = getPart(selection[category]);
    return part?.category === category ? part as Extract<Part, { category: C }> : undefined;
  }

  const issues: CompatibilityIssue[] = [];
  const add = (categories: CategoryId[], message: string) => issues.push({ categories, message });
  const cpu = selected('cpu');
  const board = selected('motherboard');
  const memory = selected('memory');
  const storage = selected('storage');
  const gpu = selected('gpu');
  const power = selected('power');
  const pcCase = selected('case');
  const cooler = selected('cooler');

  for (const { id, label } of categories) {
    if (selection[id] && !selected(id)) {
      add([id], `Choose a catalog option for ${label.toLowerCase()} or enter an exact-part request.`);
    }
  }
  if (cpu && board && cpu.socket !== board.socket) {
    add(['cpu', 'motherboard'], `${cpu.name} needs a ${cpu.socket} motherboard. The selected board uses ${board.socket}.`);
  }
  if (board && memory && board.memory !== memory.memory) {
    add(['motherboard', 'memory'], `${board.name} takes ${board.memory} memory. Choose a matching memory kit.`);
  }
  if (cpu && memory && cpu.memory !== memory.memory && (!board || board.memory === memory.memory)) {
    add(['cpu', 'memory'], `${cpu.name} needs ${cpu.memory} memory. Choose a matching kit and motherboard.`);
  }
  if (board && storage && !board.storage.includes(storage.size)) {
    add(['motherboard', 'storage'], `Choose a drive that fits the storage slots on ${board.name}.`);
  }
  if (board && pcCase && !pcCase.boards.includes(board.size)) {
    add(['motherboard', 'case'], `${board.name} needs a case that fits a ${board.size} motherboard.`);
  }
  if (gpu && pcCase && (gpu.lengthMm > pcCase.gpuLengthMm || gpu.slots > pcCase.gpuSlots)) {
    add(['gpu', 'case'], `${gpu.name} needs more room than the selected case provides.`);
  }
  if (gpu && power && (power.watts < gpu.minimumPowerWatts || !power.connectors.includes(gpu.connector))) {
    add(['gpu', 'power'], `${gpu.name} needs a power supply rated for at least ${gpu.minimumPowerWatts}W with a ${gpu.connector} graphics connector.`);
  }
  if (power && pcCase && power.lengthMm > pcCase.powerLengthMm) {
    add(['power', 'case'], `${power.name} is too long for the selected case.`);
  }
  if (cpu && cooler && !cooler.sockets.includes(cpu.socket)) {
    add(['cpu', 'cooler'], `${cooler.name} needs mounting hardware for the ${cpu.socket} socket.`);
  }
  if (cooler && pcCase && cooler.heightMm > pcCase.coolerHeightMm) {
    add(['cooler', 'case'], `${cooler.name} is too tall for the selected case.`);
  }
  return issues;
}

export function getCompatibilityIssues(selection: Selection): string[] {
  return compatibilityIssues(selection).map(({ message }) => message);
}

export function getOptions(category: CategoryId, selection: Selection): Part[] {
  const otherCategories = categories.filter(({ id }) => id !== category && selection[id]);
  const closestPreset = presets.map(preset => ({
    preset,
    matches: otherCategories.filter(({ id }) => preset.selection[id] === selection[id]).length,
  })).sort((left, right) => right.matches - left.matches)[0].preset;
  const recommendedId = closestPreset.selection[category];

  return parts.filter(part => part.category === category && !compatibilityIssues({ ...selection, [category]: part.id })
    .some(issue => issue.categories.includes(category)))
    .sort((left, right) => Number(right.id === recommendedId) - Number(left.id === recommendedId));
}
