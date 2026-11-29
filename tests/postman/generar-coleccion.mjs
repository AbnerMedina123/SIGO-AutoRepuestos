// Genera SIGO.postman_collection.json (formato Postman v2.1).
// Es la fuente de verdad: edita este archivo y vuelve a generar con
//   node generar-coleccion.mjs
// No tiene dependencias. La colección no contiene claves: se leen de variables
// del entorno de Postman (ver README.md).

import { writeFileSync } from 'node:fs';

// ---------- ayudas ----------
const lines = (s) => s.trim().split('\n');
const ev = (listen, code) => ({ listen, script: { type: 'text/javascript', exec: lines(code) } });

const H = {
  json: { key: 'Content-Type', value: 'application/json' },
  minimal: { key: 'Prefer', value: 'return=minimal' },
  anon: [
    { key: 'apikey', value: '{{anonKey}}' },
    { key: 'Authorization', value: 'Bearer {{anonKey}}' },
  ],
  user: [
    { key: 'apikey', value: '{{anonKey}}' },
    { key: 'Authorization', value: 'Bearer {{userToken}}' },
  ],
  admin: [
    { key: 'apikey', value: '{{anonKey}}' },
    { key: 'Authorization', value: 'Bearer {{adminToken}}' },
  ],
  secret: [{ key: 'apikey', value: '{{secretKey}}' }],
  prod: [
    { key: 'apikey', value: '{{prodKey}}' },
    { key: 'Authorization', value: 'Bearer {{prodKey}}' },
  ],
};

function request({ name, method = 'GET', url, headers = [], body, pre, test, description }) {
  const item = {
    name,
    request: {
      method,
      header: headers,
      url,
      ...(description ? { description } : {}),
    },
    event: [],
  };
  if (body !== undefined) {
    item.request.body = {
      mode: 'raw',
      raw: typeof body === 'string' ? body : JSON.stringify(body, null, 2),
      options: { raw: { language: 'json' } },
    };
  }
  if (pre) item.event.push(ev('prerequest', pre));
  if (test) item.event.push(ev('test', test));
  return item;
}

// ---------- fragmentos de prueba reutilizables ----------
const t = {
  status: (codes, label) => `
pm.test(${JSON.stringify(label ?? `Estado HTTP ${[].concat(codes).join(' o ')}`)}, function () {
  pm.expect(${JSON.stringify([].concat(codes))}).to.include(pm.response.code);
});`,
  rlsDenied: (what) => `
pm.test(${JSON.stringify(`Rechazado por RLS (42501): ${what}`)}, function () {
  pm.expect([401, 403]).to.include(pm.response.code);
  pm.expect(pm.response.json().code).to.eql('42501');
});`,
  emptyArray: (what) => `
pm.test(${JSON.stringify(what)}, function () {
  pm.response.to.have.status(200);
  pm.expect(pm.response.json()).to.be.an('array').that.is.empty;
});`,
  fast: (ms = 3000) => `
pm.test("Responde en menos de ${ms} ms", function () {
  pm.expect(pm.response.responseTime).to.be.below(${ms});
});`,
};

const orderBody = (suffix, over = {}) => ({
  id: `sit-pm-{{runId}}-${suffix}`,
  customer_name: 'Cliente de prueba Postman',
  subtotal: 100,
  discount: 0,
  shipping: 15,
  total: 115,
  payment_method: 'Pedido por WhatsApp',
  delivery_method: 'Entrega a domicilio',
  status: 'Pending',
  address: 'Zona 1, Guatemala',
  ...over,
});

const itemBody = (orderId, over = {}) => ({
  order_id: orderId,
  product_name: 'Producto de prueba',
  product_code: 'SIT-PM-001',
  quantity: 1,
  unit_price: 100,
  ...over,
});

const L = '{{baseUrl}}';
const insertHeaders = (base) => [...base, H.json, H.minimal];

