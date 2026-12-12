export const COLORS = {
  PRIMARY: 0xc0392b, // Crimson red
  SUCCESS: 0x2ecc71,
  WARNING: 0xf1c40f,
  ERROR: 0xe74c3c,
  INFO: 0x3498db,
  DARK: 0x1a1a1a,
  SECONDARY: 0x95a5a6,
  PREMIUM: 0xe74c3c,
} as const;

export const EMOJIS = {
  PLAY: '▶️',
  PAUSE: '⏸️',
  STOP: '⏹️',
  SKIP: '⏭️',
  PREVIOUS: '⏮️',
  SHUFFLE: '🔀',
  LOOP: '🔁',
  LOOP_ONE: '🔂',
  VOLUME: '🔊',
  MUTED: '🔇',
  QUEUE: '📋',
  PLAYLIST: '📜',
  FAVORITE: '⭐',
  MUSIC: '🎵',
  NOTE: '🎶',
  MIC: '🎤',
  HEART: '❤️',
  CROWN: '👑',
  SHIELD: '🛡️',
  BOLT: '⚡',
  SPARKLES: '✨',
  CHECK: '✅',
  CROSS: '❌',
  WARNING: '⚠️',
  INFO: 'ℹ️',
  CLOCK: '🕐',
  ARTIST: '👤',
  ALBUM: '💿',
  HEADPHONES: '🎧',
  SPEAKER: '🔈',
  LOUD: '🔉',
  WAVE: '🌊',
  FIRE: '🔥',
  STAR: '⭐',
  DIAMOND: '💎',
  ROBOT: '🤖',
  Wrench: '🔧',
  SEARCH: '🔍',
  UPLOAD: '📤',
  DOWNLOAD: '📥',
  LINK: '🔗',
  SETTINGS: '⚙️',
  TIME: '⏱️',
} as const;

export const BRAND = {
  NAME: 'NØX Music',
  TAGLINE: 'Ultimate Discord Music Platform',
  FOOTER: 'NØX Music • Premium Audio Experience',
  VERSION: '1.0.0',
  SUPPORT_URL: 'https://discord.gg/noxmusic',
  WEBSITE_URL: 'https://nox.music',
} as const;

export const LOOP_MODES = ['off', 'track', 'queue'] as const;
export type LoopMode = (typeof LOOP_MODES)[number];

export const PERMISSION_LEVELS = ['owner', 'botadmin', 'admin', 'dj', 'user'] as const;
export type PermissionLevel = (typeof PERMISSION_LEVELS)[number];

export const AUDIO_EFFECTS = [
  'bassboost',
  'nightcore',
  'vaporwave',
  'karaoke',
  '8d',
  'tremolo',
  'vibrato',
  'rotation',
  'lowpass',
  'clear',
] as const;
export type AudioEffect = (typeof AUDIO_EFFECTS)[number];

export const MAX_HISTORY_SIZE = 100;
export const SEARCH_RESULTS_LIMIT = 10;
export const EMBED_DESCRIPTION_LIMIT = 4000;
export const EMBED_FIELD_VALUE_LIMIT = 1024;
