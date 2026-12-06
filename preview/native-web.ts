export * from 'react-native-web';
import { createElement } from 'react';
import type { ComponentProps } from 'react';
import { Modal as BrowserModal } from 'react-native-web';

export function Modal(props: ComponentProps<typeof BrowserModal>) {
  return createElement(BrowserModal, { ...props, animationType: props.transparent ? props.animationType : 'none' });
}

export const Alert = { alert(title: string, detail: string, buttons?: { text: string; style?: string; onPress?: () => void }[]) {
  const action = buttons?.find(button => button.style === 'destructive');
  if (action) {
    if (window.confirm(`${title}\n\n${detail}`)) action.onPress?.();
  } else window.alert(`${title}\n\n${detail}`);
} };
