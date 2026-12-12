import { Shoukaku, Connectors, LoadType } from 'shoukaku';
import type {
  Player,
  TrackEndEvent,
  TrackExceptionEvent,
  TrackStuckEvent,
  WebSocketClosedEvent,
} from 'shoukaku';
import type { Client, Guild, VoiceBasedChannel } from 'discord.js';
import type { NoxTrack } from '../types/music.js';
import { toNoxTrack as convertTrack } from '../types/music.js';
import type { Env } from '../config/env.js';
import type { Logger } from '../config/logger.js';
import { QueueManager } from './queue-manager.js';
import type { DatabaseService } from './database/index.js';
import type { LoopMode } from '../config/constants.js';

export interface GuildPlayerContext {
  guildId: string;
  queue: QueueManager;
  player: Player | null;
  currentTrack: NoxTrack | null;
  volume: number;
  loopMode: LoopMode;
  autoplay: boolean;
  twentyFourSeven: boolean;
  paused: boolean;
  position: number;
  playerMessageId: string | null;
  lastUpdate: number;
  voiceChannelId: string | null;
  textChannelId: string | null;
}

/**
 * Central music engine. Owns the Shoukaku (Lavalink) client and one
 * independent player context per Discord guild.
 */
export class MusicManager {
  readonly shoukaku: Shoukaku;
  private players = new Map<string, GuildPlayerContext>();
  private client: Client;
  private env: Env;
  private logger: Logger;
  private database: DatabaseService;
  private idleTimers = new Map<string, NodeJS.Timeout>();

  constructor(client: Client, env: Env, logger: Logger, database: DatabaseService) {
    this.client = client;
    this.env = env;
    this.logger = logger;
    this.database = database;

    this.shoukaku = new Shoukaku(
      new Connectors.DiscordJS(client),
      [
        {
          name: env.LAVALINK_NAME,
          url: `${env.LAVALINK_HOST}:${env.LAVALINK_PORT}`,
          auth: env.LAVALINK_PASSWORD,
          secure: env.LAVALINK_SECURE,
        },
      ],
      {
        resume: true,
        resumeTimeout: 30_000,
        resumeByLibrary: true,
        reconnectTries: 10,
        reconnectInterval: 5_000,
        restTimeout: 10_000,
        moveOnDisconnect: true,
      },
    );

    this.setupShoukakuEvents();
  }

  private setupShoukakuEvents(): void {
    this.shoukaku.on('ready', (name, lavalinkResume, libraryResume) => {
      this.logger.info({ name, lavalinkResume, libraryResume }, 'Lavalink node ready');
    });
    this.shoukaku.on('error', (name, error) => {
      this.logger.error({ name, err: error.message }, 'Lavalink node error');
    });
    this.shoukaku.on('disconnect', (name, count) => {
      this.logger.warn({ name, count }, 'Lavalink node disconnected');
    });
    this.shoukaku.on('reconnecting', (name, reconnectsLeft, reconnectInterval) => {
      this.logger.warn({ name, reconnectsLeft, reconnectInterval }, 'Reconnecting to Lavalink');
    });
    this.shoukaku.on('close', (name, code, reason) => {
      this.logger.warn({ name, code, reason }, 'Lavalink connection closed');
    });
  }

  /**
   * Get or create the per-guild player context (queue, settings, state).
   */
  async getOrCreatePlayer(guildId: string): Promise<GuildPlayerContext> {
    const existing = this.players.get(guildId);
    if (existing) return existing;

    const settings = await this.database.getGuildSettings(guildId).catch(() => null);
    const queue = new QueueManager(settings?.maxQueueSize ?? this.env.MAX_QUEUE_SIZE);
    const loopMode = (settings?.defaultLoopMode as LoopMode) ?? 'off';
    queue.setLoopMode(loopMode);
    queue.setAutoplay(settings?.autoplayEnabled ?? true);

    const ctx: GuildPlayerContext = {
      guildId,
      queue,
      player: null,
      currentTrack: null,
      volume: settings?.volume ?? this.env.DEFAULT_VOLUME,
      loopMode,
      autoplay: settings?.autoplayEnabled ?? true,
      twentyFourSeven: settings?.twentyFourSeven ?? false,
      paused: false,
      position: 0,
      playerMessageId: settings?.playerMessageId ?? null,
      lastUpdate: Date.now(),
      voiceChannelId: settings?.voiceChannelId ?? null,
      textChannelId: null,
    };

    this.players.set(guildId, ctx);
    return ctx;
  }

