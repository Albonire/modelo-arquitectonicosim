# Memoria de cálculo: cubierta del estadio Am Rothenbaum y su maqueta a escala

Este documento acompaña la simulación 3D (`dist/index.html`). Explica la estructura real, la maqueta, la teoría con la que se predicen sus fuerzas y deformaciones, el modelo de elementos finitos con el que se simula y cómo se comparan ambos con las mediciones físicas, que es lo que pide el curso.

Las cifras de la maqueta corresponden a las medidas de partida (aro de 43 cm, aro interior de 24 cm, disco de 10 cm, MDF de 12 mm, patas de 10 cm, mástiles de 7 cm, nailon monofilamento de 0,5 mm y pretensado de 5 N). Si se cambian las medidas en la app, todos los valores se recalculan.

## 1. La estructura real

### 1.1 Datos publicados

| Dato | Valor | Fuente |
|---|---|---|
| Diámetro de la abertura interior | 63 m | Schweger Architects |
| Ancho del techo fijo exterior | ~17 m | Schweger Architects |
| Luz libre de la cubierta | ~100 m ("total length 102 m") | Werner Sobek; AR Ingenieure; TensiNet |
| Sistema | rueda de radios ("Speichenrad") de cables de acero, sin columnas interiores | Schweger Architects |
| Techo interior retráctil | ~3.000 m² de poliéster con PVC de 1,2 mm, blanco translúcido | Schweger Architects; TensiNet |
| Apertura y cierre | 4 a 5 minutos, con cabrestantes eléctricos y cilindros hidráulicos de tensado | Schweger (4 min); Hightex (5 min); AR Ingenieure |
| Estacionamiento de la membrana | recogida en una nabe colgada sobre la pista | amrothenbaum.hamburg |
| Construcción | 1996 a 1998 (recepción el 23 de septiembre de 1997) | Schweger Architects; TensiNet |
| Arquitectura | Peter P. Schweger (ASP Schweger Assoziierte) | Schweger Architects |
| Ingeniería estructural | Sobek und Rieger (Werner Sobek); jefe de proyecto Alfred Rein | Werner Sobek |
| Rehabilitación de la cubierta | 2019 a 2020 | AR Ingenieure |
| Aforo | 13.200 hasta 2019; 10.000 desde 2020 | información pública del estadio (dato de contexto, no estructural) |

Nota: la ingeniería es de Werner Sobek, no de Schlaich Bergermann (atribución errónea frecuente).

### 1.2 Datos estimados (no publicados)

No se encontraron publicados el número de ejes, las secciones de acero, los diámetros de cable, las alturas ni la masa de la nabe. En la simulación se usan estos valores, que se marcan como **estimados**:

| Elemento | Valor usado |
|---|---|
| Número de ejes (mástiles) | 18, contados en fotos de AR Ingenieure |
| Anillo de compresión | tubo de 1,0 m x 30 mm, radio 50 m, a 24 m de altura |
| Mástiles volantes | tubo de 0,40 m x 16 mm, de 19 m a 29 m de altura, radio 31,5 m |
| Cables radiales superior e inferior | Ø 70 mm (A = 3.460 mm²) |
| Radios hacia la nabe | Ø 40 mm (A = 1.020 mm²) |
| Anillos de tracción | Ø 120 mm (A = 9.000 mm²) |
| Nabe | radio 3,5 m, 20 t, a 25 m de altura |
| Columnas en V | 2 por eje, tubo de 0,6 m x 20 mm, articuladas en la base |
| Pretensado de los cables radiales | 1,2 MN |
| Membranas | 1,1 kg/m² (interior 3.000 m², exterior 5.000 m²) |

Por eso los resultados del estadio son **órdenes de magnitud** para entender el comportamiento, no valores de diseño.

### 1.3 Cómo trabaja una rueda de radios

Es la misma idea que la rueda de una bicicleta acostada:

