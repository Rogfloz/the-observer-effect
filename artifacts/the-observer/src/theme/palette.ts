import type { Reality } from '@workspace/game-engine';

/**
 * THE OBSERVER EFFECT — colour tokens shared by the shell and the bonus scenes.
 *
 * Obsidian backgrounds, deep violet nebulae, electric teal highlights and
 * restrained molten-gold accents. Values may be tuned; keys are a contract
 * (bonus scenes read them), so do not rename or remove any.
 */
export const palette = {
  /** Deepest background. */
  void: '#020205',
  /** Main obsidian background. */
  obsidian: '#05060B',
  /** Raised obsidian surfaces (panels, reel wells). */
  obsidianSoft: '#0C0E18',
  /** Deep violet nebula. */
  nebulaDeep: '#160A2E',
  nebula: '#2A1250',
  violet: '#7C4DFF',
  violetSoft: '#A98BFF',
  /** Electric teal highlight. */
  teal: '#2EF2E0',
  tealDeep: '#0FA8A0',
  /** Molten gold — use sparingly (wins, key accents). */
  gold: '#F2B544',
  goldDeep: '#B9822A',
  /** Primary text / star colour. */
  starlight: '#EEF3FF',
  /** Secondary text. */
  mist: '#B9C0D8',
  /** Muted text and fine lines. */
  dust: '#7D84A0',
} as const;

export interface RealityPalette {
  /** Main hue of the reality: frames, highlights, symbol light. */
  primary: string;
  /** Supporting hue. */
  secondary: string;
  /** Soft glow for wins and light effects. */
  glow: string;
  /** Deep background tint. */
  deep: string;
  /** Darkest shade for gradients. */
  ink: string;
}

export const realityPalette: Record<Reality, RealityPalette> = {
  mind: { primary: '#C38BFF', secondary: '#FF8FCF', glow: '#E7C6FF', deep: '#241038', ink: '#0E0617' },
  earth: { primary: '#3DDC97', secondary: '#4CC3FF', glow: '#B8F5DC', deep: '#082A2A', ink: '#03110F' },
  cosmos: { primary: '#2EF2E0', secondary: '#F2B544', glow: '#C9FFF8', deep: '#0C1233', ink: '#04050D' },
};
