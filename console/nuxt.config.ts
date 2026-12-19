// The console is a single-page app (like the Pastil panel): it talks to the ingest/read API through
// its own server routes, so the secret read key never reaches the browser.
export default defineNuxtConfig({
  compatibilityDate: '2026-11-01',
  ssr: false,
  devtools: { enabled: false },

  css: ['~/assets/css/tokens.css', '~/assets/css/base.css', '~/assets/css/workspace.css', '~/assets/css/data-tools.css'],

  app: {
    head: {
      htmlAttrs: { lang: 'fa', dir: 'rtl' },
      title: 'تارانتولا',
      meta: [
        { name: 'viewport', content: 'width=device-width, initial-scale=1, viewport-fit=cover' },
        { name: 'theme-color', content: '#000000' },
        { name: 'color-scheme', content: 'dark' },
      ],
      // Yekan Bakh is a licensed font: its files live in public/fonts and are not committed.
      link: [
        { rel: 'stylesheet', href: '/fonts/yekan-bakh.css' },
        { rel: 'icon', href: '/favicon.ico', sizes: 'any' },
        { rel: 'icon', type: 'image/png', sizes: '32x32', href: '/favicon-32.png' },
        { rel: 'apple-touch-icon', sizes: '180x180', href: '/apple-touch-icon.png' },
        { rel: 'manifest', href: '/manifest.webmanifest' },
      ],
    },
  },

  runtimeConfig: {
    // Server only (never sent to the browser). Override with NUXT_API_BASE / NUXT_READ_KEY.
    apiBase: 'http://localhost:5080',
    // Pastil's account API, used to check admins' credentials (see server/utils/pastilAuth.ts). NUXT_PASTIL_API
    pastilApi: 'https://api.pastil.pet',
    pastilPanelUrl: 'https://panel.pastil.pet',
    ssoPublicOrigin: 'https://t.pastil.pet',
    // HMAC key of the console session cookie, at least 32 characters. NUXT_SESSION_SECRET (required in production)
    sessionSecret: '',
    readKey: 'rk_dev_local_only_secret',
    projectId: 'pastil',
    // Separate private key for app-user identity management; never reuse read/write keys.
    appAuthAdminKey: '',
    goalsFile: './.data/goals.json',
    vendorLinksFile: './.data/vendor-links.json',
    audiencesFile: './.data/audiences.json',
    reportsFile: './.data/reports.json',
    dashboardsFile: './.data/dashboards.json',
    growthFile: './.data/growth.json',
    alertsFile: './.data/alerts.json',
    connectionsFile: './.data/sql-connections.json',
    sqlQueriesFile: './.data/sql-queries.json',
    connectorSecret: '',
    adminOrigin: '',
    localPreview: false,
    workspaceFile: '',
    clientOrigins: 'https://app.pastil.pet,https://pastil.pet',
    public: {
      metabaseUrl: '',
      // The write key is public by design: it only allows sending events.
      writeKey: 'tk_dev_local_only',
      collectUrl: 'http://localhost:5080',
      // Where the built SDK is served from (the console serves it from /sdk in development).
      sdkUrl: 'http://localhost:3100/sdk/tarantula.min.js',
    },
  },

  typescript: { strict: true },
})