// =====================================================================
// 1 - Supabase local
// =====================================================================
const local = [
  request({
    name: '1.01 Auth: servicio disponible',
    url: `${L}/auth/v1/health`,
    headers: H.anon,
    pre: `
// Una ejecución nueva = identificadores nuevos.
const run = Date.now().toString(36);
pm.collectionVariables.set('runId', run);
pm.collectionVariables.set('testPassword', 'Prueba-Postman-' + run + '!');`,
    test: `
pm.test("Auth (GoTrue) responde 200", function () {
  pm.response.to.have.status(200);
  pm.expect(pm.response.json().name).to.eql('GoTrue');
});
pm.test("La URL base es LOCAL (no producción)", function () {
  const u = pm.variables.replaceIn('{{baseUrl}}');
  pm.expect(u).to.match(/^http:\\/\\/(127\\.0\\.0\\.1|localhost)/);
});${t.fast()}`,
  }),

  // ---- lectura pública y escritura de catálogo ----
  request({
    name: '1.02 Anónimo lee categories',
    url: `${L}/rest/v1/categories?select=id&limit=1`,
    headers: H.anon,
    test: `
pm.test("200 y lista", function () {
  pm.response.to.have.status(200);
  pm.expect(pm.response.json()).to.be.an('array');
});${t.fast()}`,
  }),
  request({
    name: '1.03 Anónimo lee products',
    url: `${L}/rest/v1/products?select=id&limit=1`,
    headers: H.anon,
    test: `
pm.test("200 y lista", function () {
  pm.response.to.have.status(200);
  pm.expect(pm.response.json()).to.be.an('array');
});`,
  }),
  request({
    name: '1.04 Anónimo NO puede crear un producto',
    method: 'POST',
    url: `${L}/rest/v1/products`,
    headers: insertHeaders(H.anon),
    body: { id: 'sit-pm-{{runId}}-anon', name: 'no debe crearse' },
    test: t.rlsDenied('insertar en products como anónimo'),
  }),
  request({
    name: '1.05 Anónimo NO puede crear una categoría',
    method: 'POST',
    url: `${L}/rest/v1/categories`,
    headers: insertHeaders(H.anon),
    body: { id: 'sit-pm-{{runId}}-cat', name: 'no debe crearse' },
    test: t.rlsDenied('insertar en categories como anónimo'),
  }),

  // ---- clientes ----
  request({
    name: '1.06 Checkout: cliente válido se acepta',
    method: 'POST',
    url: `${L}/rest/v1/customers`,
    headers: insertHeaders(H.anon),
    body: { id: 'C-sit-pm-{{runId}}-ok', first_name: 'Prueba', last_name: 'Postman', email: 'pm@example.test', phone: '45752892' },
    test: t.status(201, 'Cliente creado (201)'),
  }),
  request({
    name: '1.07 Cliente "inactive" se rechaza',
    method: 'POST',
    url: `${L}/rest/v1/customers`,
    headers: insertHeaders(H.anon),
    body: { id: 'C-sit-pm-{{runId}}-s', first_name: 'A', last_name: 'B', email: 'c@example.test', phone: '1', status: 'inactive' },
    test: t.rlsDenied('cliente con status distinto de active'),
  }),
  request({
    name: '1.08 Cliente con pedidos precargados se rechaza',
    method: 'POST',
    url: `${L}/rest/v1/customers`,
    headers: insertHeaders(H.anon),
    body: { id: 'C-sit-pm-{{runId}}-o', first_name: 'A', last_name: 'B', email: 'c@example.test', phone: '1', orders: 5 },
    test: t.rlsDenied('cliente con orders > 0'),
  }),

  // ---- pedidos ----
  request({
    name: '1.09 Checkout: pedido válido se acepta',
    method: 'POST',
    url: `${L}/rest/v1/orders`,
    headers: insertHeaders(H.anon),
    body: orderBody('ok'),
    test: t.status(201, 'Pedido creado (201)'),
  }),
  request({
    name: '1.10 Checkout: renglón válido sobre ese pedido se acepta',
    method: 'POST',
    url: `${L}/rest/v1/order_items`,
    headers: insertHeaders(H.anon),
    body: itemBody('sit-pm-{{runId}}-ok'),
    test: t.status(201, 'Renglón creado (201)'),
  }),
  request({
    name: '1.11 Pedido con estado "Delivered" se rechaza',
    method: 'POST',
    url: `${L}/rest/v1/orders`,
    headers: insertHeaders(H.anon),
    body: orderBody('delivered', { status: 'Delivered' }),
    test: t.rlsDenied('estado distinto de Pending'),
  }),
  request({
    name: '1.12 Pedido con total incoherente se rechaza',
    method: 'POST',
    url: `${L}/rest/v1/orders`,
    headers: insertHeaders(H.anon),
    body: orderBody('total', { total: 1 }),
    test: t.rlsDenied('total ≠ subtotal + envío'),
  }),
  request({
    name: '1.13 Pedido con subtotal negativo se rechaza',
    method: 'POST',
    url: `${L}/rest/v1/orders`,
    headers: insertHeaders(H.anon),
    body: orderBody('neg', { subtotal: -5, total: 10 }),
    test: t.rlsDenied('subtotal negativo'),
  }),
  request({
    name: '1.14 Pedido con descuento se rechaza',
    method: 'POST',
    url: `${L}/rest/v1/orders`,
    headers: insertHeaders(H.anon),
    body: orderBody('desc', { discount: 50, total: 65 }),
    test: t.rlsDenied('descuento distinto de 0'),
  }),
  request({
    name: '1.15 Pedido con dirección de 501 caracteres se rechaza',
    method: 'POST',
    url: `${L}/rest/v1/orders`,
    headers: insertHeaders(H.anon),
    pre: `pm.collectionVariables.set('longAddress', 'x'.repeat(501));`,
    body: '{\n  "id": "sit-pm-{{runId}}-largo",\n  "customer_name": "Cliente de prueba Postman",\n  "subtotal": 100,\n  "discount": 0,\n  "shipping": 15,\n  "total": 115,\n  "payment_method": "Pedido por WhatsApp",\n  "delivery_method": "Entrega a domicilio",\n  "status": "Pending",\n  "address": "{{longAddress}}"\n}',
    test: t.rlsDenied('dirección más larga que 500 caracteres'),
  }),
  request({
    name: '1.16 Renglón sobre un pedido inexistente se rechaza',
    method: 'POST',
    url: `${L}/rest/v1/order_items`,
    headers: insertHeaders(H.anon),
    body: itemBody('sit-pm-{{runId}}-no-existe'),
    test: t.rlsDenied('pedido inexistente'),
  }),
  request({
    name: '1.17 Renglón con cantidad 0 se rechaza',
    method: 'POST',
    url: `${L}/rest/v1/order_items`,
    headers: insertHeaders(H.anon),
    body: itemBody('sit-pm-{{runId}}-ok', { quantity: 0 }),
    test: t.rlsDenied('cantidad 0'),
  }),

  // ---- privacidad de lectura ----
  request({
    name: '1.18 La clave secreta SÍ ve el pedido (la fila existe)',
    url: `${L}/rest/v1/orders?id=eq.sit-pm-{{runId}}-ok&select=id,status`,
    headers: H.secret,
    test: `
pm.test("La fila existe y está Pending", function () {
  pm.response.to.have.status(200);
  const rows = pm.response.json();
  pm.expect(rows).to.have.lengthOf(1);
  pm.expect(rows[0].status).to.eql('Pending');
});`,
  }),
  request({
    name: '1.19 Anónimo NO ve ese pedido',
    url: `${L}/rest/v1/orders?id=eq.sit-pm-{{runId}}-ok&select=id`,
    headers: H.anon,
    test: t.emptyArray('Lista vacía: RLS oculta los pedidos al anónimo'),
  }),
  request({
    name: '1.20 Anónimo NO ve clientes',
    url: `${L}/rest/v1/customers?id=like.C-sit-pm-{{runId}}*&select=id`,
    headers: H.anon,
    test: t.emptyArray('Lista vacía: RLS oculta los clientes al anónimo'),
  }),

  // ---- usuario autenticado sin rol ----
  request({
    name: '1.21 Registro de un usuario (Auth)',
    method: 'POST',
    url: `${L}/auth/v1/signup`,
    headers: [...H.anon, H.json],
    body: { email: 'sit-pm-{{runId}}-cliente@example.test', password: '{{testPassword}}' },
    test: `
pm.test("Cuenta creada con sesión (200)", function () {
  pm.response.to.have.status(200);
  const j = pm.response.json();
  pm.expect(j.access_token).to.be.a('string').and.not.empty;
  pm.collectionVariables.set('userToken', j.access_token);
  pm.collectionVariables.set('userId', j.user.id);
});${t.fast()}`,
  }),
  request({
    name: '1.22 is_admin() = false para un usuario común',
    method: 'POST',
    url: `${L}/rest/v1/rpc/is_admin`,
    headers: [...H.user, H.json],
    body: {},
    test: `
pm.test("is_admin devuelve false", function () {
  pm.response.to.have.status(200);
  pm.expect(pm.response.json()).to.eql(false);
});`,
  }),
  request({
    name: '1.23 Usuario común NO puede escribir el catálogo',
    method: 'POST',
    url: `${L}/rest/v1/products`,
    headers: insertHeaders(H.user),
    body: { id: 'sit-pm-{{runId}}-user', name: 'no debe crearse' },
    test: t.rlsDenied('insertar en products sin ser admin'),
  }),
  request({
    name: '1.24 Usuario común NO puede auto-promoverse a admin',
    method: 'POST',
    url: `${L}/rest/v1/admins`,
    headers: insertHeaders(H.user),
    body: { id: '{{userId}}', email: 'sit-pm-{{runId}}-cliente@example.test' },
    test: t.rlsDenied('insertar en admins'),
  }),

  // ---- administrador ----
  request({
    name: '1.25 Preparación: crear la cuenta del administrador de prueba',
    method: 'POST',
    url: `${L}/auth/v1/admin/users`,
    headers: [...H.secret, H.json],
    body: { email: 'sit-pm-{{runId}}-admin@example.test', password: '{{testPassword}}', email_confirm: true },
    test: `
pm.test("Cuenta creada", function () {
  pm.expect([200, 201]).to.include(pm.response.code);
  pm.collectionVariables.set('adminId', pm.response.json().id);
});`,
  }),
  request({
    name: '1.26 Preparación: registrarla en public.admins',
    method: 'POST',
    url: `${L}/rest/v1/admins`,
    headers: insertHeaders(H.secret),
    body: { id: '{{adminId}}', email: 'sit-pm-{{runId}}-admin@example.test' },
    test: t.status(201, 'Fila en admins creada (201)'),
  }),
  request({
    name: '1.27 El administrador inicia sesión',
    method: 'POST',
    url: `${L}/auth/v1/token?grant_type=password`,
    headers: [...H.anon, H.json],
    body: { email: 'sit-pm-{{runId}}-admin@example.test', password: '{{testPassword}}' },
    test: `
pm.test("Sesión obtenida (200) con token", function () {
  pm.response.to.have.status(200);
  const tok = pm.response.json().access_token;
  pm.expect(tok).to.be.a('string').and.not.empty;
  pm.collectionVariables.set('adminToken', tok);
});`,
  }),
  request({
    name: '1.27b Una contraseña incorrecta es rechazada',
    method: 'POST',
    url: `${L}/auth/v1/token?grant_type=password`,
    headers: [...H.anon, H.json],
    body: { email: 'sit-pm-{{runId}}-admin@example.test', password: 'clave-equivocada' },
    test: `
pm.test("Rechazada (400) y sin token", function () {
  pm.response.to.have.status(400);
  const j = pm.response.json();
  pm.expect(j.access_token).to.be.undefined;
  pm.expect(j.error_code || j.error).to.match(/invalid_credentials|invalid_grant/);
});`,
  }),
  request({
    name: '1.28 is_admin() = true para el administrador',
    method: 'POST',
    url: `${L}/rest/v1/rpc/is_admin`,
    headers: [...H.admin, H.json],
    body: {},
    test: `
pm.test("is_admin devuelve true", function () {
  pm.response.to.have.status(200);
  pm.expect(pm.response.json()).to.eql(true);
});`,
  }),
  request({
    name: '1.29 El administrador SÍ crea un producto',
    method: 'POST',
    url: `${L}/rest/v1/products`,
    headers: insertHeaders(H.admin),
    body: { id: 'sit-pm-{{runId}}-prod', name: 'Producto de prueba Postman', price: 10 },
    test: t.status(201, 'Producto creado (201)'),
  }),
  request({
    name: '1.30 Ese producto es visible públicamente',
    url: `${L}/rest/v1/products?id=eq.sit-pm-{{runId}}-prod&select=id,name`,
    headers: H.anon,
    test: `
pm.test("El anónimo lo ve", function () {
  pm.response.to.have.status(200);
  pm.expect(pm.response.json()).to.have.lengthOf(1);
});`,
  }),
  request({
    name: '1.31 El administrador SÍ lee pedidos',
    url: `${L}/rest/v1/orders?id=eq.sit-pm-{{runId}}-ok&select=id`,
    headers: H.admin,
    test: `
pm.test("Ve el pedido de la prueba", function () {
  pm.response.to.have.status(200);
  pm.expect(pm.response.json()).to.have.lengthOf(1);
});`,
  }),

  // ---- limpieza y verificación ----
  request({
    name: '1.32 Limpieza: borrar pedidos de la prueba',
    method: 'DELETE',
    url: `${L}/rest/v1/orders?id=like.sit-pm-{{runId}}*`,
    headers: H.secret,
    test: t.status([200, 204], 'Pedidos borrados'),
  }),
  request({
    name: '1.33 Limpieza: borrar clientes de la prueba',
    method: 'DELETE',
    url: `${L}/rest/v1/customers?id=like.C-sit-pm-{{runId}}*`,
    headers: H.secret,
    test: t.status([200, 204], 'Clientes borrados'),
  }),
  request({
    name: '1.34 Limpieza: borrar productos de la prueba',
    method: 'DELETE',
    url: `${L}/rest/v1/products?id=like.sit-pm-{{runId}}*`,
    headers: H.secret,
    test: t.status([200, 204], 'Productos borrados'),
  }),
  request({
    name: '1.35 Limpieza: borrar la cuenta de administrador',
    method: 'DELETE',
    url: `${L}/auth/v1/admin/users/{{adminId}}`,
    headers: H.secret,
    test: t.status([200, 204], 'Cuenta de admin borrada'),
  }),
  request({
    name: '1.36 Limpieza: borrar la cuenta de usuario',
    method: 'DELETE',
    url: `${L}/auth/v1/admin/users/{{userId}}`,
    headers: H.secret,
    test: t.status([200, 204], 'Cuenta de usuario borrada'),
  }),
  request({
    name: '1.37 Verificación: no quedaron pedidos',
    url: `${L}/rest/v1/orders?id=like.sit-pm-{{runId}}*&select=id`,
    headers: H.secret,
    test: t.emptyArray('Sin residuos en orders'),
  }),
  request({
    name: '1.38 Verificación: no quedaron clientes ni productos',
    url: `${L}/rest/v1/customers?id=like.C-sit-pm-{{runId}}*&select=id`,
    headers: H.secret,
    test: `${t.emptyArray('Sin residuos en customers')}
pm.sendRequest({
  url: pm.variables.replaceIn('{{baseUrl}}') + '/rest/v1/products?id=like.sit-pm-' + pm.collectionVariables.get('runId') + '*&select=id',
  method: 'GET',
  header: { apikey: pm.variables.get('secretKey') }
}, function (err, res) {
  pm.test('Sin residuos en products', function () {
    pm.expect(err).to.be.null;
    pm.expect(res.json()).to.be.an('array').that.is.empty;
  });
});`,
  }),
];

