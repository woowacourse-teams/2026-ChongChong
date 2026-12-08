export function isPWA() {
  const isStandalone = navigator.standalone === true;
  const isStandaloneDisplayMode = window.matchMedia('(display-mode: standalone)').matches;

  return isStandalone || isStandaloneDisplayMode;
}
