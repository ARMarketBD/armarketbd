// Runs both provider sandboxes: `bun run sandbox`. See docs/integrations.md.
import { MIMSMS_SANDBOX_LOGIN, MimsmsSandbox } from './mimsmsSandbox';
import { PAPERFLY_SANDBOX_LOGIN, PAPERFLY_SANDBOX_MERCHANT, PaperflySandbox } from './paperflySandbox';

const paperfly = await new PaperflySandbox().start(Number(process.env.PAPERFLY_SANDBOX_PORT) || 4901);
const mimsms = await new MimsmsSandbox().start(Number(process.env.MIMSMS_SANDBOX_PORT) || 4902);
console.log(`Paperfly sandbox: ${paperfly.url}`, { ...PAPERFLY_SANDBOX_LOGIN, merchant_code: PAPERFLY_SANDBOX_MERCHANT });
console.log(`MiMSMS sandbox:   ${mimsms.url}/api/V2/SMS`, MIMSMS_SANDBOX_LOGIN);
console.log(`Received SMS:     ${mimsms.url}/_sandbox/state`);
