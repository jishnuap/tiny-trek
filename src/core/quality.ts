/** Device quality settings. M0 only picks a texture size and pixel-ratio cap; M2 adds presets. */

export type TextureSize = 1024 | 2048;

export interface DeviceInfo {
  /** navigator.maxTouchPoints */
  touchPoints: number;
  /** window.devicePixelRatio */
  devicePixelRatio: number;
  /** URL search string, e.g. "?tex=2048" */
  search: string;
}

export interface QualitySettings {
  textureSize: TextureSize;
  /** Upper bound for renderer.setPixelRatio. */
  maxPixelRatio: number;
  isTouch: boolean;
}

export function pickQuality(device: DeviceInfo): QualitySettings {
  const params = new URLSearchParams(device.search);
  const isTouch = device.touchPoints > 0;

  const texParam = params.get('tex');
  const textureSize: TextureSize =
    texParam === '1024' || texParam === '2048'
      ? (Number(texParam) as TextureSize)
      : isTouch
        ? 1024
        : 2048;

  const dprParam = Number(params.get('dpr'));
  const maxPixelRatio =
    Number.isFinite(dprParam) && dprParam > 0
      ? dprParam
      : Math.min(device.devicePixelRatio, isTouch ? 1.5 : 2);

  return { textureSize, maxPixelRatio, isTouch };
}

export function currentDevice(): DeviceInfo {
  return {
    touchPoints: navigator.maxTouchPoints ?? 0,
    devicePixelRatio: window.devicePixelRatio || 1,
    search: window.location.search,
  };
}
