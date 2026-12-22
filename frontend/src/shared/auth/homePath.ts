import type { UserRole } from '../types';

/** The page each role starts on. */
export const homePath = (role?: UserRole): string =>
  role === 'ADMIN' ? '/admin/analytics' : role === 'TEACHER' ? '/teacher' : '/courses';
