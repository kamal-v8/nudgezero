export type DesignId =
  | 'obsidian'
  | 'editorial'
  | 'hardware'
  | 'swiss'
  | 'wabisabi'
  | 'aurora'
  | 'monolith'
  | 'terminal';

export interface DesignConfig {
  id: DesignId;
  name: string;
  subtitle: string;
  mode: 'dark' | 'light';
  swatches: [string, string, string];
  fontPair: string;
  orbStyle: 'organic' | 'ink' | 'dial' | 'brutalist' | 'enso' | 'aurora' | 'astrolabe' | 'radar';
  orbAccent: string;
  orbAccentSoft: string;
  orbSecondary: string;
  orbRing: string;
  orbTick: string;
  orbGlow: string;
  orbProc: string;
}

export const DESIGNS: DesignConfig[] = [
  {
    id: 'obsidian',
    name: 'Quiet Instrument',
    subtitle: 'Matte obsidian, saffron accent, crisp Geist',
    mode: 'dark',
    swatches: ['#0C0C0E', '#18181D', '#E96C2F'],
    fontPair: 'Geist / JetBrains Mono',
    orbStyle: 'organic',
    orbAccent: 'rgba(245, 158, 102, 0.92)',
    orbAccentSoft: 'rgba(233, 108, 47, 0.36)',
    orbSecondary: 'rgba(233, 108, 47, 0.42)',
    orbRing: 'rgba(255, 255, 255, 0.08)',
    orbTick: 'rgba(255, 255, 255, 0.12)',
    orbGlow: 'rgba(233, 108, 47, 0.22)',
    orbProc: 'rgba(165, 180, 252, 0.78)',
  },
  {
    id: 'editorial',
    name: 'Paper Journal',
    subtitle: 'Warm cream newsprint, terracotta ink, fine rules',
    mode: 'light',
    swatches: ['#F6F1E7', '#EAE2D3', '#BD4A28'],
    fontPair: 'Newsreader / Plus Jakarta',
    orbStyle: 'ink',
    orbAccent: 'rgba(189, 74, 40, 0.95)',
    orbAccentSoft: 'rgba(189, 74, 40, 0.28)',
    orbSecondary: 'rgba(42, 37, 32, 0.36)',
    orbRing: 'rgba(42, 37, 32, 0.14)',
    orbTick: 'rgba(42, 37, 32, 0.20)',
    orbGlow: 'rgba(189, 74, 40, 0.12)',
    orbProc: 'rgba(42, 37, 32, 0.72)',
  },
  {
    id: 'hardware',
    name: 'Field Unit TE-01',
    subtitle: 'Braun / Teenage Engineering matte aluminum chassis',
    mode: 'light',
    swatches: ['#E7E5DE', '#1D1D1F', '#F2541B'],
    fontPair: 'Space Grotesk / Mono',
    orbStyle: 'dial',
    orbAccent: 'rgba(242, 84, 27, 0.98)',
    orbAccentSoft: 'rgba(242, 84, 27, 0.28)',
    orbSecondary: 'rgba(29, 29, 31, 0.48)',
    orbRing: 'rgba(29, 29, 31, 0.20)',
    orbTick: 'rgba(29, 29, 31, 0.38)',
    orbGlow: 'rgba(242, 84, 27, 0.14)',
    orbProc: 'rgba(29, 29, 31, 0.85)',
  },
  {
    id: 'swiss',
    name: 'Kontrol Grid',
    subtitle: 'Sharp Swiss brutalist grid, black ink, signal red',
    mode: 'light',
    swatches: ['#F4F4F0', '#111111', '#D92027'],
    fontPair: 'Bricolage / Geist',
    orbStyle: 'brutalist',
    orbAccent: 'rgba(217, 32, 39, 1)',
    orbAccentSoft: 'rgba(17, 17, 17, 0.9)',
    orbSecondary: 'rgba(17, 17, 17, 0.8)',
    orbRing: 'rgba(17, 17, 17, 0.9)',
    orbTick: 'rgba(17, 17, 17, 0.75)',
    orbGlow: 'rgba(217, 32, 39, 0.08)',
    orbProc: 'rgba(217, 32, 39, 0.95)',
  },
  {
    id: 'wabisabi',
    name: 'Kyoto Sanctuary',
    subtitle: 'Rice paper, sage moss, tranquil organic serif',
    mode: 'light',
    swatches: ['#F4F1EA', '#E8E3D8', '#5E7059'],
    fontPair: 'Fraunces / Plus Jakarta',
    orbStyle: 'enso',
    orbAccent: 'rgba(94, 112, 89, 0.9)',
    orbAccentSoft: 'rgba(94, 112, 89, 0.26)',
    orbSecondary: 'rgba(196, 125, 99, 0.42)',
    orbRing: 'rgba(44, 42, 41, 0.12)',
    orbTick: 'rgba(94, 112, 89, 0.22)',
    orbGlow: 'rgba(94, 112, 89, 0.14)',
    orbProc: 'rgba(196, 125, 99, 0.78)',
  },
  {
    id: 'aurora',
    name: 'Liquid Glass',
    subtitle: 'Spatial visionOS glass over emerald-cyan aurora',
    mode: 'dark',
    swatches: ['#060710', '#162038', '#38BDF8'],
    fontPair: 'Plus Jakarta / Mono',
    orbStyle: 'aurora',
    orbAccent: 'rgba(56, 189, 248, 0.95)',
    orbAccentSoft: 'rgba(52, 211, 153, 0.34)',
    orbSecondary: 'rgba(129, 140, 248, 0.52)',
    orbRing: 'rgba(255, 255, 255, 0.14)',
    orbTick: 'rgba(56, 189, 248, 0.28)',
    orbGlow: 'rgba(56, 189, 248, 0.26)',
    orbProc: 'rgba(52, 211, 153, 0.88)',
  },
  {
    id: 'monolith',
    name: 'Solaris Noir',
    subtitle: 'Espresso dark luxury, champagne gold, astrolabe ring',
    mode: 'dark',
    swatches: ['#0A0806', '#191410', '#D4A853'],
    fontPair: 'Cormorant / Geist',
    orbStyle: 'astrolabe',
    orbAccent: 'rgba(212, 168, 83, 0.95)',
    orbAccentSoft: 'rgba(212, 168, 83, 0.30)',
    orbSecondary: 'rgba(232, 212, 168, 0.38)',
    orbRing: 'rgba(212, 168, 83, 0.24)',
    orbTick: 'rgba(212, 168, 83, 0.32)',
    orbGlow: 'rgba(212, 168, 83, 0.18)',
    orbProc: 'rgba(232, 212, 168, 0.85)',
  },
  {
    id: 'terminal',
    name: 'Phosphor Lab',
    subtitle: 'Deep CRT charcoal, emerald phosphor, radar sweep',
    mode: 'dark',
    swatches: ['#060B08', '#0F1B13', '#4ADE80'],
    fontPair: 'JetBrains Mono',
    orbStyle: 'radar',
    orbAccent: 'rgba(74, 222, 128, 0.98)',
    orbAccentSoft: 'rgba(74, 222, 128, 0.28)',
    orbSecondary: 'rgba(34, 197, 94, 0.42)',
    orbRing: 'rgba(74, 222, 128, 0.22)',
    orbTick: 'rgba(74, 222, 128, 0.34)',
    orbGlow: 'rgba(74, 222, 128, 0.16)',
    orbProc: 'rgba(134, 239, 172, 0.9)',
  },
];

export const DESIGN_MAP: Record<DesignId, DesignConfig> = Object.fromEntries(
  DESIGNS.map((d) => [d.id, d])
) as Record<DesignId, DesignConfig>;

export function resolveDesignId(value?: string | null): DesignId {
  if (value && value in DESIGN_MAP) return value as DesignId;
  return 'obsidian';
}
