import { REST, Routes } from 'discord.js';
import { validateEnv } from '../config/env.js';
import { CommandRegistry } from '../commands/registry.js';
import { getAllCommands } from '../commands/index.js';

try {
  process.loadEnvFile('.env');
} catch {
  // Rely on process environment
}

async function deploy(): Promise<void> {
  const env = validateEnv(process.env);

  const registry = new CommandRegistry();
  registry.registerAll(getAllCommands());
  const body = registry.toDiscordJson();

  const rest = new REST({ version: '10' }).setToken(env.DISCORD_TOKEN);

  if (env.DISCORD_GUILD_ID) {
    await rest.put(Routes.applicationGuildCommands(env.DISCORD_CLIENT_ID, env.DISCORD_GUILD_ID), {
      body,
    });
    console.log(`Registered ${body.length} guild commands in ${env.DISCORD_GUILD_ID}`);
  } else {
    await rest.put(Routes.applicationCommands(env.DISCORD_CLIENT_ID), { body });
    console.log(`Registered ${body.length} global commands`);
  }
}

deploy().catch((error) => {
  console.error('Command deployment failed:', error);
  process.exit(1);
});
