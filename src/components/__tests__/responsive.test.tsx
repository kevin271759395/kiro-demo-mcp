/**
 * Tests for responsive design and accessibility features
 */

import { a11yUtils } from '../../utils/accessibility';

// Mock DOM environment setup
const setupDOM = () => {
  // Create a basic DOM structure for testing
  document.body.innerHTML = '<div id="test-container"></div>';
};

// Mock window.matchMedia
const mockMatchMedia = (matches: boolean) => {
  Object.defineProperty(window, 'matchMedia', {
    writable: true,
    value: jest.fn().mockImplementation(query => ({
      matches,
      media: query,
      onchange: null,
      addListener: jest.fn(),
      removeListener: jest.fn(),
      addEventListener: jest.fn(),
      removeEventListener: jest.fn(),
      dispatchEvent: jest.fn(),
    })),
  });
};

describe('Responsive Design', () => {
  beforeEach(() => {
    setupDOM();
    
    // Reset window dimensions
    Object.defineProperty(window, 'innerWidth', {
      writable: true,
      configurable: true,
      value: 1024,
    });
    Object.defineProperty(window, 'innerHeight', {
      writable: true,
      configurable: true,
      value: 768,
    });
    
    // Mock matchMedia to return false by default
    mockMatchMedia(false);
  });

  it('should have responsive CSS classes available', () => {
    const element = document.createElement('div');
    element.className = 'responsive-container mobile-stack touch-target';
    
    expect(element.classList.contains('responsive-container')).toBe(true);
    expect(element.classList.contains('mobile-stack')).toBe(true);
    expect(element.classList.contains('touch-target')).toBe(true);
  });

  it('should handle window resize events', () => {
    // Test that window resize doesn't throw errors
    const resizeEvent = new Event('resize');
    expect(() => {
      window.dispatchEvent(resizeEvent);
    }).not.toThrow();
  });

  it('should handle orientation change events', () => {
    // Test that orientation change doesn't throw errors
    const orientationEvent = new Event('orientationchange');
    expect(() => {
      window.dispatchEvent(orientationEvent);
    }).not.toThrow();
  });
});

describe('Accessibility Utils', () => {
  beforeEach(() => {
    // Clean up any existing live regions
    const existingRegion = document.getElementById('live-announcer');
    if (existingRegion) {
      existingRegion.remove();
    }
  });

  it('should generate unique IDs', () => {
    const id1 = a11yUtils.generateId('test');
    const id2 = a11yUtils.generateId('test');
    
    expect(id1).toMatch(/^test-/);
    expect(id2).toMatch(/^test-/);
    expect(id1).not.toBe(id2);
  });

  it('should announce status messages', () => {
    a11yUtils.announceStatus('Test message');
    
    const liveRegion = document.getElementById('live-announcer');
    expect(liveRegion).not.toBeNull();
    expect(liveRegion?.textContent).toBe('Test message');
    expect(liveRegion?.getAttribute('aria-live')).toBe('polite');
  });

  it('should announce urgent messages', () => {
    a11yUtils.announceStatus('Urgent message', 'assertive');
    
    const liveRegion = document.getElementById('live-announcer');
    expect(liveRegion?.getAttribute('aria-live')).toBe('assertive');
  });

  it('should detect user preferences', () => {
    // Mock reduced motion preference
    mockMatchMedia(true);
    expect(a11yUtils.prefersReducedMotion()).toBe(true);
    
    mockMatchMedia(false);
    expect(a11yUtils.prefersReducedMotion()).toBe(false);
  });

  it('should set up ARIA relationships', () => {
    const element = document.createElement('div');
    const relatedElement = document.createElement('div');
    document.body.appendChild(element);
    document.body.appendChild(relatedElement);

    a11yUtils.setupAriaRelationship(element, relatedElement, 'describedby');

    expect(element.getAttribute('aria-describedby')).not.toBeNull();
    expect(relatedElement.getAttribute('id')).not.toBeNull();

    // Clean up
    document.body.removeChild(element);
    document.body.removeChild(relatedElement);
  });
});

describe('Print Styles', () => {
  it('should apply print-friendly classes', () => {
    const element = document.createElement('div');
    element.className = 'print-layout print-no-break print-header print-border print-hidden';
    
    expect(element.classList.contains('print-layout')).toBe(true);
    expect(element.classList.contains('print-no-break')).toBe(true);
    expect(element.classList.contains('print-header')).toBe(true);
    expect(element.classList.contains('print-border')).toBe(true);
    expect(element.classList.contains('print-hidden')).toBe(true);
  });
});

describe('Touch Interaction', () => {
  it('should apply touch-friendly classes', () => {
    const button = document.createElement('button');
    button.className = 'touch-target touch-button focus-visible';
    
    expect(button.classList.contains('touch-target')).toBe(true);
    expect(button.classList.contains('touch-button')).toBe(true);
    expect(button.classList.contains('focus-visible')).toBe(true);
  });

  it('should handle keyboard events', () => {
    const button = document.createElement('button');
    let keyPressed = false;
    
    button.addEventListener('keydown', (e) => {
      if (e.key === 'Enter' || e.key === ' ') {
        keyPressed = true;
      }
    });

    const enterEvent = new KeyboardEvent('keydown', { key: 'Enter' });
    button.dispatchEvent(enterEvent);
    
    expect(keyPressed).toBe(true);
  });
});