import { checkDatabase, createDriver, loadRootEnv } from '@crw/cypher';
import { buildApp } from './app';
import { loadConfig } from './config';
import { createWallService } from './wall-service';

loadRootEnv();
const config = loadConfig();
const driver = createDriver(config);

const app = buildApp({
  checkDatabase: () => checkDatabase(driver, config.NEO4J_DATABASE),
  wall: createWallService({ driver, database: config.NEO4J_DATABASE }),
  logLevel: config.LOG_LEVEL,
});

app.addHook('onClose', async () => {
  await driver.close();
});

for (const signal of ['SIGINT', 'SIGTERM'] as const) {
  process.once(signal, () => {
    void app.close().then(() => process.exit(0));
  });
}

await app.listen({ host: config.API_HOST, port: config.API_PORT });
