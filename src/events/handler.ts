import { MessageFlags } from 'discord.js';
import type {
  ButtonInteraction,
  Client,
  GuildMember,
  ModalSubmitInteraction,
  StringSelectMenuInteraction,
  VoiceState,
} from 'discord.js';
import type { MusicManager } from '../services/music-manager.js';
import type { PermissionManager } from '../services/permission-manager.js';
import type { DatabaseService } from '../services/database/index.js';
import type { Logger } from '../config/logger.js';

/**
 * Handles Discord gateway events and component interactions
 * (buttons, select menus, modals, voice state updates).
 */
export class EventHandler {
  constructor(
    private client: Client,
    private music: MusicManager,
    private permissions: PermissionManager,
    private database: DatabaseService,
    private logger: Logger,
  ) {}

  register(): void {
    this.client.on('voiceStateUpdate', (oldState, newState) => {
      void this.handleVoiceStateUpdate(oldState, newState);
    });
    this.client.on('error', (error) => {
      this.logger.error({ err: error }, 'Discord client error');
    });
    this.client.on('warn', (message) => {
      this.logger.warn({ message }, 'Discord client warning');
    });
  }

  async handleButton(interaction: ButtonInteraction): Promise<void> {
    if (!interaction.guildId || !interaction.guild) return;

    const member =
      interaction.member && 'permissions' in interaction.member
        ? (interaction.member as GuildMember)
        : await interaction.guild.members.fetch(interaction.user.id);

    const playerCtx = this.music.getPlayer(interaction.guildId);
    if (!playerCtx) {
      await interaction.reply({
        content: 'No active music session in this server.',
        flags: MessageFlags.Ephemeral,
      });
      return;
    }

    const customId = interaction.customId;
    const needsDj = !customId.endsWith(':favorite') && !customId.endsWith(':queue');

    if (needsDj) {
      const canControl = await this.permissions.canControlPlayback(member);
      if (!canControl) {
        await interaction.reply({
          content: 'You need DJ permissions to control playback.',
          flags: MessageFlags.Ephemeral,
        });
        return;
      }
    }

    try {
      switch (customId) {
        case 'nox:player:previous': {
          const track = await this.music.previous(playerCtx);
          await interaction.reply({
            content: track
              ? `Playing previous track: **${track.title}**`
              : 'No previous track available.',
            flags: MessageFlags.Ephemeral,
          });
          break;
        }
        case 'nox:player:pause': {
          if (playerCtx.paused) {
            await this.music.resume(playerCtx);
          } else {
            await this.music.pause(playerCtx);
          }
          await interaction.reply({
            content: playerCtx.paused ? 'Paused playback.' : 'Resumed playback.',
            flags: MessageFlags.Ephemeral,
          });
          break;
        }
        case 'nox:player:skip': {
          await this.music.skip(playerCtx);
          await interaction.reply({
            content: 'Skipped the current track.',
            flags: MessageFlags.Ephemeral,
          });
          break;
        }
        case 'nox:player:stop': {
          await this.music.stop(playerCtx);
          await interaction.reply({
            content: 'Stopped playback and cleared the queue.',
            flags: MessageFlags.Ephemeral,
          });
          break;
        }
        case 'nox:player:loop': {
          const next =
            playerCtx.loopMode === 'off'
              ? 'track'
              : playerCtx.loopMode === 'track'
                ? 'queue'
                : 'off';
          this.music.setLoopMode(playerCtx, next);
          await interaction.reply({
            content: `Loop mode: **${next}**`,
            flags: MessageFlags.Ephemeral,
          });
          break;
        }
        case 'nox:player:shuffle': {
          this.music.shuffle(playerCtx);
          await interaction.reply({ content: 'Queue shuffled.', flags: MessageFlags.Ephemeral });
          break;
        }
        case 'nox:player:favorite': {
          const track = playerCtx.currentTrack;
          if (!track) {
            await interaction.reply({
              content: 'No track to favorite.',
              flags: MessageFlags.Ephemeral,
            });
            return;
          }
          await this.database
            .upsertUser(interaction.user.id, interaction.user.username)
            .catch(() => {});
          await this.database.addFavorite({
            userId: interaction.user.id,
            trackId: track.identifier,
            title: track.title,
            author: track.author,
            duration: track.duration,
            source: track.source,
            uri: track.uri ?? null,
            artworkUrl: track.artworkUrl ?? null,
          });
          await interaction.reply({
            content: `Added **${track.title}** to your favorites.`,
            flags: MessageFlags.Ephemeral,
          });
          break;
        }
        case 'nox:player:queue': {
          const upcoming = playerCtx.queue.upcoming;
          const preview = upcoming
            .slice(0, 10)
            .map((t, i) => `**${i + 1}.** ${t.title} — ${t.author}`)
            .join('\n');
          await interaction.reply({
            content: upcoming.length
              ? `**Upcoming (${upcoming.length}):**\n${preview}${upcoming.length > 10 ? '\n…' : ''}`
              : 'The queue is empty.',
            flags: MessageFlags.Ephemeral,
          });
          break;
        }
        default:
          await interaction.reply({ content: 'Unknown action.', flags: MessageFlags.Ephemeral });
      }
    } catch (err) {
      this.logger.error({ err, customId }, 'Button interaction failed');
      if (!interaction.replied) {
        await interaction.reply({
          content: 'Something went wrong while processing that action.',
          flags: MessageFlags.Ephemeral,
        });
      }
    }
  }

