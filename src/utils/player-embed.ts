import type { Client, GuildTextBasedChannel } from 'discord.js';
import {
  ActionRowBuilder,
  ButtonBuilder,
  ButtonStyle,
  StringSelectMenuBuilder,
  EmbedBuilder,
} from 'discord.js';
import type { NoxTrack } from '../types/music.js';
import { EMOJIS, COLORS } from '../config/constants.js';

export class PlayerEmbedBuilder {
  private client: Client;

  constructor(client: Client) {
    this.client = client;
  }

  /**
   * Build the now-playing embed.
   */
  buildEmbed(
    track: NoxTrack | null,
    ctx: {
      queueLength: number;
      volume: number;
      loop: string;
      autoplay: boolean;
      paused: boolean;
      duration: number;
      position: number;
    },
  ): EmbedBuilder {
    const embed = new EmbedBuilder().setColor(COLORS.PRIMARY).setTimestamp();

    if (!track) {
      return embed
        .setTitle('NØX Music — Now Playing')
        .setDescription(`No track currently playing.\n\nUse **/play** to add music to the queue.`)
        .setFooter({ text: 'NØX Music • Premium Audio Experience' });
    }

    const durationMs = track.duration;
    const positionMs = Math.min(ctx.position, durationMs);
    const durationStr = this.formatDuration(durationMs);
    const positionStr = this.formatDuration(positionMs);
    const percentage = durationMs > 0 ? Math.round((positionMs / durationMs) * 100) : 0;
    const progressBar = this.renderProgressBar(percentage);

    const volumeEmoji =
      ctx.volume === 0 ? EMOJIS.MUTED : ctx.volume < 30 ? EMOJIS.SPEAKER : EMOJIS.VOLUME;

    const title = track.title.length > 120 ? track.title.slice(0, 117) + '...' : track.title;

    embed
      .setTitle('NØX Music — Now Playing')
      .setURL(track.uri ?? null)
      .setDescription(`${EMOJIS.NOTE} **${title}**`)
      .addFields(
        {
          name: 'Artist',
          value: track.author.length > 80 ? track.author.slice(0, 77) + '...' : track.author,
          inline: true,
        },
        {
          name: 'Duration',
          value: `${positionStr} / ${durationStr}`,
          inline: true,
        },
        {
          name: 'Progress',
          value: progressBar,
          inline: false,
        },
        {
          name: 'Requested by',
          value: track.requesterId ? `<@${track.requesterId}>` : 'Unknown',
          inline: true,
        },
        {
          name: 'Volume',
          value: `${volumeEmoji} ${Math.round(ctx.volume)}%`,
          inline: true,
        },
        {
          name: 'Queue',
          value: `${ctx.queueLength} upcoming${ctx.queueLength > 0 ? '' : ''}`,
          inline: true,
        },
        {
          name: 'Loop',
          value: ctx.loop,
          inline: true,
        },
        {
          name: 'Autoplay',
          value: ctx.autoplay ? 'Enabled' : 'Disabled',
          inline: true,
        },
        {
          name: 'Status',
          value: ctx.paused ? 'Paused' : 'Playing',
          inline: true,
        },
      );

    if (track.artworkUrl) {
      embed.setThumbnail(track.artworkUrl);
    }

    embed.setFooter({
      text: 'NØX Music • Premium Audio Experience',
      iconURL: this.client.user?.displayAvatarURL() ?? undefined,
    });

    return embed;
  }

