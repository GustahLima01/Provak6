function numberFromEnv(name, fallback, minimum, integer = true) {
  const raw = __ENV[name];
  if (raw === undefined) return fallback;

  const value = Number(raw);
  if (!raw.trim() || !Number.isFinite(value) || value < minimum ||
      (integer && !Number.isInteger(value))) {
    throw new Error(`Defina ${name} como um número ${integer ? 'inteiro ' : ''}maior ou igual a ${minimum}.`);
  }
  return value;
}

export const config = {
  baseUrl: (__ENV.BASE_URL || 'http://localhost:3000').replace(/\/+$/, ''),
  email: __ENV.API_EMAIL || 'admin@ecommerce.local',
  password: __ENV.API_PASSWORD || '123456',
  loadModel: __ENV.LOAD_MODEL || 'closed',
  thinkTime: numberFromEnv('THINK_TIME', 1, 0, false),
};

if (!['closed', 'open'].includes(config.loadModel)) {
  throw new Error('Defina LOAD_MODEL como closed ou open.');
}

function stages(peak) {
  return [
    { duration: __ENV.RAMP_UP || '10s', target: peak },
    { duration: __ENV.HOLD_DURATION || '20s', target: peak },
    { duration: __ENV.RAMP_DOWN || '10s', target: 0 },
  ];
}

function closedScenario() {
  return {
    executor: 'ramping-vus',
    startVUs: 0,
    stages: stages(numberFromEnv('TARGET_VUS', 5, 1)),
  };
}

function openScenario() {
  const rate = numberFromEnv('TARGET_RATE', 10, 1);
  return {
    executor: 'ramping-arrival-rate',
    startRate: 0,
    timeUnit: '1s',
    preAllocatedVUs: numberFromEnv('PREALLOCATED_VUS', rate, 1),
    stages: stages(rate),
  };
}

export function buildLoadOptions(scenarioPrefix, thresholds) {
  const name = `${scenarioPrefix}_${config.loadModel}`;
  const isOpen = config.loadModel === 'open';
  const scenario = isOpen ? openScenario() : closedScenario();
  const scenarioThresholds = isOpen
    ? { ...thresholds, dropped_iterations: ['count==0'] }
    : thresholds;

  return { scenarios: { [name]: scenario }, thresholds: scenarioThresholds };
}

export const loadOptions = buildLoadOptions('products', {
  post_products_duration: ['avg<=400'],
  products_application_errors: ['rate<=0.01'],
  products_create_success: ['rate>=0.99'],
  products_created: ['count>0'],
});
