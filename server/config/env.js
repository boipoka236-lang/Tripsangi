import dotenv from 'dotenv';
import { fileURLToPath } from 'node:url';

// Load server settings before provider clients are initialized, with root defaults as a fallback.
dotenv.config({ path: fileURLToPath(new URL('../.env', import.meta.url)), override: true });
dotenv.config({ path: fileURLToPath(new URL('../../.env', import.meta.url)) });
