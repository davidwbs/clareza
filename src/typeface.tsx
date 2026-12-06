import { useFonts } from 'expo-font';
import { createContext, useContext } from 'react';
import type { ReactNode } from 'react';
import { StyleSheet, Text as NativeText } from 'react-native';
import type { TextProps } from 'react-native';

const fonts = {
  ClarezaRegular: require('../assets/fonts/Manrope_400Regular.ttf'),
  ClarezaSemibold: require('../assets/fonts/Manrope_600SemiBold.ttf'),
  ClarezaBold: require('../assets/fonts/Manrope_700Bold.ttf'),
  ClarezaExtraBold: require('../assets/fonts/Manrope_800ExtraBold.ttf'),
  GoogleSans: require('../assets/auth/GoogleSans_500Medium.ttf'),
};
const TypefaceContext = createContext(false);

export function TypefaceProvider({ children }: { children: ReactNode }) {
  const [loaded] = useFonts(fonts);
  return <TypefaceContext.Provider value={loaded}>{children}</TypefaceContext.Provider>;
}

export function useTypeface() {
  return useContext(TypefaceContext) ? 'ClarezaRegular' : undefined;
}

export function Text({ style, ...props }: TextProps) {
  const loaded = useContext(TypefaceContext);
  if (!loaded) return <NativeText {...props} style={style} />;
  const weight = Number(StyleSheet.flatten(style)?.fontWeight);
  const fontFamily = weight >= 800 ? 'ClarezaExtraBold' : weight >= 700 ? 'ClarezaBold'
    : weight >= 600 ? 'ClarezaSemibold' : 'ClarezaRegular';
  return <NativeText {...props} style={[style, { fontFamily, fontWeight: 'normal' }]} />;
}
