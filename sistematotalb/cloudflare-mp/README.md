# Cloudflare Worker para Mercado Pago · Total Beauty Salon

Alternativa gratuita (sin tarjeta de crédito y sin conexión obligatoria con GitHub) para procesar y confirmar pagos con Mercado Pago en la App VIP (`appclientes/index.html`).

## Pasos en dash.cloudflare.com

1. Crea una cuenta gratuita o inicia sesión en **https://dash.cloudflare.com**
2. En el menú izquierdo entra a **Compute (Workers)** → **Workers & Pages** → **Create** → **Start with Hello World!**
3. Ponle nombre `totalbeauty-mp` y haz clic en **Deploy**.
4. Toca **Edit code** (`</> Editar código`), borra el código de ejemplo, pega completo el contenido de `cloudflare-mp/worker.js` y presiona **Deploy** (arriba a la derecha).
5. Regresa a la vista del Worker → **Settings** → **Variables and Secrets** → **+ Add**:
   - **Type:** `Secret`
   - **Variable name:** `MP_ACCESS_TOKEN`
   - **Value:** tu Access Token de producción de Mercado Pago (`APP_USR-...`)
   - Haz clic en **Deploy / Save**.
6. Copia la URL de tu Worker (ejemplo `https://totalbeauty-mp.tu-cuenta.workers.dev`) y pruébala abriéndola en el navegador: debe responder `{"ok":true,"service":"Total Beauty Mercado Pago Worker","configured":true,...}`.
7. Pega esa URL (sin `/` al final) en `menu.html` → **Validar Transferencias** → **Configurar** → **URL de API Mercado Pago**.
