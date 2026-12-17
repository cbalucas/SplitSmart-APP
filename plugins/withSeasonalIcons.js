/**
 * Íconos de temporada: pasa el ícono del escritorio de MainActivity a un <activity-alias> por
 * cada ícono. El cambio lo hace el módulo modules/seasonal-icon.
 */
const { withAndroidManifest } = require('expo/config-plugins');

const ALIASES = [
  { name: 'Default', icon: 'ic_launcher', round: 'ic_launcher_round', enabled: true },
  { name: 'Xmas', icon: 'ic_launcher_xmas', round: 'ic_launcher_xmas', enabled: false },
  { name: 'NewYear', icon: 'ic_launcher_newyear', round: 'ic_launcher_newyear', enabled: false },
];

const isLauncher = (filter) =>
  (filter.category || []).some((c) => c.$['android:name'] === 'android.intent.category.LAUNCHER');

module.exports = (config) =>
  withAndroidManifest(config, (cfg) => {
    const app = cfg.modResults.manifest.application[0];
    const main = app.activity.find((a) => a.$['android:name'] === '.MainActivity');
    main['intent-filter'] = (main['intent-filter'] || []).filter((f) => !isLauncher(f));

    app['activity-alias'] = ALIASES.map(({ name, icon, round, enabled }) => ({
      $: {
        'android:name': `.Launcher${name}`,
        'android:targetActivity': '.MainActivity',
        'android:enabled': String(enabled),
        'android:exported': 'true',
        'android:icon': `@mipmap/${icon}`,
        'android:roundIcon': `@mipmap/${round}`,
      },
      'intent-filter': [
        {
          action: [{ $: { 'android:name': 'android.intent.action.MAIN' } }],
          category: [{ $: { 'android:name': 'android.intent.category.LAUNCHER' } }],
        },
      ],
    }));
    return cfg;
  });
