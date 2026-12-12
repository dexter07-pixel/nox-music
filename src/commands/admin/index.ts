import { EmbedBuilder } from 'discord.js';
import type { SlashCommand } from '../registry.js';
import { EMOJIS, COLORS } from '../../config/constants.js';

export const adminCommands: SlashCommand[] = [
  {
    name: 'settings',
    description: 'View or modify server music settings.',
    category: 'admin',
    permission: 'admin',
    cooldown: 3,
    async execute(ctx) {
      const { interaction, database } = ctx;
      await interaction.deferReply({ ephemeral: true });

      const settings = await database.getGuildSettings(interaction.guildId!);

      const embed = new EmbedBuilder()
        .setColor(COLORS.PRIMARY)
        .setTitle(`${EMOJIS.SETTINGS} Server Music Settings`)
        .addFields(
          {
            name: 'DJ Role',
            value: settings?.djRoleId ? `<@&${settings.djRoleId}>` : 'Not set',
            inline: true,
          },
          {
            name: 'Request Channel',
            value: settings?.requestChannelId ? `<#${settings.requestChannelId}>` : 'Not set',
            inline: true,
          },
          {
            name: 'Announcement Channel',
            value: settings?.announcementChannelId
              ? `<#${settings.announcementChannelId}>`
              : 'Not set',
            inline: true,
          },
          {
            name: 'Voice Channel',
            value: settings?.voiceChannelId ? `<#${settings.voiceChannelId}>` : 'Not set',
            inline: true,
          },
          { name: 'Default Volume', value: `${settings?.volume ?? 80}%`, inline: true },
          { name: 'Max Volume', value: `${settings?.maxVolume ?? 100}%`, inline: true },
          { name: 'Default Loop', value: settings?.defaultLoopMode ?? 'off', inline: true },
          {
            name: 'Autoplay',
            value: settings?.autoplayEnabled ? 'Enabled' : 'Disabled',
            inline: true,
          },
          {
            name: '24/7 Mode',
            value: settings?.twentyFourSeven ? 'Enabled' : 'Disabled',
            inline: true,
          },
          { name: 'Max Queue Size', value: `${settings?.maxQueueSize ?? 500}`, inline: true },
        )
        .setFooter({ text: 'NØX Music • Admin Panel' });

      await interaction.editReply({ embeds: [embed] });
    },
  },

  {
    name: 'djrole',
    description: 'Set the DJ role for music controls.',
    category: 'admin',
    permission: 'admin',
    cooldown: 5,
    options: [{ name: 'role', description: 'Role to assign as DJ.', type: 'role', required: true }],
    async execute(ctx) {
      const { interaction, database, permissions } = ctx;
      await interaction.deferReply({ ephemeral: true });

      const role = interaction.options.getRole('role', true);

      await database.upsertGuildSettings(interaction.guildId!, { djRoleId: role.id });
      await permissions.invalidateGuildCache(interaction.guildId!);

      await interaction.editReply({
        content: `${EMOJIS.CHECK} DJ role set to **${role.name}**.`,
      });
    },
  },

  {
    name: 'requestchannel',
    description: 'Set the channel for music requests.',
    category: 'admin',
    permission: 'admin',
    cooldown: 5,
    options: [
      {
        name: 'channel',
        description: 'Text channel for requests.',
        type: 'channel',
        required: true,
      },
    ],
    async execute(ctx) {
      const { interaction, database } = ctx;
      await interaction.deferReply({ ephemeral: true });

      const channel = interaction.options.getChannel('channel', true);
      if (!('isTextBased' in channel) || !channel.isTextBased()) {
        await interaction.editReply({ content: `${EMOJIS.CROSS} Please select a text channel.` });
        return;
      }

      await database.upsertGuildSettings(interaction.guildId!, { requestChannelId: channel.id });
      await interaction.editReply({
        content: `${EMOJIS.CHECK} Request channel set to **${channel.name}**.`,
      });
    },
  },

  {
    name: 'announce',
    description: 'Set the announcement channel for now-playing messages.',
    category: 'admin',
    permission: 'admin',
    cooldown: 5,
    options: [
      {
        name: 'channel',
        description: 'Text channel for announcements.',
        type: 'channel',
        required: true,
      },
    ],
    async execute(ctx) {
      const { interaction, database } = ctx;
      await interaction.deferReply({ ephemeral: true });

      const channel = interaction.options.getChannel('channel', true);
      if (!('isTextBased' in channel) || !channel.isTextBased()) {
        await interaction.editReply({ content: `${EMOJIS.CROSS} Please select a text channel.` });
        return;
      }

      await database.upsertGuildSettings(interaction.guildId!, {
        announcementChannelId: channel.id,
      });
      await interaction.editReply({
        content: `${EMOJIS.CHECK} Announcement channel set to **${channel.name}**.`,
      });
    },
  },

  {
    name: '247',
    description: 'Enable or disable 24/7 voice channel mode.',
    category: 'admin',
    permission: 'admin',
    cooldown: 5,
    options: [
      {
        name: 'mode',
        description: 'Enable or disable.',
        type: 'string',
        required: true,
        choices: [
          { name: 'on', value: 'on' },
          { name: 'off', value: 'off' },
        ],
      },
    ],
    async execute(ctx) {
      const { interaction, database, music } = ctx;
      await interaction.deferReply({ ephemeral: true });

      const enabled = interaction.options.getString('mode', true) === 'on';

      await database.upsertGuildSettings(interaction.guildId!, { twentyFourSeven: enabled });

      const playerCtx = music.getPlayer(interaction.guildId!);
      if (playerCtx) {
        playerCtx.twentyFourSeven = enabled;
      }

      await interaction.editReply({
        content: `${EMOJIS.CHECK} 24/7 mode ${enabled ? 'enabled' : 'disabled'}.`,
      });
    },
  },

  {
    name: 'autoplaysettings',
    description: 'Configure autoplay settings.',
    category: 'admin',
    permission: 'admin',
    cooldown: 5,
    options: [
      {
        name: 'mode',
        description: 'Enable or disable autoplay.',
        type: 'string',
        required: true,
        choices: [
          { name: 'on', value: 'on' },
          { name: 'off', value: 'off' },
        ],
      },
    ],
    async execute(ctx) {
      const { interaction, database, music } = ctx;
      await interaction.deferReply({ ephemeral: true });

      const enabled = interaction.options.getString('mode', true) === 'on';

      await database.upsertGuildSettings(interaction.guildId!, { autoplayEnabled: enabled });

      const playerCtx = music.getPlayer(interaction.guildId!);
      if (playerCtx) {
        playerCtx.autoplay = enabled;
      }

      await interaction.editReply({
        content: `${EMOJIS.CHECK} Autoplay ${enabled ? 'enabled' : 'disabled'} for this server.`,
      });
    },
  },

  {
    name: 'volume-limit',
    description: 'Set the maximum volume limit for this server.',
    category: 'admin',
    permission: 'admin',
    cooldown: 5,
    options: [
      {
        name: 'limit',
        description: 'Maximum volume (1-100).',
        type: 'integer',
        required: true,
        min: 1,
        max: 100,
      },
    ],
    async execute(ctx) {
      const { interaction, database, music } = ctx;
      await interaction.deferReply({ ephemeral: true });

      const limit = interaction.options.getInteger('limit', true);

      await database.upsertGuildSettings(interaction.guildId!, { maxVolume: limit });

      const playerCtx = music.getPlayer(interaction.guildId!);
      if (playerCtx && playerCtx.volume > limit) {
        await music.setVolume(playerCtx, limit);
      }

      await interaction.editReply({
        content: `${EMOJIS.CHECK} Maximum volume set to **${limit}%**.`,
      });
    },
  },

  {
    name: 'allowed-channels',
    description: 'Manage channels where the bot can operate.',
    category: 'admin',
    permission: 'admin',
    cooldown: 3,
    options: [
      {
        name: 'action',
        description: 'Add or remove a channel.',
        type: 'string',
        required: true,
        choices: [
          { name: 'add', value: 'add' },
          { name: 'remove', value: 'remove' },
          { name: 'list', value: 'list' },
        ],
      },
      { name: 'channel', description: 'Channel to manage.', type: 'channel', required: false },
    ],
    async execute(ctx) {
      const { interaction, database } = ctx;
      await interaction.deferReply({ ephemeral: true });

      const action = interaction.options.getString('action', true);
      const channel = interaction.options.getChannel('channel');

      if (action === 'list') {
        const settings = await database.getGuildSettings(interaction.guildId!);
        const allowed = settings?.allowedChannels ?? [];
        if (allowed.length === 0) {
          await interaction.editReply({ content: `${EMOJIS.INFO} No channel restrictions set.` });
          return;
        }
        const list = allowed.map((c) => `<#${c.channelId}> (${c.purpose})`).join('\n');
        await interaction.editReply({
          embeds: [
            new EmbedBuilder()
              .setColor(COLORS.PRIMARY)
              .setTitle('Allowed Channels')
              .setDescription(list),
          ],
        });
        return;
      }

      if (!channel) {
        await interaction.editReply({ content: `${EMOJIS.CROSS} Please specify a channel.` });
        return;
      }

      if (action === 'add') {
        await database.clientInstance.allowedChannel
          .create({
            data: {
              guildId: interaction.guildId!,
              channelId: channel.id,
              type: 'isVoiceBased' in channel && channel.isVoiceBased() ? 'voice' : 'text',
              purpose: 'music',
            },
          })
          .catch(() => {});
        await interaction.editReply({
          content: `${EMOJIS.CHECK} Added <#${channel.id}> to allowed channels.`,
        });
      } else if (action === 'remove') {
        await database.clientInstance.allowedChannel
          .deleteMany({
            where: { guildId: interaction.guildId!, channelId: channel.id },
          })
          .catch(() => {});
        await interaction.editReply({
          content: `${EMOJIS.CHECK} Removed <#${channel.id}> from allowed channels.`,
        });
      }
    },
  },

  {
    name: 'blocked-channels',
    description: 'Manage channels where the bot is restricted.',
    category: 'admin',
    permission: 'admin',
    cooldown: 3,
    options: [
      {
        name: 'action',
        description: 'Add or remove a channel.',
        type: 'string',
        required: true,
        choices: [
          { name: 'add', value: 'add' },
          { name: 'remove', value: 'remove' },
          { name: 'list', value: 'list' },
        ],
      },
      { name: 'channel', description: 'Channel to manage.', type: 'channel', required: false },
      { name: 'reason', description: 'Reason for blocking.', type: 'string', required: false },
    ],
    async execute(ctx) {
      const { interaction, database } = ctx;
      await interaction.deferReply({ ephemeral: true });

      const action = interaction.options.getString('action', true);
      const channel = interaction.options.getChannel('channel');
      const reason = interaction.options.getString('reason');

      if (action === 'list') {
        const settings = await database.getGuildSettings(interaction.guildId!);
        const blocked = settings?.blockedChannels ?? [];
        if (blocked.length === 0) {
          await interaction.editReply({ content: `${EMOJIS.INFO} No blocked channels.` });
          return;
        }
        const list = blocked
          .map((c) => `<#${c.channelId}>${c.reason ? ` — ${c.reason}` : ''}`)
          .join('\n');
        await interaction.editReply({
          embeds: [
            new EmbedBuilder()
              .setColor(COLORS.WARNING)
              .setTitle('Blocked Channels')
              .setDescription(list),
          ],
        });
        return;
      }

      if (!channel) {
        await interaction.editReply({ content: `${EMOJIS.CROSS} Please specify a channel.` });
        return;
      }

      if (action === 'add') {
        await database.clientInstance.blockedChannel
          .create({
            data: {
              guildId: interaction.guildId!,
              channelId: channel.id,
              type: 'isVoiceBased' in channel && channel.isVoiceBased() ? 'voice' : 'text',
              reason: reason ?? null,
            },
          })
          .catch(() => {});
        await interaction.editReply({ content: `${EMOJIS.CHECK} Blocked <#${channel.id}>.` });
      } else if (action === 'remove') {
        await database.clientInstance.blockedChannel
          .deleteMany({
            where: { guildId: interaction.guildId!, channelId: channel.id },
          })
          .catch(() => {});
        await interaction.editReply({ content: `${EMOJIS.CHECK} Unblocked <#${channel.id}>.` });
      }
    },
  },

  {
    name: 'prefix-info',
    description: 'Display bot prefix information (slash commands only).',
    category: 'admin',
    permission: 'admin',
    cooldown: 3,
    async execute(ctx) {
      const { interaction } = ctx;
      await interaction.deferReply({ ephemeral: true });

      await interaction.editReply({
        content: `${EMOJIS.INFO} NØX Music uses **slash commands only**. There is no text prefix. Use \`/help\` to see all commands.`,
      });
    },
  },

  {
    name: 'reset-settings',
    description: 'Reset all server settings to defaults.',
    category: 'admin',
    permission: 'admin',
    cooldown: 10,
    options: [
      {
        name: 'confirm',
        description: 'Must be true to confirm the reset.',
        type: 'boolean',
        required: true,
      },
    ],
    async execute(ctx) {
      const { interaction, database } = ctx;
      await interaction.deferReply({ ephemeral: true });

      if (!interaction.options.getBoolean('confirm', true)) {
        await interaction.editReply({ content: `${EMOJIS.INFO} Reset cancelled.` });
        return;
      }

      await database.upsertGuildSettings(interaction.guildId!, {
        djRoleId: null,
        requestChannelId: null,
        announcementChannelId: null,
        voiceChannelId: null,
        playerMessageId: null,
        volume: 80,
        defaultLoopMode: 'off',
        autoplayEnabled: true,
        twentyFourSeven: false,
        maxVolume: 100,
        maxQueueSize: 500,
      });

      await interaction.editReply({
        content: `${EMOJIS.CHECK} Server settings reset to defaults.`,
      });
    },
  },
];
