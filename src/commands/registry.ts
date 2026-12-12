import type { ChatInputCommandInteraction, Client, GuildMember } from 'discord.js';
import type { PermissionLevel } from '../config/constants.js';
import type { MusicManager } from '../services/music-manager.js';
import type { PermissionManager } from '../services/permission-manager.js';
import type { DatabaseService } from '../services/database/index.js';
import type { MemoryService } from '../services/memory/index.js';
import type { Logger } from '../config/logger.js';

export interface CommandContext {
  interaction: ChatInputCommandInteraction;
  client: Client;
  music: MusicManager;
  permissions: PermissionManager;
  database: DatabaseService;
  memory: MemoryService;
  logger: Logger;
  member: GuildMember;
}

export type OptionType =
  'string' | 'integer' | 'boolean' | 'user' | 'channel' | 'role' | 'attachment' | 'subcommand';

export interface CommandOption {
  name: string;
  description: string;
  type: OptionType;
  required?: boolean;
  choices?: { name: string; value: string | number }[];
  min?: number;
  max?: number;
  autocomplete?: boolean;
  /** Nested options for subcommand type */
  options?: CommandOption[];
}

export interface SlashCommand {
  name: string;
  description: string;
  category: 'playback' | 'queue' | 'playlist' | 'effects' | 'utility' | 'admin';
  permission?: PermissionLevel;
  options?: CommandOption[];
  /** Cooldown in seconds per user */
  cooldown?: number;
  execute(ctx: CommandContext): Promise<void>;
}

/** Discord Application Command Option Types */
const OPTION_TYPE_MAP: Record<Exclude<OptionType, 'subcommand'>, number> = {
  string: 3,
  integer: 4,
  boolean: 5,
  user: 6,
  channel: 7,
  role: 8,
  attachment: 11,
};

const SUBCOMMAND_TYPE = 1;

export class CommandRegistry {
  private commands: Map<string, SlashCommand> = new Map();
  private cooldowns: Map<string, Map<string, number>> = new Map();

  register(command: SlashCommand): void {
    if (this.commands.has(command.name)) {
      throw new Error(`Command ${command.name} is already registered`);
    }
    this.commands.set(command.name, command);
  }

  registerAll(commands: SlashCommand[]): void {
    for (const cmd of commands) {
      this.register(cmd);
    }
  }

  get(name: string): SlashCommand | undefined {
    return this.commands.get(name);
  }

  getAll(): SlashCommand[] {
    return Array.from(this.commands.values());
  }

  /**
   * Check and apply cooldown. Returns remaining seconds if on cooldown, else 0.
   */
  checkCooldown(commandName: string, userId: string): number {
    const cooldown = this.commands.get(commandName)?.cooldown ?? 3;
    const now = Date.now();

    if (!this.cooldowns.has(commandName)) {
      this.cooldowns.set(commandName, new Map());
    }
    const userCooldowns = this.cooldowns.get(commandName)!;

    const expiration = userCooldowns.get(userId);
    if (expiration && now < expiration) {
      return Math.ceil((expiration - now) / 1000);
    }

    userCooldowns.set(userId, now + cooldown * 1000);
    return 0;
  }

  /**
   * Convert registered commands to Discord API application command JSON.
   */
  toDiscordJson() {
    return this.getAll().map((cmd) => ({
      name: cmd.name,
      description: cmd.description,
      options: (cmd.options ?? []).map((opt) => this.optionToJson(opt)),
      dm_permission: false,
    }));
  }

  private optionToJson(opt: CommandOption): Record<string, unknown> {
    if (opt.type === 'subcommand') {
      return {
        type: SUBCOMMAND_TYPE,
        name: opt.name,
        description: opt.description,
        options: (opt.options ?? []).map((o) => this.optionToJson(o)),
      };
    }

    return {
      name: opt.name,
      description: opt.description,
      type: OPTION_TYPE_MAP[opt.type],
      required: opt.required ?? false,
      choices: opt.choices?.map((c) => ({ name: c.name, value: c.value })),
      min_value: opt.min,
      max_value: opt.max,
      autocomplete: opt.autocomplete,
    };
  }
}
