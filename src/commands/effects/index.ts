import { EmbedBuilder } from 'discord.js';
import type { SlashCommand } from '../registry.js';
import { EMOJIS, COLORS, AUDIO_EFFECTS } from '../../config/constants.js';

const EFFECT_INFO: Record<string, { label: string; desc: string }> = {
  bassboost: { label: 'Bass Boost', desc: 'Enhances low-frequency audio.' },
  nightcore: { label: 'Nightcore', desc: 'Increases speed and pitch.' },
  vaporwave: { label: 'Vaporwave', desc: 'Slows down and lowers pitch.' },
  karaoke: { label: 'Karaoke', desc: 'Removes vocals from the track.' },
  '8d': { label: '8D Audio', desc: 'Creates a rotating audio effect.' },
  tremolo: { label: 'Tremolo', desc: 'Adds volume oscillation.' },
  vibrato: { label: 'Vibrato', desc: 'Adds pitch oscillation.' },
  rotation: { label: 'Rotation', desc: 'Rotates audio between channels.' },
  lowpass: { label: 'Low Pass', desc: 'Filters high frequencies.' },
  clear: { label: 'Clear Effects', desc: 'Removes all audio filters.' },
};

export const effectCommand: SlashCommand = {
  name: 'effect',
  description: 'Apply an audio effect to the current track.',
  category: 'effects',
  permission: 'user',
  cooldown: 3,
  options: [
    {
      name: 'effect',
      description: 'Effect to apply.',
      type: 'string',
      required: true,
      choices: AUDIO_EFFECTS.map((e) => ({ name: EFFECT_INFO[e]!.label, value: e })),
    },
  ],
  async execute(ctx) {
    const { interaction, music, permissions, member } = ctx;
    await interaction.deferReply({ ephemeral: true });

    const effect = interaction.options.getString('effect', true);
    const info = EFFECT_INFO[effect];

    const playerCtx = music.getPlayer(interaction.guildId!);
    if (!playerCtx || !playerCtx.currentTrack) {
      await interaction.editReply({ content: `${EMOJIS.CROSS} No track is playing.` });
      return;
    }
    if (!(await permissions.canControlPlayback(member))) {
      await interaction.editReply({ content: `${EMOJIS.CROSS} You need DJ permissions.` });
      return;
    }

    try {
      await music.applyEffect(playerCtx, effect);
      await interaction.editReply({
        content: `${EMOJIS.SPARKLES} Applied **${info?.label ?? effect}** effect.`,
      });
    } catch (err) {
      await interaction.editReply({ content: `${EMOJIS.CROSS} ${(err as Error).message}` });
    }
  },
};

export const equalizerCommand: SlashCommand = {
  name: 'equalizer',
  description: 'Configure individual equalizer bands.',
  category: 'effects',
  permission: 'user',
  cooldown: 3,
  options: [
    {
      name: 'band',
      description: 'Band number (0-14).',
      type: 'integer',
      required: true,
      min: 0,
      max: 14,
    },
    { name: 'gain', description: 'Gain value (-1.0 to 1.0).', type: 'string', required: true },
  ],
  async execute(ctx) {
    const { interaction, music, permissions, member } = ctx;
    await interaction.deferReply({ ephemeral: true });

    const playerCtx = music.getPlayer(interaction.guildId!);
    if (!playerCtx || !playerCtx.currentTrack) {
      await interaction.editReply({ content: `${EMOJIS.CROSS} No track is playing.` });
      return;
    }
    if (!(await permissions.canControlPlayback(member))) {
      await interaction.editReply({ content: `${EMOJIS.CROSS} You need DJ permissions.` });
      return;
    }

    const band = interaction.options.getInteger('band', true);
    const gain = parseFloat(interaction.options.getString('gain', true));
    if (!Number.isFinite(gain) || gain < -1 || gain > 1) {
      await interaction.editReply({
        content: `${EMOJIS.CROSS} Gain must be between -1.0 and 1.0.`,
      });
      return;
    }

    await music.setEqualizer(playerCtx, [{ band, gain }]);
    await interaction.editReply({
      content: `${EMOJIS.SPARKLES} Equalizer band **${band}** set to **${gain.toFixed(2)}**.`,
    });
  },
};

export const filterCommand: SlashCommand = {
  name: 'filter',
  description: 'List available audio filters or reset all of them.',
  category: 'effects',
  permission: 'user',
  cooldown: 2,
  options: [
    {
      name: 'action',
      description: 'Filter action.',
      type: 'string',
      required: true,
      choices: [
        { name: 'list', value: 'list' },
        { name: 'reset', value: 'reset' },
      ],
    },
  ],
  async execute(ctx) {
    const { interaction, music, permissions, member } = ctx;
    await interaction.deferReply({ ephemeral: true });

    const action = interaction.options.getString('action', true);

    if (action === 'list') {
      const list = Object.entries(EFFECT_INFO)
        .map(([key, info]) => `• **${info.label}** (\`${key}\`) — ${info.desc}`)
        .join('\n');
      await interaction.editReply({
        embeds: [
          new EmbedBuilder()
            .setColor(COLORS.PRIMARY)
            .setTitle(`${EMOJIS.Wrench} Available Effects`)
            .setDescription(list)
            .setFooter({ text: 'NØX Music • Use /effect to apply' }),
        ],
      });
      return;
    }

    const playerCtx = music.getPlayer(interaction.guildId!);
    if (!playerCtx || !playerCtx.currentTrack) {
      await interaction.editReply({ content: `${EMOJIS.CROSS} No track is playing.` });
      return;
    }
    if (!(await permissions.canControlPlayback(member))) {
      await interaction.editReply({ content: `${EMOJIS.CROSS} You need DJ permissions.` });
      return;
    }

    try {
      await music.applyEffect(playerCtx, 'clear');
      await interaction.editReply({ content: `${EMOJIS.CHECK} All audio filters reset.` });
    } catch (err) {
      await interaction.editReply({ content: `${EMOJIS.CROSS} ${(err as Error).message}` });
    }
  },
};

export const effectsCommands: SlashCommand[] = [effectCommand, equalizerCommand, filterCommand];