  /**
   * Connect to a voice channel and prepare the Lavalink player.
   */
  async connectToVoice(
    guild: Guild,
    voiceChannel: VoiceBasedChannel,
    textChannelId: string,
  ): Promise<GuildPlayerContext> {
    const ctx = await this.getOrCreatePlayer(guild.id);

    if (ctx.player && ctx.voiceChannelId !== voiceChannel.id) {
      await this.shoukaku.leaveVoiceChannel(guild.id).catch(() => {});
      ctx.player = null;
    }

    if (!ctx.player) {
      const player = await this.shoukaku.joinVoiceChannel({
        guildId: guild.id,
        channelId: voiceChannel.id,
        shardId: guild.shardId,
        deaf: true,
      });
      ctx.player = player;
      this.setupPlayerEvents(player, ctx);
    }

    ctx.voiceChannelId = voiceChannel.id;
    ctx.textChannelId = textChannelId;

    await this.database
      .upsertGuildSettings(guild.id, { voiceChannelId: voiceChannel.id })
      .catch((err) => this.logger.warn({ err }, 'Failed to persist voice channel'));

    return ctx;
  }

  private setupPlayerEvents(player: Player, ctx: GuildPlayerContext): void {
    player.on('start', () => {
      ctx.lastUpdate = Date.now();
    });

    player.on('end', (data: TrackEndEvent) => {
      void this.handleTrackEnd(ctx, data.reason);
    });

    player.on('exception', (data: TrackExceptionEvent) => {
      this.logger.error(
        { guildId: ctx.guildId, message: data.exception.message, cause: data.exception.cause },
        'Track exception',
      );
      void this.handleTrackEnd(ctx, 'loadFailed');
    });

    player.on('stuck', (data: TrackStuckEvent) => {
      this.logger.warn({ guildId: ctx.guildId, thresholdMs: data.thresholdMs }, 'Track stuck');
      void this.handleTrackEnd(ctx, 'loadFailed');
    });

    player.on('update', (data) => {
      ctx.position = data.state.position;
      ctx.lastUpdate = Date.now();
    });

    player.on('closed', (data: WebSocketClosedEvent) => {
      this.logger.warn(
        { guildId: ctx.guildId, code: data.code, reason: data.reason, byRemote: data.byRemote },
        'Voice WebSocket closed',
      );
      if (ctx.twentyFourSeven && ctx.voiceChannelId && [4014, 4015, 4006].includes(data.code)) {
        void this.reconnect247(ctx);
      }
    });
  }

  private async reconnect247(ctx: GuildPlayerContext): Promise<void> {
    const guild = this.client.guilds.cache.get(ctx.guildId);
    if (!guild || !ctx.voiceChannelId) return;

    const channel = await guild.channels.fetch(ctx.voiceChannelId).catch(() => null);
    if (!channel || !channel.isVoiceBased()) return;

    this.logger.info({ guildId: ctx.guildId }, '24/7 reconnecting to voice channel');
    await this.connectToVoice(guild, channel, ctx.textChannelId ?? channel.id).catch((err) =>
      this.logger.error({ err }, '24/7 reconnect failed'),
    );
  }

  private async handleTrackEnd(
    ctx: GuildPlayerContext,
    reason: TrackEndEvent['reason'],
  ): Promise<void> {
    if (reason === 'replaced' || reason === 'stopped' || reason === 'cleanup') return;

    const ended = ctx.queue.currentTrack;
    const next = ctx.queue.advance();

    if (next) {
      await this.playTrack(ctx, next).catch((err) =>
        this.logger.error({ err, guildId: ctx.guildId }, 'Failed to play next track'),
      );
    } else if (ctx.autoplay && ended) {
      await this.handleAutoplay(ctx, ended).catch((err) =>
        this.logger.error({ err, guildId: ctx.guildId }, 'Autoplay failed'),
      );
    } else {
      ctx.currentTrack = null;
      ctx.paused = false;
      ctx.position = 0;
      if (!ctx.twentyFourSeven) this.scheduleIdleDisconnect(ctx);
    }
  }

  /**
   * Autoplay: search for a related track derived from the ended track's
   * metadata and queue it, avoiding recently played duplicates.
   */
  private async handleAutoplay(ctx: GuildPlayerContext, seed: NoxTrack): Promise<void> {
    const query = `${seed.author} ${seed.title}`;
    const candidates = await this.searchTracks(query, 10).catch(() => []);

    const recent = new Set<string>([
      seed.identifier,
      ...ctx.queue.historyTracks.slice(-20).map((t) => t.identifier),
    ]);

    // Prefer same artist, similar duration; never invent metadata.
    const scored = candidates
      .filter((t) => !recent.has(t.identifier))
      .map((t) => {
        let score = 0;
        if (t.author.toLowerCase() === seed.author.toLowerCase()) score += 3;
        if (Math.abs(t.duration - seed.duration) < 60_000) score += 2;
        if (t.source === seed.source) score += 1;
        return { track: t, score };
      })
      .sort((a, b) => b.score - a.score);

    const best = scored[0]?.track;
    if (!best) return;

    best.requesterId = 'autoplay';
    best.requesterName = 'Autoplay';
    ctx.queue.add(best);
    const next = ctx.queue.advance();
    if (next) await this.playTrack(ctx, next);
  }

