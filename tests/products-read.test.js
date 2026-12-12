import { sleep } from 'k6';
import exec from 'k6/execution';
import { buildLoadOptions, config } from '../src/config.js';
import { login } from '../src/auth.js';
import { makeReadFixtures } from '../src/data.js';
import { createReadFixtures, deleteReadFixtures } from '../src/fixtures.js';
import { readOperations, readProduct, readThresholds } from '../src/getProducts.js';

export const options = buildLoadOptions('products_read', readThresholds);

export function setup() {
  const token = login();
  const fixtures = createReadFixtures(token, makeReadFixtures());
  return { token, fixtures };
}

export default function ({ fixtures }) {
  const iteration = exec.scenario.iterationInTest;
  const operation = readOperations[iteration % readOperations.length];
  const fixtureIndex = Math.floor(iteration / readOperations.length) % fixtures.length;
  readProduct(operation, fixtures[fixtureIndex]);

  if (config.loadModel === 'closed') {
    sleep(config.thinkTime);
  }
}

export function teardown({ token, fixtures }) {
  deleteReadFixtures(token, fixtures);
}
