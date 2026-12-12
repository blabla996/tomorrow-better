import '@testing-library/jest-dom/vitest';
import '../i18n';

import { cleanup } from '@testing-library/react';
import { afterEach } from 'vitest';

import { setTapGuardEnabled } from '../lib/tapGuard';

setTapGuardEnabled(false);
afterEach(() => cleanup());
