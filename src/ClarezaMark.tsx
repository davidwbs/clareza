import { View } from 'react-native';
import Svg, { Path } from 'react-native-svg';
import { brand } from './brand';

export function ClarezaMark({ size = 34 }: { size?: number }) {
  return <View accessible={false} testID="clareza-brand-mark"
    style={{ width: size, height: size, borderRadius: size * 0.3, backgroundColor: brand.background }}>
    <Svg width={size} height={size} viewBox="0 0 100 100">
      {brand.pages.map(({ fill, path }) => <Path key={fill} fill={fill} d={path} />)}
    </Svg>
  </View>;
}
