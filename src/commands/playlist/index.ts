import { EmbedBuilder } from 'discord.js';
import type { SlashCommand } from '../registry.js';
import { EMOJIS, COLORS } from '../../config/constants.js';
import { formatDuration, truncate } from '../../utils/format.js';

const MAX_PLAYLIST_TRACKS = 500;
const MAX_PLAYLISTS_PER_USER = 50;

export const playlistCommand: SlashCommand = {
  name: 'playlist',
  description: 'Create, manage, and play your music playlists.',
  category: 'playlist',
  permission: 'user',
  cooldown: 2,
  options: [
    {
      name: 'create',
      description: 'Create a new playlist.',
      type: 'subcommand',
      options: [
        { name: 'name', description: 'Playlist name.', type: 'string', required: true },
        {
          name: 'description',
          description: 'Optional description.',
          type: 'string',
          required: false,
        },
      ],
    },
    {
      name: 'delete',
      description: 'Delete one of your playlists.',
      type: 'subcommand',
      options: [{ name: 'name', description: 'Playlist name.', type: 'string', required: true }],
    },
    {
      name: 'add',
      description: 'Add a track to a playlist.',
      type: 'subcommand',
      options: [
        { name: 'name', description: 'Playlist name.', type: 'string', required: true },
        { name: 'track', description: 'Track query or URL.', type: 'string', required: true },
      ],
    },
    {
      name: 'remove',
      description: 'Remove a track from a playlist by position.',
      type: 'subcommand',
      options: [
        { name: 'name', description: 'Playlist name.', type: 'string', required: true },
        {
          name: 'position',
          description: 'Track position.',
          type: 'integer',
          required: true,
          min: 1,
        },
      ],
    },
    {
      name: 'view',
      description: 'View the contents of a playlist.',
      type: 'subcommand',
      options: [{ name: 'name', description: 'Playlist name.', type: 'string', required: true }],
    },
    {
      name: 'play',
      description: 'Queue a playlist in your voice channel.',
      type: 'subcommand',
      options: [{ name: 'name', description: 'Playlist name.', type: 'string', required: true }],
    },
    {
      name: 'list',
      description: 'List all your playlists.',
      type: 'subcommand',
    },
    {
      name: 'import',
      description: 'Import tracks from a URL into a playlist.',
      type: 'subcommand',
      options: [
        { name: 'name', description: 'Target playlist name.', type: 'string', required: true },
        { name: 'url', description: 'Playlist or track URL.', type: 'string', required: true },
      ],
    },
    {
      name: 'export',
      description: 'Export a playlist (track list text).',
      type: 'subcommand',
      options: [{ name: 'name', description: 'Playlist name.', type: 'string', required: true }],
    },
  ],

  async execute(ctx) {
    const { interaction, database, music, member } = ctx;
    const sub = interaction.options.getSubcommand(true);
    const ephemeral = sub !== 'play';

    await interaction.deferReply({ ephemeral });

    await database.upsertUser(interaction.user.id, interaction.user.username).catch(() => {});

    const name = ['create', 'list'].includes(sub)
      ? null
      : interaction.options.getString('name', true)?.trim();

    if (sub === 'create') {
      const newName = interaction.options.getString('name', true).trim();
      const description = interaction.options.getString('description') ?? undefined;

      if (newName.length < 1 || newName.length > 100) {
        await interaction.editReply({
          content: `${EMOJIS.CROSS} Playlist name must be 1-100 characters.`,
        });
        return;
      }

      const existing = await database.getPlaylistsByOwner(interaction.user.id);
      if (existing.length >= MAX_PLAYLISTS_PER_USER) {
        await interaction.editReply({
          content: `${EMOJIS.CROSS} You have reached the maximum of ${MAX_PLAYLISTS_PER_USER} playlists.`,
        });
        return;
      }
      if (existing.some((p) => p.name.toLowerCase() === newName.toLowerCase())) {
        await interaction.editReply({
          content: `${EMOJIS.CROSS} You already have a playlist named **${newName}**.`,
        });
        return;
      }

      const playlist = await database.createPlaylist({
        name: newName,
        description,
        ownerId: interaction.user.id,
        guildId: null,
        isPublic: false,
      });

      await interaction.editReply({
        embeds: [
          new EmbedBuilder()
            .setColor(COLORS.SUCCESS)
            .setTitle(`${EMOJIS.CHECK} Playlist Created`)
            .setDescription(`**${playlist.name}**${description ? `\n${description}` : ''}`)
            .setFooter({ text: 'NØX Music • Use /playlist add to add tracks' }),
        ],
      });
      return;
    }

    if (sub === 'list') {
      const playlists = await database.getPlaylistsByOwner(interaction.user.id);
      if (playlists.length === 0) {
        await interaction.editReply({
          content: `${EMOJIS.PLAYLIST} You have no playlists. Create one with \`/playlist create\`.`,
        });
        return;
      }
      await interaction.editReply({
        embeds: [
          new EmbedBuilder()
            .setColor(COLORS.PRIMARY)
            .setTitle(`${EMOJIS.PLAYLIST} Your Playlists`)
            .setDescription(playlists.map((p) => `• **${truncate(p.name, 60)}**`).join('\n'))
            .setFooter({ text: `NØX Music • ${playlists.length} playlist(s)` }),
        ],
      });
      return;
    }

    // Everything below needs an existing playlist
    const playlists = await database.getPlaylistsByOwner(interaction.user.id);
    const match = playlists.find((p) => p.name.toLowerCase() === name!.toLowerCase());
    if (!match) {
      await interaction.editReply({
        content: `${EMOJIS.CROSS} You have no playlist named **${name}**.`,
      });
      return;
    }

    const full = await database.getPlaylist(match.id);
    if (!full) {
      await interaction.editReply({ content: `${EMOJIS.CROSS} Playlist not found.` });
      return;
    }

    if (sub === 'delete') {
      await database.deletePlaylist(match.id);
      await interaction.editReply({
        content: `${EMOJIS.CHECK} Deleted playlist **${match.name}**.`,
      });
      return;
    }

    if (sub === 'add' || sub === 'import') {
      const input =
        sub === 'add'
          ? interaction.options.getString('track', true)
          : interaction.options.getString('url', true);

      if (full.tracks.length >= MAX_PLAYLIST_TRACKS) {
        await interaction.editReply({
          content: `${EMOJIS.CROSS} Playlist is full (max ${MAX_PLAYLIST_TRACKS} tracks).`,
        });
        return;
      }

      let resolved;
      try {
        resolved = await music.resolveTracks(input, MAX_PLAYLIST_TRACKS - full.tracks.length);
      } catch (err) {
        await interaction.editReply({
          content: `${EMOJIS.CROSS} Failed to resolve: ${(err as Error).message}`,
        });
        return;
      }

      if (resolved.tracks.length === 0) {
        await interaction.editReply({ content: `${EMOJIS.CROSS} No tracks found.` });
        return;
      }

      const existingIds = new Set(full.tracks.map((t) => t.trackId));
      let position = full.tracks.length;
      let added = 0;
      let duplicates = 0;

      for (const track of resolved.tracks) {
        if (existingIds.has(track.identifier)) {
          duplicates++;
          continue;
        }
        existingIds.add(track.identifier);
        await database.addTrackToPlaylist({
          playlistId: full.id,
          trackId: track.identifier,
          title: track.title,
          author: track.author,
          duration: track.duration,
          uri: track.uri ?? null,
          artworkUrl: track.artworkUrl ?? null,
          source: track.source,
          position: position++,
        });
        added++;
      }

      await interaction.editReply({
        content: `${EMOJIS.CHECK} Added **${added}** track(s) to **${match.name}**${duplicates ? ` (${duplicates} duplicate(s) skipped)` : ''}.`,
      });
      return;
    }

    if (sub === 'remove') {
      const position = interaction.options.getInteger('position', true);
      const target = full.tracks[position - 1];
      if (!target) {
        await interaction.editReply({
          content: `${EMOJIS.CROSS} No track at position **${position}**.`,
        });
        return;
      }

      await database.removeTrackFromPlaylist(target.id);

      // Re-index remaining tracks
      const remaining = full.tracks.filter((t) => t.id !== target.id);
      for (let i = 0; i < remaining.length; i++) {
        await database.clientInstance.playlistTrack.update({
          where: { id: remaining[i]!.id },
          data: { position: i },
        });
      }

      await interaction.editReply({
        content: `${EMOJIS.CHECK} Removed **${truncate(target.title, 60)}** from **${match.name}**.`,
      });
      return;
    }

    if (sub === 'view') {
      const embed = new EmbedBuilder()
        .setColor(COLORS.PRIMARY)
        .setTitle(`${EMOJIS.PLAYLIST} ${truncate(full.name, 60)}`)
        .setDescription(full.description || '_No description._')
        .setFooter({ text: `NØX Music • ${full.tracks.length} track(s)` });

      if (full.tracks.length > 0) {
        embed.addFields({
          name: 'Tracks',
          value: full.tracks
            .slice(0, 20)
            .map(
              (t, i) =>
                `**${i + 1}.** ${truncate(t.title, 45)} — ${truncate(t.author, 20)} \`${formatDuration(t.duration)}\``,
            )
            .join('\n'),
        });
        if (full.tracks.length > 20) {
          embed.addFields({ name: '…', value: `And ${full.tracks.length - 20} more track(s).` });
        }
      }

      await interaction.editReply({ embeds: [embed] });
      return;
    }

    if (sub === 'export') {
      if (full.tracks.length === 0) {
        await interaction.editReply({ content: `${EMOJIS.CROSS} Playlist is empty.` });
        return;
      }
      const text = full.tracks
        .map((t, i) => `${i + 1}. ${t.title} — ${t.author}${t.uri ? ` (${t.uri})` : ''}`)
        .join('\n');
      const buffer = Buffer.from(text, 'utf8');
      await interaction.editReply({
        content: `${EMOJIS.DOWNLOAD} Exported **${full.tracks.length}** track(s) from **${full.name}**:`,
        files: [{ attachment: buffer, name: `${full.name.replace(/[^\w\- ]+/g, '_')}.txt` }],
      });
      return;
    }

    if (sub === 'play') {
      const voiceChannel = member.voice.channel;
      if (!voiceChannel) {
        await interaction.editReply({ content: `${EMOJIS.CROSS} You must be in a voice channel.` });
        return;
      }
      if (full.tracks.length === 0) {
        await interaction.editReply({ content: `${EMOJIS.CROSS} Playlist is empty.` });
        return;
      }

      const playerCtx = await music.getOrCreatePlayer(interaction.guildId!);
      if (!playerCtx.player) {
        await music.connectToVoice(interaction.guild!, voiceChannel, interaction.channelId);
      }

      const noxTracks = full.tracks.map((t) => ({
        encoded: '',
        identifier: t.trackId,
        title: t.title,
        author: t.author,
        duration: t.duration,
        isStream: false,
        isSeekable: true,
        uri: t.uri ?? undefined,
        artworkUrl: t.artworkUrl ?? undefined,
        source: t.source,
        requesterId: member.id,
        requesterName: member.user.username,
      }));

      // Tracks loaded from the DB have no encoded Lavalink payload; re-resolve each by URI/title.
      const resolvedTracks = [];
      for (const t of noxTracks) {
        const query = t.uri ?? `${t.title} ${t.author}`;
        const result = await music.resolveTracks(query, 1).catch(() => ({ tracks: [] }));
        const found = result.tracks[0];
        if (found) {
          found.requesterId = member.id;
          found.requesterName = member.user.username;
          resolvedTracks.push(found);
        }
      }

      if (resolvedTracks.length === 0) {
        await interaction.editReply({
          content: `${EMOJIS.CROSS} Could not resolve any tracks from this playlist.`,
        });
        return;
      }

      const added = playerCtx.queue.addMany(resolvedTracks);
      if (!playerCtx.currentTrack) {
        const next = playerCtx.queue.advance();
        if (next) await music.playTrack(playerCtx, next);
      }

      await interaction.editReply({
        content: `${EMOJIS.PLAYLIST} Queued **${added}** track(s) from **${full.name}**.`,
      });
    }
  },
};
