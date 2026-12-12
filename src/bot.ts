import { Client, GatewayIntentBits, Partials, MessageFlags, type Interaction } from 'discord.js';
import type { Env } from './config/env.js';
import type { Logger } from './config/logger.js';
import { DatabaseService } from './services/database/index.js';
import { MemoryService } from './services/memory/index.js';
import { MusicManager } from './services/music-manager.js';
import { PermissionManager } from './services/permission-manager.js';
import { CommandRegistry } from './commands/registry.js';
import { RateLimiter } from './services/rate-limiter.js';
import { getAllCommands } from './commands/index.js';
import { CommandHandler } from './events/command-handler.js';
import { EventHandler } from './events/handler.js';

/**
 * NØX Music bot bootstrap: owns the Discord client and wires all services.
 */
export class NoxMusicBot {
  readonly client: Client;
  private database: DatabaseService;
  private memory: MemoryService;
  private music: MusicManager;
  private permissions: PermissionManager;
  private registry: CommandRegistry;
  private commandHandler: CommandHandler;
  private eventHandler: EventHandler;
  private shuttingDown = false;

  constructor(
    private env: Env,
    private logger: Logger,
  ) {
    this.client = new Client({
      intents: [GatewayIntentBits.Guilds, GatewayIntentBits.GuildVoiceStates],
      partials: [Partials.Channel],
    });

    this.database = new DatabaseService(env);
    this.memory = new MemoryService(env);
    this.music = new MusicManager(this.client, env, logger, this.database);
    this.permissions = new PermissionManager(this.database, this.memory);

    this.registry = new CommandRegistry();
    this.registry.registerAll(getAllCommands());

    const rateLimiter = new RateLimiter(
      this.memory,
      logger,
      env.RATE_LIMIT_MAX,
      env.RATE_LIMIT_WINDOW_MS,
    );

    this.commandHandler = new CommandHandler(
      this.registry,
      this.client,
      this.music,
      this.permissions,
      this.database,
      this.memory,
      logger,
      rateLimiter,
    );
    this.eventHandler = new EventHandler(
      this.client,
      this.music,
      this.permissions,
      this.database,
      logger,
    );
  }

  get commandRegistry(): CommandRegistry {
    return this.registry;
  }

  async start(): Promise<void> {
    this.logger.info('Starting NØX Music...');

    await this.database.connect();
    this.logger.info('Database connected');

    this.eventHandler.register();

    this.client.on('clientReady', () => {
      this.logger.info(
        { user: this.client.user?.tag, guilds: this.client.guilds.cache.size },
        'NØX Music is online',
      );
      void this.syncApplicationCommands();
    });

    this.client.on('interactionCreate', (interaction) => {
      void this.dispatchInteraction(interaction);
    });

    await this.client.login(this.env.DISCORD_TOKEN);
  }

  private async dispatchInteraction(interaction: Interaction): Promise<void> {
    try {
      if (interaction.isChatInputCommand()) {
        await this.commandHandler.handle(interaction);
      } else if (interaction.isButton()) {
        await this.eventHandler.handleButton(interaction);
      } else if (interaction.isStringSelectMenu()) {
        await this.eventHandler.handleSelectMenu(interaction);
      } else if (interaction.isModalSubmit()) {
        await this.eventHandler.handleModal(interaction);
      }
    } catch (err) {
      this.logger.error({ err }, 'Unhandled interaction error');
      if (interaction.isRepliable() && !interaction.replied && !interaction.deferred) {
        await interaction
          .reply({ content: 'An unexpected error occurred.', flags: MessageFlags.Ephemeral })
          .catch(() => {});
      }
    }
  }

  /**
   * Register slash commands on startup (idempotent PUT). Guild commands when
   * DISCORD_GUILD_ID is set (instant), otherwise global commands.
   */
  private async syncApplicationCommands(): Promise<void> {
    try {
      const body = this.registry.toDiscordJson();

      if (this.env.DISCORD_GUILD_ID) {
        const guild = await this.client.guilds.fetch(this.env.DISCORD_GUILD_ID).catch(() => null);
        if (!guild) {
          this.logger.warn(
            { guildId: this.env.DISCORD_GUILD_ID },
            'DISCORD_GUILD_ID not found; skipping guild command registration',
          );
          return;
        }
        await guild.commands.set(body as unknown as Parameters<typeof guild.commands.set>[0]);
        this.logger.info({ count: body.length, scope: 'guild' }, 'Slash commands registered');
        return;
      }

      const application = this.client.application;
      if (!application) return;
      await application.commands.set(
        body as unknown as Parameters<typeof application.commands.set>[0],
      );
      this.logger.info({ count: body.length, scope: 'global' }, 'Slash commands registered');
    } catch (err) {
      this.logger.error({ err }, 'Failed to register slash commands on startup');
    }
  }

  async stop(): Promise<void> {
    if (this.shuttingDown) return;
    this.shuttingDown = true;

    this.logger.info('Shutting down NØX Music...');

    await this.music.shutdown().catch((err) => this.logger.error({ err }, 'Music shutdown failed'));
    await this.memory
      .disconnect()
      .catch((err) => this.logger.error({ err }, 'Redis disconnect failed'));
    await this.database
      .disconnect()
      .catch((err) => this.logger.error({ err }, 'Database disconnect failed'));

    await this.client.destroy();
    this.logger.info('Shutdown complete');
  }
}
