// Dopame OS backend entry for Haven.
//
// The runtime gives us ACDE_APP_DATA (writable, also the cwd) and rewrites
// listen(PORT) to an AF_UNIX socket in ACDE_APP_SOCKETS. Haven itself is
// loaded unchanged after the environment is prepared; Bun.build inlines
// __dirname, so every resource path comes from HAVEN_WEB_ROOT instead.

import { join } from 'node:path'

process.env.HAVEN_DATA_DIR ||= process.env.ACDE_APP_DATA
process.env.FORCE_HTTP = 'true'
process.env.HAVEN_DATABASE_URL = ''
process.env.HAVEN_WEB_ROOT ||= join(import.meta.dirname, '..', 'web')

// Dynamic on purpose: Haven reads HAVEN_DATA_DIR / FORCE_HTTP / HAVEN_WEB_ROOT
// while its module body evaluates, so a static import would hoist above the
// assignments above and start with the wrong directories.
await import('../upstream/server.js')
