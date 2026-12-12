import { check } from 'k6';
import http from 'k6/http';
import { Counter, Rate, Trend } from 'k6/metrics';
import { config } from './config.js';
import { makeProduct } from './data.js';

const productsDuration = new Trend('post_products_duration', true);
const productsCreated = new Counter('products_created');
const productsCreateSuccess = new Rate('products_create_success');
const productsApplicationErrors = new Rate('products_application_errors');
const expectedCreated = http.expectedStatuses(201);

export function postProduct(token, payload) {
  return http.post(
    `${config.baseUrl}/products`,
    JSON.stringify(payload),
    {
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
      redirects: 0,
      responseCallback: expectedCreated,
    },
  );
}

export function createProduct(token, runId) {
  const payload = makeProduct(runId);
  const response = postProduct(token, payload);
  productsDuration.add(response.timings.duration);
  const serverError = response.status >= 500 && response.status <= 599;
  if (serverError || response.status === 201) {
    productsApplicationErrors.add(serverError);
  }

  const success = check(response, {
    'cadastro retorna 201': (result) => result.status === 201,
  });

  productsCreateSuccess.add(success);
  productsCreated.add(success ? 1 : 0);
}
