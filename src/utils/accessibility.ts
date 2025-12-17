import React from 'react';

/**
 * Accessibility utilities for keyboard navigation and ARIA support
 */

export interface KeyboardNavigationOptions {
  container: HTMLElement;
  selector: string;
  loop?: boolean;
  onSelect?: (element: HTMLElement) => void;
}

export class KeyboardNavigationManager {
  private container: HTMLElement;
  private selector: string;
  private loop: boolean;
  private onSelect?: (element: HTMLElement) => void;
  private currentIndex: number = -1;

  constructor(options: KeyboardNavigationOptions) {
    this.container = options.container;
    this.selector = options.selector;
    this.loop = options.loop ?? true;
    this.onSelect = options.onSelect;
    
    this.setupEventListeners();
  }

  private setupEventListeners() {
    this.container.addEventListener('keydown', this.handleKeyDown.bind(this));
    this.container.addEventListener('focusin', this.handleFocusIn.bind(this));
  }

  private handleKeyDown(event: KeyboardEvent) {
    const elements = this.getFocusableElements();
    if (elements.length === 0) return;

    switch (event.key) {
      case 'ArrowDown':
      case 'ArrowRight':
        event.preventDefault();
        this.moveNext(elements);
        break;
      case 'ArrowUp':
      case 'ArrowLeft':
        event.preventDefault();
        this.movePrevious(elements);
        break;
      case 'Home':
        event.preventDefault();
        this.moveToFirst(elements);
        break;
      case 'End':
        event.preventDefault();
        this.moveToLast(elements);
        break;
      case 'Enter':
      case ' ':
        event.preventDefault();
        this.selectCurrent(elements);
        break;
      case 'Escape':
        this.blur();
        break;
    }
  }

  private handleFocusIn(event: FocusEvent) {
    const elements = this.getFocusableElements();
    const target = event.target as HTMLElement;
    const index = elements.indexOf(target);
    if (index !== -1) {
      this.currentIndex = index;
    }
  }

  private getFocusableElements(): HTMLElement[] {
    return Array.from(this.container.querySelectorAll(this.selector)) as HTMLElement[];
  }

  private moveNext(elements: HTMLElement[]) {
    if (this.currentIndex < elements.length - 1) {
      this.currentIndex++;
    } else if (this.loop) {
      this.currentIndex = 0;
    }
    this.focusElement(elements[this.currentIndex]);
  }

  private movePrevious(elements: HTMLElement[]) {
    if (this.currentIndex > 0) {
      this.currentIndex--;
    } else if (this.loop) {
      this.currentIndex = elements.length - 1;
    }
    this.focusElement(elements[this.currentIndex]);
  }

  private moveToFirst(elements: HTMLElement[]) {
    this.currentIndex = 0;
    this.focusElement(elements[this.currentIndex]);
  }

  private moveToLast(elements: HTMLElement[]) {
    this.currentIndex = elements.length - 1;
    this.focusElement(elements[this.currentIndex]);
  }

  private selectCurrent(elements: HTMLElement[]) {
    if (this.currentIndex >= 0 && this.currentIndex < elements.length) {
      const element = elements[this.currentIndex];
      if (this.onSelect) {
        this.onSelect(element);
      } else {
        element.click();
      }
    }
  }

  private focusElement(element: HTMLElement) {
    if (element) {
      element.focus();
      element.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
    }
  }

  private blur() {
    if (document.activeElement instanceof HTMLElement) {
      document.activeElement.blur();
    }
  }

  public destroy() {
    this.container.removeEventListener('keydown', this.handleKeyDown.bind(this));
    this.container.removeEventListener('focusin', this.handleFocusIn.bind(this));
  }
}

/**
 * Focus trap utility for modals and dialogs
 */
export class FocusTrap {
  private container: HTMLElement;
  private firstFocusableElement: HTMLElement | null = null;
  private lastFocusableElement: HTMLElement | null = null;
  private previousActiveElement: HTMLElement | null = null;

  constructor(container: HTMLElement) {
    this.container = container;
    this.setupFocusTrap();
  }

  private setupFocusTrap() {
    this.previousActiveElement = document.activeElement as HTMLElement;
    this.updateFocusableElements();
    this.container.addEventListener('keydown', this.handleKeyDown.bind(this));
    
    // Focus the first focusable element
    if (this.firstFocusableElement) {
      this.firstFocusableElement.focus();
    }
  }

  private updateFocusableElements() {
    const focusableSelector = [
      'button:not([disabled])',
      'input:not([disabled])',
      'select:not([disabled])',
      'textarea:not([disabled])',
      'a[href]',
      '[tabindex]:not([tabindex="-1"])'
    ].join(', ');

    const focusableElements = Array.from(
      this.container.querySelectorAll(focusableSelector)
    ) as HTMLElement[];

    this.firstFocusableElement = focusableElements[0] || null;
    this.lastFocusableElement = focusableElements[focusableElements.length - 1] || null;
  }

  private handleKeyDown(event: KeyboardEvent) {
    if (event.key !== 'Tab') return;

    if (event.shiftKey) {
      // Shift + Tab
      if (document.activeElement === this.firstFocusableElement) {
        event.preventDefault();
        this.lastFocusableElement?.focus();
      }
    } else {
      // Tab
      if (document.activeElement === this.lastFocusableElement) {
        event.preventDefault();
        this.firstFocusableElement?.focus();
      }
    }
  }

