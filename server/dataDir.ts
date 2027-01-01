/** Where the saves are. The game and everything that looks after its saves must agree on it. */
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const projectRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');

export const dataDir = process.env.DATA_DIR ?? path.join(projectRoot, 'data');