// =====================================================================
// 2 - Producción (solo lectura y rechazos)
// =====================================================================
const P = '{{prodUrl}}';
const prod = [
  request({
    name: '2.01 Producción: el anónimo lee categories',
    url: `${P}/rest/v1/categories?select=id&limit=1`,
    headers: H.prod,
    test: `
pm.test("200 y lista", function () {
  pm.response.to.have.status(200);
  pm.expect(pm.response.json()).to.be.an('array');
});
pm.test("La URL es producción (supabase.co)", function () {
  pm.expect(pm.variables.replaceIn('{{prodUrl}}')).to.include('.supabase.co');
});${t.fast(5000)}`,
  }),
  request({
    name: '2.02 Producción: el anónimo lee products',
    url: `${P}/rest/v1/products?select=id&limit=1`,
    headers: H.prod,
    test: `
pm.test("200 y lista", function () {
  pm.response.to.have.status(200);
  pm.expect(pm.response.json()).to.be.an('array');
});`,
  }),
  request({
    name: '2.03 Producción: el anónimo NO ve pedidos',
    url: `${P}/rest/v1/orders?select=id&limit=5`,
    headers: H.prod,
    test: t.emptyArray('Lista vacía para el anónimo (RLS)'),
    description: 'Una lista vacía puede significar "RLS oculta las filas" o "tabla vacía". En producción existen pedidos reales, así que aquí significa lo primero.',
  }),
  request({
    name: '2.04 Producción: el anónimo NO ve clientes',
    url: `${P}/rest/v1/customers?select=id&limit=5`,
    headers: H.prod,
    test: t.emptyArray('Lista vacía para el anónimo (RLS)'),
  }),
  request({
    name: '2.05 Producción: escritura anónima en products es rechazada',
    method: 'POST',
    url: `${P}/rest/v1/products`,
    headers: insertHeaders(H.prod),
    body: { id: 'postman-rechazo-products', name: 'no debe crearse' },
    test: t.rlsDenied('insertar en products como anónimo'),
    description: 'Si esta petición fuera ACEPTADA crearía una fila real en producción. La prueba falla en ese caso.',
  }),
  request({
    name: '2.06 Producción: pedido con estado "Delivered" es rechazado',
    method: 'POST',
    url: `${P}/rest/v1/orders`,
    headers: insertHeaders(H.prod),
    body: { id: 'postman-rechazo-orders', customer_name: 'rechazo', subtotal: 10, discount: 0, shipping: 0, total: 10, status: 'Delivered', address: 'x' },
    test: t.rlsDenied('estado distinto de Pending'),
    description: 'Si esta petición fuera ACEPTADA crearía un pedido falso en producción. La prueba falla en ese caso.',
  }),
  request({
    name: '2.07 Producción: pedido con total incoherente es rechazado',
    method: 'POST',
    url: `${P}/rest/v1/orders`,
    headers: insertHeaders(H.prod),
    body: { id: 'postman-rechazo-total', customer_name: 'rechazo', subtotal: 100, discount: 0, shipping: 0, total: 1, status: 'Pending', address: 'x' },
    test: t.rlsDenied('total ≠ subtotal + envío'),
  }),
  request({
    name: '2.08 Producción: renglón sobre pedido inexistente es rechazado',
    method: 'POST',
    url: `${P}/rest/v1/order_items`,
    headers: insertHeaders(H.prod),
    body: itemBody('postman-no-existe'),
    test: t.rlsDenied('pedido inexistente'),
  }),
];

