/** `npm run bring-back`: see bringBack.ts. It looks for the game on the port it runs on, so give both the same PORT and DATA_DIR. */
import { bringBack } from './bringBack.ts';
import { dataDir } from './dataDir.ts';
import { isPortBusy, port } from './port.ts';

try {
  process.exitCode = await bringBack(process.argv.slice(2), { dataDir, isGameRunning: () => isPortBusy(port) });
} catch (error) {
  console.error('Something went wrong. Any save that was replaced is kept beside it, with "before-bringing-back" in its name:', error);
  process.exitCode = 1;
}
