// Cursos de idiomas listos para usar. Única fuente: la demo los importa y
// scripts/idiomas-sql.mjs genera con ellos supabase/seed/cursos_idiomas.sql.
// Tipos: lesson (texto), cards (tarjetas), exercise (completar: blanks), practice (autoevaluación) y exam.
// En exercise, practice y exam cada ítem es {prompt, options, correct, explanation}; correct es el índice de la opción.

const q=(prompt,options,correct,explanation)=>({prompt,options,correct,explanation});

export const LANGUAGE_COURSES=[
{
 key:'en-a2',
 title:'Inglés para el trabajo · Inicial (A1–A2)',
 summary:'Presentarte, escribir correos simples y manejar llamadas y reuniones cortas en inglés.',
 intro:'Un curso práctico para quienes empiezan a usar el inglés en el trabajo.\n\nObjetivos:\n• Presentarte a vos y a tu equipo.\n• Escribir y responder correos breves.\n• Atender una llamada y participar de una reunión simple.\n\nDirigido a: personas con nivel inicial o que hace años no practican.\nDuración estimada: 12 horas, en 3 unidades y un examen final.',
 category:'Idiomas',level:'Inicial',hours:12,
 units:[
  {name:'Unidad 1 · Presentarse en el trabajo',activities:[
   {kind:'lesson',title:'Saludos y presentaciones',body:'En el trabajo, la primera impresión cuenta. Estas son las frases básicas para presentarte.\n\nSaludar:\n• Good morning / Good afternoon. (Buen día / Buenas tardes)\n• Nice to meet you. (Encantado/a de conocerte) → respuesta: Nice to meet you too.\n\nPresentarte:\n• I\'m Laura. I work in the sales department. (Soy Laura. Trabajo en el área de ventas.)\n• I\'m responsible for customer accounts. (Soy responsable de las cuentas de clientes.)\n\nPresentar a otra persona:\n• This is Martín, our new project manager. (Él es Martín, nuestro nuevo jefe de proyecto.)\n\nOjo con el verbo to be: I am (I\'m), you are (you\'re), he/she is (he\'s/she\'s), we are (we\'re).'},
   {kind:'cards',title:'Vocabulario: puestos y áreas',body:'Girá cada tarjeta para ver la traducción.',cards:[
    {front:'Manager',back:'Gerente o jefe/a'},{front:'Sales department',back:'Área de ventas'},{front:'Human Resources (HR)',back:'Recursos Humanos'},
    {front:'Colleague',back:'Compañero/a de trabajo'},{front:'Team leader',back:'Líder de equipo'},{front:'Headquarters',back:'Casa central'}]},
   {kind:'exercise',title:'Completá la presentación',body:'Elegí la palabra que completa cada frase.',items:[
    q('Hi, I ___ Pablo. I work in IT.',['is','am','are'],1,'Con I se usa am: I am (I\'m).'),
    q('Nice to ___ you.',['meet','know','see'],0,'La fórmula fija es Nice to meet you.'),
    q('___ is Carla, our new colleague.',['She','This','He'],1,'Para presentar a alguien se usa This is…'),
    q('We ___ in the finance department.',['am','is','work'],2,'We work in… = Trabajamos en…')]},
   {kind:'practice',title:'Autoevaluación de la unidad 1',body:'Respondé y comprobá. Podés repetirla.',items:[
    q('¿Cómo respondés a «Nice to meet you»?',['Nice to meet you too.','I\'m fine.','Goodbye.'],0,'Se devuelve el saludo con too.'),
    q('«Recursos Humanos» en inglés es…',['Human Resources','People Office','Staff Area'],0,'Human Resources, o HR.'),
    q('¿Qué saludo usás a las 15 h?',['Good morning','Good afternoon','Good night'],1,'Good afternoon va desde el mediodía hasta la tarde. Good night es para despedirse.'),
    q('«Soy responsable de…» se dice…',['I\'m responsible for…','I\'m in charge to…','I responsible of…'],0,'Responsible for + sustantivo.')]}
  ]},
  {name:'Unidad 2 · Correos y mensajes',activities:[
   {kind:'lesson',title:'Cómo armar un correo simple',body:'Un correo de trabajo en inglés tiene cuatro partes.\n\n1. Saludo: Dear Mr. Smith, (formal) / Hi Anna, (informal)\n2. Motivo: I\'m writing to confirm our meeting on Monday.\n3. Pedido o información: Could you send me the report, please?\n4. Cierre: Best regards, / Kind regards, + tu nombre.\n\nFrases útiles:\n• Please find attached the invoice. (Adjunto la factura.)\n• Thank you for your email. (Gracias por tu correo.)\n• I look forward to hearing from you. (Quedo a la espera de tu respuesta.)'},
   {kind:'cards',title:'Frases útiles para correos',body:'Girá cada tarjeta para ver el significado.',cards:[
    {front:'Please find attached…',back:'Adjunto…'},{front:'I\'m writing to…',back:'Te escribo para…'},{front:'Could you…, please?',back:'¿Podrías…, por favor?'},
    {front:'Best regards',back:'Saludos cordiales'},{front:'As soon as possible (ASAP)',back:'Lo antes posible'},{front:'Deadline',back:'Fecha límite'}]},
   {kind:'exercise',title:'Completá el correo',body:'Elegí la opción correcta para cada parte del correo.',items:[
    q('___ Mr. Brown,',['Dear','Hello dear','To'],0,'Dear + nombre es el saludo formal.'),
    q('I\'m writing ___ confirm the order.',['for','to','that'],1,'I\'m writing to + verbo.'),
    q('Please find ___ the price list.',['attached','attach','attaching'],0,'La fórmula es Please find attached…'),
    q('Best ___,',['regard','regards','regarding'],1,'Best regards, siempre en plural.')]},
   {kind:'practice',title:'Autoevaluación de la unidad 2',body:'Respondé y comprobá.',items:[
    q('¿Qué cierre es adecuado para un cliente?',['Kind regards,','See ya,','Bye bye,'],0,'Kind regards es formal y cordial.'),
    q('«Fecha límite» es…',['Deadline','Dateline','Endline'],0,'Deadline.'),
    q('Para pedir algo con cortesía usás…',['Send me the file.','Could you send me the file, please?','You send the file.'],1,'Could you…, please? suena amable.'),
    q('«Quedo a la espera de tu respuesta» se dice…',['I wait your answer.','I look forward to hearing from you.','I hope you answer.'],1,'Es la fórmula estándar de cierre.')]}
  ]},
  {name:'Unidad 3 · Llamadas y reuniones',activities:[
   {kind:'lesson',title:'Atender el teléfono y participar en reuniones',body:'Al teléfono:\n• Good morning, Andes Group, Laura speaking. (Buen día, Grupo Andes, habla Laura.)\n• Could you hold on, please? (¿Puede esperar un momento?)\n• Could you repeat that, please? (¿Podría repetirlo?)\n• I\'ll put you through to the manager. (Le paso con el gerente.)\n\nEn una reunión:\n• Can everyone hear me? (¿Me escuchan todos?)\n• I agree. / I don\'t agree. (Estoy de acuerdo / No estoy de acuerdo.)\n• Sorry, could you speak more slowly? (Perdón, ¿podrías hablar más despacio?)\n• Let\'s move on to the next point. (Pasemos al siguiente punto.)'},
   {kind:'cards',title:'Vocabulario de reuniones',body:'Girá cada tarjeta.',cards:[
    {front:'Agenda',back:'Orden del día (no «agenda personal»)'},{front:'Meeting room',back:'Sala de reuniones'},{front:'To schedule',back:'Programar, agendar'},
    {front:'To postpone',back:'Posponer'},{front:'Minutes',back:'Acta o minuta de la reunión'},{front:'Action items',back:'Tareas acordadas'}]},
   {kind:'exercise',title:'Completá el diálogo',body:'Elegí la palabra que falta.',items:[
    q('Good morning, Sales department, Tom ___.',['speaking','talking','calling'],0,'Al atender: Nombre + speaking.'),
    q('Could you ___ on, please?',['hold','wait','stay'],0,'Hold on = esperar en línea.'),
    q('Let\'s move ___ to the next point.',['in','on','up'],1,'Move on = pasar a otro tema.'),
    q('We need to ___ the meeting to Friday.',['postpone','delay on','late'],0,'Postpone = posponer.')]},
   {kind:'practice',title:'Autoevaluación de la unidad 3',body:'Respondé y comprobá.',items:[
    q('Si no entendiste, decís…',['Could you repeat that, please?','What?','Again.'],0,'Es la forma cortés.'),
    q('«Agenda» en una reunión significa…',['el orden del día','el calendario personal','la sala'],0,'Agenda = temas a tratar.'),
    q('«Le paso con el gerente» se dice…',['I\'ll put you through to the manager.','I pass you the manager.','I give you manager.'],0,'Put someone through = transferir la llamada.'),
    q('«Minutes» de una reunión son…',['los minutos que duró','el acta con lo acordado','los participantes'],1,'Minutes = acta.')]}
  ]},
  {name:'Evaluación final',activities:[
   {kind:'exam',title:'Examen final',body:'Seis preguntas sobre todo el curso. Leé con atención antes de responder.',items:[
    q('I ___ responsible for the accounts.',['am','is','are'],0,'I am.'),
    q('El cierre formal de un correo es…',['Kind regards,','Cheers mate,','Love,'],0,'Kind regards.'),
    q('«Adjunto el informe» se dice…',['Please find attached the report.','I attach you report.','Here report.'],0,'Please find attached…'),
    q('Al atender el teléfono decís…',['Hello, who are you?','Good morning, Laura speaking.','Yes?'],1,'Saludo + nombre + speaking.'),
    q('Postpone significa…',['adelantar','posponer','cancelar'],1,'Postpone = posponer.'),
    q('Para presentar a una colega decís…',['This is Ana, my colleague.','She Ana colleague.','Is Ana.'],0,'This is + nombre.')]}
  ]}
 ]
},
{
 key:'en-b1',
 title:'Inglés para el trabajo · Intermedio (B1)',
 summary:'Liderar reuniones, presentar resultados y negociar acuerdos en inglés con seguridad.',
 intro:'Para quienes ya se defienden en inglés y quieren usarlo con más soltura en situaciones de trabajo.\n\nObjetivos:\n• Conducir una reunión y dar tu opinión con matices.\n• Presentar resultados y describir tendencias.\n• Negociar y cerrar acuerdos.\n\nDirigido a: personas con nivel A2 aprobado o equivalente.\nDuración estimada: 16 horas, en 3 unidades y un examen final.',
 category:'Idiomas',level:'Intermedio',hours:16,
 units:[
  {name:'Unidad 1 · Reuniones efectivas',activities:[
   {kind:'lesson',title:'Conducir una reunión y opinar',body:'Abrir: Let\'s get started. The purpose of today\'s meeting is to…\n\nDar tu opinión:\n• In my opinion, … / From my point of view, …\n• I see your point, but… (Entiendo tu punto, pero…)\n\nPedir aportes:\n• What do you think, Pablo?\n• Does anyone have anything to add?\n\nInterrumpir con cortesía: Sorry to interrupt, but…\n\nCerrar: To sum up, we\'ve agreed to… The next step is…'},
   {kind:'cards',title:'Expresiones para opinar',body:'Girá cada tarjeta.',cards:[
    {front:'I see your point, but…',back:'Entiendo lo que decís, pero…'},{front:'To be honest, …',back:'Para ser sincero/a, …'},{front:'I\'m not sure about that.',back:'No estoy seguro/a de eso.'},
    {front:'That\'s a good point.',back:'Buen punto.'},{front:'To sum up, …',back:'En resumen, …'},{front:'Sorry to interrupt, but…',back:'Perdón que interrumpa, pero…'}]},
   {kind:'exercise',title:'Completá las frases de la reunión',body:'Elegí la opción correcta.',items:[
    q('The ___ of this meeting is to review the budget.',['purpose','reason why','aim to'],0,'The purpose of… is to…'),
    q('I see your ___, but I disagree.',['point','idea of','view to'],0,'I see your point.'),
    q('Sorry to ___, but we are running out of time.',['interrupt','interrupting','interruption'],0,'Sorry to + verbo.'),
    q('To ___ up, we will launch in May.',['sum','resume','close'],0,'To sum up = en resumen.')]},
   {kind:'practice',title:'Autoevaluación de la unidad 1',body:'Respondé y comprobá.',items:[
    q('¿Cuál es la forma más diplomática de discrepar?',['You are wrong.','I see your point, but I think…','No.'],1,'Reconocer la idea antes de discrepar.'),
    q('Para invitar a opinar a alguien decís…',['What do you think?','Speak now.','You talk.'],0,'Pregunta abierta y amable.'),
    q('«In my opinion» equivale a…',['From my point of view','In my view of','On my opinion'],0,'Las dos son correctas e intercambiables.'),
    q('Para cerrar la reunión usás…',['To sum up, …','At first, …','By the way, …'],0,'To sum up resume lo acordado.')]}
  ]},
  {name:'Unidad 2 · Presentar resultados',activities:[
   {kind:'lesson',title:'Describir cifras y tendencias',body:'Estructura de una presentación:\n1. Today I\'d like to talk about…\n2. First, … Then, … Finally, …\n3. Let\'s look at this chart.\n4. To conclude, …\n\nTendencias:\n• Sales increased / rose by 10%. (aumentaron un 10 %)\n• Costs decreased / fell to 2 million. (bajaron a 2 millones)\n• The figure remained stable. (se mantuvo estable)\n\nAdverbios para matizar: slightly (levemente), steadily (de forma sostenida), sharply (bruscamente).\n\nAtención: by indica la diferencia (rose by 10%); to indica el valor final (rose to 50%).'},
   {kind:'cards',title:'Verbos de tendencia',body:'Girá cada tarjeta.',cards:[
    {front:'To rise / increase',back:'Subir, aumentar'},{front:'To fall / decrease',back:'Bajar, disminuir'},{front:'To remain stable',back:'Mantenerse estable'},
    {front:'To peak',back:'Alcanzar el punto máximo'},{front:'Slightly',back:'Levemente'},{front:'Sharply',back:'Bruscamente'}]},
   {kind:'exercise',title:'Describí el gráfico',body:'Elegí la palabra que completa cada frase.',items:[
    q('Sales rose ___ 15% compared to last year.',['by','to','in'],0,'By marca cuánto cambió.'),
    q('Costs fell ___ 3 million in March.',['by','to','at'],1,'To marca el valor final.'),
    q('Profits increased ___ during the year: a little every month.',['steadily','sharply','suddenly'],0,'Steadily = de forma sostenida.'),
    q('Let\'s ___ at this chart.',['look','see','watch'],0,'Let\'s look at…')]},
   {kind:'practice',title:'Autoevaluación de la unidad 2',body:'Respondé y comprobá.',items:[
    q('«Se mantuvo estable» se dice…',['remained stable','stayed stopped','kept still'],0,'Remain stable.'),
    q('Para abrir una presentación decís…',['Today I\'d like to talk about…','Now I speak of…','Listen me.'],0,'Fórmula de apertura habitual.'),
    q('Sharply significa…',['levemente','bruscamente','lentamente'],1,'Sharply = de forma brusca.'),
    q('«Las ventas alcanzaron su punto máximo en julio» es…',['Sales peaked in July.','Sales topped on July.','Sales maxed July.'],0,'To peak.')]}
  ]},
  {name:'Unidad 3 · Negociar y acordar',activities:[
   {kind:'lesson',title:'Frases para negociar',body:'Proponer: What if we…? / We could offer…\n\nCondiciones: We can accept that, provided that you… (siempre que…)\n\nRechazar con cortesía: I\'m afraid we can\'t agree to that. (Lamentablemente no podemos aceptar eso.)\n\nBuscar un punto medio: Let\'s meet halfway. / Is there any room for flexibility?\n\nCerrar: So, we have a deal. Let\'s put it in writing.\n\nConsejo: usá would y could para suavizar: Would you consider a longer contract?'},
   {kind:'cards',title:'Vocabulario de negociación',body:'Girá cada tarjeta.',cards:[
    {front:'Deal',back:'Acuerdo, trato'},{front:'Provided that…',back:'Siempre que…'},{front:'To meet halfway',back:'Llegar a un punto medio'},
    {front:'Discount',back:'Descuento'},{front:'Terms and conditions',back:'Términos y condiciones'},{front:'I\'m afraid…',back:'Lamentablemente… (para dar malas noticias)'}]},
   {kind:'exercise',title:'Completá la negociación',body:'Elegí la opción correcta.',items:[
    q('I\'m ___ we can\'t accept that price.',['afraid','sorry that','scared'],0,'I\'m afraid… suaviza un rechazo.'),
    q('We can offer a discount, ___ that you pay in advance.',['provided','unless','despite'],0,'Provided that = siempre que.'),
    q('Let\'s meet ___.',['halfway','in half','middle'],0,'Meet halfway = punto medio.'),
    q('___ you consider a two-year contract?',['Would','Will','Do'],0,'Would suaviza la propuesta.')]},
   {kind:'practice',title:'Autoevaluación de la unidad 3',body:'Respondé y comprobá.',items:[
    q('«Tenemos un trato» se dice…',['We have a deal.','We have a treat.','We are deal.'],0,'Deal = trato.'),
    q('¿Cuál propuesta suena más cortés?',['Give us 10% off.','Could you give us a 10% discount?','10% now.'],1,'Could suaviza el pedido.'),
    q('Room for flexibility significa…',['margen para negociar','espacio físico','tiempo libre'],0,'Si hay margen de cambio.'),
    q('Al cerrar el acuerdo conviene decir…',['Let\'s put it in writing.','Bye.','We\'ll see.'],0,'Dejarlo por escrito.')]}
  ]},
  {name:'Evaluación final',activities:[
   {kind:'exam',title:'Examen final',body:'Seis preguntas sobre todo el curso.',items:[
    q('Sales rose ___ 20% to 2 million.',['by','to','of'],0,'By = la diferencia.'),
    q('Para discrepar con cortesía usás…',['I see your point, but…','No way.','Wrong.'],0,'Reconocer y luego discrepar.'),
    q('Provided that significa…',['siempre que','a pesar de','aunque'],0,'Condición.'),
    q('«Bruscamente» es…',['slightly','steadily','sharply'],2,'Sharply.'),
    q('To sum up se usa para…',['abrir la reunión','resumir y cerrar','interrumpir'],1,'Resumir.'),
    q('I\'m afraid we can\'t… sirve para…',['rechazar con cortesía','expresar miedo','aceptar'],0,'Suaviza el rechazo.')]}
  ]}
 ]
},
{
 key:'pt-a2',
 title:'Portugués para negocios · Inicial',
 summary:'Primeros contactos, correos, llamadas y reuniones con clientes y colegas de Brasil.',
 intro:'Portugués práctico para trabajar con Brasil, pensado para hispanohablantes.\n\nObjetivos:\n• Presentarte y conocer el trato formal e informal.\n• Escribir correos y atender llamadas.\n• Participar de reuniones y visitas.\n• Evitar los «falsos amigos» más comunes entre el español y el portugués.\n\nDirigido a: personas sin conocimientos previos de portugués.\nDuración estimada: 12 horas, en 3 unidades y un examen final.',
 category:'Idiomas',level:'Inicial',hours:12,
 units:[
  {name:'Unidade 1 · Primeiros contatos',activities:[
   {kind:'lesson',title:'Saludar y presentarse',body:'Saludos:\n• Bom dia / Boa tarde / Boa noite.\n• Muito prazer. (Mucho gusto) → O prazer é meu.\n\nPresentarte:\n• Eu sou a Laura, trabalho no departamento comercial.\n• Sou responsável pelas contas de clientes.\n\nTrato: en Brasil se usa você para casi todo. Con clientes o personas mayores conviene o senhor / a senhora.\n\nPronunciación: la «ão» es nasal (não, informação). «lh» suena parecido a «ll» (trabalho) y «nh» como «ñ» (amanhã).'},
   {kind:'cards',title:'Falsos amigos',body:'Palabras que parecen españolas pero significan otra cosa. Girá cada tarjeta.',cards:[
    {front:'Escritório',back:'Oficina (no «escritorio»)'},{front:'Ligar',back:'Llamar por teléfono'},{front:'Exquisito',back:'Raro, extraño (no «delicioso»)'},
    {front:'Polvo',back:'Pulpo (no «polvo»)'},{front:'Pronto',back:'Listo (no «pronto»)'},{front:'Embaraçada',back:'Avergonzada (no «embarazada»)'}]},
   {kind:'exercise',title:'Completá la presentación',body:'Elegí la palabra correcta.',items:[
    q('Muito ___.',['prazer','gusto','bom'],0,'Muito prazer = mucho gusto.'),
    q('Eu ___ no departamento financeiro.',['trabalho','trabajo','trabalha'],0,'Eu trabalho.'),
    q('Bom ___! (a las 9 h)',['dia','tarde','noite'],0,'Bom dia hasta el mediodía.'),
    q('O relatório está ___. (ya está terminado)',['pronto','rápido','logo'],0,'Pronto = listo.')]},
   {kind:'practice',title:'Autoevaluación de la unidad 1',body:'Respondé y comprobá.',items:[
    q('«Escritório» significa…',['oficina','escritorio','escritura'],0,'Falso amigo.'),
    q('Con un cliente mayor conviene usar…',['você','o senhor / a senhora','tu'],1,'Trato formal.'),
    q('Respuesta a «Muito prazer»:',['O prazer é meu.','Obrigado não.','De nada.'],0,'El gusto es mío.'),
    q('«Ligar» significa…',['llamar por teléfono','unir con hilo','ligar a alguien'],0,'Vou te ligar = te voy a llamar.')]}
  ]},
  {name:'Unidade 2 · E-mails e telefone',activities:[
   {kind:'lesson',title:'Correos y llamadas',body:'Correo:\n• Prezado Sr. Silva, / Prezada Sra. Costa, (formal)\n• Olá, Ana, (informal)\n• Escrevo para confirmar a reunião de segunda-feira.\n• Segue em anexo a proposta. (Adjunto la propuesta.)\n• Atenciosamente, (Saludos cordiales)\n\nTeléfono:\n• Alô? / Bom dia, Grupo Andes, Laura falando.\n• Um momento, por favor.\n• Pode repetir, por favor?\n• Vou transferir a ligação. (Le paso la llamada.)\n\nDías: segunda-feira (lunes), terça (martes), quarta, quinta, sexta, sábado, domingo.'},
   {kind:'cards',title:'Frases para correos y llamadas',body:'Girá cada tarjeta.',cards:[
    {front:'Segue em anexo…',back:'Adjunto…'},{front:'Atenciosamente',back:'Saludos cordiales'},{front:'Prezado/a',back:'Estimado/a'},
    {front:'Ligação',back:'Llamada'},{front:'Segunda-feira',back:'Lunes'},{front:'Prazo',back:'Plazo, fecha límite'}]},
   {kind:'exercise',title:'Completá el correo',body:'Elegí la opción correcta.',items:[
    q('___ Sr. Oliveira,',['Prezado','Querido','Estimado de'],0,'Prezado = estimado.'),
    q('Segue em ___ o orçamento.',['anexo','adjunto','junto'],0,'Segue em anexo.'),
    q('Bom dia, Pedro ___.',['falando','hablando','fala'],0,'Nombre + falando al atender.'),
    q('A reunião é na ___-feira, dia 5. (lunes)',['segunda','primeira','domingo'],0,'Segunda-feira = lunes.')]},
   {kind:'practice',title:'Autoevaluación de la unidad 2',body:'Respondé y comprobá.',items:[
    q('Cierre formal de un correo:',['Atenciosamente,','Beijos,','Tchau,'],0,'Atenciosamente.'),
    q('«Prazo» significa…',['plazo','plato','precio'],0,'Prazo = plazo.'),
    q('«Pode repetir, por favor?» sirve para…',['pedir que repitan','cortar la llamada','transferir'],0,'Pedir repetición.'),
    q('Terça-feira es…',['martes','tercer día del mes','miércoles'],0,'Terça = martes.')]}
  ]},
  {name:'Unidade 3 · Reuniões e visitas',activities:[
   {kind:'lesson',title:'Reuniones y visitas a clientes',body:'Empezar: Vamos começar? O objetivo da reunião é…\n\nOpinar:\n• Na minha opinião, …\n• Concordo. / Não concordo. (Estoy / No estoy de acuerdo.)\n• Acho que… (Creo que…)\n\nAcordar próximos pasos:\n• Combinado! (¡Trato hecho! / ¡Acordado!)\n• Vou enviar a proposta até sexta. (Voy a enviar la propuesta antes del viernes.)\n\nEn una visita: Obrigado/a pela recepção. (Gracias por recibirnos.)\nRecordá: obrigado si sos varón, obrigada si sos mujer.'},
   {kind:'cards',title:'Vocabulario de reuniones',body:'Girá cada tarjeta.',cards:[
    {front:'Reunião',back:'Reunión'},{front:'Pauta',back:'Orden del día'},{front:'Combinado!',back:'¡Acordado!'},
    {front:'Orçamento',back:'Presupuesto'},{front:'Acho que…',back:'Creo que…'},{front:'Concordo',back:'Estoy de acuerdo'}]},
   {kind:'exercise',title:'Completá la reunión',body:'Elegí la palabra que falta.',items:[
    q('O ___ da reunião é revisar o orçamento.',['objetivo','propósito de','fim'],0,'O objetivo da reunião é…'),
    q('Eu ___ com você. (estoy de acuerdo)',['concordo','acordo','combino'],0,'Concordar = estar de acuerdo.'),
    q('___ que o preço está alto. (creo)',['Acho','Creio de','Penso de'],0,'Acho que = creo que.'),
    q('Obrigada pela ___. (gracias por recibirnos)',['recepção','recibida','visita de'],0,'Recepção.')]},
   {kind:'practice',title:'Autoevaluación de la unidad 3',body:'Respondé y comprobá.',items:[
    q('«Combinado!» significa…',['¡Acordado!','¡Combinación!','¡Mezclado!'],0,'Se usa para cerrar un acuerdo.'),
    q('«Orçamento» es…',['presupuesto','orden','horario'],0,'Orçamento = presupuesto.'),
    q('Una mujer agradece diciendo…',['Obrigado','Obrigada','Gracias'],1,'Concuerda con quien habla.'),
    q('«Pauta» de una reunión es…',['el orden del día','la pausa','la planta'],0,'Pauta = temas.')]}
  ]},
  {name:'Avaliação final',activities:[
   {kind:'exam',title:'Examen final',body:'Seis preguntas sobre todo el curso.',items:[
    q('«Escritório» significa…',['oficina','escritorio','escritura'],0,'Falso amigo.'),
    q('«Adjunto la propuesta» se dice…',['Segue em anexo a proposta.','Adjunto a proposta.','Junto proposta.'],0,'Segue em anexo.'),
    q('Para atender el teléfono decís…',['Laura falando.','Laura hablando.','Fala Laura.'],0,'Nombre + falando.'),
    q('«Concordo» significa…',['estoy de acuerdo','recuerdo','concurro'],0,'Concordar.'),
    q('Segunda-feira es…',['lunes','martes','segundo día'],0,'Segunda = lunes.'),
    q('Cierre formal de correo:',['Atenciosamente,','Abraços,','Valeu,'],0,'Atenciosamente.')]}
  ]}
 ]
}
];

// Rota las opciones de cada pregunta para que la correcta no quede siempre en el mismo lugar.
for(const c of LANGUAGE_COURSES)for(const u of c.units)for(const a of u.activities)if(a.items){
 a.items=a.items.map((it,i)=>{const n=it.options.length,k=(i*2+1)%n;
   return {...it,options:it.options.map((_,j)=>it.options[(j+k)%n]),correct:(it.correct-k+n)%n}});
}
