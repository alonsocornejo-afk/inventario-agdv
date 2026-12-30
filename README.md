# Inventario AGDV

App para el celular que cuenta los copetes de la bodega, calcula cuánto cargar en cada barra y baja un Excel con el resultado.

- Es una sola página (`index.html`). No usa IA.
- Los datos quedan en el celular y, si se conecta, también en una planilla de Google Sheets que sirve de base de datos.
- `sw.js` permite abrirla sin señal después de la primera visita.
- El Excel trae cuatro hojas: Resumen, Inventario, Barras y Movimientos. Las sumas son fórmulas.

## Conectar la planilla

1. Crea una planilla en https://sheets.new y ponle nombre.
2. Extensiones > Apps Script. Borra lo que haya, pega `planilla/Codigo.gs` y guarda.
3. Implementar > Nueva implementación > Aplicación web. "Ejecutar como": yo. "Quién tiene acceso": cualquier usuario. Autoriza y copia la URL que termina en `/exec`.
4. Vuelve a la planilla, recárgala y usa el menú Inventario > Conectar un celular. Pega la URL y abre en el celular el link que aparece.

El link de conexión lleva la clave. No lo subas aquí ni lo publiques: quien lo tenga puede ver y cambiar el inventario. Para anularlo, usa Inventario > Cambiar la clave.
