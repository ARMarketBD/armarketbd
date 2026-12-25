import { fireEvent } from '@testing-library/react';

/** Opens a dropdown menu from its button. The menu listens to the keyboard and pointer, not to click events. */
export const openMenu = (trigger: HTMLElement) => fireEvent.keyDown(trigger, { key: 'Enter' });
