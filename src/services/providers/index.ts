import type { MusicProvider, ProviderCapabilities, NoxTrack } from '../../types/music.js';
import type { Env } from '../../config/env.js';

/**
 * YouTube / YouTube Music through a Lavalink YouTube source plugin.
 * Actual resolution happens in the MusicManager via Lavalink; this class
 * describes capabilities and URL support for the provider registry.
 */
export class YoutubeMusicProvider implements MusicProvider {
  readonly name = 'youtube-music';
  readonly capabilities: ProviderCapabilities = {
    search: true,
    resolve: true,
    playlist: true,
    lyrics: false,
  };

  supports(input: string): boolean {
    const youtubeRegex = /^(https?:\/\/)?(www\.)?(youtube\.com|youtu\.be|music\.youtube\.com)\/.+/i;
    const searchPrefix = /^ytsearch:/i;
    return youtubeRegex.test(input) || searchPrefix.test(input);
  }

  search(_query: string, _limit = 10): Promise<NoxTrack[]> {
    return Promise.resolve([]);
  }

  resolve(_url: string): Promise<{ tracks: NoxTrack[]; playlistName?: string }> {
    return Promise.resolve({ tracks: [] });
  }
}

/**
 * Spotify is used for metadata/playlist resolution only. Audio is never
 * extracted from Spotify; matching tracks are played from an authorized
 * playback provider.
 */
export class SpotifyProvider implements MusicProvider {
  readonly name = 'spotify';
  readonly capabilities: ProviderCapabilities = {
    search: true,
    resolve: true,
    playlist: true,
    lyrics: false,
  };

  supports(input: string): boolean {
    const spotifyRegex = /^(https?:\/\/)?(open\.)?spotify\.com\/(track|album|playlist|artist)\/.+/i;
    return spotifyRegex.test(input) || /^spotify:/i.test(input);
  }

  search(_query: string, _limit = 10): Promise<NoxTrack[]> {
    return Promise.resolve([]);
  }

  resolve(_url: string): Promise<{ tracks: NoxTrack[]; playlistName?: string }> {
    return Promise.resolve({ tracks: [] });
  }
}

/**
 * Direct HTTP(S) audio URLs playable by Lavalink's HTTP source.
 */
export class DirectAudioProvider implements MusicProvider {
  readonly name = 'direct';
  readonly capabilities: ProviderCapabilities = {
    search: false,
    resolve: true,
    playlist: false,
    lyrics: false,
  };

  supports(input: string): boolean {
    try {
      const url = new URL(input);
      return url.protocol === 'http:' || url.protocol === 'https:';
    } catch {
      return false;
    }
  }

  search(_query: string, _limit = 10): Promise<NoxTrack[]> {
    return Promise.resolve([]);
  }

  resolve(url: string): Promise<{ tracks: NoxTrack[]; playlistName?: string }> {
    return Promise.resolve({
      tracks: [
        {
          encoded: '',
          identifier: url,
          title: 'Direct Audio',
          author: 'Unknown',
          duration: 0,
          isStream: true,
          isSeekable: true,
          uri: url,
          source: 'http',
        },
      ],
    });
  }
}

/**
 * Registry of music providers. New providers can be registered at runtime
 * without touching command code.
 */
export class ProviderRegistry {
  private providers = new Map<string, MusicProvider>();

  constructor(_env: Env) {
    this.register(new YoutubeMusicProvider());
    this.register(new SpotifyProvider());
    this.register(new DirectAudioProvider());
  }

  register(provider: MusicProvider): void {
    this.providers.set(provider.name, provider);
  }

  get(name: string): MusicProvider | undefined {
    return this.providers.get(name);
  }

  getAll(): MusicProvider[] {
    return Array.from(this.providers.values());
  }

  findProvider(input: string): MusicProvider | undefined {
    for (const provider of this.providers.values()) {
      if (provider.supports(input)) return provider;
    }
    return undefined;
  }
}
