import { EmbedBuilder } from 'discord.js';
import type { SlashCommand } from '../registry.js';
import { EMOJIS, COLORS } from '../../config/constants.js';
import { PlayerEmbedBuilder } from '../../utils/player-embed.js';
import { formatDuration, parseTimestamp } from '../../utils/format.js';

export const playbackCommands: SlashCommand[] = [
  {
    name: 'play',
    description: 'Search for or play music from a query or URL.',
    category: 'playback',
    permission: 'user',
    cooldown: 3,
    options: [
      {
        name: 'query',
        description: 'Search query or URL (YouTube, SoundCloud, Spotify, direct audio).',
        type: 'string',
        required: true,
      },
    ],
    async execute(ctx) {
      const { interaction, music, member } = ctx;

      await interaction.deferReply();

      const query = interaction.options.getString('query', true);

      const voiceChannel = member.voice.channel;
      if (!voiceChannel) {
        await interaction.editReply({
          content: `${EMOJIS.CROSS} You must be in a voice channel to play music.`,
        });
        return;
      }

      let tracks;
      let playlistName: string | undefined;
      try {
        const result = await music.resolveTracks(query, 100);
        tracks = result.tracks;
        playlistName = result.playlistName;
      } catch (err) {
        await interaction.editReply({
          content: `${EMOJIS.CROSS} Failed to load track: ${(err as Error).message}`,
        });
        return;
      }

      if (!tracks || tracks.length === 0) {
        await interaction.editReply({
          content: `${EMOJIS.CROSS} No tracks found for: **${query}**`,
        });
        return;
      }

      const playerCtx = await music.getOrCreatePlayer(interaction.guildId!);

      if (!playerCtx.player) {
        try {
          await music.connectToVoice(interaction.guild!, voiceChannel, interaction.channelId);
        } catch {
          await interaction.editReply({
            content: `${EMOJIS.CROSS} Failed to connect to voice channel.`,
          });
          return;
        }
      }

      const requester = { id: member.id, name: member.user.username };
      for (const t of tracks) {
        t.requesterId = requester.id;
        t.requesterName = requester.name;
      }

      const added = playerCtx.queue.addMany(tracks);
      if (added === 0) {
        await interaction.editReply({
          content: `${EMOJIS.WARNING} Queue is full.`,
        });
        return;
      }

      const wasIdle = !playerCtx.currentTrack;
      if (wasIdle) {
        const next = playerCtx.queue.advance();
        if (next) {
          await music.playTrack(playerCtx, next);
        }
      }

      if (tracks.length > 1) {
        const embed = new EmbedBuilder()
          .setColor(COLORS.SUCCESS)
          .setTitle(`${EMOJIS.QUEUE} Playlist Added`)
          .setDescription(
            `Added **${added}** track(s)${playlistName ? ` from **${playlistName}**` : ''} to the queue.`,
          )
          .addFields(
            { name: 'Requested by', value: `<@${member.id}>`, inline: true },
            { name: 'Queue size', value: `${playerCtx.queue.size}`, inline: true },
          )
          .setFooter({ text: 'NØX Music • Premium Audio Experience' });

        await interaction.editReply({ embeds: [embed] });
      } else {
        const track = tracks[0]!;
        const embed = new EmbedBuilder()
          .setColor(COLORS.SUCCESS)
          .setTitle(`${EMOJIS.MUSIC} Added to Queue`)
          .setDescription(`**[${track.title}](${track.uri ?? ''})**`)
          .addFields(
            { name: 'Artist', value: track.author || 'Unknown', inline: true },
            { name: 'Duration', value: formatDuration(track.duration), inline: true },
            {
              name: 'Position',
              value: wasIdle ? 'Now playing' : `#${playerCtx.queue.size}`,
              inline: true,
            },
          )
          .setFooter({ text: 'NØX Music • Premium Audio Experience' });

        if (track.artworkUrl) embed.setThumbnail(track.artworkUrl);

        await interaction.editReply({ embeds: [embed] });
      }

      if (wasIdle) {
        await updatePlayerMessage(ctx, playerCtx);
      }
    },
  },

  {
    name: 'skip',
    description: 'Skip the current track.',
    category: 'playback',
    permission: 'user',
    cooldown: 2,
    async execute(ctx) {
      const { interaction, music, permissions, member } = ctx;
      await interaction.deferReply();

      const playerCtx = music.getPlayer(interaction.guildId!);
      if (!playerCtx || !playerCtx.currentTrack) {
        await interaction.editReply({ content: `${EMOJIS.CROSS} No track is currently playing.` });
        return;
      }

      if (!(await permissions.canControlPlayback(member))) {
        await interaction.editReply({
          content: `${EMOJIS.CROSS} You need DJ permissions to skip tracks.`,
        });
        return;
      }

      const skipped = playerCtx.currentTrack;
      await music.skip(playerCtx);

      await interaction.editReply({
        content: `${EMOJIS.SKIP} Skipped **${skipped.title}**.`,
      });
    },
  },

  {
    name: 'previous',
    description: 'Play the previous track from history.',
    category: 'playback',
    permission: 'user',
    cooldown: 2,
    async execute(ctx) {
      const { interaction, music, permissions, member } = ctx;
      await interaction.deferReply();

      const playerCtx = music.getPlayer(interaction.guildId!);
      if (!playerCtx) {
        await interaction.editReply({ content: `${EMOJIS.CROSS} No active music session.` });
        return;
      }

      if (!(await permissions.canControlPlayback(member))) {
        await interaction.editReply({ content: `${EMOJIS.CROSS} You need DJ permissions.` });
        return;
      }

      const track = await music.previous(playerCtx);
      if (!track) {
        await interaction.editReply({ content: `${EMOJIS.CROSS} No previous track available.` });
        return;
      }

      await interaction.editReply({
        content: `${EMOJIS.PREVIOUS} Now playing **${track.title}**.`,
      });
      await updatePlayerMessage(ctx, playerCtx);
    },
  },

  {
    name: 'pause',
    description: 'Pause current playback.',
    category: 'playback',
    permission: 'user',
    cooldown: 2,
    async execute(ctx) {
      const { interaction, music, permissions, member } = ctx;
      await interaction.deferReply();

      const playerCtx = music.getPlayer(interaction.guildId!);
      if (!playerCtx || !playerCtx.currentTrack) {
        await interaction.editReply({ content: `${EMOJIS.CROSS} No track is playing.` });
        return;
      }
      if (!(await permissions.canControlPlayback(member))) {
        await interaction.editReply({ content: `${EMOJIS.CROSS} You need DJ permissions.` });
        return;
      }

      await music.pause(playerCtx);
      await interaction.editReply({ content: `${EMOJIS.PAUSE} Playback paused.` });
      await updatePlayerMessage(ctx, playerCtx);
    },
  },

  {
    name: 'resume',
    description: 'Resume playback.',
    category: 'playback',
    permission: 'user',
    cooldown: 2,
    async execute(ctx) {
      const { interaction, music, permissions, member } = ctx;
      await interaction.deferReply();

      const playerCtx = music.getPlayer(interaction.guildId!);
      if (!playerCtx || !playerCtx.currentTrack) {
        await interaction.editReply({ content: `${EMOJIS.CROSS} No track is playing.` });
        return;
      }
      if (!(await permissions.canControlPlayback(member))) {
        await interaction.editReply({ content: `${EMOJIS.CROSS} You need DJ permissions.` });
        return;
      }

      await music.resume(playerCtx);
      await interaction.editReply({ content: `${EMOJIS.PLAY} Playback resumed.` });
      await updatePlayerMessage(ctx, playerCtx);
    },
  },

  {
    name: 'stop',
    description: 'Stop playback and clear the queue.',
    category: 'playback',
    permission: 'user',
    cooldown: 2,
    async execute(ctx) {
      const { interaction, music, permissions, member } = ctx;
      await interaction.deferReply();

      const playerCtx = music.getPlayer(interaction.guildId!);
      if (!playerCtx || !playerCtx.currentTrack) {
        await interaction.editReply({ content: `${EMOJIS.CROSS} Nothing is playing.` });
        return;
      }
      if (!(await permissions.canControlPlayback(member))) {
        await interaction.editReply({ content: `${EMOJIS.CROSS} You need DJ permissions.` });
        return;
      }

      await music.stop(playerCtx);
      await interaction.editReply({
        content: `${EMOJIS.STOP} Playback stopped and queue cleared.`,
      });
    },
  },

  {
    name: 'leave',
    description: 'Disconnect the bot from the voice channel.',
    category: 'playback',
    permission: 'user',
    cooldown: 2,
    async execute(ctx) {
      const { interaction, music, permissions, member } = ctx;
      await interaction.deferReply();

      const playerCtx = music.getPlayer(interaction.guildId!);
      if (!playerCtx) {
        await interaction.editReply({
          content: `${EMOJIS.CROSS} Not connected to a voice channel.`,
        });
        return;
      }
      if (!(await permissions.canControlPlayback(member))) {
        await interaction.editReply({ content: `${EMOJIS.CROSS} You need DJ permissions.` });
        return;
      }

      await music.disconnect(playerCtx);
      await interaction.editReply({ content: `${EMOJIS.MIC} Disconnected from voice channel.` });
    },
  },

  {
    name: 'join',
    description: 'Connect the bot to your voice channel.',
    category: 'playback',
    permission: 'user',
    cooldown: 3,
    async execute(ctx) {
      const { interaction, music, member } = ctx;
      await interaction.deferReply();

      const voiceChannel = member.voice.channel;
      if (!voiceChannel) {
        await interaction.editReply({ content: `${EMOJIS.CROSS} You must be in a voice channel.` });
        return;
      }

      await music.getOrCreatePlayer(interaction.guildId!);
      await music.connectToVoice(interaction.guild!, voiceChannel, interaction.channelId);
      await interaction.editReply({
        content: `${EMOJIS.MIC} Connected to **${voiceChannel.name}**.`,
      });
    },
  },

  {
    name: 'nowplaying',
    description: 'Display current playback details.',
    category: 'playback',
    permission: 'user',
    cooldown: 2,
    async execute(ctx) {
      const { interaction, music, client } = ctx;
      await interaction.deferReply();

      const playerCtx = music.getPlayer(interaction.guildId!);
      if (!playerCtx || !playerCtx.currentTrack) {
        await interaction.editReply({ content: `${EMOJIS.CROSS} No track is currently playing.` });
        return;
      }

      const builder = new PlayerEmbedBuilder(client);
      const embed = builder.buildEmbed(playerCtx.currentTrack, {
        queueLength: playerCtx.queue.size,
        volume: playerCtx.volume,
        loop: playerCtx.loopMode,
        autoplay: playerCtx.autoplay,
        paused: playerCtx.paused,
        duration: playerCtx.currentTrack.duration,
        position: playerCtx.position,
      });
      const buttons = builder.buildButtons({
        canPrevious: playerCtx.queue.historyTracks.length > 0,
        paused: playerCtx.paused,
        canSkip: !!playerCtx.currentTrack,
        canStop: !!playerCtx.currentTrack,
        loop: playerCtx.loopMode,
        canShuffle: playerCtx.queue.size > 0,
        canFavorite: !!playerCtx.currentTrack,
      });
      const menu = builder.buildEffectsMenu();

      await interaction.editReply({ embeds: [embed], components: [...buttons, ...menu] });
    },
  },

  {
    name: 'seek',
    description: 'Seek to a position in the current track.',
    category: 'playback',
    permission: 'user',
    cooldown: 2,
    options: [
      {
        name: 'timestamp',
        description: 'Timestamp (MM:SS or seconds).',
        type: 'string',
        required: true,
      },
    ],
    async execute(ctx) {
      const { interaction, music, permissions, member } = ctx;
      await interaction.deferReply();

      const playerCtx = music.getPlayer(interaction.guildId!);
      if (!playerCtx || !playerCtx.currentTrack) {
        await interaction.editReply({ content: `${EMOJIS.CROSS} No track is playing.` });
        return;
      }
      if (!(await permissions.canControlPlayback(member))) {
        await interaction.editReply({ content: `${EMOJIS.CROSS} You need DJ permissions.` });
        return;
      }

      const ms = parseTimestamp(interaction.options.getString('timestamp', true));
      if (ms === null) {
        await interaction.editReply({
          content: `${EMOJIS.CROSS} Invalid timestamp. Use MM:SS or seconds.`,
        });
        return;
      }
      if (!playerCtx.currentTrack.isSeekable) {
        await interaction.editReply({ content: `${EMOJIS.CROSS} This track cannot be seeked.` });
        return;
      }
      if (ms > playerCtx.currentTrack.duration) {
        await interaction.editReply({
          content: `${EMOJIS.CROSS} Timestamp exceeds track duration.`,
        });
        return;
      }

      await music.seek(playerCtx, ms);
      await interaction.editReply({
        content: `${EMOJIS.CLOCK} Seeked to **${formatDuration(ms)}**.`,
      });
    },
  },

  {
    name: 'volume',
    description: 'Change the playback volume.',
    category: 'playback',
    permission: 'user',
    cooldown: 2,
    options: [
      {
        name: 'level',
        description: 'Volume level (1-100).',
        type: 'integer',
        required: true,
        min: 1,
        max: 100,
      },
    ],
    async execute(ctx) {
      const { interaction, music, permissions, member, database } = ctx;
      await interaction.deferReply();

      const playerCtx = music.getPlayer(interaction.guildId!);
      if (!playerCtx) {
        await interaction.editReply({ content: `${EMOJIS.CROSS} No active music session.` });
        return;
      }
      if (!(await permissions.canControlPlayback(member))) {
        await interaction.editReply({ content: `${EMOJIS.CROSS} You need DJ permissions.` });
        return;
      }

      const level = interaction.options.getInteger('level', true);
      const settings = await database.getGuildSettings(interaction.guildId!);
      const maxVolume = settings?.maxVolume ?? 100;

      if (level > maxVolume) {
        await interaction.editReply({
          content: `${EMOJIS.WARNING} Volume exceeds the server limit of **${maxVolume}%**.`,
        });
        return;
      }

      await music.setVolume(playerCtx, level);
      await database.upsertGuildSettings(interaction.guildId!, { volume: level }).catch(() => {});

      await interaction.editReply({ content: `${EMOJIS.VOLUME} Volume set to **${level}%**.` });
      await updatePlayerMessage(ctx, playerCtx);
    },
  },

  {
    name: 'forward',
    description: 'Move playback forward by a duration.',
    category: 'playback',
    permission: 'user',
    cooldown: 2,
    options: [
      {
        name: 'duration',
        description: 'Duration (MM:SS or seconds).',
        type: 'string',
        required: true,
      },
    ],
    async execute(ctx) {
      const { interaction, music, permissions, member } = ctx;
      await interaction.deferReply();

      const playerCtx = music.getPlayer(interaction.guildId!);
      if (!playerCtx || !playerCtx.currentTrack) {
        await interaction.editReply({ content: `${EMOJIS.CROSS} No track is playing.` });
        return;
      }
      if (!(await permissions.canControlPlayback(member))) {
        await interaction.editReply({ content: `${EMOJIS.CROSS} You need DJ permissions.` });
        return;
      }

      const ms = parseTimestamp(interaction.options.getString('duration', true));
      if (ms === null) {
        await interaction.editReply({ content: `${EMOJIS.CROSS} Invalid duration format.` });
        return;
      }

      const newPos = Math.min(playerCtx.position + ms, playerCtx.currentTrack.duration);
      await music.seek(playerCtx, newPos);
      await interaction.editReply({
        content: `${EMOJIS.CLOCK} Moved forward by **${formatDuration(ms)}**.`,
      });
    },
  },

  {
    name: 'backward',
    description: 'Move playback backward by a duration.',
    category: 'playback',
    permission: 'user',
    cooldown: 2,
    options: [
      {
        name: 'duration',
        description: 'Duration (MM:SS or seconds).',
        type: 'string',
        required: true,
      },
    ],
    async execute(ctx) {
      const { interaction, music, permissions, member } = ctx;
      await interaction.deferReply();

      const playerCtx = music.getPlayer(interaction.guildId!);
      if (!playerCtx || !playerCtx.currentTrack) {
        await interaction.editReply({ content: `${EMOJIS.CROSS} No track is playing.` });
        return;
      }
      if (!(await permissions.canControlPlayback(member))) {
        await interaction.editReply({ content: `${EMOJIS.CROSS} You need DJ permissions.` });
        return;
      }

      const ms = parseTimestamp(interaction.options.getString('duration', true));
      if (ms === null) {
        await interaction.editReply({ content: `${EMOJIS.CROSS} Invalid duration format.` });
        return;
      }

      const newPos = Math.max(0, playerCtx.position - ms);
      await music.seek(playerCtx, newPos);
      await interaction.editReply({
        content: `${EMOJIS.CLOCK} Moved backward by **${formatDuration(ms)}**.`,
      });
    },
  },

  {
    name: 'loop',
    description: 'Set repeat mode for the queue.',
    category: 'playback',
    permission: 'user',
    cooldown: 2,
    options: [
      {
        name: 'mode',
        description: 'Repeat mode.',
        type: 'string',
        required: true,
        choices: [
          { name: 'Off', value: 'off' },
          { name: 'Track', value: 'track' },
          { name: 'Queue', value: 'queue' },
        ],
      },
    ],
    async execute(ctx) {
      const { interaction, music, permissions, member } = ctx;
      await interaction.deferReply();

      const playerCtx = music.getPlayer(interaction.guildId!);
      if (!playerCtx) {
        await interaction.editReply({ content: `${EMOJIS.CROSS} No active music session.` });
        return;
      }
      if (!(await permissions.canControlPlayback(member))) {
        await interaction.editReply({ content: `${EMOJIS.CROSS} You need DJ permissions.` });
        return;
      }

      const mode = interaction.options.getString('mode', true) as 'off' | 'track' | 'queue';
      music.setLoopMode(playerCtx, mode);

      const emoji = mode === 'off' ? EMOJIS.LOOP : mode === 'track' ? EMOJIS.LOOP_ONE : EMOJIS.LOOP;
      await interaction.editReply({ content: `${emoji} Loop mode set to **${mode}**.` });
      await updatePlayerMessage(ctx, playerCtx);
    },
  },

  {
    name: 'autoplay',
    description: 'Enable or disable autoplay.',
    category: 'playback',
    permission: 'user',
    cooldown: 2,
    options: [
      {
        name: 'mode',
        description: 'Enable or disable autoplay.',
        type: 'string',
        required: true,
        choices: [
          { name: 'On', value: 'on' },
          { name: 'Off', value: 'off' },
        ],
      },
    ],
    async execute(ctx) {
      const { interaction, music, permissions, member, database } = ctx;
      await interaction.deferReply();

      const playerCtx = music.getPlayer(interaction.guildId!);
      if (!playerCtx) {
        await interaction.editReply({ content: `${EMOJIS.CROSS} No active music session.` });
        return;
      }
      if (!(await permissions.canControlPlayback(member))) {
        await interaction.editReply({ content: `${EMOJIS.CROSS} You need DJ permissions.` });
        return;
      }

      const enabled = interaction.options.getString('mode', true) === 'on';
      music.setAutoplay(playerCtx, enabled);
      await database
        .upsertGuildSettings(interaction.guildId!, { autoplayEnabled: enabled })
        .catch(() => {});

      await interaction.editReply({
        content: `${EMOJIS.SPARKLES} Autoplay ${enabled ? 'enabled' : 'disabled'}.`,
      });
    },
  },
];

