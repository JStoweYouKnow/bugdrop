export function collectDeviceInfo() {
  if (typeof window === 'undefined') return {};
  return {
    userAgent: navigator.userAgent,
    screenWidth: window.screen.width,
    screenHeight: window.screen.height,
    viewport: `${window.innerWidth}x${window.innerHeight}`,
    platform: navigator.platform,
    url: window.location.href,
  };
}
