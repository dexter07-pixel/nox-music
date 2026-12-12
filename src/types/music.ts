import type { Track } from 'shoukaku';
import type { LoopMode, AudioEffect, PermissionLevel } from '../config/constants.js';

/**
 * Normalized track representation used throughout the application.
 * Wraps Lavalink's Track with our own metadata and requester info.
 */
export interface NoxTrack {
  /** Base64 encoded Lavalink track */
  encoded: string;
  /** Provider-specific identifier */
  identifier: string;
  /** Track title */
  title: string;
  /** Track author/artist */
  author: string;
  /** Duration in milliseconds (0 for streams) */
  duration: number;
  /** Whether this is a live stream */
  isStream: boolean;
  /** Whether seeking is supported */
  isSeekable: boolean;
  /** Source URI */
  uri?: string;
  /** Album artwork URL */
  artworkUrl?: string;
  /** Source name (youtube, soundcloud, etc.) */
  source: string;
  /** User ID who requested the track */
  requesterId?: string;
  /** Display name of the requester */
  requesterName?: string;
  /** ISRC code if available */
  isrc?: string;
}

export function toNoxTrack(track: Track, requester?: { id: string; name: string }): NoxTrack {
  return {
    encoded: track.encoded,
    identifier: track.info.identifier,
    title: track.info.title,
    author: track.info.author,
    duration: track.info.length,
    isStream: track.info.isStream,
    isSeekable: track.info.isSeekable,
    uri: track.info.uri,
    artworkUrl: track.info.artworkUrl,
    source: track.info.sourceName,
    isrc: track.info.isrc,
    requesterId: requester?.id,
    requesterName: requester?.name,
  };
}

export interface QueueState {
  tracks: NoxTrack[];
  current: NoxTrack | null;
  history: NoxTrack[];
  loopMode: LoopMode;
  autoplay: boolean;
  volume: number;
  position: number;
  paused: boolean;
  twentyFourSeven: boolean;
  effects: AudioEffect[];
}

export interface SearchOptions {
  query: string;
  requesterId?: string;
  requesterName?: string;
  limit?: number;
}

export interface SearchResult {
  provider: string;
  tracks: NoxTrack[];
  playlistName?: string;
}

export interface ProviderCapabilities {
  search: boolean;
  resolve: boolean;
  playlist: boolean;
  lyrics: boolean;
}

export interface MusicProvider {
  readonly name: string;
  readonly capabilities: ProviderCapabilities;
  /** Check if this provider supports the given URL/query */
  supports(input: string): boolean;
  /** Search for tracks */
  search(query: string, limit?: number): Promise<NoxTrack[]>;
  /** Resolve a URL into tracks */
  resolve(url: string): Promise<{ tracks: NoxTrack[]; playlistName?: string }>;
}

export interface PlayerStateUpdate {
  guildId: string;
  track?: NoxTrack | null;
  position?: number;
  paused?: boolean;
  volume?: number;
  loopMode?: LoopMode;
  autoplay?: boolean;
  queueLength?: number;
}

export interface PermissionCheck {
  level: PermissionLevel;
  allowed: boolean;
  reason?: string;
}

export interface GuildSettingsCache {
  guildId: string;
  djRoleId: string | null;
  requestChannelId: string | null;
  announcementChannelId: string | null;
  voiceChannelId: string | null;
  playerMessageId: string | null;
  volume: number;
  defaultLoopMode: LoopMode;
  autoplayEnabled: boolean;
  twentyFourSeven: boolean;
  maxVolume: number;
  maxQueueSize: number;
}

export interface TrackHistoryEntry {
  track: NoxTrack;
  playedAt: Date;
  guildId: string;
}

export interface PlaybackProgress {
  position: number;
  duration: number;
  percentage: number;
}