  async handleSelectMenu(interaction: StringSelectMenuInteraction): Promise<void> {
    if (!interaction.guildId || !interaction.guild) return;

    const member =
      interaction.member && 'permissions' in interaction.member
        ? (interaction.member as GuildMember)
        : await interaction.guild.members.fetch(interaction.user.id);

    const playerCtx = this.music.getPlayer(interaction.guildId);
    if (!playerCtx) {
      await interaction.reply({
        content: 'No active music session.',
        flags: MessageFlags.Ephemeral,
      });
      return;
    }

    if (interaction.customId === 'nox:player:effects') {
      const canControl = await this.permissions.canControlPlayback(member);
      if (!canControl) {
        await interaction.reply({
          content: 'You need DJ permissions to change audio effects.',
          flags: MessageFlags.Ephemeral,
        });
        return;
      }

      const effect = interaction.values[0];
      if (!effect) return;

      try {
        await this.music.applyEffect(playerCtx, effect);
        await interaction.reply({
          content: `Applied effect: **${effect}**.`,
          flags: MessageFlags.Ephemeral,
        });
      } catch (err) {
        this.logger.error({ err, effect }, 'Failed to apply effect');
        await interaction.reply({
          content: `Failed to apply effect: ${(err as Error).message}`,
          flags: MessageFlags.Ephemeral,
        });
      }
      return;
    }

    await interaction.reply({ content: 'Unknown select menu.', flags: MessageFlags.Ephemeral });
  }

  async handleModal(interaction: ModalSubmitInteraction): Promise<void> {
    await interaction.reply({
      content: 'This modal has no handler.',
      flags: MessageFlags.Ephemeral,
    });
  }

  private async handleVoiceStateUpdate(oldState: VoiceState, newState: VoiceState): Promise<void> {
    const botId = this.client.user?.id;
    if (!botId) return;

    // Only react to the bot's own voice state
    if (newState.id !== botId) return;

    const guildId = newState.guild.id;
    const playerCtx = this.music.getPlayer(guildId);
    if (!playerCtx || !playerCtx.twentyFourSeven) return;

    // Bot was disconnected from voice: attempt reconnect for 24/7 guilds
    if (oldState.channelId && !newState.channelId) {
      const targetChannelId = playerCtx.voiceChannelId ?? oldState.channelId;
      this.logger.info(
        { guildId, targetChannelId },
        '24/7 reconnect attempt after voice disconnect',
      );

      const channel = await newState.guild.channels.fetch(targetChannelId).catch(() => null);
      if (channel && channel.isVoiceBased()) {
        await this.music
          .connectToVoice(newState.guild, channel, playerCtx.textChannelId ?? channel.id)
          .catch((err) => this.logger.error({ err, guildId }, '24/7 reconnect failed'));
      }
    }
  }
}
