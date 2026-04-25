import nextJest from 'next/jest.js';

const createJestConfig = nextJest({ dir: './' });

const config = {
  testEnvironment: 'jsdom',
  setupFilesAfterEnv: ['<rootDir>/jest.setup.ts'],
  moduleNameMapper: {
    '^@/(.*)$': '<rootDir>/$1',
  },
  testMatch: ['**/__tests__/**/*.test.{ts,tsx}'],
  coverageDirectory: 'coverage',
  collectCoverageFrom: ['components/**/*.{ts,tsx}', '!components/**/*.d.ts'],
};

export default createJestConfig(config);
