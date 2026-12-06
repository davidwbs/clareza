export default { addEventListener(listener: (state: { isConnected: boolean; isInternetReachable: boolean }) => void) {
  const publish = () => {
    const online = navigator.onLine;
    listener({ isConnected: online, isInternetReachable: online });
  };
  window.addEventListener('online', publish);
  window.addEventListener('offline', publish);
  publish();
  return () => {
    window.removeEventListener('online', publish);
    window.removeEventListener('offline', publish);
  };
} };