  public destroy() {
    this.container.removeEventListener('keydown', this.handleKeyDown.bind(this));
    
    // Restore focus to the previously active element
    if (this.previousActiveElement) {
      this.previousActiveElement.focus();
    }
  }
}

/**
 * ARIA live region announcer for screen readers
 */
export class LiveAnnouncer {
  private liveRegion: HTMLElement;

  constructor() {
    this.liveRegion = this.createLiveRegion();
  }

  private createLiveRegion(): HTMLElement {
    const existing = document.getElementById('live-announcer');
    if (existing) {
      return existing;
    }

    const liveRegion = document.createElement('div');
    liveRegion.id = 'live-announcer';
    liveRegion.setAttribute('aria-live', 'polite');
    liveRegion.setAttribute('aria-atomic', 'true');
    liveRegion.className = 'sr-only';
    document.body.appendChild(liveRegion);
    
    return liveRegion;
  }

  public announce(message: string, priority: 'polite' | 'assertive' = 'polite') {
    this.liveRegion.setAttribute('aria-live', priority);
    this.liveRegion.textContent = message;
    
    // Clear the message after a short delay to allow for re-announcements
    setTimeout(() => {
      this.liveRegion.textContent = '';
    }, 1000);
  }
}

/**
 * Utility functions for accessibility
 */
export const a11yUtils = {
  /**
   * Generate a unique ID for ARIA relationships
   */
  generateId: (prefix: string = 'a11y'): string => {
    return `${prefix}-${Math.random().toString(36).substr(2, 9)}`;
  },

  /**
   * Check if an element is visible to screen readers
   */
  isVisibleToScreenReader: (element: HTMLElement): boolean => {
    const style = window.getComputedStyle(element);
    return !(
      style.display === 'none' ||
      style.visibility === 'hidden' ||
      element.hasAttribute('aria-hidden') ||
      element.hidden
    );
  },

  /**
   * Set up ARIA relationships between elements
   */
  setupAriaRelationship: (
    element: HTMLElement,
    relatedElement: HTMLElement,
    relationship: 'describedby' | 'labelledby' | 'controls' | 'owns'
  ) => {
    const relatedId = relatedElement.id || a11yUtils.generateId();
    if (!relatedElement.id) {
      relatedElement.id = relatedId;
    }
    element.setAttribute(`aria-${relationship}`, relatedId);
  },

  /**
   * Announce status changes to screen readers
   */
  announceStatus: (message: string, priority: 'polite' | 'assertive' = 'polite') => {
    const announcer = new LiveAnnouncer();
    announcer.announce(message, priority);
  },

  /**
   * Check if user prefers reduced motion
   */
  prefersReducedMotion: (): boolean => {
    return window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  },

  /**
   * Check if user prefers high contrast
   */
  prefersHighContrast: (): boolean => {
    return window.matchMedia('(prefers-contrast: high)').matches;
  },

  /**
   * Check if user prefers dark mode
   */
  prefersDarkMode: (): boolean => {
    return window.matchMedia('(prefers-color-scheme: dark)').matches;
  },

  /**
   * Add skip link to page
   */
  addSkipLink: (targetId: string, text: string = 'Skip to main content') => {
    const skipLink = document.createElement('a');
    skipLink.href = `#${targetId}`;
    skipLink.textContent = text;
    skipLink.className = 'skip-link';
    document.body.insertBefore(skipLink, document.body.firstChild);
  },

  /**
   * Manage focus for single-page applications
   */
  manageFocus: {
    /**
     * Set focus to an element and announce the change
     */
    setFocus: (element: HTMLElement, announcement?: string) => {
      element.focus();
      if (announcement) {
        a11yUtils.announceStatus(announcement);
      }
    },

    /**
     * Set focus to the first heading or main content area
     */
    setFocusToMain: () => {
      const main = document.querySelector('main, [role="main"], h1');
      if (main instanceof HTMLElement) {
        main.focus();
      }
    },

    /**
     * Restore focus to a previously focused element
     */
    restoreFocus: (element: HTMLElement | null) => {
      if (element && document.contains(element)) {
        element.focus();
      }
    }
  }
};

/**
 * Hook for React components to use keyboard navigation
 */
export const useKeyboardNavigation = (
  containerRef: React.RefObject<HTMLElement | null>,
  selector: string,
  options?: Partial<KeyboardNavigationOptions>
) => {
  React.useEffect(() => {
    if (!containerRef.current) return;

    const manager = new KeyboardNavigationManager({
      container: containerRef.current,
      selector,
      ...options
    });

    return () => manager.destroy();
  }, [containerRef, selector, options]);
};

/**
 * Hook for React components to use focus trap
 */
export const useFocusTrap = (
  containerRef: React.RefObject<HTMLElement | null>,
  isActive: boolean
) => {
  React.useEffect(() => {
    if (!isActive || !containerRef.current) return;

    const focusTrap = new FocusTrap(containerRef.current);
    return () => focusTrap.destroy();
  }, [containerRef, isActive]);
};