// =====================================================================
// 3 - Netlify (cabeceras)
// =====================================================================
const S = '{{siteUrl}}';
const hdr = (name) => `pm.response.headers.get(${JSON.stringify(name)}) || ''`;
const site = [
  request({
    name: '3.01 Portada: responde y es la aplicación',
    url: `${S}/`,
    test: `
pm.test("200", function () { pm.response.to.have.status(200); });
pm.test("Es la SPA (contiene #root)", function () {
  pm.expect(pm.response.text()).to.include('id="root"');
});
pm.test("Se sirve por HTTPS", function () {
  pm.expect(pm.variables.replaceIn('{{siteUrl}}')).to.match(/^https:\\/\\//);
});${t.fast(5000)}`,
  }),
  request({
    name: '3.02 Cabeceras de seguridad de la portada',
    url: `${S}/`,
    test: `
function get(n) { return pm.response.headers.get(n) || ''; }
pm.test("Strict-Transport-Security con max-age largo", function () {
  const v = get('Strict-Transport-Security');
  pm.expect(v).to.include('max-age=');
  pm.expect(parseInt(v.match(/max-age=(\\d+)/)[1], 10)).to.be.at.least(15552000);
});
pm.test("X-Frame-Options = DENY", function () { pm.expect(get('X-Frame-Options').toUpperCase()).to.eql('DENY'); });
pm.test("X-Content-Type-Options = nosniff", function () { pm.expect(get('X-Content-Type-Options').toLowerCase()).to.eql('nosniff'); });
pm.test("Referrer-Policy presente", function () { pm.expect(get('Referrer-Policy')).to.not.be.empty; });
pm.test("Cross-Origin-Opener-Policy = same-origin", function () { pm.expect(get('Cross-Origin-Opener-Policy')).to.eql('same-origin'); });
pm.test("Permissions-Policy desactiva cámara y micrófono", function () {
  const v = get('Permissions-Policy');
  pm.expect(v).to.include('camera=()');
  pm.expect(v).to.include('microphone=()');
});`,
  }),
  request({
    name: '3.03 Content-Security-Policy',
    url: `${S}/`,
    test: `
const csp = pm.response.headers.get('Content-Security-Policy') || '';
const dir = (n) => (csp.split(';').map(s => s.trim()).find(d => d.startsWith(n + ' ')) || '');
pm.test("CSP presente con default-src 'self'", function () { pm.expect(dir('default-src')).to.include("'self'"); });
pm.test("script-src sin 'unsafe-inline' ni 'unsafe-eval'", function () {
  pm.expect(dir('script-src')).to.not.include("'unsafe-inline'");
  pm.expect(dir('script-src')).to.not.include("'unsafe-eval'");
});
pm.test("object-src 'none'", function () { pm.expect(dir('object-src')).to.include("'none'"); });
pm.test("frame-ancestors 'none' (anti clickjacking)", function () { pm.expect(dir('frame-ancestors')).to.include("'none'"); });
pm.test("base-uri 'self'", function () { pm.expect(dir('base-uri')).to.include("'self'"); });
pm.test("connect-src limita las conexiones (sin comodín total)", function () {
  const c = dir('connect-src').split(/\\s+/);
  pm.expect(c).to.include("'self'");
  pm.expect(c).to.include('https://*.supabase.co');
  pm.expect(c).to.not.include('*');
  pm.expect(c).to.not.include('https:');
});`,
    description: 'style-src conserva \'unsafe-inline\' por decisión documentada (alerta media de ZAP aceptada); no se afirma aquí.',
  }),
  request({
    name: '3.04 Una ruta de la SPA no da 404 al recargar',
    url: `${S}/catalog`,
    test: `
pm.test("200 (redirección SPA de Netlify)", function () { pm.response.to.have.status(200); });
pm.test("Devuelve la aplicación", function () { pm.expect(pm.response.text()).to.include('id="root"'); });`,
  }),
  request({
    name: '3.05 robots.txt',
    url: `${S}/robots.txt`,
    test: `
pm.test("200", function () { pm.response.to.have.status(200); });
pm.test("Enlaza el sitemap", function () { pm.expect(pm.response.text()).to.include('Sitemap:'); });`,
  }),
  request({
    name: '3.06 sitemap.xml',
    url: `${S}/sitemap.xml`,
    test: `
pm.test("200", function () { pm.response.to.have.status(200); });
pm.test("Es un sitemap con URLs", function () {
  const x = pm.response.text();
  pm.expect(x).to.include('<urlset');
  pm.expect(x).to.include('<loc>');
});`,
  }),
  request({
    name: '3.07 El código fuente (.git, .env) no se sirve',
    url: `${S}/.env`,
    test: `
pm.test("/.env no expone un archivo de variables", function () {
  const body = pm.response.text();
  pm.expect(body).to.not.match(/VITE_SUPABASE|sb_secret_|service_role/);
});`,
    description: 'Netlify devuelve la SPA (200) para rutas desconocidas; lo que importa es que NO contenga variables ni claves secretas.',
  }),
];

