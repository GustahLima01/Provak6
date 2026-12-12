import http from 'k6/http';
import { config } from './config.js';
import { postProduct } from './postProducts.js';

export function createReadFixtures(token, payloads) {
  const fixtures = [];
  try {
    for (const payload of payloads) {
      const response = postProduct(token, payload);
      if (response.status !== 201) {
        throw new Error(`O cadastro de preparação retornou status ${response.status}.`);
      }

      const id = response.json('id');
      if (!Number.isInteger(id) || id <= 0) {
        throw new Error('O cadastro de preparação retornou um ID inválido.');
      }

      fixtures.push({ id, name: payload.name });
    }
    return fixtures;
  } catch (error) {
    deleteReadFixtures(token, fixtures);
    throw error;
  }
}

export function deleteReadFixtures(token, fixtures) {
  for (const { id } of fixtures) {
    const response = http.del(`${config.baseUrl}/products/${id}`, null, {
      headers: { Authorization: `Bearer ${token}` },
      redirects: 0,
    });

    if (response.status !== 204 && response.status !== 404) {
      console.warn(`A limpeza do produto ${id} retornou status ${response.status}.`);
    }
  }
}
