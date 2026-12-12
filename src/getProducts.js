import { check } from 'k6';
import http from 'k6/http';
import { Counter, Rate, Trend } from 'k6/metrics';
import { config } from './config.js';

const operations = [
  {
    name: 'GET /products',
    metricPrefix: 'get_products',
    path: ({ name }) => `/products?search=${encodeURIComponent(name)}&page=1&limit=10`,
  },
  {
    name: 'GET /products/{id}',
    metricPrefix: 'get_product_by_id',
    path: ({ id }) => `/products/${id}`,
  },
  {
    name: 'GET /products/{id}/stock',
    metricPrefix: 'get_product_stock',
    path: ({ id }) => `/products/${id}/stock`,
  },
  {
    name: 'GET /search/products',
    metricPrefix: 'get_search_products',
    path: ({ name }) => `/search/products?q=${encodeURIComponent(name)}&page=1&limit=10`,
  },
];

const expectedOk = http.expectedStatuses(200);
export const readThresholds = {};

export const readOperations = operations.map(({ name, metricPrefix, path }) => {
  const durationMetric = `${metricPrefix}_duration`;
  const errorMetric = `${metricPrefix}_application_errors`;
  const requestMetric = `${metricPrefix}_requests`;
  const successMetric = `${metricPrefix}_success`;

  readThresholds[durationMetric] = ['avg<=400'];
  readThresholds[errorMetric] = ['rate<=0.01'];
  readThresholds[requestMetric] = ['count>0'];
  readThresholds[successMetric] = ['rate>=0.99'];

  return {
    name,
    path,
    duration: new Trend(durationMetric, true),
    applicationErrors: new Rate(errorMetric),
    requests: new Counter(requestMetric),
    success: new Rate(successMetric),
  };
});

export function readProduct(operation, fixture) {
  const response = http.get(`${config.baseUrl}${operation.path(fixture)}`, {
    redirects: 0,
    responseCallback: expectedOk,
  });

  operation.duration.add(response.timings.duration);
  operation.requests.add(1);
  const serverError = response.status >= 500 && response.status <= 599;
  if (serverError || response.status === 200) {
    operation.applicationErrors.add(serverError);
  }

  const success = check(response, {
    [`${operation.name} retorna HTTP 200`]: (result) => result.status === 200,
  });
  operation.success.add(success);
}
