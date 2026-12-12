import crypto from 'k6/crypto';
import { SharedArray } from 'k6/data';
import exec from 'k6/execution';

const productTemplates = new SharedArray('produtos para cadastro', () => {
  const templates = JSON.parse(open('../data/products.json'));

  if (!Array.isArray(templates) || templates.length === 0) {
    throw new Error('data/products.json deve conter pelo menos um produto.');
  }

  return templates;
});

export function makeRunId() {
  const bytes = new Uint8Array(crypto.randomBytes(16));
  return Array.from(bytes, (byte) => byte.toString(16).padStart(2, '0')).join('');
}

function productFromTemplate(runId, scope, index) {
  const template = productTemplates[index % productTemplates.length];
  return { ...template, name: `${template.name}-${runId}-${scope}-${index}` };
}

export function makeProduct(runId) {
  return productFromTemplate(runId, exec.scenario.name, exec.scenario.iterationInTest);
}

export function makeReadFixtures() {
  const runId = makeRunId();
  return Array.from({ length: productTemplates.length }, (_, index) =>
    productFromTemplate(runId, 'read', index));
}
