// Imported first by scripts that need .env before other modules load (lib/email reads
// RESEND_API_KEY at import time).
import { loadEnvConfig } from '@next/env';

loadEnvConfig(process.cwd());
