import { EmbedBuilder, PermissionsBitField, version as djsVersion } from 'discord.js';
import type { SlashCommand } from '../registry.js';
import { EMOJIS, COLORS, BRAND } from '../../config/constants.js';
import { formatDuration, truncate } from '../../utils/format.js';

export const utilityCommands: SlashCommand[] = [
  {
    name: 'help',
    description: 'Display the help menu with all commands.',
    category: 'utility',
    permission: 'user',
    cooldown: 2,
    async execute(ctx) {
      const { interaction } = ctx;
      await interaction.deferReply({ ephemeral: true });

      const embed = new EmbedBuilder()
        .setColor(COLORS.PRIMARY)
        .setTitle(`${EMOJIS.MUSIC} NØX Music — Help`)
        .setDescription(BRAND.TAGLINE)
        .addFields(
          {
            name: `${EMOJIS.PLAY} Playback`,
            value: [
              '`/play <query>` — Play a track or playlist',
              '`/skip` — Skip the current track',
              '`/previous` — Play the previous track',
              '`/pause` / `/resume` — Toggle playback',
              '`/stop` — Stop and clear the queue',
              '`/seek <timestamp>` — Seek in the track',
              '`/volume <level>` — Change volume',
              '`/join` / `/leave` — Voice channel control',
              '`/nowplaying` — Show current track',
              '`/loop <mode>` — Set loop mode',
              '`/autoplay <on|off>` — Toggle autoplay',
            ].join('\n'),
          },
          {
            name: `${EMOJIS.QUEUE} Queue`,
            value: [
              '`/queue [page]` — View the queue',
              '`/shuffle` — Shuffle the queue',
              '`/clear` — Clear upcoming tracks',
              '`/remove <pos>` — Remove a track',
              '`/move <from> <to>` — Move a track',
              '`/swap <a> <b>` — Swap two tracks',
              '`/jump <pos>` — Jump to a track',
              '`/replay` — Restart current track',
              '`/queueinfo` — Detailed queue info',
              '`/savequeue <name>` — Save the queue',
            ].join('\n'),
          },
          {
            name: `${EMOJIS.PLAYLIST} Playlists`,
            value: [
              '`/playlist-create <name>` — Create a playlist',
              '`/playlist-delete <name>` — Delete a playlist',
              '`/playlist-add <name> <track>` — Add a track',
              '`/playlist-view <name>` — View a playlist',
              '`/playlist-play <name>` — Play a playlist',
            ].join('\n'),
          },
          {
            name: `${EMOJIS.SPARKLES} Effects`,
            value: [
              '`/effect-bassboost` — Bass boost',
              '`/effect-nightcore` — Nightcore',
              '`/effect-vaporwave` — Vaporwave',
              '`/effect-karaoke` — Karaoke',
              '`/effect-8d` — 8D audio',
              '`/effect-tremolo` / `/effect-vibrato`',
              '`/effect-rotation` / `/effect-lowpass`',
              '`/effect-clear` — Reset filters',
              '`/equalizer <band> <gain>` — EQ bands',
              '`/filter <list|reset>` — Filter management',
            ].join('\n'),
          },
          {
            name: `${EMOJIS.INFO} Utility`,
            value: [
              '`/search <query>` — Search for tracks',
              '`/favorites` — View your favorites',
              '`/history` — View play history',
              '`/stats` — Bot statistics',
              '`/profile` — Your profile',
              '`/ping` — Check latency',
              '`/botinfo` — Bot information',
              '`/invite` — Get the invite link',
            ].join('\n'),
          },
        )
        .setFooter({ text: `${BRAND.FOOTER} • v${BRAND.VERSION}` });

      await interaction.editReply({ embeds: [embed] });
    },
  },

  {
    name: 'ping',
    description: 'Check bot and WebSocket latency.',
    category: 'utility',
    permission: 'user',
    cooldown: 2,
    async execute(ctx) {
      const { interaction, client, music } = ctx;
      await interaction.deferReply();

      const sent = Date.now();
      await interaction.editReply({ content: 'Pinging...' });
      const roundtrip = Date.now() - sent;
      const wsPing = client.ws.ping;
      const playerCtx = music.getPlayer(interaction.guildId!);
      const lavalinkPing = playerCtx?.player ? playerCtx.player.ping : -1;

      const embed = new EmbedBuilder()
        .setColor(COLORS.SUCCESS)
        .setTitle(`${EMOJIS.BOLT} Pong!`)
        .addFields(
          { name: 'WebSocket', value: `${wsPing}ms`, inline: true },
          { name: 'Roundtrip', value: `${roundtrip}ms`, inline: true },
          {
            name: 'Lavalink',
            value: lavalinkPing >= 0 ? `${lavalinkPing}ms` : 'N/A',
            inline: true,
          },
        )
        .setFooter({ text: 'NØX Music' });

      await interaction.editReply({ embeds: [embed] });
    },
  },

  {
    name: 'botinfo',
    description: 'Display information about the bot.',
    category: 'utility',
    permission: 'user',
    cooldown: 3,
    async execute(ctx) {
      const { interaction, client, music } = ctx;
      await interaction.deferReply();

      const uptime = client.uptime ?? 0;
      const players = music.getAllPlayers();
      const memory = process.memoryUsage();

      const embed = new EmbedBuilder()
        .setColor(COLORS.PRIMARY)
        .setTitle(`${EMOJIS.ROBOT} ${BRAND.NAME}`)
        .setDescription(BRAND.TAGLINE)
        .setThumbnail(client.user?.displayAvatarURL() ?? null)
        .addFields(
          { name: 'Servers', value: `${client.guilds.cache.size}`, inline: true },
          { name: 'Users', value: `${client.users.cache.size}`, inline: true },
          { name: 'Channels', value: `${client.channels.cache.size}`, inline: true },
          { name: 'Active players', value: `${players.length}`, inline: true },
          { name: 'Uptime', value: formatDuration(uptime), inline: true },
          { name: 'Discord.js', value: `v${djsVersion}`, inline: true },
          {
            name: 'Memory (RSS)',
            value: `${Math.round(memory.rss / 1024 / 1024)} MB`,
            inline: true,
          },
          { name: 'Node.js', value: process.version, inline: true },
          { name: 'Version', value: `v${BRAND.VERSION}`, inline: true },
        )
        .setFooter({ text: BRAND.FOOTER });

      await interaction.editReply({ embeds: [embed] });
    },
  },

  {
    name: 'invite',
    description: 'Get the bot invite link.',
    category: 'utility',
    permission: 'user',
    cooldown: 5,
    async execute(ctx) {
      const { interaction, client } = ctx;
      await interaction.deferReply({ ephemeral: true });

      const required = new PermissionsBitField([
        PermissionsBitField.Flags.ViewChannel,
        PermissionsBitField.Flags.SendMessages,
        PermissionsBitField.Flags.EmbedLinks,
        PermissionsBitField.Flags.ReadMessageHistory,
        PermissionsBitField.Flags.Connect,
        PermissionsBitField.Flags.Speak,
        PermissionsBitField.Flags.UseApplicationCommands,
      ]);

      const inviteUrl = `https://discord.com/api/oauth2/authorize?client_id=${client.user?.id}&permissions=${required.bitfield.toString()}&scope=bot%20applications.commands`;

      const embed = new EmbedBuilder()
        .setColor(COLORS.PRIMARY)
        .setTitle(`${EMOJIS.LINK} Invite NØX Music`)
        .setDescription(`[Click here to invite NØX Music to your server](${inviteUrl})`)
        .addFields({
          name: 'Required permissions',
          value:
            'View Channels, Send Messages, Embed Links, Read Message History, Connect, Speak, Use Application Commands',
        })
        .setFooter({ text: BRAND.FOOTER });

      await interaction.editReply({ embeds: [embed] });
    },
  },

  {
    name: 'search',
    description: 'Search for tracks without playing them.',
    category: 'utility',
    permission: 'user',
    cooldown: 3,
    options: [{ name: 'query', description: 'Search query.', type: 'string', required: true }],
    async execute(ctx) {
      const { interaction, music } = ctx;
      await interaction.deferReply();

      const query = interaction.options.getString('query', true);
      const tracks = await music.searchTracks(query, 10).catch(() => []);

      if (tracks.length === 0) {
        await interaction.editReply({ content: `${EMOJIS.CROSS} No results found.` });
        return;
      }

      const embed = new EmbedBuilder()
        .setColor(COLORS.PRIMARY)
        .setTitle(`${EMOJIS.SEARCH} Search Results: ${truncate(query, 50)}`)
        .setDescription(
          tracks
            .map(
              (t, i) =>
                `**${i + 1}.** ${truncate(t.title, 55)} — *${truncate(t.author, 25)}* \`${formatDuration(t.duration)}\``,
            )
            .join('\n'),
        )
        .setFooter({ text: 'Use /play to add a track to the queue' });

      await interaction.editReply({ embeds: [embed] });
    },
  },

  {
    name: 'favorites',
    description: 'View your favorite tracks.',
    category: 'utility',
    permission: 'user',
    cooldown: 3,
    async execute(ctx) {
      const { interaction, database } = ctx;
      await interaction.deferReply({ ephemeral: true });

      const favorites = await database.getFavorites(interaction.user.id);

      if (favorites.length === 0) {
        await interaction.editReply({ content: `${EMOJIS.FAVORITE} You have no favorite tracks.` });
        return;
      }

      const embed = new EmbedBuilder()
        .setColor(COLORS.PRIMARY)
        .setTitle(`${EMOJIS.FAVORITE} Your Favorites`)
        .setDescription(
          favorites
            .slice(0, 25)
            .map(
              (t, i) =>
                `**${i + 1}.** ${truncate(t.title, 50)} — *${truncate(t.author, 25)}* \`${formatDuration(t.duration)}\``,
            )
            .join('\n'),
        )
        .setFooter({ text: `NØX Music • ${favorites.length} favorite(s)` });

      await interaction.editReply({ embeds: [embed] });
    },
  },

  {
    name: 'favorite',
    description: 'Manage your favorites.',
    category: 'utility',
    permission: 'user',
    cooldown: 2,
    options: [
      {
        name: 'action',
        description: 'Add or remove.',
        type: 'string',
        required: true,
        choices: [
          { name: 'add', value: 'add' },
          { name: 'remove', value: 'remove' },
        ],
      },
      {
        name: 'track',
        description: 'Track query or URL (for add).',
        type: 'string',
        required: false,
      },
      {
        name: 'position',
        description: 'Favorite position (for remove).',
        type: 'integer',
        required: false,
        min: 1,
      },
    ],
    async execute(ctx) {
      const { interaction, database, music } = ctx;
      await interaction.deferReply({ ephemeral: true });

      const action = interaction.options.getString('action', true);

      if (action === 'add') {
        const query = interaction.options.getString('track');
        let track;
        if (query) {
          const result = await music.resolveTracks(query, 1).catch(() => ({ tracks: [] }));
          track = result.tracks[0];
        } else {
          track = music.getPlayer(interaction.guildId!)?.currentTrack ?? undefined;
        }
        if (!track) {
          await interaction.editReply({ content: `${EMOJIS.CROSS} No track found.` });
          return;
        }
        await database.upsertUser(interaction.user.id, interaction.user.username).catch(() => {});
        await database.addFavorite({
          userId: interaction.user.id,
          trackId: track.identifier,
          title: track.title,
          author: track.author,
          duration: track.duration,
          source: track.source,
          uri: track.uri ?? null,
          artworkUrl: track.artworkUrl ?? null,
        });
        await interaction.editReply({
          content: `${EMOJIS.STAR} Added **${truncate(track.title, 60)}** to favorites.`,
        });
        return;
      }

      if (action === 'remove') {
        const position = interaction.options.getInteger('position');
        const favorites = await database.getFavorites(interaction.user.id);
        if (favorites.length === 0) {
          await interaction.editReply({ content: `${EMOJIS.CROSS} You have no favorites.` });
          return;
        }
        const target = position ? favorites[position - 1] : undefined;
        if (!target) {
          await interaction.editReply({ content: `${EMOJIS.CROSS} Invalid position.` });
          return;
        }
        await database.removeFavorite(interaction.user.id, target.trackId);
        await interaction.editReply({
          content: `${EMOJIS.CHECK} Removed **${truncate(target.title, 60)}** from favorites.`,
        });
      }
    },
  },

  {
    name: 'history',
    description: 'View your listening history in this server.',
    category: 'utility',
    permission: 'user',
    cooldown: 3,
    async execute(ctx) {
      const { interaction, music } = ctx;
      await interaction.deferReply({ ephemeral: true });

      const playerCtx = music.getPlayer(interaction.guildId!);
      const history = playerCtx?.queue.historyTracks ?? [];

      if (history.length === 0) {
        await interaction.editReply({ content: `${EMOJIS.CLOCK} No playback history yet.` });
        return;
      }

      const embed = new EmbedBuilder()
        .setColor(COLORS.PRIMARY)
        .setTitle(`${EMOJIS.CLOCK} Playback History`)
        .setDescription(
          [...history]
            .reverse()
            .slice(0, 20)
            .map((t, i) => `**${i + 1}.** ${truncate(t.title, 50)} — *${truncate(t.author, 25)}*`)
            .join('\n'),
        )
        .setFooter({ text: `NØX Music • ${history.length} track(s) in history` });

      await interaction.editReply({ embeds: [embed] });
    },
  },

  {
    name: 'recent',
    description: 'Show recently played tracks.',
    category: 'utility',
    permission: 'user',
    cooldown: 3,
    async execute(ctx) {
      const { interaction, music } = ctx;
      await interaction.deferReply();

      const playerCtx = music.getPlayer(interaction.guildId!);
      const current = playerCtx?.currentTrack;
      const history = playerCtx?.queue.historyTracks ?? [];

      const embed = new EmbedBuilder()
        .setColor(COLORS.PRIMARY)
        .setTitle(`${EMOJIS.CLOCK} Recently Played`);

      if (!current && history.length === 0) {
        embed.setDescription('_No recent tracks._');
      } else {
        const lines: string[] = [];
        if (current)
          lines.push(`**Now:** ${truncate(current.title, 50)} — ${truncate(current.author, 25)}`);
        for (const t of [...history].reverse().slice(0, 10)) {
          lines.push(`• ${truncate(t.title, 50)} — ${truncate(t.author, 25)}`);
        }
        embed.setDescription(lines.join('\n'));
      }

      await interaction.editReply({ embeds: [embed] });
    },
  },

  {
    name: 'stats',
    description: 'Display bot statistics.',
    category: 'utility',
    permission: 'user',
    cooldown: 3,
    async execute(ctx) {
      const { interaction, client, music } = ctx;
      await interaction.deferReply();

      const players = music.getAllPlayers();
      const totalQueued = players.reduce((acc, p) => acc + p.queue.size, 0);
      const memory = process.memoryUsage();
      const uptime = client.uptime ?? 0;

      const embed = new EmbedBuilder()
        .setColor(COLORS.PRIMARY)
        .setTitle(`${EMOJIS.STAR} NØX Music — Statistics`)
        .addFields(
          { name: 'Guilds', value: `${client.guilds.cache.size}`, inline: true },
          { name: 'Active players', value: `${players.length}`, inline: true },
          { name: 'Tracks queued', value: `${totalQueued}`, inline: true },
          { name: 'Uptime', value: formatDuration(uptime), inline: true },
          {
            name: 'Memory',
            value: `${Math.round(memory.heapUsed / 1024 / 1024)} MB`,
            inline: true,
          },
          { name: 'WS Ping', value: `${client.ws.ping}ms`, inline: true },
        )
        .setFooter({ text: BRAND.FOOTER });

      await interaction.editReply({ embeds: [embed] });
    },
  },

  {
    name: 'profile',
    description: 'View your music profile.',
    category: 'utility',
    permission: 'user',
    cooldown: 3,
    async execute(ctx) {
      const { interaction, database } = ctx;
      await interaction.deferReply();

      const user = await database
        .upsertUser(interaction.user.id, interaction.user.username)
        .catch(() => null);
      const favorites = await database.getFavorites(interaction.user.id).catch(() => []);
      const playlists = await database.getPlaylistsByOwner(interaction.user.id).catch(() => []);

      const embed = new EmbedBuilder()
        .setColor(COLORS.PRIMARY)
        .setTitle(`${EMOJIS.ARTIST} ${interaction.user.username}'s Profile`)
        .setThumbnail(interaction.user.displayAvatarURL())
        .addFields(
          { name: 'Tracks played', value: `${user?.playCount ?? 0}`, inline: true },
          { name: 'Favorites', value: `${favorites.length}`, inline: true },
          { name: 'Playlists', value: `${playlists.length}`, inline: true },
        )
        .setFooter({ text: BRAND.FOOTER });

      await interaction.editReply({ embeds: [embed] });
    },
  },

  {
    name: 'lyrics',
    description: 'Look up lyrics for a track.',
    category: 'utility',
    permission: 'user',
    cooldown: 3,
    options: [
      {
        name: 'query',
        description: 'Song name (or leave empty for current track).',
        type: 'string',
        required: false,
      },
    ],
    async execute(ctx) {
      const { interaction, music } = ctx;
      await interaction.deferReply();

      const query = interaction.options.getString('query');
      const current = music.getPlayer(interaction.guildId!)?.currentTrack;
      const searchQuery = query ?? (current ? `${current.author} ${current.title}` : null);

      if (!searchQuery) {
        await interaction.editReply({
          content: `${EMOJIS.CROSS} Provide a query or play a track first.`,
        });
        return;
      }

      await interaction.editReply({
        content: `${EMOJIS.INFO} Lyrics for **${truncate(searchQuery, 60)}** are unavailable: no authorized lyrics provider is integrated with this deployment.`,
      });
    },
  },
];
