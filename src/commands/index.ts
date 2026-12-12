import type { SlashCommand } from './registry.js';
import { playbackCommands } from './playback/index.js';
import { queueCommands } from './queue/index.js';
import { playlistCommand } from './playlist/index.js';
import { effectsCommands } from './effects/index.js';
import { utilityCommands } from './utility/index.js';
import { adminCommands } from './admin/index.js';

/**
 * All slash commands exposed by NØX Music.
 */
export function getAllCommands(): SlashCommand[] {
  return [
    ...playbackCommands,
    ...queueCommands,
    playlistCommand,
    ...effectsCommands,
    ...utilityCommands,
    ...adminCommands,
  ];
}
