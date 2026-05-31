/**
 * get-refresh-token.js — Script auxiliar para obtener el Refresh Token de Google.
 *
 * Compatible con OAuth Client tipo "Aplicación web".
 * Levanta un mini-servidor local para recibir el callback de Google.
 *
 * USO:
 *   1. Configura GOOGLE_CLIENT_ID y GOOGLE_CLIENT_SECRET en tu .env
 *   2. Agrega http://localhost:3001/callback como URI de redirección
 *      autorizada en Google Cloud Console → Credenciales → Tu cliente OAuth
 *   3. Ejecuta: npm run get-token
 *   4. Abre la URL que aparece en consola
 *   5. Autoriza la aplicación con tu cuenta de Google
 *   6. El Refresh Token se mostrará automáticamente en consola
 */

require('dotenv').config();

const { google } = require('googleapis');
const http = require('http');
const url = require('url');
const fs = require('fs');
const path = require('path');

const CLIENT_ID = process.env.GOOGLE_CLIENT_ID;
const CLIENT_SECRET = process.env.GOOGLE_CLIENT_SECRET;
const REDIRECT_URI = 'http://localhost:3001/callback';
const TOKEN_PORT = 3001;

if (!CLIENT_ID || !CLIENT_SECRET || CLIENT_ID === 'tu_client_id_aqui') {
  console.error('');
  console.error('╔═══════════════════════════════════════════════════╗');
  console.error('║  ❌ ERROR: Configura GOOGLE_CLIENT_ID y           ║');
  console.error('║  GOOGLE_CLIENT_SECRET en tu archivo .env          ║');
  console.error('║  antes de ejecutar este script.                   ║');
  console.error('╚═══════════════════════════════════════════════════╝');
  process.exit(1);
}

const oauth2Client = new google.auth.OAuth2(CLIENT_ID, CLIENT_SECRET, REDIRECT_URI);

const SCOPES = ['https://www.googleapis.com/auth/calendar'];

const authUrl = oauth2Client.generateAuthUrl({
  access_type: 'offline',
  scope: SCOPES,
  prompt: 'consent',
});

console.log('');
console.log('╔═══════════════════════════════════════════════════════════════╗');
console.log('║        🔑 OBTENER REFRESH TOKEN DE GOOGLE CALENDAR          ║');
console.log('╠═══════════════════════════════════════════════════════════════╣');
console.log('║                                                             ║');
console.log('║  IMPORTANTE — antes de continuar:                           ║');
console.log('║                                                             ║');
console.log('║  Ve a Google Cloud Console → Credenciales → Tu cliente      ║');
console.log('║  OAuth y agrega esta URI de redirección autorizada:         ║');
console.log('║                                                             ║');
console.log('║    http://localhost:3001/callback                           ║');
console.log('║                                                             ║');
console.log('╠═══════════════════════════════════════════════════════════════╣');
console.log('║                                                             ║');
console.log('║  Ahora abre esta URL en tu navegador:                       ║');
console.log('║                                                             ║');
console.log('╚═══════════════════════════════════════════════════════════════╝');
console.log('');
console.log(`  ${authUrl}`);
console.log('');
console.log('  ⏳ Esperando autorización...');
console.log('');

// ─── Mini-servidor para recibir el callback de OAuth ────────────────
const server = http.createServer(async (req, res) => {
  const parsedUrl = url.parse(req.url, true);

  if (parsedUrl.pathname === '/callback') {
    const code = parsedUrl.query.code;

    if (!code) {
      res.writeHead(400, { 'Content-Type': 'text/html; charset=utf-8' });
      res.end(`
        <html><body style="font-family:sans-serif;text-align:center;padding:60px;background:#0a0a0f;color:#f0f0f5;">
          <h1 style="color:#ef4444;">❌ Error</h1>
          <p>No se recibió código de autorización.</p>
          <p style="color:#a0a0b8;">Vuelve a intentar ejecutando: <code>npm run get-token</code></p>
        </body></html>
      `);
      server.close();
      process.exit(1);
      return;
    }

    try {
      const { tokens } = await oauth2Client.getToken(code);

      // Respuesta HTML de éxito al navegador
      res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' });
      res.end(`
        <html><body style="font-family:'Inter',sans-serif;text-align:center;padding:60px;background:#0a0a0f;color:#f0f0f5;">
          <div style="max-width:500px;margin:0 auto;background:#16162a;padding:40px;border-radius:20px;border:1px solid rgba(16,185,129,0.3);">
            <div style="width:72px;height:72px;margin:0 auto 20px;background:rgba(16,185,129,0.1);border:2px solid #10b981;border-radius:50%;display:flex;align-items:center;justify-content:center;font-size:36px;">✅</div>
            <h1 style="color:#10b981;font-size:24px;margin-bottom:10px;">¡Autorización Exitosa!</h1>
            <p style="color:#a0a0b8;margin-bottom:20px;">El Refresh Token fue generado correctamente.</p>
            <p style="color:#a0a0b8;font-size:14px;">Revisa tu terminal para ver el token.<br>Ya puedes cerrar esta ventana.</p>
          </div>
        </body></html>
      `);

      // Mostrar token en consola
      console.log('');
      console.log('╔═══════════════════════════════════════════════════════════╗');
      console.log('║  ✅ ¡REFRESH TOKEN OBTENIDO EXITOSAMENTE!               ║');
      console.log('╠═══════════════════════════════════════════════════════════╣');
      console.log('║                                                         ║');
      console.log('║  Copia el siguiente valor en tu archivo .env:           ║');
      console.log('║                                                         ║');
      console.log('╚═══════════════════════════════════════════════════════════╝');
      console.log('');
      console.log(`  GOOGLE_REFRESH_TOKEN=${tokens.refresh_token}`);
      console.log('');

      // Intentar actualizar el .env automáticamente
      try {
        const envPath = path.join(__dirname, '.env');
        if (fs.existsSync(envPath)) {
          let envContent = fs.readFileSync(envPath, 'utf-8');
          envContent = envContent.replace(
            /GOOGLE_REFRESH_TOKEN=.*/,
            `GOOGLE_REFRESH_TOKEN=${tokens.refresh_token}`
          );
          fs.writeFileSync(envPath, envContent, 'utf-8');
          console.log('  ✏️  Archivo .env actualizado automáticamente.');
        }
      } catch (e) {
        console.log('  ⚠️  No se pudo actualizar .env automáticamente.');
        console.log('  Copia el token manualmente en tu archivo .env');
      }

      console.log('');
      console.log('  🎉 ¡Listo! Ahora ejecuta: npm start');
      console.log('');

      // Cerrar servidor después de un momento
      setTimeout(() => {
        server.close();
        process.exit(0);
      }, 2000);

    } catch (error) {
      res.writeHead(500, { 'Content-Type': 'text/html; charset=utf-8' });
      res.end(`
        <html><body style="font-family:sans-serif;text-align:center;padding:60px;background:#0a0a0f;color:#f0f0f5;">
          <h1 style="color:#ef4444;">❌ Error</h1>
          <p>${error.message}</p>
        </body></html>
      `);

      console.error('');
      console.error(`  ❌ Error al obtener el token: ${error.message}`);
      console.error('');

      setTimeout(() => {
        server.close();
        process.exit(1);
      }, 2000);
    }
  } else {
    res.writeHead(404);
    res.end('Not found');
  }
});

server.listen(TOKEN_PORT, () => {
  console.log(`  🖥️  Servidor de callback escuchando en http://localhost:${TOKEN_PORT}`);
  console.log('');
});
