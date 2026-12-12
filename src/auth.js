import http from 'k6/http';
import { config } from './config.js';

export function login() {
  const response = http.post(
    `${config.baseUrl}/auth/login`,
    JSON.stringify({ email: config.email, password: config.password }),
    {
      headers: { 'Content-Type': 'application/json' },
      redirects: 0,
    },
  );

  if (response.status !== 200) {
    throw new Error(`POST /auth/login retornou status ${response.status}. Verifique BASE_URL e as credenciais.`);
  }

  let token;
  try {
    token = response.json('token');
  } catch {
    throw new Error('POST /auth/login retornou uma resposta que não é JSON.');
  }

  if (typeof token !== 'string' || !token.trim()) {
    throw new Error('POST /auth/login retornou uma resposta sem token.');
  }

  return token;
}
