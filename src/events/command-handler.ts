import { MessageFlags } from 'discord.js';
import type { ChatInputCommandInteraction, Client, GuildMember } from 'discord.js';
import type { CommandRegistry, CommandContext } from '../commands/registry.js';
import type { MusicManager } from '../services/music-manager.js';
import type { PermissionManager } from '../services/permission-manager.js';
import type { DatabaseService } from '../services/database/index.js';
import type { MemoryService } from '../services/memory/index.js';
import type { Logger } from '../config/logger.js';
import type { RateLimiter } from '../services/rate-limiter.js';
import { EMOJIS } from '../config/constants.js';

export class CommandHandler {
  constructor(
    private registry: CommandRegistry,
    private client: Client,
    private music: MusicManager,
    private permissions: PermissionManager,
    private database: DatabaseService,
    private memory: MemoryService,
    private logger: Logger,
    private rateLimiter: RateLimiter,
  ) {}

  async handle(interaction: ChatInputCommandInteraction): Promise<void> {
    if (!interaction.inGuild() || !interaction.guild) {
      await interaction.reply({
        content: `${EMOJIS.CROSS} NØX Music commands can only be used in servers.`,
        flags: MessageFlags.Ephemeral,
      });
      return;
    }

    const command = this.registry.get(interaction.commandName);
    if (!command) {
      this.logger.warn({ command: interaction.commandName }, 'Unknown command');
      return;
    }

    try {
      // Resolve the invoking member
      const member =
        interaction.member instanceof Object && 'permissions' in interaction.member
          ? (interaction.member as GuildMember)
          : await interaction.guild.members.fetch(interaction.user.id);

      // Distributed rate limit (Redis) followed by per-command cooldown
      const rate = await this.rateLimiter.consume(`cmd:${interaction.user.id}`);
      if (!rate.allowed) {
        await interaction.reply({
          content: `${EMOJIS.CLOCK} You are sending commands too quickly. Retry in **${Math.ceil(rate.retryAfterMs / 1000)}s**.`,
          flags: MessageFlags.Ephemeral,
        });
        return;
      }

      const remaining = this.registry.checkCooldown(command.name, interaction.user.id);
      if (remaining > 0) {
        await interaction.reply({
          content: `${EMOJIS.CLOCK} Slow down! Try again in **${remaining}s**.`,
          flags: MessageFlags.Ephemeral,
        });
        return;
      }

      // Command-level permission gate
      if (command.permission && command.permission !== 'user') {
        const result = await this.permissions.check(member, command.permission);
        if (!result.allowed) {
          await interaction.reply({
            content: `${EMOJIS.CROSS} ${result.reason ?? 'You lack permission to use this command.'}`,
            flags: MessageFlags.Ephemeral,
          });
          return;
        }
      }

      const ctx: CommandContext = {
        interaction,
        client: this.client,
        music: this.music,
        permissions: this.permissions,
        database: this.database,
        memory: this.memory,
        logger: this.logger,
        member,
      };

      await command.execute(ctx);
    } catch (err) {
      this.logger.error(
        { err, command: interaction.commandName, guildId: interaction.guildId },
        'Command execution failed',
      );

      const message = `${EMOJIS.CROSS} Something went wrong while running this command.`;
      try {
        if (interaction.deferred || interaction.replied) {
          await interaction.followUp({ content: message, flags: MessageFlags.Ephemeral });
        } else {
          await interaction.reply({ content: message, flags: MessageFlags.Ephemeral });
        }
      } catch {
        // Interaction may have expired; nothing else to do
      }
    }
  }
}
