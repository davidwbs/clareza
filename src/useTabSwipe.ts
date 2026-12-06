import { useRef } from 'react';
import { Animated, Easing, Platform } from 'react-native';
import type { GestureResponderEvent } from 'react-native';

type Start = { x: number; y: number; horizontal: boolean };
const usesNativeDriver = Platform.OS !== 'web';

export function useTabSwipe(index: number, count: number, enabled: boolean, move: (index: number) => void) {
  const start = useRef<Start | null>(null);
  const position = useRef(new Animated.Value(0)).current;
  const rest = () => Animated.timing(position, { toValue: 0, duration: 170, easing: Easing.out(Easing.cubic), useNativeDriver: usesNativeDriver }).start();
  const cancel = () => {
    if (start.current?.horizontal) rest();
    start.current = null;
  };
  const onTouchStart = (event: GestureResponderEvent) => {
    if (!enabled || index < 0 || event.nativeEvent.touches.length !== 1) { cancel(); return; }
    const point = event.nativeEvent.touches[0];
    start.current = { x: point.pageX, y: point.pageY, horizontal: false };
  };
  const onTouchMove = (event: GestureResponderEvent) => {
    const origin = start.current;
    if (!origin) return;
    if (event.nativeEvent.touches.length !== 1) { cancel(); return; }
    const point = event.nativeEvent.touches[0];
    const dx = point.pageX - origin.x;
    const dy = Math.abs(point.pageY - origin.y);
    if (!origin.horizontal && dy >= 12 && dy > Math.abs(dx)) { cancel(); return; }
    if (!origin.horizontal && (Math.abs(dx) < 14 || Math.abs(dx) < dy * 1.5)) return;
    origin.horizontal = true;
    const next = index + (dx < 0 ? 1 : -1);
    position.setValue(next >= 0 && next < count ? Math.max(-38, Math.min(38, dx * 0.2)) : 0);
  };
  const onTouchEnd = (event: GestureResponderEvent) => {
    const origin = start.current;
    start.current = null;
    const point = event.nativeEvent.changedTouches[0];
    if (!enabled || !origin || !point) return;
    const dx = point.pageX - origin.x;
    const dy = Math.abs(point.pageY - origin.y);
    const direction = dx < 0 ? 1 : -1;
    const next = index + direction;
    if (Math.abs(dx) >= 54 && Math.abs(dx) >= dy * 1.5 && next >= 0 && next < count) {
      position.setValue(direction * 28);
      move(next);
      rest();
    } else if (origin.horizontal) rest();
  };

  return { position, onTouchStart, onTouchMove, onTouchEnd, onTouchCancel: cancel };
}