  async playTrack(ctx: GuildPlayerContext, track: NoxTrack): Promise<void> {
    if (!ctx.player) throw new Error('Not connected to a voice channel');

    ctx.currentTrack = track;
    ctx.queue.setCurrent(track);
    ctx.paused = false;
    ctx.position = 0;

    await ctx.player.playTrack({
      track: { encoded: track.encoded },
      volume: ctx.volume,
    });

    if (track.requesterId && track.requesterId !== 'autoplay') {
      void this.database.incrementPlayCount(track.requesterId).catch(() => {});
    }
  }

  async pause(ctx: GuildPlayerContext): Promise<void> {
    if (!ctx.player) throw new Error('Not connected to a voice channel');
    await ctx.player.setPaused(true);
    ctx.paused = true;
  }

  async resume(ctx: GuildPlayerContext): Promise<void> {
    if (!ctx.player) throw new Error('Not connected to a voice channel');
    await ctx.player.setPaused(false);
    ctx.paused = false;
  }

  async stop(ctx: GuildPlayerContext): Promise<void> {
    if (!ctx.player) throw new Error('Not connected to a voice channel');
    await ctx.player.stopTrack();
    ctx.queue.reset();
    ctx.currentTrack = null;
    ctx.paused = false;
    ctx.position = 0;
  }

  async skip(ctx: GuildPlayerContext): Promise<void> {
    if (!ctx.player) throw new Error('Not connected to a voice channel');
    await ctx.player.stopTrack();
    const next = ctx.queue.advance();
    if (next) {
      await this.playTrack(ctx, next);
    } else {
      ctx.currentTrack = null;
      ctx.paused = false;
      ctx.position = 0;
    }
  }

  async previous(ctx: GuildPlayerContext): Promise<NoxTrack | null> {
    if (!ctx.player) throw new Error('Not connected to a voice channel');
    const prev = ctx.queue.previous();
    if (!prev) return null;
    await this.playTrack(ctx, prev);
    return prev;
  }

  async seek(ctx: GuildPlayerContext, positionMs: number): Promise<void> {
    if (!ctx.player) throw new Error('Not connected to a voice channel');
    if (!ctx.currentTrack?.isSeekable) throw new Error('This track cannot be seeked');
    await ctx.player.seekTo(positionMs);
    ctx.position = positionMs;
  }

  async setVolume(ctx: GuildPlayerContext, volume: number): Promise<void> {
    if (!ctx.player) throw new Error('Not connected to a voice channel');
    if (volume < 0 || volume > 100) throw new Error('Volume must be between 0 and 100');
    await ctx.player.setGlobalVolume(volume);
    ctx.volume = volume;
  }

  setLoopMode(ctx: GuildPlayerContext, mode: LoopMode): void {
    ctx.loopMode = mode;
    ctx.queue.setLoopMode(mode);
  }

  setAutoplay(ctx: GuildPlayerContext, enabled: boolean): void {
    ctx.autoplay = enabled;
    ctx.queue.setAutoplay(enabled);
  }

  shuffle(ctx: GuildPlayerContext): void {
    ctx.queue.shuffle();
  }

  clear(ctx: GuildPlayerContext): void {
    ctx.queue.clear();
  }

  async disconnect(ctx: GuildPlayerContext): Promise<void> {
    this.cancelIdleDisconnect(ctx.guildId);
    if (ctx.player) {
      await ctx.player.destroy().catch(() => {});
      await this.shoukaku.leaveVoiceChannel(ctx.guildId).catch(() => {});
    }
    this.players.delete(ctx.guildId);
  }

  private scheduleIdleDisconnect(ctx: GuildPlayerContext): void {
    this.cancelIdleDisconnect(ctx.guildId);
    const timer = setTimeout(
      () => {
        const current = this.players.get(ctx.guildId);
        if (
          current &&
          !current.currentTrack &&
          current.queue.size === 0 &&
          !current.twentyFourSeven
        ) {
          void this.disconnect(current);
        }
      },
      5 * 60 * 1000,
    );
    timer.unref?.();
    this.idleTimers.set(ctx.guildId, timer);
  }