- Los **cables radiales** superior e inferior se tensan entre el anillo exterior y la punta y el pie de cada mástil. Al tensarlos tiran del anillo exterior **hacia adentro**.
- El **anillo exterior** recibe ese tirón en sus n puntos y lo equilibra trabajando a **compresión** (como un arco cerrado). Es la pieza más pesada.
- Los **mástiles volantes** quedan "flotando", sostenidos solo por cables, y trabajan a compresión.
- Por dentro, un **anillo de tracción** (en el estadio, cables anulares; en la maqueta, el aro interior) recoge las componentes horizontales que quedan.
- Los **radios** cuelgan la nabe central. En el estadio la membrana retráctil se recoge hacia esa nabe.

Todo el sistema está **autoequilibrado**: las fuerzas horizontales se anulan dentro de la propia cubierta y a los apoyos solo baja el peso.

## 2. La maqueta

### 2.1 Geometría

Datos del grupo: aro de 43 cm x 2,5 cm, aro de 24 cm x 2,5 cm, disco de 10 cm, MDF de 12 mm, 8 listones de 2 x 2 x 10 cm y 8 de 2 x 2 x 7 cm.

Lo que aún no está definido se tomó así (todo se puede cambiar haciendo clic en las cotas de la app):

- Los listones de 10 cm son las patas y los de 7 cm los mástiles.
- Los aros son circulares y los diámetros se miden por el borde exterior.
- Los mástiles van pegados por fuera del aro interior, centrados en su altura.
- El disco queda 3,5 cm por debajo de la punta de los mástiles.

Geometría derivada (radios a eje de pieza):

| Magnitud | Valor |
|---|---|
| Radio del eje del aro exterior | 202,5 mm |
| Radio del eje del aro interior | 107,5 mm |
| Radio del eje de los mástiles | 130,0 mm |
| Altura del centro de los aros | 106 mm (pata de 100 mm + medio espesor) |
| Punta y pie de los mástiles | 141 mm y 71 mm |
| Largo de cable superior e inferior | 80,5 mm, inclinados 25,8° |
| Largo de un radio del disco | 94,7 mm, inclinado 21,7° |
| Masa del disco | 70,7 g |

### 2.2 Escala

- Aro exterior frente al anillo real: 0,43 m / 100 m, es decir **1:233**.
- Aro interior frente a la abertura real: 0,24 m / 63 m, es decir **1:263**.

El aro interior quedó proporcionalmente más chico que el real (0,56 del exterior, frente a 0,63). Si todavía no lo han cortado, un aro interior de **unos 27 cm** respeta la proporción. Además la maqueta tiene 8 ejes y el estadio unos 18: se conserva el principio estructural, no la cantidad de ejes.

### 2.3 Materiales

| Material | Propiedad usada | Fuente | Estado |
|---|---|---|---|
| MDF 12 mm | E = 2.500 MPa; ρ = 750 kg/m³; flexión ≥ 20 MPa | EN 622-5, ficha técnica Swiss Krono | publicado |
| Pino (listón 2x2) | E ≈ 9.300 MPa; ρ ≈ 450 kg/m³ | Pinus patula: CENICAFE (densidad); clasificación mecánica mexicana (E) | publicado, varía con la pieza |
| Nailon monofilamento | E = 2,5 GPa; ρ = 1.140 kg/m³ | valor típico de poliamida 6 | **provisional: hay que medirlo** (protocolo, paso 1) |

El nailon es el material que más pesa en el resultado y el que menos se conoce: su E real depende de la marca y se estira con el tiempo (fluencia). Por eso el protocolo empieza calibrándolo.

### 2.4 Costos

| Material | Valor (COP) |
|---|---|
| Tabla de MDF de 12 mm | $10.000 |
| Listón 2x2 | $12.000 |
| Nailon | $6.000 |
| Tornillos | $2.400 |
| **Total** | **$30.400** |

## 3. Teoría

