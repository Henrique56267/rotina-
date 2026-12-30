import { config } from './config.js';
import { createApp } from './app.js';
import { getProviderStatuses } from './ai/router.js';

const app = createApp();

app.listen(config.port, () => {
  const active = getProviderStatuses().find((p) => p.active);
  console.log(`\n  AVENIQ AI Server listening on http://localhost:${config.port}`);
  console.log(`  Active AI mode: ${active?.label ?? 'local'} (${active?.model ?? 'local-rules-v1'})`);
  if (!config.hasPersistentEncryptionKey) {
    console.log(
      '  Note: AVENIQ_ENCRYPTION_KEY not set — using ephemeral key for this dev session.'
    );
  }
  console.log('');
});
