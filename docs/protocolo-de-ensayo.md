# Protocolo de ensayo de la maqueta

El objetivo es medir la maqueta física y comparar cada medición con la teoría y con la simulación, como pide el curso. Las mediciones se escriben en la tabla del capítulo **Ensayo** de la app, que calcula la diferencia y exporta todo a CSV.

Los valores esperados de este documento son para las medidas de partida (aro de 43 cm, nailon de 0,5 mm, pretensado de 5 N). Si su maqueta es distinta, escriba sus medidas en el capítulo **Maqueta** y la app recalcula todo.

## Materiales

- Báscula de cocina (resolución 1 g) y, si es posible, una báscula de joyería (0,01 g).
- Regla metálica y papel milimetrado.
- Celular con una app de **afinador cromático** o de **analizador de espectro** (las frecuencias van de unos 170 Hz a 1.000 Hz).
- Para el descenso del disco: un **reloj comparador** (0,01 mm) con base, o en su defecto un calibrador con sonda de profundidad apoyado en un puente rígido.
- Un gancho de alambre de unos 50 g y pesas de 100 g (o bolsitas de arena pesadas en la báscula).
- Libros pesados en la báscula y dos tacos de listón 2x2 de 10 cm.
- Cronómetro.

## 1. Calibrar el nailon (antes de armar)

El módulo E del nailon cambia mucho entre marcas, y es el dato que más pesa en las deformaciones. La app trae 2,5 GPa provisional.

1. Corte un tramo de nailon de unos 1,2 m. Haga un nudo en cada punta y marque dos puntos a **1.000 mm** de distancia con marcador fino, con el hilo apenas tenso.
2. Cuélguelo de un punto fijo. Cuelgue sucesivamente 0,5 kg, 1,0 kg, 1,5 kg y 2,0 kg.
3. Con cada masa **espere 60 s** y mida la distancia entre marcas. Anote el alargamiento ΔL.
4. Para cada masa: **EA = m g L / ΔL**. Con E = 2,5 GPa se esperarían unos 20 mm de alargamiento por kg.
5. Haga un ajuste lineal de m g frente a ΔL. La pendiente por L es EA. Luego **E = EA / A**, con A = π d² / 4 (para d = 0,5 mm, A = 0,196 mm²).
6. Escriba el valor en la cota **E nailon** del capítulo Maqueta.

Para la masa por metro μ: pese un tramo largo (por ejemplo 10 m) en la báscula de joyería. Con nailon de 0,5 mm se esperan unos 2,2 g en 10 m (μ ≈ 0,22 g/m).

Nota: el nailon tiene fluencia; si espera más, el alargamiento crece. Use siempre el mismo tiempo de espera en todo el ensayo.

## 2. Calibrar el MDF (opcional)

Flexión a tres puntos de un retazo de 25 mm x 12 mm apoyado en dos libros separados L = 200 mm:

1. Cuelgue una masa m en el centro y mida la flecha δ con el reloj comparador.
2. **E = m g L³ / (48 δ I)**, con I = b h³ / 12 = 25 · 12³ / 12 = 3.600 mm⁴.
3. Con E = 2.500 MPa y 1 kg se esperan unos 0,18 mm.

## 3. Pretensar y medir la tensión por frecuencia

Una cuerda tensa vibra a f = (1 / 2L) √(T / μ), así que **T = 4 μ L² f²**.

1. Tense los cables superiores hasta que **suenen a unos 925 Hz** (5 N). Los inferiores quedarán cerca de 1.010 Hz y los radios del disco cerca de 170 Hz.
2. Pulse cada cable con la uña cerca de un extremo y lea la frecuencia en la app del celular. Mida los 8 de cada tipo y use el promedio.
3. Ajuste hasta que todos los cables del mismo tipo suenen parecido (diferencias menores al 5 %); así el disco queda centrado.
4. En la tabla del Ensayo puede escribir directamente la frecuencia con "Hz" (por ejemplo `912 Hz`): la app la convierte en newtons con el largo de ese cable.

## 4. Ensayo de carga en el disco central (la medición principal)

1. Coloque el reloj comparador con la punta sobre el centro del disco y ponga la lectura en cero sin carga.
2. Cuelgue el gancho y agregue una pesa a la vez. Después de cada paso **espere 30 s**, lea el comparador y mida la frecuencia del cable superior y de un radio.
3. Descargue en el mismo orden y vuelva a leer: la diferencia entre carga y descarga muestra la fluencia del nailon y el juego de los nudos.
4. En la app, ponga la misma carga arrastrando las pesas al gancho y escriba sus lecturas en la columna **Medición**.