Se usan fórmulas cerradas de estática y resistencia de materiales. En la app, cada fila de la tabla del ensayo muestra su fórmula al pasar el cursor.

### 3.1 Pretensado de un eje

En la punta del mástil se equilibran el cable superior (T_sup, ángulo β_sup) y el radio del disco (T_r, ángulo β_r). En el pie, el cable inferior (T_inf, β_inf). El disco cuelga de n radios:

- Equilibrio vertical del disco: n T_r sen β_r = W_disco + P
- Equilibrio vertical del mástil: T_inf sen β_inf = T_sup sen β_sup + T_r sen β_r + W_mástil
- Compresión del mástil: C = T_sup sen β_sup + T_r sen β_r
- Empuje horizontal sobre el aro exterior en cada eje: H = T_sup cos β_sup + T_inf cos β_inf
- Lo que el aro interior recibe en cada eje: H_int = T_sup cos β_sup + T_inf cos β_inf − T_r cos β_r. Ese aro trabaja a tracción con N = H_int / (2 sen(π/n)).

Con T_sup = 5 N y el disco sin carga:

| Magnitud | Valor |
|---|---|
| T_sup | 5,00 N |
| T_inf | 5,91 N |
| T_radio | 0,235 N |
| H por eje | 9,83 N |
| Compresión de un mástil | 2,26 N |

### 3.2 Aro exterior a compresión

Aro **poligonal** con n fuerzas radiales H (equilibrio de un nudo):

N = H / (2 sen(π/n)) = 9,83 / (2 sen 22,5°) = **12,84 N**

Aro **circular** con n cargas puntuales radiales (Roark, α = π/n):

- N en la carga = (H/2) cot α = 11,86 N
- N entre cargas = H / (2 sen α) = 12,84 N
- M en la carga = (H R / 2)(1/α − cot α) = 0,132 N·m
- M entre cargas = (H R / 2)(1/α − 1/sen α) = −0,066 N·m

Comprobación de la fórmula de Roark con n = 2: M = 0,318 HR en la carga y −0,182 HR entre cargas (valores conocidos del anillo con dos cargas opuestas).

Tensiones en el MDF (sección 25 x 12 mm): compresión 12,84 N / 300 mm² = 0,04 MPa y flexión 0,132 N·m / 1.250 mm³ = 0,11 MPa. Ambas son cientos de veces menores que la resistencia del MDF: **el aro no se rompe ni pandea**. El pandeo del aro en su plano (q_cr = 3EI/R³) da un empuje crítico de unos 2.240 N por eje, 228 veces el que hay.

### 3.3 Descenso del disco al colgar una carga P

Rigidez vertical de un cable inclinado β, de largo L y tensión T:

k = (EA/L) sen² β + (T/L) cos² β

El primer término es el estiramiento del nailon y el segundo la rigidez geométrica (la que tiene una cuerda de guitarra por estar tensa). El descenso del disco tiene dos partes:

1. Los radios, que se resuelven de forma exacta (geometría no lineal) buscando la posición del disco que equilibra P.
2. La bajada de las puntas de los mástiles, que se aproxima con δ = P / (n (k_sup + k_inf)).

### 3.4 Flecha del aro bajo un libro

Un libro sobre el aro entre dos patas se acota entre una viga biempotrada (cota inferior) y una biapoyada (cota superior) de luz igual al vano, L = 159 mm:

- Biapoyada: δ = P a² b² / (3 E I L)
- Biempotrada: δ = P a³ b³ / (3 E I L³)

con I = ancho · espesor³ / 12 (flexión vertical del MDF).

### 3.5 Tensión de un cable a partir de su frecuencia

Una cuerda de largo L, masa por metro μ y tensión T vibra en su modo fundamental a f = (1/2L) √(T/μ). Despejando:

**T = 4 μ L² f²**

Con μ = 0,224 g/m (nailon de 0,5 mm), los cables de la maqueta pretensada deberían sonar a:

