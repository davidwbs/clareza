import { build } from 'esbuild';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { createRequire } from 'node:module';
import { createHash } from 'node:crypto';
import path from 'node:path';

const require = createRequire(import.meta.url);

const aliases = {
  'expo-font': './font.ts',
  'react-native': './native-web.ts',
  'react-native-safe-area-context': './safe-area.tsx',
  'expo-crypto': './crypto.ts',
  'expo-linear-gradient': './gradient.tsx',
  'react-native-svg': './svg.tsx',
  '@react-native-community/netinfo': './netinfo.ts',
  './backend': './demo-backend.ts',
  './src/backend': './demo-backend.ts',
  './src/profilePhoto': './photo.ts',
  './profilePhoto': './photo.ts',
  './deviceFeatures': './deviceFeatures.ts',
  './src/deviceFeatures': './deviceFeatures.ts',
  './googleAuth': './googleAuth.ts',
};
const result = await build({
  absWorkingDir: import.meta.dirname,
  entryPoints: ['main.tsx'], bundle: true, jsx: 'automatic', write: false, minify: true,
  format: 'iife', platform: 'browser', nodePaths: [path.join(import.meta.dirname, 'node_modules')],
  loader: { '.ttf': 'empty', '.png': 'dataurl' },
  tsconfigRaw: { compilerOptions: {} },
  define: { 'process.env.NODE_ENV': '"production"', __DEV__: 'false', global: 'globalThis' },
  plugins: [{ name: 'preview-platform', setup(bundle) {
    bundle.onResolve({ filter: /^react(\/.*)?$/ }, args => ({ path: require.resolve(args.path) }));
    bundle.onResolve({ filter: /^lucide-react-native$/ }, () => ({ path: require.resolve('lucide-react') }));
    bundle.onResolve({ filter: /^(react-native|react-native-svg|react-native-safe-area-context|expo-font|expo-crypto|expo-linear-gradient|@react-native-community\/netinfo|\.\/(src\/)?(backend|profilePhoto|deviceFeatures|googleAuth))$/ }, args => ({
      path: path.resolve(import.meta.dirname, aliases[args.path]),
    }));
  } }],
});
const html = await readFile(new URL('template.html', import.meta.url), 'utf8');
const script = result.outputFiles[0].text.replace(/<\/script/gi, '<\\/script');
const scriptHash = createHash('sha256').update(script).digest('base64');
const weights = { ClarezaRegular: '400Regular', ClarezaSemibold: '600SemiBold', ClarezaBold: '700Bold', ClarezaExtraBold: '800ExtraBold' };
const fontFaces = await Promise.all(Object.entries(weights).map(async ([name, weight]) => {
  const bytes = await readFile(new URL(`../assets/fonts/Manrope_${weight}.ttf`, import.meta.url));
  return `@font-face{font-family:${name};src:url(data:font/ttf;base64,${bytes.toString('base64')}) format('truetype');font-display:swap}`;
}));
const fontLicense = await readFile(new URL('../assets/fonts/Manrope-OFL.txt', import.meta.url), 'utf8');
const googleFont = await readFile(new URL('../assets/auth/GoogleSans_500Medium.ttf', import.meta.url));
const googleLicense = await readFile(new URL('../assets/auth/GoogleSans-OFL.txt', import.meta.url), 'utf8');
fontFaces.push(`@font-face{font-family:GoogleSans;src:url(data:font/ttf;base64,${googleFont.toString('base64')}) format('truetype');font-display:swap}`);
const favicon = await readFile(new URL('favicon.png', import.meta.url));
await mkdir(new URL('../docs/', import.meta.url), { recursive: true });
await writeFile(new URL('../docs/index.html', import.meta.url),
  html.replace('/* FONT_FACES */', () => `/*\n${fontLicense}\n${googleLicense}\n*/\n${fontFaces.join('\n')}`)
    .replace('/* FAVICON */', () => `data:image/png;base64,${favicon.toString('base64')}`)
    .replace('/* SCRIPT_HASH */', () => `sha256-${scriptHash}`)
    .replace('/* APP_BUNDLE */', () => script));
