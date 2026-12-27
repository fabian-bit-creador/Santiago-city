// Lo que dice la gente en la calle. Tono santiaguino, sin groserías.
export const FRASES = {
  choque: ['¡Fíjate po, loco!', '¡Oye, me rayaste el auto!', '¡Pucha la lesera, recién lo saqué del taller!', '¿Dónde te dieron la licencia, compadre?', '¡Bájate a responder po!', '¡El seguro lo pagái tú!', '¡Ya po, si está en rojo!'],
  empujon: ['¡Permiso po!', '¡Oye, más cuidado!', 'Pide permiso siquiera.', '¡Ay, qué apurado el joven!', '¿Y a este qué le pasa?', 'Tranquilito, compadre.'],
  miedo: ['¡Arranquen!', '¡Ayuda, por favor!', '¡Está loco, está loco!', '¡Llamen a alguien!', '¡Virgencita, cuídame!', '¡Corre, corre!', '¡Mi cartera no!'],
  pelea: ['¡Ya po, ponle!', '¿Así que choro?', '¡A mí no me venís a pisar el poncho!', '¡Ahora vai a ver!', '¡Conmigo no, poh!'],
  dolor: ['¡Ay!', '¡Uy!', '¡Mis costillas!', '¡Ya, ya, ya!', '¡Calma, calma!'],
  robo: ['¡Mi auto! ¡Mi auto!', '¡Oye! ¡Eso es mío!', '¡Me están haciendo un portonazo!', '¡Todavía no lo termino de pagar!', '¡Ladrón! ¡Agárrenlo!'],
  llama: ['¿Aló? ¡Manden una patrulla!', '¿Policía? Está quedando la escoba acá.', '¡Vengan luego, por favor!'],
  saludo: ['¡Hola po!', '¿Qué onda?', 'Buenas, buenas.', '¡Wena, compare!', '¿Cómo está, vecino?', 'Hola, ¿todo bien?', '¿Cómo te va?', '¡Ese!'],
  charla: ['Está pesado el día, ¿ah?', 'La micro no pasa nunca, oiga.', 'Subió el pan de nuevo, ¿cachó?', 'Dicen que va a temblar.', '¿Supo lo de la vecina?', 'Este calor no es normal.', 'Me comería un completo ahora mismo.', 'Ayer jugamos como nunca y perdimos como siempre.', 'Con este smog ni se ve la cordillera.', 'Después de la lluvia la cordillera se ve preciosa.', 'Ojo con la billetera en el centro.', '¿Usted vota en este local?', 'Yo a esta hora me tomaría un tecito.', 'La cosa está dura, pero ahí vamos.', 'Mi cabro chico entró a la U, estoy chocha.', 'Hay que levantarse temprano para ganarle al taco.', 'No hay salud, joven.', 'En el dieciocho hacemos asado, está invitado.', '¿Tiene hora?', 'Dicen que en la población andan los Pericotes.'],
  micro: ['¡Al fondo hay espacio!', '¡Un pasito más atrás, por favor!', '¡Avancen hacia el fondo!'],
  policia: ['¡Alto ahí!', '¡Manos arriba!', '¡Deténgase, Policía Metropolitana!', '¡Al suelo!', '¡No se mueva!', '¡Lo tenemos rodeado!'],
  policiaLibre: ['Circule, por favor.', 'Todo tranquilo por acá.', 'Documentos al día, ¿cierto?', 'Cuide sus pertenencias.'],
  feria: ['¡Lleve la palta, casera!', '¡Tomate a luca el kilo!', '¡Caserito, pruebe la frutilla!', '¡A luca, a luca, a luca!', '¡Rica la sandía calada!'],
  sopaipillas: ['¡Sopaipillas, calentitas las sopaipillas!', '¡Con pebre, con ají, con mostaza!', '¡Dos por luca, caserito!', '¡Pa’l frío no hay como la sopaipilla!', '¡Recién saliditas!'],
  bandaCalma: ['¿Qué mirái?', 'Acá manda la casa, compadre.', 'Pasa piola no más.', '¿Se te perdió algo?', 'Buena, buena... camina no más.'],
  bandaPelea: ['¡Te equivocaste de barrio!', '¡Agárrenlo!', '¡Nadie se mete con nosotros!', '¡Ahora cobramos!'],
  noche: ['Hace frío, ¿ah?', 'Ya no pasa ni un alma.', 'Me voy pa la casa.', 'Cuidado a esta hora, joven.'],
  lluvia: ['¡Se inundó la calle de nuevo!', 'Ricas unas sopaipillas pasadas.', 'Y yo sin paraguas...'],
  avion: ['¡Mira, una avioneta!', '¿Y ese loco?', '¡Cuidado con los cables!'],
};
const ult = {};
export const frase = (k) => { const l = FRASES[k] || FRASES.saludo; let i = Math.floor(Math.random() * l.length); if (l.length > 1 && i === ult[k]) i = (i + 1) % l.length; ult[k] = i; return l[i]; };
