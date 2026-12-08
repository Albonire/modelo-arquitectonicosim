# Am Rothenbaum: estadio, maqueta y ensayo

Simulación 3D interactiva de la cubierta de rueda de radios del estadio Am Rothenbaum (Hamburgo) y de su maqueta a escala, con teoría, simulación por elementos finitos y registro de mediciones físicas.

Cuatro capítulos, en la barra inferior o con las flechas del teclado:

1. **Estadio**: el estadio a escala real. El botón redondo abre y cierra el techo retráctil.
2. **Estructura**: rayos X de la cubierta. Compresión en naranja, tracción en azul; al pasar el cursor por una pieza se ve su fuerza y su fórmula.
3. **Maqueta**: la maqueta sobre una mesa con cotas. Clic en una cota para escribir la medida real; clic en las etiquetas punteadas para alternar opciones (aro circular u octogonal, nailon monofilamento o trenzado, diámetro exterior o al eje). El botón **Plantillas 1:1** descarga las plantillas de corte con las medidas actuales.
4. **Ensayo**: arrastre libros al aro o pesas al gancho del disco (o haga clic en ellas). La tabla compara teoría, simulación y lo que usted mida, y exporta a CSV.

En el celular funciona igual, con el dedo: un toque muestra la ficha de una pieza (en lugar de pasar el cursor), mantener pulsado un libro cambia su masa y la tabla del ensayo se pliega tocando su cabecera para ver la maqueta entera. En pantalla vertical los libros y las pesas se colocan detrás de la maqueta para que no los tape la tabla.

## Uso

El archivo `dist/index.html` es autocontenido: se abre con doble clic, sin internet.

```bash
npm install
```

```bash
npm run dev
```

```bash
npm run build
```

```bash
npm test
```

```bash
npm run teoria
```

```bash
npm run plantillas
```

`npm run teoria` imprime la comparación teoría y simulación de la maqueta; `npm run plantillas` regenera `docs/plantillas/`.

### Calidad gráfica y fallos de la GPU

La página elige sola uno de tres niveles de detalle (alta, media o baja) según la tarjeta gráfica y la pantalla. Si la GPU se reinicia (la pantalla queda en negro), si un cuadro sale entero en negro o si un shader no compila, la página se recarga sola un nivel más abajo. Tras tres intentos fallidos se rinde y muestra qué revisar en el navegador. El nivel se puede forzar en la dirección:

- `?calidad=baja`: sin MSAA, sin bloom, sombras de 1024 px y resolución 1x. Para computadores viejos o proyectores.
- `?calidad=media`: sin oclusión ambiental y con resolución hasta 1,5x.
- `?calidad=alta`: todo activo.

Por ejemplo `https://tu-sitio/?calidad=baja#ensayo` abre el ensayo con el detalle mínimo.

## Documentos

- [Memoria de cálculo](docs/memoria-de-calculo.md): estructura real con fuentes, teoría, método de simulación, validación y comparación.
- [Protocolo de ensayo](docs/protocolo-de-ensayo.md): cómo calibrar el nailon, pretensar por frecuencia y medir la maqueta.
- [Plantillas 1:1](docs/plantillas/plantillas.html): hojas carta para imprimir al 100 %.

## Estructura del código

- `src/solver`: elementos finitos (vigas 3D y cables solo a tracción, Newton-Raphson, skyline LDLᵀ) y el hilo de cálculo.
- `src/theory`: fórmulas cerradas.
- `src/structure`: modelos del estadio y de la maqueta, y el análisis que compara teoría y simulación.
- `src/config`: parámetros y materiales, con su fuente o marcados como provisionales.
- `src/scene`: escenas 3D (texturas procedurales, sin archivos externos).
- `src/render`, `src/ui`: postproceso, transiciones y tabla del ensayo.
- `src/plantillas`: generador de plantillas de corte.
- `tests`: validación del solver contra soluciones exactas.

Los datos del estadio que no están publicados (número de ejes, secciones, alturas, pretensado) son estimados y así se indica en la app y en la memoria.