  /**
   * Build the action button row.
   */
  buildButtons(ctx: {
    canPrevious: boolean;
    paused: boolean;
    canSkip: boolean;
    canStop: boolean;
    loop: 'off' | 'track' | 'queue';
    canShuffle: boolean;
    canFavorite: boolean;
  }): ActionRowBuilder<ButtonBuilder>[] {
    const previous = new ButtonBuilder()
      .setCustomId('nox:player:previous')
      .setLabel('Previous')
      .setEmoji(EMOJIS.PREVIOUS)
      .setStyle(ButtonStyle.Secondary)
      .setDisabled(!ctx.canPrevious);

    const pauseResume = new ButtonBuilder()
      .setCustomId('nox:player:pause')
      .setLabel(ctx.paused ? 'Resume' : 'Pause')
      .setEmoji(ctx.paused ? EMOJIS.PLAY : EMOJIS.PAUSE)
      .setStyle(ButtonStyle.Primary);

    const skip = new ButtonBuilder()
      .setCustomId('nox:player:skip')
      .setLabel('Skip')
      .setEmoji(EMOJIS.SKIP)
      .setStyle(ButtonStyle.Primary)
      .setDisabled(!ctx.canSkip);

    const stop = new ButtonBuilder()
      .setCustomId('nox:player:stop')
      .setLabel('Stop')
      .setEmoji(EMOJIS.STOP)
      .setStyle(ButtonStyle.Danger)
      .setDisabled(!ctx.canStop);

    const loop = new ButtonBuilder()
      .setCustomId('nox:player:loop')
      .setLabel('Loop')
      .setEmoji(
        ctx.loop === 'off' ? EMOJIS.LOOP : ctx.loop === 'track' ? EMOJIS.LOOP_ONE : EMOJIS.LOOP,
      )
      .setStyle(ButtonStyle.Secondary);

    const shuffle = new ButtonBuilder()
      .setCustomId('nox:player:shuffle')
      .setLabel('Shuffle')
      .setEmoji(EMOJIS.SHUFFLE)
      .setStyle(ButtonStyle.Secondary)
      .setDisabled(!ctx.canShuffle);

    const favorite = new ButtonBuilder()
      .setCustomId('nox:player:favorite')
      .setLabel('Favorite')
      .setEmoji(EMOJIS.FAVORITE)
      .setStyle(ButtonStyle.Success)
      .setDisabled(!ctx.canFavorite);

    const queue = new ButtonBuilder()
      .setCustomId('nox:player:queue')
      .setLabel('Queue')
      .setEmoji(EMOJIS.QUEUE)
      .setStyle(ButtonStyle.Secondary);

    return [
      new ActionRowBuilder<ButtonBuilder>().addComponents(previous, pauseResume, skip, stop),
      new ActionRowBuilder<ButtonBuilder>().addComponents(loop, shuffle, favorite, queue),
    ];
  }

  /**
   * Build the select menu for audio effects.
   */
  buildEffectsMenu(): ActionRowBuilder<StringSelectMenuBuilder>[] {
    const effects = [
      { label: 'Bass Boost', value: 'bassboost', emoji: '🔊' },
      { label: 'Nightcore', value: 'nightcore', emoji: '⚡' },
      { label: 'Vaporwave', value: 'vaporwave', emoji: '🌊' },
      { label: 'Karaoke', value: 'karaoke', emoji: '🎤' },
      { label: '8D Audio', value: '8d', emoji: '🌀' },
      { label: 'Tremolo', value: 'tremolo', emoji: '🌪️' },
      { label: 'Vibrato', value: 'vibrato', emoji: '🎶' },
      { label: 'Rotation', value: 'rotation', emoji: '🔄' },
      { label: 'Low Pass', value: 'lowpass', emoji: '🔇' },
      { label: 'Clear Effects', value: 'clear', emoji: '🧹' },
    ];

    const menu = new StringSelectMenuBuilder()
      .setCustomId('nox:player:effects')
      .setPlaceholder('Select an audio effect')
      .addOptions(
        effects.map((e) => ({
          label: e.label,
          value: e.value,
          emoji: e.emoji,
          description: `Apply ${e.label} effect`,
        })),
      );

    return [new ActionRowBuilder<StringSelectMenuBuilder>().addComponents(menu)];
  }

  /**
   * Format duration in ms to MM:SS or HH:MM:SS.
   */
  private formatDuration(ms: number): string {
    if (ms <= 0) return '0:00';
    const totalSeconds = Math.floor(ms / 1000);
    const h = Math.floor(totalSeconds / 3600);
    const m = Math.floor((totalSeconds % 3600) / 60);
    const s = totalSeconds % 60;
    if (h > 0) {
      return `${h}:${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
    }
    return `${m}:${String(s).padStart(2, '0')}`;
  }

  /**
   * Render a visual progress bar.
   */
  private renderProgressBar(percentage: number, length = 14): string {
    const filled = Math.round((percentage / 100) * length);
    const empty = length - filled;
    return `▬`.repeat(filled) + '🔘' + '▬'.repeat(empty);
  }

  /**
   * Send or update the player message in a channel.
   */
  async sendOrUpdate(
    channel: GuildTextBasedChannel,
    embed: EmbedBuilder,
    buttons: ActionRowBuilder<ButtonBuilder>[],
    selectMenu: ActionRowBuilder<StringSelectMenuBuilder>[],
    existingMessageId: string | null,
  ): Promise<string | null> {
    const components = [...buttons, ...selectMenu];

    if (existingMessageId) {
      try {
        const existing = await channel.messages.fetch(existingMessageId);
        await existing.edit({ embeds: [embed], components });
        return existingMessageId;
      } catch {
        // Message deleted, send new
      }
    }

    const sent = await channel.send({ embeds: [embed], components });
    return sent.id;
  }
}
