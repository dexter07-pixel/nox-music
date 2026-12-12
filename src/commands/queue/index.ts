import { EmbedBuilder } from 'discord.js';
import type { SlashCommand } from '../registry.js';
import { EMOJIS, COLORS } from '../../config/constants.js';
import { formatDuration, truncate } from '../../utils/format.js';

const QUEUE_PAGE_SIZE = 10;

export const queueCommands: SlashCommand[] = [
  {
    name: 'queue',
    description: 'Display the current queue.',
    category: 'queue',
    permission: 'user',
    cooldown: 2,
    options: [
      {
        name: 'page',
        description: 'Page number to view.',
        type: 'integer',
        required: false,
        min: 1,
      },
    ],
    async execute(ctx) {
      const { interaction, music } = ctx;
      await interaction.deferReply();

      const playerCtx = music.getPlayer(interaction.guildId!);
      if (!playerCtx) {
        await interaction.editReply({ content: `${EMOJIS.CROSS} No active music session.` });
        return;
      }

      const tracks = playerCtx.queue.upcoming;
      if (tracks.length === 0 && !playerCtx.currentTrack) {
        await interaction.editReply({ content: `${EMOJIS.QUEUE} The queue is empty.` });
        return;
      }

      const totalPages = Math.max(1, Math.ceil(tracks.length / QUEUE_PAGE_SIZE));
      const page = Math.min(Math.max(1, interaction.options.getInteger('page') ?? 1), totalPages);
      const start = (page - 1) * QUEUE_PAGE_SIZE;
      const pageTracks = tracks.slice(start, start + QUEUE_PAGE_SIZE);

      const totalDuration = tracks.reduce((acc, t) => acc + t.duration, 0);

      const embed = new EmbedBuilder()
        .setColor(COLORS.PRIMARY)
        .setTitle(`${EMOJIS.QUEUE} Queue — Page ${page}/${totalPages}`)
        .setFooter({
          text: `NØX Music • ${tracks.length} track(s) • ${formatDuration(totalDuration)} total`,
        });

      if (playerCtx.currentTrack) {
        embed.addFields({
          name: `${EMOJIS.PLAY} Now Playing`,
          value: `${truncate(playerCtx.currentTrack.title, 60)} — ${playerCtx.currentTrack.author}`,
        });
      }

      if (pageTracks.length > 0) {
        const list = pageTracks
          .map((t, i) => {
            const pos = start + i + 1;
            return `**${pos}.** ${truncate(t.title, 55)} — *${truncate(t.author, 25)}* \`${formatDuration(t.duration)}\``;
          })
          .join('\n');
        embed.setDescription(list);
      } else {
        embed.setDescription('_No upcoming tracks on this page._');
      }

      await interaction.editReply({ embeds: [embed] });
    },
  },

  {
    name: 'shuffle',
    description: 'Randomize the upcoming queue.',
    category: 'queue',
    permission: 'user',
    cooldown: 2,
    async execute(ctx) {
      const { interaction, music, permissions, member } = ctx;
      await interaction.deferReply();

      const playerCtx = music.getPlayer(interaction.guildId!);
      if (!playerCtx || playerCtx.queue.size < 2) {
        await interaction.editReply({ content: `${EMOJIS.CROSS} Not enough tracks to shuffle.` });
        return;
      }
      if (!(await permissions.canControlPlayback(member))) {
        await interaction.editReply({ content: `${EMOJIS.CROSS} You need DJ permissions.` });
        return;
      }

      music.shuffle(playerCtx);
      await interaction.editReply({
        content: `${EMOJIS.SHUFFLE} Shuffled **${playerCtx.queue.size}** tracks.`,
      });
    },
  },

  {
    name: 'clear',
    description: 'Clear all upcoming tracks.',
    category: 'queue',
    permission: 'user',
    cooldown: 2,
    async execute(ctx) {
      const { interaction, music, permissions, member } = ctx;
      await interaction.deferReply();

      const playerCtx = music.getPlayer(interaction.guildId!);
      if (!playerCtx || playerCtx.queue.size === 0) {
        await interaction.editReply({ content: `${EMOJIS.CROSS} The queue is already empty.` });
        return;
      }
      if (!(await permissions.canControlPlayback(member))) {
        await interaction.editReply({ content: `${EMOJIS.CROSS} You need DJ permissions.` });
        return;
      }

      const count = playerCtx.queue.size;
      music.clear(playerCtx);
      await interaction.editReply({
        content: `${EMOJIS.CHECK} Cleared **${count}** track(s) from the queue.`,
      });
    },
  },

  {
    name: 'remove',
    description: 'Remove a track from the queue by position.',
    category: 'queue',
    permission: 'user',
    cooldown: 2,
    options: [
      {
        name: 'position',
        description: 'Position of the track in the queue.',
        type: 'integer',
        required: true,
        min: 1,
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

      const position = interaction.options.getInteger('position', true);
      const removed = playerCtx.queue.remove(position);

      if (!removed) {
        await interaction.editReply({
          content: `${EMOJIS.CROSS} No track at position **${position}**.`,
        });
        return;
      }

      await interaction.editReply({
        content: `${EMOJIS.CHECK} Removed **${truncate(removed.title, 60)}** from the queue.`,
      });
    },
  },

  {
    name: 'move',
    description: 'Move a track to a different position in the queue.',
    category: 'queue',
    permission: 'user',
    cooldown: 2,
    options: [
      { name: 'from', description: 'Current position.', type: 'integer', required: true, min: 1 },
      { name: 'to', description: 'Target position.', type: 'integer', required: true, min: 1 },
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

      const from = interaction.options.getInteger('from', true);
      const to = interaction.options.getInteger('to', true);

      if (!playerCtx.queue.move(from, to)) {
        await interaction.editReply({
          content: `${EMOJIS.CROSS} Invalid positions. Queue has ${playerCtx.queue.size} track(s).`,
        });
        return;
      }

      await interaction.editReply({
        content: `${EMOJIS.CHECK} Moved track from **${from}** to **${to}**.`,
      });
    },
  },

  {
    name: 'swap',
    description: 'Swap the positions of two tracks.',
    category: 'queue',
    permission: 'user',
    cooldown: 2,
    options: [
      { name: 'first', description: 'First position.', type: 'integer', required: true, min: 1 },
      { name: 'second', description: 'Second position.', type: 'integer', required: true, min: 1 },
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

      const first = interaction.options.getInteger('first', true);
      const second = interaction.options.getInteger('second', true);

      if (!playerCtx.queue.swap(first, second)) {
        await interaction.editReply({
          content: `${EMOJIS.CROSS} Invalid positions. Queue has ${playerCtx.queue.size} track(s).`,
        });
        return;
      }

      await interaction.editReply({
        content: `${EMOJIS.CHECK} Swapped positions **${first}** and **${second}**.`,
      });
    },
  },

  {
    name: 'jump',
    description: 'Jump to a specific track in the queue.',
    category: 'queue',
    permission: 'user',
    cooldown: 2,
    options: [
      {
        name: 'position',
        description: 'Track position to jump to.',
        type: 'integer',
        required: true,
        min: 1,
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

      const position = interaction.options.getInteger('position', true);
      const target = playerCtx.queue.jump(position);

      if (!target) {
        await interaction.editReply({
          content: `${EMOJIS.CROSS} Invalid position. Queue has ${playerCtx.queue.size} track(s).`,
        });
        return;
      }

      await music.playTrack(playerCtx, target);
      await interaction.editReply({
        content: `${EMOJIS.PLAY} Jumped to **${truncate(target.title, 60)}**.`,
      });
    },
  },

  {
    name: 'replay',
    description: 'Restart the current track from the beginning.',
    category: 'queue',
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

      await music.seek(playerCtx, 0);
      await interaction.editReply({
        content: `${EMOJIS.LOOP} Replaying **${truncate(playerCtx.currentTrack.title, 60)}**.`,
      });
    },
  },

  {
    name: 'queueinfo',
    description: 'Display detailed queue information.',
    category: 'queue',
    permission: 'user',
    cooldown: 2,
    async execute(ctx) {
      const { interaction, music } = ctx;
      await interaction.deferReply();

      const playerCtx = music.getPlayer(interaction.guildId!);
      if (!playerCtx) {
        await interaction.editReply({ content: `${EMOJIS.CROSS} No active music session.` });
        return;
      }

      const tracks = playerCtx.queue.upcoming;
      const totalDuration = tracks.reduce((acc, t) => acc + t.duration, 0);
      const currentDuration = playerCtx.currentTrack?.duration ?? 0;
      const remaining = Math.max(0, currentDuration - playerCtx.position) + totalDuration;

      const embed = new EmbedBuilder()
        .setColor(COLORS.PRIMARY)
        .setTitle(`${EMOJIS.INFO} Queue Information`)
        .addFields(
          { name: 'Upcoming tracks', value: `${tracks.length}`, inline: true },
          { name: 'History', value: `${playerCtx.queue.historyTracks.length}`, inline: true },
          { name: 'Volume', value: `${playerCtx.volume}%`, inline: true },
          { name: 'Loop mode', value: playerCtx.loopMode, inline: true },
          { name: 'Autoplay', value: playerCtx.autoplay ? 'On' : 'Off', inline: true },
          { name: '24/7 mode', value: playerCtx.twentyFourSeven ? 'On' : 'Off', inline: true },
          { name: 'Total upcoming duration', value: formatDuration(totalDuration), inline: true },
          { name: 'Estimated time remaining', value: formatDuration(remaining), inline: true },
          {
            name: 'Status',
            value: playerCtx.paused ? 'Paused' : playerCtx.currentTrack ? 'Playing' : 'Idle',
            inline: true,
          },
        )
        .setFooter({ text: 'NØX Music • Premium Audio Experience' });

      await interaction.editReply({ embeds: [embed] });
    },
  },

  {
    name: 'savequeue',
    description: 'Save the current queue as a personal playlist.',
    category: 'queue',
    permission: 'user',
    cooldown: 5,
    options: [
      { name: 'name', description: 'Name for the new playlist.', type: 'string', required: true },
    ],
    async execute(ctx) {
      const { interaction, music, database } = ctx;
      await interaction.deferReply({ ephemeral: true });

      const playerCtx = music.getPlayer(interaction.guildId!);
      if (!playerCtx || (playerCtx.queue.size === 0 && !playerCtx.currentTrack)) {
        await interaction.editReply({ content: `${EMOJIS.CROSS} There is nothing to save.` });
        return;
      }

      const name = interaction.options.getString('name', true).trim();
      if (name.length < 1 || name.length > 100) {
        await interaction.editReply({
          content: `${EMOJIS.CROSS} Playlist name must be 1-100 characters.`,
        });
        return;
      }

      const allTracks = [
        ...(playerCtx.currentTrack ? [playerCtx.currentTrack] : []),
        ...playerCtx.queue.upcoming,
      ];

      await database.upsertUser(interaction.user.id, interaction.user.username).catch(() => {});

      const playlist = await database.createPlaylist({
        name,
        ownerId: interaction.user.id,
        guildId: interaction.guildId,
        isPublic: false,
      });

      for (let i = 0; i < allTracks.length; i++) {
        const t = allTracks[i]!;
        await database.addTrackToPlaylist({
          playlistId: playlist.id,
          trackId: t.identifier,
          title: t.title,
          author: t.author,
          duration: t.duration,
          uri: t.uri ?? null,
          artworkUrl: t.artworkUrl ?? null,
          source: t.source,
          position: i,
        });
      }

      await interaction.editReply({
        content: `${EMOJIS.CHECK} Saved **${allTracks.length}** track(s) to playlist **${name}**.`,
      });
    },
  },
];
