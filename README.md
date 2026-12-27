# Santiago City

Juego de mundo abierto en 3D ambientado en Santiago de Chile, a escala real. Se juega en el navegador, en computador o teléfono, sin instalar nada.

Nilo Huerta vuelve a La Pintana después de ocho años en el norte. Puede ayudar a resolver casos inspirados en la crónica policial chilena, infiltrarse en una banda, hacer encargos turbios, trabajar de taxista, subirse a una avioneta o simplemente recorrer la ciudad.

Es una obra de ficción: los personajes, las bandas, las empresas y los diálogos son inventados.

## Qué tiene

- **La ciudad**: 37 × 46 km, 45 comunas y cerca de 1,27 millones de edificios en su lugar, con sus calles, relieve, parques, canales y cordillera. Solo se carga lo que está cerca del jugador.
- **Lugares icónicos hechos a mano**: La Moneda, la Catedral, la Biblioteca Nacional, el Bellas Artes, la Estación Mapocho, la Estación Central, la Costanera, el cerro San Cristóbal, los estadios, el Templo Bahá'í y otros.
- **Historia**: ocho misiones y cinco casos con pistas, fotos, entrevistas, deducciones y decisiones que cambian lo que pasa después.
- **Vida de barrio**: Metro, taxis, micros, kioscos, carritos de sopaipillas, trabajos, 23 postales, 30 volantines y una policía que persigue.
- **Conversación libre**: se puede hablar con la gente de la calle. Dentro de Claude responde una IA; fuera de ahí responden frases escritas.

## Cómo jugarlo en tu computador

El juego son archivos estáticos: no hay que compilar nada, pero el navegador exige abrirlo desde un servidor.

```bash
python3 -m http.server 8000
```

Después abre `http://localhost:8000`.

| Acción | Computador | Teléfono |
| --- | --- | --- |
| Caminar o manejar | W A S D | Palanca a la izquierda |
| Mirar | Ratón | Arrastrar a la derecha |
| Correr | Mayús | Palanca hasta el borde |
| Subir o bajar de un vehículo | F | Botón |
| Usar, conversar | E, T | Botón, icono de arriba |
| Volar | W da potencia, Espacio y C suben y bajan, A y D giran | Botones Potencia, Sube y Baja, y palanca |
| Mapa, cuaderno, teléfono | M, Tab, N | Iconos de arriba |
| Pausa | Esc | Icono de pausa |

La lista completa está en el menú, en Controles. También funciona con un mando de consola. La calidad gráfica se cambia en Ajustes o agregando `?c=baja`, `?c=media` o `?c=alta` a la dirección.

## Cómo está organizado

| Carpeta | Contenido |
| --- | --- |
| `index.html`, `src/principal.js` | Página, portada y bucle principal |
| `src/mundo/` | Ciudad: carga por cuadrantes, edificios, calles, cielo, lugares icónicos |
| `src/juego/` | Personaje, autos, aviones, tránsito, gente, policía, cámara, sonido e interfaz |
| `src/historia/` | Misiones, casos, personajes, actividades y conversación |
| `data/` | La ciudad ya procesada |
| `vendor/three/` | Motor gráfico three.js |
| `pipeline/` | Programas en Python que arman `data/` desde los datos abiertos |

Para rehacer los datos hacen falta varios GB libres:

```bash
cd pipeline
python3 -m venv .venv && .venv/bin/pip install -r requirements.txt
.venv/bin/python 1_descargar.py
.venv/bin/python terreno.py && .venv/bin/python calles.py && .venv/bin/python edificios.py
.venv/bin/python satelite.py && .venv/bin/python empacar.py
```

## Créditos y licencias

- Calles, lugares, áreas y parte de los edificios: © colaboradores de [OpenStreetMap](https://www.openstreetmap.org/copyright) y [Overture Maps Foundation](https://overturemaps.org/), bajo [ODbL 1.0](https://opendatacommons.org/licenses/odbl/1-0/). Los archivos de `data/` derivan de esa base y se comparten con la misma licencia.
- Edificios: Microsoft Building Footprints y Google Open Buildings, incluidas las alturas de Open Buildings 2.5D Temporal.
- Color del suelo: contiene datos Copernicus Sentinel modificados (2025).
- Relieve: Terrain Tiles de Mapzen, alojados por AWS, con datos SRTM.
- Motor gráfico: [three.js](https://threejs.org/), licencia MIT.
- Tipografías de Google Fonts: Bowlby One, Anton, Lobster, Permanent Marker y Barlow.