Valores esperados (maqueta de partida):

| Pesas | Carga total | Descenso teoría (mm) | Descenso simulación (mm) | T superior (N) | f superior (Hz) | T radio (N) | f radio (Hz) |
|---|---|---|---|---|---|---|---|
| 0 | 0 g | 0,00 | 0,00 | 4,97 | 925 | 0,23 | 171 |
| 1 | 150 g | 0,33 | 0,40 | 4,77 | 907 | 0,73 | 301 |
| 2 | 250 g | 0,55 | 0,67 | 4,64 | 894 | 1,05 | 362 |
| 3 | 350 g | 0,77 | 0,93 | 4,51 | 882 | 1,37 | 413 |
| 4 | 450 g | 0,98 | 1,19 | 4,38 | 869 | 1,69 | 459 |
| 5 | 550 g | 1,20 | 1,44 | 4,25 | 856 | 2,00 | 500 |
| 6 | 650 g | 1,41 | 1,70 | 4,12 | 843 | 2,32 | 537 |
| 8 | 850 g | 1,83 | 2,20 | 3,87 | 816 | 2,93 | 604 |
| 10 | 1.050 g | 2,24 | 2,69 | 3,61 | 789 | 3,54 | 664 |

(La carga total incluye el gancho de 50 g.)

Lo que más cambia, y por tanto lo más fácil de medir bien, es la **frecuencia de los radios** (de 171 a 664 Hz) y el **descenso del disco** (unos 2,6 mm por kg).

## 5. Libros sobre el aro

En esta maqueta los mástiles y los cables superiores ocupan el espacio sobre el borde interior del aro, y un libro de 16 cm de fondo los tocaría. Para que la carga baje solo al aro:

1. Ponga un **taco de listón 2x2 de 10 cm** sobre el aro, en la dirección del aro (tangente), a mitad de un vano (entre dos patas). Si el libro todavía toca la punta de un mástil, ponga dos tacos uno encima del otro.
2. Apoye el libro sobre el taco con el lomo hacia afuera y su centro de masa encima del aro.
3. Mida la flecha del aro con el reloj comparador apoyado bajo el aro, junto al taco.

Valor esperado con un libro de 1,2 kg en medio de un vano: **entre 0,03 y 0,11 mm** (teoría) y **0,03 mm** (simulación). Es una deformación muy pequeña: con regla no se ve, y sirve para mostrar lo rígido que es el aro para cargas verticales. Si no tiene reloj comparador, registre este ensayo como cualitativo (el aro no se deforma a simple vista) y mida en cambio la frecuencia del cable superior más cercano, que baja ligeramente.

## 6. Planilla de datos

| Ensayo | Carga | Lectura 1 | Lectura 2 | Lectura 3 | Promedio | Teoría | Simulación | Diferencia con simulación |
|---|---|---|---|---|---|---|---|---|
| Descenso del disco (mm) | | | | | | | | |
| f cable superior (Hz) | | | | | | | | |
| T cable superior (N) | | | | | | | | |
| f radio (Hz) | | | | | | | | |
| T radio (N) | | | | | | | | |
| Flecha del aro (mm) | | | | | | | | |

Repita cada lectura tres veces, desmontando y volviendo a poner la carga.

## 7. Cómo interpretar las diferencias

- **Fuerzas** (tensiones medidas por frecuencia): la teoría y la simulación coinciden dentro del 2 %. Una diferencia grande con la medición suele venir de un μ mal medido (T es proporcional a μ), de un largo L mal medido (T crece con L²) o de leer un armónico en vez de la frecuencia fundamental (una lectura del doble o el triple de lo esperado).
- **Descenso del disco**: la simulación da un 20 % más que la teoría porque considera que los mástiles giran y el aro interior se tuerce. Si la medición da aún más, revise que los mástiles estén firmes y que los nudos no se deslicen; si da menos, el nailon es más rígido que 2,5 GPa (vuelva al paso 1).
- **Fluencia**: si la lectura sigue creciendo mientras espera, el nailon está fluyendo. Anote el tiempo de cada lectura.
- Una diferencia menor al 15 % entre medición y simulación es un buen resultado para una maqueta de este tipo; la app la pinta en verde.
