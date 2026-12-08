export function isIOS() {
  const isAppleDevice = /iPad|iPhone|iPod/.test(navigator.userAgent);
  // 데스크톱 사이트 모드 IPad 감지
  const isIPadOS = navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1;
  return isAppleDevice || isIPadOS;
}
