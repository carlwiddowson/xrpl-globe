import type { Category } from '../xrpl/types';

export interface ArcPalette {
  /** CSS color used in UI chips. */
  ui: string;
  start: string;
  mid: string;
  end: string;
  glow: string;
  trail: string;
  head: string;
  marker: string;
}

/**
 * Direct keeps Waybill's signature blue; other categories get distinct hues.
 * Escrow is amber-orange so it stays distinct from the purple oceans.
 */
export const PALETTE: Record<Category, ArcPalette> = {
  direct: {
    ui: '#4a9aff',
    start: '#3379e6',
    mid: '#78d3ff',
    end: '#377bf0',
    glow: 'rgba(32,119,249,.16)',
    trail: '#8fd7ff',
    head: '#e8fcff',
    marker: '#55abff',
  },
  rwa: {
    ui: '#f2c14e',
    start: '#d99a1e',
    mid: '#ffe29a',
    end: '#e0a52a',
    glow: 'rgba(242,180,50,.16)',
    trail: '#ffe6a3',
    head: '#fffbe8',
    marker: '#f2c14e',
  },
  token: {
    ui: '#3fe0d0',
    start: '#14a89c',
    mid: '#8ff7ec',
    end: '#1bb8ab',
    glow: 'rgba(40,210,195,.15)',
    trail: '#9ff8ee',
    head: '#eafffc',
    marker: '#3fe0d0',
  },
  escrow: {
    ui: '#ff9a4d',
    start: '#e0701f',
    mid: '#ffc38f',
    end: '#ea7c2c',
    glow: 'rgba(255,140,60,.16)',
    trail: '#ffcfa6',
    head: '#fff4ea',
    marker: '#ff9a4d',
  },
  dex: {
    ui: '#5fdc7a',
    start: '#2fae52',
    mid: '#a9f2b8',
    end: '#36b95b',
    glow: 'rgba(70,210,100,.15)',
    trail: '#b4f5c2',
    head: '#effff2',
    marker: '#5fdc7a',
  },
  nft: {
    ui: '#ff7ac3',
    start: '#e0409a',
    mid: '#ffb3dd',
    end: '#e84aa3',
    glow: 'rgba(255,100,185,.15)',
    trail: '#ffc0e3',
    head: '#fff0f9',
    marker: '#ff7ac3',
  },
  other: {
    ui: '#8fa3ad',
    start: '#6b808b',
    mid: '#b9c8cf',
    end: '#71868f',
    glow: 'rgba(140,160,170,.12)',
    trail: '#c5d2d8',
    head: '#f2f7f8',
    marker: '#8fa3ad',
  },
};