| Cable | Tensión | Frecuencia esperada |
|---|---|---|
| Superior (L = 80,5 mm) | 5,0 N | ~930 Hz |
| Inferior (L = 80,5 mm) | 5,9 N | ~1.010 Hz |
| Radio (L = 94,7 mm) | 0,23 N | ~170 Hz |

Son frecuencias altas porque los cables son cortos. Un afinador cromático o un analizador de espectro del celular las mide.

## 4. Simulación

### 4.1 Modelo

Programa propio de elementos finitos en 3D (carpeta `src/solver`):

- **Vigas** de Euler-Bernoulli con 6 grados de libertad por nudo para aros, disco, mástiles y patas. Cada vano de aro se divide en 6 elementos para captar su flexión.
- **Cables** que solo trabajan a tracción. El pretensado entra como una longitud sin estirar L0 = L / (1 + T0/EA). Un cable que se afloja deja de aportar rigidez.
- Geometría no lineal en los cables (grandes desplazamientos), resuelta con Newton-Raphson por incrementos de carga y búsqueda lineal.
- Sistema de ecuaciones en perfil (skyline) con factorización LDLᵀ y reordenamiento RCM. Un cálculo de la maqueta tarda milisegundos y corre en un hilo aparte del navegador.
- Patas articuladas en la mesa. Cargas: peso propio de todas las piezas, pretensado, pesas en el gancho del disco (gancho de 50 g y pesas de 100 g) y libros repartidos entre los nudos del aro.

Maqueta: 137 nudos, 144 vigas y 24 cables. Estadio: 18 ejes, anillo, columnas en V, mástiles, nabe, radios, cables radiales y anillos de tracción.

### 4.2 Validación del programa

Las pruebas automáticas (`npm test`, 11 pruebas) comparan el programa con soluciones exactas:

- cuerda tensa con carga central (solución no lineal exacta);
- cables en serie, uno de ellos flojo;
- viga biapoyada, δ = PL³/48EI;
- aro poligonal con n cargas radiales, N = H / (2 sen(π/n));
- aro circular con n cargas radiales, N y M de Roark (diferencia menor al 2 %);
- maqueta completa: las reacciones suman las cargas y las fuerzas de la teoría y la simulación coinciden dentro del 3 %;
- estadio abierto y cerrado: converge y el anillo coincide con la teoría dentro del 5 %.

## 5. Teoría frente a simulación (maqueta de partida)

Salida de `npm run teoria`:

| Caso | Magnitud | Teoría | Simulación | Diferencia |
|---|---|---|---|---|
| Sin carga | Tracción del cable superior | 5,00 N | 4,97 N | −0,7 % |
| | Tracción de un radio | 0,235 N | 0,235 N | 0,0 % |
| | Compresión del aro exterior | 12,84 N | 12,70 N | −1,1 % |
| | Tracción del aro interior | 12,56 N | 12,43 N | −1,0 % |
| 500 g en el disco | Descenso del disco | 1,09 mm | 1,32 mm | +20,6 % |
| | Tracción del cable superior | 4,33 N | 4,32 N | −0,2 % |
| | Tracción de un radio | 1,86 N | 1,85 N | −0,5 % |
| | Compresión del aro exterior | 12,92 N | 12,71 N | −1,6 % |
| 1 kg en el disco | Descenso del disco | 2,14 mm | 2,57 mm | +20,3 % |
| | Tracción del cable superior | 3,65 N | 3,68 N | +0,6 % |
| | Tracción de un radio | 3,42 N | 3,39 N | −0,8 % |
| Libro de 1,2 kg en medio de un vano | Flecha del aro | 0,027 a 0,110 mm | 0,033 mm | dentro del rango |
| | Compresión del aro exterior | 12,84 N (sin libro) | 14,19 N | el libro agrega flexión |

**Lectura de los resultados**