/**
 * Re-render the persistent player message if one exists.
 */
async function updatePlayerMessage(
  ctx: import('../registry.js').CommandContext,
  playerCtx: import('../../services/music-manager.js').GuildPlayerContext,
): Promise<void> {
  if (!playerCtx.playerMessageId || !playerCtx.currentTrack) return;

  const builder = new PlayerEmbedBuilder(ctx.client);
  const embed = builder.buildEmbed(playerCtx.currentTrack, {
    queueLength: playerCtx.queue.size,
    volume: playerCtx.volume,
    loop: playerCtx.loopMode,
    autoplay: playerCtx.autoplay,
    paused: playerCtx.paused,
    duration: playerCtx.currentTrack.duration,
    position: playerCtx.position,
  });
  const buttons = builder.buildButtons({
    canPrevious: playerCtx.queue.historyTracks.length > 0,
    paused: playerCtx.paused,
    canSkip: true,
    canStop: true,
    loop: playerCtx.loopMode,
    canShuffle: playerCtx.queue.size > 0,
    canFavorite: true,
  });
  const menu = builder.buildEffectsMenu();

  try {
    const channel = await ctx.client.channels
      .fetch(playerCtx.textChannelId ?? '')
      .catch(() => null);
    if (channel && channel.isTextBased()) {
      const msg = await channel.messages.fetch(playerCtx.playerMessageId).catch(() => null);
      if (msg) {
        await msg.edit({ embeds: [embed], components: [...buttons, ...menu] });
      }
    }
  } catch {
    // Player message may have been deleted; ignore
  }
}
