import { PrismaClient } from '@prisma/client';
import type { Env } from '../../config/env.js';

const globalForPrisma = globalThis as unknown as {
  prisma: PrismaClient | undefined;
};

export const prisma =
  globalForPrisma.prisma ??
  new PrismaClient({
    log: [
      { level: 'query', emit: 'event' },
      { level: 'error', emit: 'event' },
      { level: 'warn', emit: 'event' },
      { level: 'info', emit: 'event' },
    ],
  });

if (process.env.NODE_ENV !== 'production') {
  globalForPrisma.prisma = prisma;
}

export class DatabaseService {
  private client: PrismaClient;

  constructor(_env: Env) {
    this.client = prisma;
  }

  get clientInstance(): PrismaClient {
    return this.client;
  }

  async healthCheck(): Promise<boolean> {
    try {
      await this.client.$queryRaw`SELECT 1`;
      return true;
    } catch {
      return false;
    }
  }

  async connect(): Promise<void> {
    await this.client.$connect();
  }

  async disconnect(): Promise<void> {
    await this.client.$disconnect();
  }

  // --------------------------------------------------------
  // Guild settings
  // --------------------------------------------------------
  async upsertGuildSettings(
    guildId: string,
    data: {
      name?: string;
      djRoleId?: string | null;
      requestChannelId?: string | null;
      announcementChannelId?: string | null;
      voiceChannelId?: string | null;
      playerMessageId?: string | null;
      volume?: number;
      defaultLoopMode?: string;
      autoplayEnabled?: boolean;
      twentyFourSeven?: boolean;
      maxVolume?: number;
      maxQueueSize?: number;
    },
  ) {
    return this.client.guild.upsert({
      where: { id: guildId },
      create: { id: guildId, ...data },
      update: data,
    });
  }

  async getGuildSettings(guildId: string) {
    return this.client.guild.findUnique({
      where: { id: guildId },
      include: {
        djSettings: true,
        allowedChannels: true,
        blockedChannels: true,
      },
    });
  }

  async deleteGuildSettings(guildId: string) {
    return this.client.guild.delete({
      where: { id: guildId },
    });
  }

  // --------------------------------------------------------
  // User
  // --------------------------------------------------------
  async upsertUser(userId: string, username?: string) {
    return this.client.user.upsert({
      where: { id: userId },
      create: { id: userId, username },
      update: { username },
    });
  }

  async incrementPlayCount(userId: string) {
    return this.client.user.update({
      where: { id: userId },
      data: { playCount: { increment: 1 }, lastSeenAt: new Date() },
    });
  }

  // --------------------------------------------------------
  // Playlist
  // --------------------------------------------------------
  async createPlaylist(data: {
    name: string;
    description?: string | null;
    ownerId: string;
    guildId?: string | null;
    isPublic?: boolean;
  }) {
    return this.client.playlist.create({ data });
  }

  async deletePlaylist(id: string) {
    return this.client.playlist.delete({ where: { id } });
  }

  async getPlaylist(id: string) {
    return this.client.playlist.findUnique({
      where: { id },
      include: { tracks: { orderBy: { position: 'asc' } } },
    });
  }

  async getPlaylistsByOwner(ownerId: string) {
    return this.client.playlist.findMany({
      where: { ownerId },
      orderBy: { createdAt: 'desc' },
    });
  }

  async getPlaylistsByGuild(guildId: string) {
    return this.client.playlist.findMany({
      where: { guildId },
      orderBy: { createdAt: 'desc' },
    });
  }

  async addTrackToPlaylist(data: {
    playlistId: string;
    trackId: string;
    title: string;
    author: string;
    duration: number;
    uri?: string | null;
    artworkUrl?: string | null;
    source: string;
    position: number;
  }) {
    return this.client.playlistTrack.create({ data });
  }

  async removeTrackFromPlaylist(id: string) {
    return this.client.playlistTrack.delete({ where: { id } });
  }

  // --------------------------------------------------------
  // Favorites
  // --------------------------------------------------------
  async addFavorite(data: {
    userId: string;
    trackId: string;
    title: string;
    author: string;
    duration: number;
    source: string;
    uri?: string | null;
    artworkUrl?: string | null;
  }) {
    return this.client.favoriteTrack.upsert({
      where: { userId_trackId: { userId: data.userId, trackId: data.trackId } },
      create: data,
      update: data,
    });
  }

  async removeFavorite(userId: string, trackId: string) {
    return this.client.favoriteTrack.delete({
      where: { userId_trackId: { userId, trackId } },
    });
  }

  async getFavorites(userId: string) {
    return this.client.favoriteTrack.findMany({
      where: { userId },
      orderBy: { createdAt: 'desc' },
    });
  }

  // --------------------------------------------------------
  // Audit log
  // --------------------------------------------------------
  async createAudit(data: {
    guildId: string;
    userId?: string | null;
    action: string;
    details?: string | null;
  }) {
    return this.client.auditLog.create({ data });
  }

  // --------------------------------------------------------
  // Stats
  // --------------------------------------------------------
  async createServerStat(data: {
    guildId: string;
    guildName?: string | null;
    players?: number;
    queueLength?: number;
    plays?: number;
    uptime?: number;
  }) {
    return this.client.serverStat.create({ data });
  }
}
