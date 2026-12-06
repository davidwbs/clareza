import type { PropsWithChildren } from 'react';
import { View } from 'react-native-web';
export const SafeAreaProvider = ({ children }: PropsWithChildren) => children;
export const SafeAreaView = View;
