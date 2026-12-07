/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { useState, useEffect, useCallback } from 'react';

export type DeviceType = 'mobile' | 'tablet' | 'desktop';

export interface DeviceInfo {
  deviceType: DeviceType;
  width: number;
  isMobile: boolean;
  isTablet: boolean;
  isDesktop: boolean;
  isPermitted: boolean;
}

const MOBILE_MAX_WIDTH = 767;
const TABLET_MAX_WIDTH = 1023;

function getViewportMetrics(): {
  deviceType: DeviceType;
  width: number;
  isMobile: boolean;
  isTablet: boolean;
  isDesktop: boolean;
} {
  if (typeof window === 'undefined') {
    return {
      deviceType: 'desktop',
      width: 1280,
      isMobile: false,
      isTablet: false,
      isDesktop: true,
    };
  }

  const width = window.innerWidth;

  if (width <= MOBILE_MAX_WIDTH) {
    return {
      deviceType: 'mobile',
      width,
      isMobile: true,
      isTablet: false,
      isDesktop: false,
    };
  }

  if (width <= TABLET_MAX_WIDTH) {
    return {
      deviceType: 'tablet',
      width,
      isMobile: false,
      isTablet: true,
      isDesktop: false,
    };
  }

  return {
    deviceType: 'desktop',
    width,
    isMobile: false,
    isTablet: false,
    isDesktop: true,
  };
}

export function useDeviceDetection(): DeviceInfo {
  const [metrics, setMetrics] = useState(getViewportMetrics);

  const updateDetection = useCallback(() => {
    setMetrics(getViewportMetrics());
  }, []);

  useEffect(() => {
    updateDetection();

    window.addEventListener('resize', updateDetection);
    window.addEventListener('orientationchange', updateDetection);

    return () => {
      window.removeEventListener('resize', updateDetection);
      window.removeEventListener('orientationchange', updateDetection);
    };
  }, [updateDetection]);

  return {
    ...metrics,
    isPermitted: true,
  };
}
