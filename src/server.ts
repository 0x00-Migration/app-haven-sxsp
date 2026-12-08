// Dopame OS backend entry for Haven.
//
// The runtime gives us ACDE_APP_DATA (writable, also the cwd) and rewrites
// listen(PORT) to an AF_UNIX socket in ACDE_APP_SOCKETS. Haven itself is
// loaded unchanged after the environment is prepared; Bun.build inlines
// __dirname, so every resource path comes from HAVEN_WEB_ROOT instead.

import { existsSync } from 'node:fs'
import { join } from 'node:path'

process.env.HAVEN_DATA_DIR ||= process.env.ACDE_APP_DATA
process.env.FORCE_HTTP = 'true'
process.env.HAVEN_DATABASE_URL = ''
// The package's web/ sits next to backend/. acdev 1.2.2 and later bundle this file to
// backend/src/server.js, so web/ is two levels up; one level up is kept as a fallback.
process.env.HAVEN_WEB_ROOT ||=
  [join(import.meta.dirname, '..', '..', 'web'), join(import.meta.dirname, '..', 'web')]
    .find((dir) => existsSync(join(dir, 'index.html'))) ?? join(import.meta.dirname, '..', '..', 'web')

// Dynamic on purpose: Haven reads HAVEN_DATA_DIR / FORCE_HTTP / HAVEN_WEB_ROOT
// while its module body evaluates, so a static import would hoist above the
// assignments above and start with the wrong directories.
await import('../upstream/server.js')
