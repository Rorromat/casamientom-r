# Acceso MCP para IAs

Le da a una IA (Claude, ChatGPT, Cursor…) acceso a **todos** los datos de la app:
invitados, gastos y cotizaciones, cuotas, checklist, timeline, ideas, fotos y ajustes.
Puede leer y también crear, editar y borrar; los cambios aparecen en vivo en la app.

Entra con tu cuenta de la app (email + contraseña de Firebase), así que respeta `firestore.rules`.

Herramientas: `resumen`, `ver_todo`, `listar`, `obtener`, `guardar`, `borrar`.

## Opción A: URL para pegar en la IA (Netlify)

1. En Netlify → Site configuration → Environment variables, agregá:
   - `BODA_EMAIL`: tu mail de la app
   - `BODA_PASSWORD`: tu contraseña de la app
   - `MCP_KEY`: una clave larga inventada (mínimo 16 caracteres), p. ej. la que da `openssl rand -hex 24`
2. Volvé a publicar el sitio.
3. En la IA agregá un conector MCP personalizado con esta URL:

   `https://TU-SITIO.netlify.app/mcp?key=TU_MCP_KEY`

   (En claude.ai: Settings → Connectors → Add custom connector.)

Quien tenga esa URL puede ver y cambiar todo: no la compartas. Para cortar el acceso, cambiá `MCP_KEY`.

## Opción B: local (Claude Desktop / Claude Code / Cursor)

Necesita Node 18+. En la config de MCP:

```json
{
  "mcpServers": {
    "casamiento": {
      "command": "node",
      "args": ["/ruta/al/repo/mcp/stdio.js"],
      "env": { "BODA_EMAIL": "tu@mail.com", "BODA_PASSWORD": "tu-contraseña" }
    }
  }
}
```