  private cancelIdleDisconnect(guildId: string): void {
    const timer = this.idleTimers.get(guildId);
    if (timer) {
      clearTimeout(timer);
      this.idleTimers.delete(guildId);
    }
  }

  /**
   * Search tracks through Lavalink.
   */
  async searchTracks(query: string, limit = 10): Promise<NoxTrack[]> {
    const node = this.shoukaku.getIdealNode();
    if (!node) throw new Error('No Lavalink node available');

    const identifier = /^https?:\/\//.test(query) ? query : `ytsearch:${query}`;
    const result = await node.rest.resolve(identifier);
    if (!result) return [];

    switch (result.loadType) {
      case LoadType.SEARCH:
        return result.data.slice(0, limit).map((t) => convertTrack(t));
      case LoadType.TRACK:
        return [convertTrack(result.data)];
      case LoadType.PLAYLIST:
        return result.data.tracks.slice(0, limit).map((t) => convertTrack(t));
      default:
        return [];
    }
  }

  /**
   * Resolve a URL or query into tracks.
   */
  async resolveTracks(
    input: string,
    limit = 100,
  ): Promise<{ tracks: NoxTrack[]; playlistName?: string }> {
    const node = this.shoukaku.getIdealNode();
    if (!node) throw new Error('No Lavalink node available');

    const identifier = /^https?:\/\//.test(input) ? input : `ytsearch:${input}`;
    const result = await node.rest.resolve(identifier);
    if (!result) return { tracks: [] };

    switch (result.loadType) {
      case LoadType.ERROR:
        throw new Error(result.data.message || 'Failed to load track');
      case LoadType.EMPTY:
        return { tracks: [] };
      case LoadType.TRACK:
        return { tracks: [convertTrack(result.data)] };
      case LoadType.PLAYLIST:
        return {
          tracks: result.data.tracks.slice(0, limit).map((t) => convertTrack(t)),
          playlistName: result.data.info.name,
        };
      case LoadType.SEARCH:
        return { tracks: result.data.slice(0, limit).map((t) => convertTrack(t)) };
      default:
        return { tracks: [] };
    }
  }

  /**
   * Apply a named audio effect using Lavalink filters.
   */
  async applyEffect(ctx: GuildPlayerContext, effect: string): Promise<void> {
    if (!ctx.player) throw new Error('Not connected to a voice channel');
    const player = ctx.player;

    switch (effect) {
      case 'bassboost':
        await player.setEqualizer([
          { band: 0, gain: 0.3 },
          { band: 1, gain: 0.3 },
          { band: 2, gain: 0.2 },
        ]);
        break;
      case 'nightcore':
        await player.setTimescale({ speed: 1.25, pitch: 1.25, rate: 1 });
        break;
      case 'vaporwave':
        await player.setTimescale({ speed: 0.8, pitch: 0.8, rate: 1 });
        break;
      case 'karaoke':
        await player.setKaraoke({ level: 1.0, monoLevel: 1.0, filterBand: 220, filterWidth: 100 });
        break;
      case '8d':
        await player.setRotation({ rotationHz: 0.2 });
        break;
      case 'tremolo':
        await player.setTremolo({ frequency: 4, depth: 0.8 });
        break;
      case 'vibrato':
        await player.setVibrato({ frequency: 2, depth: 0.5 });
        break;
      case 'rotation':
        await player.setRotation({ rotationHz: 0.1 });
        break;
      case 'lowpass':
        await player.setLowPass({ smoothing: 20 });
        break;
      case 'clear':
        await player.clearFilters();
        break;
      default:
        throw new Error(`Unknown effect: ${effect}`);
    }
  }

  async setEqualizer(
    ctx: GuildPlayerContext,
    bands: { band: number; gain: number }[],
  ): Promise<void> {
    if (!ctx.player) throw new Error('Not connected to a voice channel');
    await ctx.player.setEqualizer(bands);
  }

  getPlayer(guildId: string): GuildPlayerContext | undefined {
    return this.players.get(guildId);
  }

  getAllPlayers(): GuildPlayerContext[] {
    return Array.from(this.players.values());
  }

  async shutdown(): Promise<void> {
    this.logger.info('Shutting down all music players');
    for (const timer of this.idleTimers.values()) clearTimeout(timer);
    this.idleTimers.clear();

    await Promise.allSettled(
      Array.from(this.players.values()).map((ctx) =>
        this.disconnect(ctx).catch((err) => this.logger.error({ err }, 'Disconnect failed')),
      ),
    );
    this.players.clear();
  }
}
