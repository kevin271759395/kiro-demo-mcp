import { useState, useEffect } from 'react';

export interface BreakpointConfig {
  mobile: number;
  tablet: number;
  desktop: number;
}

export interface ResponsiveState {
  isMobile: boolean;
  isTablet: boolean;
  isDesktop: boolean;
  width: number;
  height: number;
  orientation: 'portrait' | 'landscape';
  isTouchDevice: boolean;
  prefersReducedMotion: boolean;
  prefersHighContrast: boolean;
  prefersDarkMode: boolean;
}

const defaultBreakpoints: BreakpointConfig = {
  mobile: 768,
  tablet: 1024,
  desktop: 1200
};

/**
 * Hook to manage responsive layout state
 */
export const useResponsiveLayout = (breakpoints: BreakpointConfig = defaultBreakpoints): ResponsiveState => {
  const [state, setState] = useState<ResponsiveState>(() => {
    if (typeof window === 'undefined') {
      return {
        isMobile: false,
        isTablet: false,
        isDesktop: true,
        width: 1200,
        height: 800,
        orientation: 'landscape',
        isTouchDevice: false,
        prefersReducedMotion: false,
        prefersHighContrast: false,
        prefersDarkMode: false
      };
    }

    const width = window.innerWidth;
    const height = window.innerHeight;
    
    return {
      isMobile: width < breakpoints.mobile,
      isTablet: width >= breakpoints.mobile && width < breakpoints.desktop,
      isDesktop: width >= breakpoints.desktop,
      width,
      height,
      orientation: width > height ? 'landscape' : 'portrait',
      isTouchDevice: 'ontouchstart' in window || navigator.maxTouchPoints > 0,
      prefersReducedMotion: window.matchMedia('(prefers-reduced-motion: reduce)').matches,
      prefersHighContrast: window.matchMedia('(prefers-contrast: high)').matches,
      prefersDarkMode: window.matchMedia('(prefers-color-scheme: dark)').matches
    };
  });

  useEffect(() => {
    const updateState = () => {
      const width = window.innerWidth;
      const height = window.innerHeight;
      
      setState({
        isMobile: width < breakpoints.mobile,
        isTablet: width >= breakpoints.mobile && width < breakpoints.desktop,
        isDesktop: width >= breakpoints.desktop,
        width,
        height,
        orientation: width > height ? 'landscape' : 'portrait',
        isTouchDevice: 'ontouchstart' in window || navigator.maxTouchPoints > 0,
        prefersReducedMotion: window.matchMedia('(prefers-reduced-motion: reduce)').matches,
        prefersHighContrast: window.matchMedia('(prefers-contrast: high)').matches,
        prefersDarkMode: window.matchMedia('(prefers-color-scheme: dark)').matches
      });
    };

    // Listen for resize events
    window.addEventListener('resize', updateState);
    
    // Listen for orientation changes
    window.addEventListener('orientationchange', updateState);

    // Listen for media query changes
    const reducedMotionQuery = window.matchMedia('(prefers-reduced-motion: reduce)');
    const highContrastQuery = window.matchMedia('(prefers-contrast: high)');
    const darkModeQuery = window.matchMedia('(prefers-color-scheme: dark)');

    const handleMediaQueryChange = () => updateState();

    reducedMotionQuery.addEventListener('change', handleMediaQueryChange);
    highContrastQuery.addEventListener('change', handleMediaQueryChange);
    darkModeQuery.addEventListener('change', handleMediaQueryChange);

    return () => {
      window.removeEventListener('resize', updateState);
      window.removeEventListener('orientationchange', updateState);
      reducedMotionQuery.removeEventListener('change', handleMediaQueryChange);
      highContrastQuery.removeEventListener('change', handleMediaQueryChange);
      darkModeQuery.removeEventListener('change', handleMediaQueryChange);
    };
  }, [breakpoints]);

  return state;
};

/**
 * Hook to detect if user is using touch input
 */
export const useTouchDetection = () => {
  const [isTouchDevice, setIsTouchDevice] = useState(false);
  const [isCurrentlyTouching, setIsCurrentlyTouching] = useState(false);

  useEffect(() => {
    const detectTouch = () => {
      setIsTouchDevice('ontouchstart' in window || navigator.maxTouchPoints > 0);
    };

    const handleTouchStart = () => setIsCurrentlyTouching(true);
    const handleTouchEnd = () => setIsCurrentlyTouching(false);
    const handleMouseDown = () => setIsCurrentlyTouching(false);

    detectTouch();
    
    window.addEventListener('touchstart', handleTouchStart);
    window.addEventListener('touchend', handleTouchEnd);
    window.addEventListener('mousedown', handleMouseDown);

    return () => {
      window.removeEventListener('touchstart', handleTouchStart);
      window.removeEventListener('touchend', handleTouchEnd);
      window.removeEventListener('mousedown', handleMouseDown);
    };
  }, []);

  return { isTouchDevice, isCurrentlyTouching };
};

/**
 * Hook to manage viewport-based responsive classes
 */
export const useResponsiveClasses = (breakpoints: BreakpointConfig = defaultBreakpoints) => {
  const responsive = useResponsiveLayout(breakpoints);

  const getResponsiveClasses = (baseClasses: string, responsiveClasses?: {
    mobile?: string;
    tablet?: string;
    desktop?: string;
  }) => {
    let classes = baseClasses;

    if (responsiveClasses) {
      if (responsive.isMobile && responsiveClasses.mobile) {
        classes += ` ${responsiveClasses.mobile}`;
      } else if (responsive.isTablet && responsiveClasses.tablet) {
        classes += ` ${responsiveClasses.tablet}`;
      } else if (responsive.isDesktop && responsiveClasses.desktop) {
        classes += ` ${responsiveClasses.desktop}`;
      }
    }

    // Add utility classes based on device capabilities
    if (responsive.isTouchDevice) {
      classes += ' touch-device';
    }

    if (responsive.prefersReducedMotion) {
      classes += ' reduce-motion';
    }

    if (responsive.prefersHighContrast) {
      classes += ' high-contrast';
    }

    if (responsive.prefersDarkMode) {
      classes += ' dark-mode';
    }

    return classes;
  };

  return {
    ...responsive,
    getResponsiveClasses
  };
};

/**
 * Hook to manage container-based responsive behavior
 */
export const useContainerQuery = (containerRef: React.RefObject<HTMLElement>) => {
  const [containerWidth, setContainerWidth] = useState(0);
  const [containerHeight, setContainerHeight] = useState(0);

  useEffect(() => {
    if (!containerRef.current) return;

    const resizeObserver = new ResizeObserver((entries) => {
      for (const entry of entries) {
        setContainerWidth(entry.contentRect.width);
        setContainerHeight(entry.contentRect.height);
      }
    });

    resizeObserver.observe(containerRef.current);

    return () => resizeObserver.disconnect();
  }, [containerRef]);

  const isContainerSmall = containerWidth < 400;
  const isContainerMedium = containerWidth >= 400 && containerWidth < 800;
  const isContainerLarge = containerWidth >= 800;

  return {
    containerWidth,
    containerHeight,
    isContainerSmall,
    isContainerMedium,
    isContainerLarge
  };
};