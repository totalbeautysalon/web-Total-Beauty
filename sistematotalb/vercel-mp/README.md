# API Vercel para Mercado Pago · Total Beauty Salon

Esta carpeta contiene los endpoints serverless que confirman pagos reales con tarjeta en Mercado Pago para la App de Clientas (`appclientes/index.html`) sin exponer tu Access Token.

## Pasos rápidos en vercel.com
1. Entra a **vercel.com** → **Add New Project** e importa el repositorio `web-Total-Beauty`.
2. En **Root Directory**, selecciona `sistematotalb/vercel-mp`.
3. En **Environment Variables**, agrega:
   - `MP_ACCESS_TOKEN`: tu Access Token de producción de Mercado Pago (`APP_USR-...`).
4. Haz clic en **Deploy** y copia la URL que te da Vercel (ej. `https://totalbeauty-mp.vercel.app`).
5. Entra a `menu.html` como Administrador o Gerente → tarjeta **💳 Validar Transferencias y Pagos Online** → **⚙️ Configurar Transferencia y Mercado Pago**, pega esa URL de Vercel y guarda.
