import { View } from 'react-native-web';
import type { ComponentProps } from 'react';

export function LinearGradient({ colors, start: _start, end: _end, style, ...rest }: ComponentProps<typeof View> & {
  colors: string[]; start?: object; end?: object;
}) {
  return <View {...rest} style={[style, { backgroundImage: `linear-gradient(135deg, ${colors.join(',')})` }]} />;
}
