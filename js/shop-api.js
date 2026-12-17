// js/shop-api.js
// One small helper that talks to our backend (server.py).
// Every function sends a request with fetch() and returns the answer from the server.

const ShopAPI = {
  STORAGE_KEY: 'monetaUser',

  // Who is logged in? We keep the user in the browser's localStorage.
  getUser() {
    try {
      return JSON.parse(localStorage.getItem(this.STORAGE_KEY));
    } catch (err) {
      return null;
    }
  },
  saveUser(user) {
    localStorage.setItem(this.STORAGE_KEY, JSON.stringify(user));
  },
  logout() {
    localStorage.removeItem(this.STORAGE_KEY);
  },

  // Send one request to the server and return JSON.
  async request(path, method = 'GET', body = null) {
    const user = this.getUser();
    const headers = { 'Content-Type': 'application/json' };
    if (user) headers['X-User-Id'] = user.id; // tells the server who is asking

    let response;
    try {
      response = await fetch(path, {
        method,
        headers,
        body: body ? JSON.stringify(body) : undefined,
      });
    } catch (err) {
      throw new Error('Cannot reach the server. Is server.py running?');
    }

    const data = await response.json().catch(() => ({}));
    if (!response.ok) throw new Error(data.error || 'Something went wrong. Try again.');
    return data;
  },

  // ----- the calls that our pages use -----
  getProducts() {
    return this.request('/api/products');
  },
  register(username, password) {
    return this.request('/api/register', 'POST', { username, password });
  },
  login(username, password) {
    return this.request('/api/login', 'POST', { username, password });
  },
  me() {
    return this.request('/api/me');
  },
  buy(productId) {
    return this.request('/api/buy', 'POST', { product_id: productId });
  },
  setPrice(productId, price) {
    return this.request('/api/price', 'POST', { product_id: productId, price });
  },
  ownerData() {
    return this.request('/api/owner');
  },
};
