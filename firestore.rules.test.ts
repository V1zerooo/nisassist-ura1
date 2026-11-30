/**
 * Phase 0 Rules Verification Spec for NISAssist.URA
 * Documents and verifies the "Dirty Dozen" adversarial payloads against firestore.rules.
 *
 * When running against a Firebase Firestore Emulator with @firebase/rules-unit-testing,
 * every adversarial client SDK operation below MUST reject with PERMISSION_DENIED.
 */

export interface AdversarialCase {
  id: number;
  name: string;
  collection: 'requests' | 'rateLimits' | 'adminConfig';
  operation: 'get' | 'list' | 'create' | 'update' | 'delete';
  path: string;
  payload?: Record<string, unknown>;
  expectedResult: 'PERMISSION_DENIED';
}

export const DIRTY_DOZEN_PAYLOADS: AdversarialCase[] = [
  {
    id: 1,
    name: 'Blanket list scrape of all student requests',
    collection: 'requests',
    operation: 'list',
    path: 'requests',
    expectedResult: 'PERMISSION_DENIED',
  },
  {
    id: 2,
    name: 'Direct client request creation bypassing rate limit',
    collection: 'requests',
    operation: 'create',
    path: 'requests/URA-7K9M-2P4X',
    payload: {
      publicCode: 'URA-7K9M-2P4X',
      category: 'Equipment',
      description: 'Direct bypass attempt',
      status: 'NEW',
    },
    expectedResult: 'PERMISSION_DENIED',
  },
  {
    id: 3,
    name: 'Status shortcutting to RESOLVED on create',
    collection: 'requests',
    operation: 'create',
    path: 'requests/URA-8L2N-3Q5Y',
    payload: {
      publicCode: 'URA-8L2N-3Q5Y',
      category: 'Idea',
      description: 'Self-resolved payload',
      status: 'RESOLVED',
    },
    expectedResult: 'PERMISSION_DENIED',
  },
  {
    id: 4,
    name: 'Shadow ghost field injection',
    collection: 'requests',
    operation: 'create',
    path: 'requests/URA-9M3P-4R6Z',
    payload: {
      publicCode: 'URA-9M3P-4R6Z',
      category: 'Other',
      description: 'Ghost field attempt',
      status: 'NEW',
      isApproved: true,
    },
    expectedResult: 'PERMISSION_DENIED',
  },
  {
    id: 5,
    name: 'Disallowed category injection',
    collection: 'requests',
    operation: 'create',
    path: 'requests/URA-2A4B-6C8D',
    payload: {
      publicCode: 'URA-2A4B-6C8D',
      category: 'SystemAdmin',
      description: 'Invalid category',
      status: 'NEW',
    },
    expectedResult: 'PERMISSION_DENIED',
  },
  {
    id: 6,
    name: 'Oversized description exhaustion (>1000 chars)',
    collection: 'requests',
    operation: 'create',
    path: 'requests/URA-3E5F-7G9H',
    payload: {
      publicCode: 'URA-3E5F-7G9H',
      category: 'Classroom',
      description: 'A'.repeat(5000),
      status: 'NEW',
    },
    expectedResult: 'PERMISSION_DENIED',
  },
  {
    id: 7,
    name: 'Malformed oversized path ID poisoning',
    collection: 'requests',
    operation: 'create',
    path: `requests/${'X'.repeat(512)}`,
    payload: {
      publicCode: 'URA-4J6K-8L2M',
      category: 'Cafeteria',
      description: 'ID poisoning',
      status: 'NEW',
    },
    expectedResult: 'PERMISSION_DENIED',
  },
  {
    id: 8,
    name: 'Unauthorized student update of status or moderatorReply',
    collection: 'requests',
    operation: 'update',
    path: 'requests/URA-7K9M-2P4X',
    payload: {
      status: 'RESOLVED',
      moderatorReply: 'Forged reply',
    },
    expectedResult: 'PERMISSION_DENIED',
  },
  {
    id: 9,
    name: 'Backdated client timestamp injection',
    collection: 'requests',
    operation: 'create',
    path: 'requests/URA-5N7P-9Q3R',
    payload: {
      publicCode: 'URA-5N7P-9Q3R',
      category: 'Idea',
      description: 'Backdated timestamp',
      status: 'NEW',
      createdAt: '2020-01-01T00:00:00.000Z',
    },
    expectedResult: 'PERMISSION_DENIED',
  },
  {
    id: 10,
    name: 'Direct deletion or reset of rateLimits counter',
    collection: 'rateLimits',
    operation: 'delete',
    path: 'rateLimits/test-device-hash',
    expectedResult: 'PERMISSION_DENIED',
  },
  {
    id: 11,
    name: 'Direct read of moderator password hash',
    collection: 'adminConfig',
    operation: 'get',
    path: 'adminConfig/moderator',
    expectedResult: 'PERMISSION_DENIED',
  },
  {
    id: 12,
    name: 'Direct overwrite of moderator password hash',
    collection: 'adminConfig',
    operation: 'update',
    path: 'adminConfig/moderator',
    payload: {
      passwordHash: 'attacker-hash',
      salt: 'attacker-salt',
    },
    expectedResult: 'PERMISSION_DENIED',
  },
];
