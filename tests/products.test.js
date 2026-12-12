import { sleep } from 'k6';
import { config, loadOptions } from '../src/config.js';
import { login } from '../src/auth.js';
import { createProduct } from '../src/postProducts.js';
import { makeRunId } from '../src/data.js';

export const options = loadOptions;

export function setup() {
  return { token: login(), runId: makeRunId() };
}

export default function ({ token, runId }) {
  createProduct(token, runId);

  if (config.loadModel === 'closed') {
    sleep(config.thinkTime);
  }
}
