import type { GuildMember } from 'discord.js';
import { PermissionFlagsBits } from 'discord.js';
import type { PermissionLevel } from '../config/constants.js';
import type { DatabaseService } from '../services/database/index.js';
import type { MemoryService } from '../services/memory/index.js';

export class PermissionManager {
  constructor(
    private database: DatabaseService,
    private memory: MemoryService,
  ) {}

  /**
   * Resolve the permission level of a member in a guild.
   */
  async getPermissionLevel(member: GuildMember): Promise<PermissionLevel> {
    // Bot owner (configured via env or hardcoded owner ID list)
    if (this.isBotOwner(member.id)) {
      return 'owner';
    }

    // Guild owner is always admin
    if (member.guild.ownerId === member.id) {
      return 'admin';
    }

    // Discord Administrator
    if (member.permissions.has(PermissionFlagsBits.Administrator)) {
      return 'admin';
    }

    // Check configured DJ role
    const settings = await this.getGuildDjSettings(member.guild.id);
    if (settings && member.roles.cache.has(settings)) {
      return 'dj';
    }

    // Manage Guild permission -> bot admin
    if (member.permissions.has(PermissionFlagsBits.ManageGuild)) {
      return 'botadmin';
    }

    return 'user';
  }

  private isBotOwner(userId: string): boolean {
    const ownerIds = (process.env.BOT_OWNER_IDS ?? '')
      .split(',')
      .map((s) => s.trim())
      .filter(Boolean);
    return ownerIds.includes(userId);
  }

  /**
   * Cache the DJ role ID for a guild.
   */
  async getGuildDjSettings(guildId: string): Promise<string | null> {
    const cacheKey = `guild:dj:${guildId}`;
    const cached = await this.memory.get<string>(cacheKey);
    if (cached) return cached;

    const settings = await this.database.getGuildSettings(guildId);
    const djRoleId = settings?.djRoleId ?? null;

    if (djRoleId) {
      await this.memory.set(cacheKey, djRoleId, 300); // 5 min cache
    }

    return djRoleId;
  }

  async invalidateGuildCache(guildId: string): Promise<void> {
    await this.memory.del(`guild:dj:${guildId}`);
  }

  /**
   * Check if a member has the required permission level.
   */
  async check(
    member: GuildMember,
    required: PermissionLevel,
  ): Promise<{ allowed: boolean; level: PermissionLevel; reason?: string }> {
    const level = await this.getPermissionLevel(member);

    const hierarchy: Record<PermissionLevel, number> = {
      owner: 100,
      botadmin: 80,
      admin: 60,
      dj: 40,
      user: 0,
    };

    const allowed = hierarchy[level] >= hierarchy[required];

    return {
      allowed,
      level,
      reason: allowed
        ? undefined
        : `This command requires ${required} permissions (you have ${level})`,
    };
  }

  /**
   * Check if a user can control playback in a guild.
   */
  async canControlPlayback(member: GuildMember): Promise<boolean> {
    const result = await this.check(member, 'dj');
    if (result.allowed) return true;

    // Allow if user is alone in the voice channel
    const voiceChannel = member.voice.channel;
    if (voiceChannel) {
      const nonBotMembers = voiceChannel.members.filter((m) => !m.user.bot);
      if (nonBotMembers.size <= 1) return true;
    }

    return false;
  }

  /**
   * Check if a user can change server settings.
   */
  async canManageSettings(member: GuildMember): Promise<boolean> {
    const result = await this.check(member, 'admin');
    return result.allowed;
  }
}