// =====================================================================
const collection = {
  info: {
    name: 'SIGO Autorepuestos - Pruebas de API',
    schema: 'https://schema.getpostman.com/json/collection/v2.1.0/collection.json',
    description:
      'Pruebas de API de SIGO Autorepuestos.\n\n' +
      '**Carpeta 1 - Supabase local:** pruebas de integración (RLS, Auth, checkout, roles). ESCRIBE datos, por eso solo debe apuntar al Supabase LOCAL (Docker). Limpia lo que crea.\n\n' +
      '**Carpeta 2 - Produccion:** solo lecturas y escrituras que DEBEN ser rechazadas. Si una escritura fuera aceptada, la prueba falla (y habría dejado una fila).\n\n' +
      '**Carpeta 3 - Netlify:** cabeceras de seguridad y rutas públicas del sitio.\n\n' +
      'Variables del entorno: baseUrl, anonKey, secretKey (locales); prodUrl, prodKey (producción, clave publishable); siteUrl. No pongas claves de producción en baseUrl/secretKey.',
  },
  variable: [{ key: 'runId', value: '' }],
  event: [ev('prerequest', `if (!pm.collectionVariables.get('runId')) { pm.collectionVariables.set('runId', Date.now().toString(36)); }`)],
  item: [
    { name: '1 - Supabase local', description: 'Escribe y borra datos. SOLO contra el Supabase local.', item: local },
    { name: '2 - Produccion (solo lectura y rechazos)', description: 'Solo lecturas y escrituras que deben ser rechazadas.', item: prod },
    { name: '3 - Netlify (cabeceras)', description: 'Cabeceras de seguridad y rutas del sitio publicado.', item: site },
  ],
};

writeFileSync(new URL('./SIGO.postman_collection.json', import.meta.url), JSON.stringify(collection, null, 2) + '\n', 'utf8');
const total = local.length + prod.length + site.length;
console.log(`Colección generada: ${total} peticiones (${local.length} local, ${prod.length} producción, ${site.length} sitio).`);