- Las **fuerzas** coinciden dentro del 2 %. Las ecuaciones de equilibrio de la teoría son exactas para esta geometría; la pequeña diferencia viene de que la simulación incluye el peso propio de aros y mástiles y la deformación de las piezas.
- El **descenso del disco** de la teoría es un 20 % menor que el de la simulación, de forma sistemática. La teoría supone que las puntas de los mástiles solo bajan por el estiramiento de los cables, con mástiles y aro interior perfectamente rígidos. La simulación muestra que los mástiles además giran hacia adentro y el aro interior se tuerce; esa flexibilidad adicional es el 20 % que falta. Es un hallazgo útil para la discusión: **una fórmula simple da el orden de magnitud, pero subestima la deformación** porque ignora la flexibilidad de las uniones.
- Al cargar el disco, el cable superior **pierde** tensión (5,0 a 3,7 N con 1 kg) y los radios la **ganan** (0,23 a 3,4 N). La simulación indica que con unos 4 kg colgados los cables superiores se aflojan y el aro interior pasa de tracción a compresión. La app avisa cuando un cable se afloja.
- La flecha del aro bajo un libro es de **centésimas de milímetro**. Con una regla no se puede medir: hace falta un reloj comparador (0,01 mm). El aro es muy rígido para estas cargas.

## 6. El estadio (con los datos estimados)

| Magnitud | Techo cerrado | Techo abierto |
|---|---|---|
| Compresión máxima del anillo | ~6.170 kN | ~6.190 kN |
| Tracción del cable radial superior | ~990 kN | ~990 kN |
| Tracción del cable radial inferior | ~1.200 kN | ~1.200 kN |
| Tracción de un radio de la nabe | ~120 kN | ~130 kN |
| Compresión de una columna | ~130 kN | ~130 kN |

La membrana interior pesa unas 3,3 t (unos 32 kN), muy poco frente al pretensado. Por eso abrir o cerrar el techo cambia muy poco las fuerzas principales: **la cubierta está gobernada por el pretensado**. Lo que sí cambia es dónde cuelga ese peso (repartido en los radios o concentrado en la nabe), y por eso los radios ganan algo de tensión con el techo abierto.

Compresión del anillo: 6,2 MN sobre un tubo de 1,0 m x 30 mm (A ≈ 0,094 m²) da unos 66 MPa, una tensión razonable para acero estructural.

## 7. Limitaciones

- El modelo del estadio usa secciones, alturas y pretensado estimados; los resultados son ilustrativos.
- No se modelan viento ni nieve, que en la realidad dimensionan la cubierta.
- La membrana se modela como carga, no como elemento resistente.
- Materiales lineales elásticos. El nailon real tiene fluencia: su tensión baja con las horas, por eso el protocolo fija tiempos de espera.
- Uniones de la maqueta: se suponen rígidas (tornillos y pegante). Si un mástil queda flojo, la maqueta será más flexible que la simulación.
- Los libros se modelan como cargas en el aro; en la maqueta se apoyan sobre un taco de listón para no tocar los cables superiores (ver protocolo).

## 8. Fuentes

- Schweger Architects, Centre Court DTB Rothenbaum: https://schweger-architects.com/projects/centre-court-dtb-rothenbaum-hamburg/
- Werner Sobek, Rothenbaum Stadium: https://wernersobek.com/projects/rothenbaum-stadium
- TensiNet, Convertible Roof for the Centercourt Hamburg-Rothenbaum: https://tensinet.com/index.php/projects-database/projects/3918
- AR Ingenieure, rehabilitación de la cubierta (2019): https://cdn.prod.website-files.com/6322d31d6497ad720c0ae0f1/6322d31d6497ad79bc0ae3dc_045%20EN%20Hamburg%20Rothenbaum%20B.pdf
- Am Rothenbaum, Das Dach: https://amrothenbaum.hamburg/das-dach/
- EN 622-5, tableros de fibras (MDF), vía ficha técnica de Swiss Krono.
- Roark's Formulas for Stress and Strain, anillo circular con cargas radiales puntuales.
