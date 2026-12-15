-- Cursos de idiomas para Cheap LMS (generado por scripts/idiomas-sql.mjs: no editar a mano).
-- Requiere las migraciones hasta la 023. Pegalo en el editor SQL de Supabase,
-- cambiá el correo de la línea «docente» por el de la cuenta docente que va a dictar los cursos y ejecutalo.
-- Se puede correr más de una vez: si ese docente ya tiene un curso con el mismo título, lo saltea.
do $$
declare
  docente text := 'CAMBIAR@correo-del-docente.com';
  uid uuid; cid uuid; aid uuid; p jsonb; s jsonb; n int := 0;
begin
  select id into uid from auth.users where lower(email)=lower(trim(docente));
  if uid is null then raise exception 'No hay ninguna cuenta con el correo %: cambiá la variable docente', docente; end if;
  if not exists(select 1 from public.teachers t where t.user_id=uid) then raise exception 'La cuenta % no es docente del campus', docente; end if;

  -- Inglés para el trabajo · Inicial (A1–A2)
  if not exists(select 1 from public.courses where owner_id=uid and title='Inglés para el trabajo · Inicial (A1–A2)') then
    insert into public.courses(owner_id,title,summary,intro_body,category,level,hours,enrol_mode,sequential,passing_score,module_order)
      values(uid,'Inglés para el trabajo · Inicial (A1–A2)','Presentarte, escribir correos simples y manejar llamadas y reuniones cortas en inglés.','Un curso práctico para quienes empiezan a usar el inglés en el trabajo.

Objetivos:
• Presentarte a vos y a tu equipo.
• Escribir y responder correos breves.
• Atender una llamada y participar de una reunión simple.

Dirigido a: personas con nivel inicial o que hace años no practican.
Duración estimada: 12 horas, en 3 unidades y un examen final.','Idiomas','Inicial',12,'open',true,60,array['Unidad 1 · Presentarse en el trabajo','Unidad 2 · Correos y mensajes','Unidad 3 · Llamadas y reuniones','Evaluación final']::text[])
      returning id into cid;
    insert into public.activities(course_id,kind,module,title,body,position) values(cid,'lesson','Unidad 1 · Presentarse en el trabajo','Saludos y presentaciones','En el trabajo, la primera impresión cuenta. Estas son las frases básicas para presentarte.

Saludar:
• Good morning / Good afternoon. (Buen día / Buenas tardes)
• Nice to meet you. (Encantado/a de conocerte) → respuesta: Nice to meet you too.

Presentarte:
• I''m Laura. I work in the sales department. (Soy Laura. Trabajo en el área de ventas.)
• I''m responsible for customer accounts. (Soy responsable de las cuentas de clientes.)

Presentar a otra persona:
• This is Martín, our new project manager. (Él es Martín, nuestro nuevo jefe de proyecto.)

Ojo con el verbo to be: I am (I''m), you are (you''re), he/she is (he''s/she''s), we are (we''re).',0);
    insert into public.activities(course_id,kind,module,title,body,cards,position) values(cid,'cards','Unidad 1 · Presentarse en el trabajo','Vocabulario: puestos y áreas','Girá cada tarjeta para ver la traducción.','[{"front":"Manager","back":"Gerente o jefe/a"},{"front":"Sales department","back":"Área de ventas"},{"front":"Human Resources (HR)","back":"Recursos Humanos"},{"front":"Colleague","back":"Compañero/a de trabajo"},{"front":"Team leader","back":"Líder de equipo"},{"front":"Headquarters","back":"Casa central"}]'::jsonb,1);
    select x.prompts,x.solutions into p,s from public.split_items(cid,'[{"prompt":"Hi, I ___ Pablo. I work in IT.","options":["am","are","is"],"correct":0,"explanation":"Con I se usa am: I am (I''m)."},{"prompt":"Nice to ___ you.","options":["meet","know","see"],"correct":0,"explanation":"La fórmula fija es Nice to meet you."},{"prompt":"___ is Carla, our new colleague.","options":["He","She","This"],"correct":2,"explanation":"Para presentar a alguien se usa This is…"},{"prompt":"We ___ in the finance department.","options":["is","work","am"],"correct":1,"explanation":"We work in… = Trabajamos en…"}]'::jsonb) x;
    insert into public.activities(course_id,kind,module,title,body,questions,question_count,position,exercise_mode) values(cid,'exercise','Unidad 1 · Presentarse en el trabajo','Completá la presentación','Elegí la palabra que completa cada frase.',p,jsonb_array_length(p),2,'blanks') returning id into aid;
    insert into public.answer_keys values(aid,s);
    select x.prompts,x.solutions into p,s from public.split_items(cid,'[{"prompt":"¿Cómo respondés a «Nice to meet you»?","options":["I''m fine.","Goodbye.","Nice to meet you too."],"correct":2,"explanation":"Se devuelve el saludo con too."},{"prompt":"«Recursos Humanos» en inglés es…","options":["Human Resources","People Office","Staff Area"],"correct":0,"explanation":"Human Resources, o HR."},{"prompt":"¿Qué saludo usás a las 15 h?","options":["Good night","Good morning","Good afternoon"],"correct":2,"explanation":"Good afternoon va desde el mediodía hasta la tarde. Good night es para despedirse."},{"prompt":"«Soy responsable de…» se dice…","options":["I''m in charge to…","I responsible of…","I''m responsible for…"],"correct":2,"explanation":"Responsible for + sustantivo."}]'::jsonb) x;
    insert into public.activities(course_id,kind,module,title,body,questions,question_count,position) values(cid,'practice','Unidad 1 · Presentarse en el trabajo','Autoevaluación de la unidad 1','Respondé y comprobá. Podés repetirla.',p,jsonb_array_length(p),3) returning id into aid;
    insert into public.answer_keys values(aid,s);
    insert into public.activities(course_id,kind,module,title,body,position) values(cid,'lesson','Unidad 2 · Correos y mensajes','Cómo armar un correo simple','Un correo de trabajo en inglés tiene cuatro partes.

1. Saludo: Dear Mr. Smith, (formal) / Hi Anna, (informal)
2. Motivo: I''m writing to confirm our meeting on Monday.
3. Pedido o información: Could you send me the report, please?
4. Cierre: Best regards, / Kind regards, + tu nombre.

Frases útiles:
• Please find attached the invoice. (Adjunto la factura.)
• Thank you for your email. (Gracias por tu correo.)
• I look forward to hearing from you. (Quedo a la espera de tu respuesta.)',0);
    insert into public.activities(course_id,kind,module,title,body,cards,position) values(cid,'cards','Unidad 2 · Correos y mensajes','Frases útiles para correos','Girá cada tarjeta para ver el significado.','[{"front":"Please find attached…","back":"Adjunto…"},{"front":"I''m writing to…","back":"Te escribo para…"},{"front":"Could you…, please?","back":"¿Podrías…, por favor?"},{"front":"Best regards","back":"Saludos cordiales"},{"front":"As soon as possible (ASAP)","back":"Lo antes posible"},{"front":"Deadline","back":"Fecha límite"}]'::jsonb,1);
    select x.prompts,x.solutions into p,s from public.split_items(cid,'[{"prompt":"___ Mr. Brown,","options":["Hello dear","To","Dear"],"correct":2,"explanation":"Dear + nombre es el saludo formal."},{"prompt":"I''m writing ___ confirm the order.","options":["for","to","that"],"correct":1,"explanation":"I''m writing to + verbo."},{"prompt":"Please find ___ the price list.","options":["attaching","attached","attach"],"correct":1,"explanation":"La fórmula es Please find attached…"},{"prompt":"Best ___,","options":["regards","regarding","regard"],"correct":0,"explanation":"Best regards, siempre en plural."}]'::jsonb) x;
    insert into public.activities(course_id,kind,module,title,body,questions,question_count,position,exercise_mode) values(cid,'exercise','Unidad 2 · Correos y mensajes','Completá el correo','Elegí la opción correcta para cada parte del correo.',p,jsonb_array_length(p),2,'blanks') returning id into aid;
    insert into public.answer_keys values(aid,s);
    select x.prompts,x.solutions into p,s from public.split_items(cid,'[{"prompt":"¿Qué cierre es adecuado para un cliente?","options":["See ya,","Bye bye,","Kind regards,"],"correct":2,"explanation":"Kind regards es formal y cordial."},{"prompt":"«Fecha límite» es…","options":["Deadline","Dateline","Endline"],"correct":0,"explanation":"Deadline."},{"prompt":"Para pedir algo con cortesía usás…","options":["You send the file.","Send me the file.","Could you send me the file, please?"],"correct":2,"explanation":"Could you…, please? suena amable."},{"prompt":"«Quedo a la espera de tu respuesta» se dice…","options":["I look forward to hearing from you.","I hope you answer.","I wait your answer."],"correct":0,"explanation":"Es la fórmula estándar de cierre."}]'::jsonb) x;
    insert into public.activities(course_id,kind,module,title,body,questions,question_count,position) values(cid,'practice','Unidad 2 · Correos y mensajes','Autoevaluación de la unidad 2','Respondé y comprobá.',p,jsonb_array_length(p),3) returning id into aid;
    insert into public.answer_keys values(aid,s);
    insert into public.activities(course_id,kind,module,title,body,position) values(cid,'lesson','Unidad 3 · Llamadas y reuniones','Atender el teléfono y participar en reuniones','Al teléfono:
• Good morning, Andes Group, Laura speaking. (Buen día, Grupo Andes, habla Laura.)
• Could you hold on, please? (¿Puede esperar un momento?)
• Could you repeat that, please? (¿Podría repetirlo?)
• I''ll put you through to the manager. (Le paso con el gerente.)

En una reunión:
• Can everyone hear me? (¿Me escuchan todos?)
• I agree. / I don''t agree. (Estoy de acuerdo / No estoy de acuerdo.)
• Sorry, could you speak more slowly? (Perdón, ¿podrías hablar más despacio?)
• Let''s move on to the next point. (Pasemos al siguiente punto.)',0);
    insert into public.activities(course_id,kind,module,title,body,cards,position) values(cid,'cards','Unidad 3 · Llamadas y reuniones','Vocabulario de reuniones','Girá cada tarjeta.','[{"front":"Agenda","back":"Orden del día (no «agenda personal»)"},{"front":"Meeting room","back":"Sala de reuniones"},{"front":"To schedule","back":"Programar, agendar"},{"front":"To postpone","back":"Posponer"},{"front":"Minutes","back":"Acta o minuta de la reunión"},{"front":"Action items","back":"Tareas acordadas"}]'::jsonb,1);
    select x.prompts,x.solutions into p,s from public.split_items(cid,'[{"prompt":"Good morning, Sales department, Tom ___.","options":["talking","calling","speaking"],"correct":2,"explanation":"Al atender: Nombre + speaking."},{"prompt":"Could you ___ on, please?","options":["hold","wait","stay"],"correct":0,"explanation":"Hold on = esperar en línea."},{"prompt":"Let''s move ___ to the next point.","options":["up","in","on"],"correct":2,"explanation":"Move on = pasar a otro tema."},{"prompt":"We need to ___ the meeting to Friday.","options":["delay on","late","postpone"],"correct":2,"explanation":"Postpone = posponer."}]'::jsonb) x;
    insert into public.activities(course_id,kind,module,title,body,questions,question_count,position,exercise_mode) values(cid,'exercise','Unidad 3 · Llamadas y reuniones','Completá el diálogo','Elegí la palabra que falta.',p,jsonb_array_length(p),2,'blanks') returning id into aid;
    insert into public.answer_keys values(aid,s);
    select x.prompts,x.solutions into p,s from public.split_items(cid,'[{"prompt":"Si no entendiste, decís…","options":["What?","Again.","Could you repeat that, please?"],"correct":2,"explanation":"Es la forma cortés."},{"prompt":"«Agenda» en una reunión significa…","options":["el orden del día","el calendario personal","la sala"],"correct":0,"explanation":"Agenda = temas a tratar."},{"prompt":"«Le paso con el gerente» se dice…","options":["I give you manager.","I''ll put you through to the manager.","I pass you the manager."],"correct":1,"explanation":"Put someone through = transferir la llamada."},{"prompt":"«Minutes» de una reunión son…","options":["el acta con lo acordado","los participantes","los minutos que duró"],"correct":0,"explanation":"Minutes = acta."}]'::jsonb) x;
    insert into public.activities(course_id,kind,module,title,body,questions,question_count,position) values(cid,'practice','Unidad 3 · Llamadas y reuniones','Autoevaluación de la unidad 3','Respondé y comprobá.',p,jsonb_array_length(p),3) returning id into aid;
    insert into public.answer_keys values(aid,s);
    select x.prompts,x.solutions into p,s from public.split_items(cid,'[{"prompt":"I ___ responsible for the accounts.","options":["is","are","am"],"correct":2,"explanation":"I am."},{"prompt":"El cierre formal de un correo es…","options":["Kind regards,","Cheers mate,","Love,"],"correct":0,"explanation":"Kind regards."},{"prompt":"«Adjunto el informe» se dice…","options":["Here report.","Please find attached the report.","I attach you report."],"correct":1,"explanation":"Please find attached…"},{"prompt":"Al atender el teléfono decís…","options":["Good morning, Laura speaking.","Yes?","Hello, who are you?"],"correct":0,"explanation":"Saludo + nombre + speaking."},{"prompt":"Postpone significa…","options":["adelantar","posponer","cancelar"],"correct":1,"explanation":"Postpone = posponer."},{"prompt":"Para presentar a una colega decís…","options":["Is Ana.","This is Ana, my colleague.","She Ana colleague."],"correct":1,"explanation":"This is + nombre."}]'::jsonb) x;
    insert into public.activities(course_id,kind,module,title,body,question_count,position) values(cid,'exam','Evaluación final','Examen final','Seis preguntas sobre todo el curso. Leé con atención antes de responder.',jsonb_array_length(p),0) returning id into aid;
    insert into public.exam_items values(aid,p);
    insert into public.answer_keys values(aid,s);
    n := n + 1;
  end if;

  -- Inglés para el trabajo · Intermedio (B1)
  if not exists(select 1 from public.courses where owner_id=uid and title='Inglés para el trabajo · Intermedio (B1)') then
    insert into public.courses(owner_id,title,summary,intro_body,category,level,hours,enrol_mode,sequential,passing_score,module_order)
      values(uid,'Inglés para el trabajo · Intermedio (B1)','Liderar reuniones, presentar resultados y negociar acuerdos en inglés con seguridad.','Para quienes ya se defienden en inglés y quieren usarlo con más soltura en situaciones de trabajo.

Objetivos:
• Conducir una reunión y dar tu opinión con matices.
• Presentar resultados y describir tendencias.
• Negociar y cerrar acuerdos.

Dirigido a: personas con nivel A2 aprobado o equivalente.
Duración estimada: 16 horas, en 3 unidades y un examen final.','Idiomas','Intermedio',16,'open',true,60,array['Unidad 1 · Reuniones efectivas','Unidad 2 · Presentar resultados','Unidad 3 · Negociar y acordar','Evaluación final']::text[])
      returning id into cid;
    insert into public.activities(course_id,kind,module,title,body,position) values(cid,'lesson','Unidad 1 · Reuniones efectivas','Conducir una reunión y opinar','Abrir: Let''s get started. The purpose of today''s meeting is to…

Dar tu opinión:
• In my opinion, … / From my point of view, …
• I see your point, but… (Entiendo tu punto, pero…)

Pedir aportes:
• What do you think, Pablo?
• Does anyone have anything to add?

Interrumpir con cortesía: Sorry to interrupt, but…

Cerrar: To sum up, we''ve agreed to… The next step is…',0);
    insert into public.activities(course_id,kind,module,title,body,cards,position) values(cid,'cards','Unidad 1 · Reuniones efectivas','Expresiones para opinar','Girá cada tarjeta.','[{"front":"I see your point, but…","back":"Entiendo lo que decís, pero…"},{"front":"To be honest, …","back":"Para ser sincero/a, …"},{"front":"I''m not sure about that.","back":"No estoy seguro/a de eso."},{"front":"That''s a good point.","back":"Buen punto."},{"front":"To sum up, …","back":"En resumen, …"},{"front":"Sorry to interrupt, but…","back":"Perdón que interrumpa, pero…"}]'::jsonb,1);
    select x.prompts,x.solutions into p,s from public.split_items(cid,'[{"prompt":"The ___ of this meeting is to review the budget.","options":["reason why","aim to","purpose"],"correct":2,"explanation":"The purpose of… is to…"},{"prompt":"I see your ___, but I disagree.","options":["point","idea of","view to"],"correct":0,"explanation":"I see your point."},{"prompt":"Sorry to ___, but we are running out of time.","options":["interruption","interrupt","interrupting"],"correct":1,"explanation":"Sorry to + verbo."},{"prompt":"To ___ up, we will launch in May.","options":["resume","close","sum"],"correct":2,"explanation":"To sum up = en resumen."}]'::jsonb) x;
    insert into public.activities(course_id,kind,module,title,body,questions,question_count,position,exercise_mode) values(cid,'exercise','Unidad 1 · Reuniones efectivas','Completá las frases de la reunión','Elegí la opción correcta.',p,jsonb_array_length(p),2,'blanks') returning id into aid;
    insert into public.answer_keys values(aid,s);
    select x.prompts,x.solutions into p,s from public.split_items(cid,'[{"prompt":"¿Cuál es la forma más diplomática de discrepar?","options":["I see your point, but I think…","No.","You are wrong."],"correct":0,"explanation":"Reconocer la idea antes de discrepar."},{"prompt":"Para invitar a opinar a alguien decís…","options":["What do you think?","Speak now.","You talk."],"correct":0,"explanation":"Pregunta abierta y amable."},{"prompt":"«In my opinion» equivale a…","options":["On my opinion","From my point of view","In my view of"],"correct":1,"explanation":"Las dos son correctas e intercambiables."},{"prompt":"Para cerrar la reunión usás…","options":["At first, …","By the way, …","To sum up, …"],"correct":2,"explanation":"To sum up resume lo acordado."}]'::jsonb) x;
    insert into public.activities(course_id,kind,module,title,body,questions,question_count,position) values(cid,'practice','Unidad 1 · Reuniones efectivas','Autoevaluación de la unidad 1','Respondé y comprobá.',p,jsonb_array_length(p),3) returning id into aid;
    insert into public.answer_keys values(aid,s);
    insert into public.activities(course_id,kind,module,title,body,position) values(cid,'lesson','Unidad 2 · Presentar resultados','Describir cifras y tendencias','Estructura de una presentación:
1. Today I''d like to talk about…
2. First, … Then, … Finally, …
3. Let''s look at this chart.
4. To conclude, …

Tendencias:
• Sales increased / rose by 10%. (aumentaron un 10 %)
• Costs decreased / fell to 2 million. (bajaron a 2 millones)
• The figure remained stable. (se mantuvo estable)

Adverbios para matizar: slightly (levemente), steadily (de forma sostenida), sharply (bruscamente).

Atención: by indica la diferencia (rose by 10%); to indica el valor final (rose to 50%).',0);
    insert into public.activities(course_id,kind,module,title,body,cards,position) values(cid,'cards','Unidad 2 · Presentar resultados','Verbos de tendencia','Girá cada tarjeta.','[{"front":"To rise / increase","back":"Subir, aumentar"},{"front":"To fall / decrease","back":"Bajar, disminuir"},{"front":"To remain stable","back":"Mantenerse estable"},{"front":"To peak","back":"Alcanzar el punto máximo"},{"front":"Slightly","back":"Levemente"},{"front":"Sharply","back":"Bruscamente"}]'::jsonb,1);
    select x.prompts,x.solutions into p,s from public.split_items(cid,'[{"prompt":"Sales rose ___ 15% compared to last year.","options":["to","in","by"],"correct":2,"explanation":"By marca cuánto cambió."},{"prompt":"Costs fell ___ 3 million in March.","options":["by","to","at"],"correct":1,"explanation":"To marca el valor final."},{"prompt":"Profits increased ___ during the year: a little every month.","options":["suddenly","steadily","sharply"],"correct":1,"explanation":"Steadily = de forma sostenida."},{"prompt":"Let''s ___ at this chart.","options":["see","watch","look"],"correct":2,"explanation":"Let''s look at…"}]'::jsonb) x;
    insert into public.activities(course_id,kind,module,title,body,questions,question_count,position,exercise_mode) values(cid,'exercise','Unidad 2 · Presentar resultados','Describí el gráfico','Elegí la palabra que completa cada frase.',p,jsonb_array_length(p),2,'blanks') returning id into aid;
    insert into public.answer_keys values(aid,s);
    select x.prompts,x.solutions into p,s from public.split_items(cid,'[{"prompt":"«Se mantuvo estable» se dice…","options":["stayed stopped","kept still","remained stable"],"correct":2,"explanation":"Remain stable."},{"prompt":"Para abrir una presentación decís…","options":["Today I''d like to talk about…","Now I speak of…","Listen me."],"correct":0,"explanation":"Fórmula de apertura habitual."},{"prompt":"Sharply significa…","options":["lentamente","levemente","bruscamente"],"correct":2,"explanation":"Sharply = de forma brusca."},{"prompt":"«Las ventas alcanzaron su punto máximo en julio» es…","options":["Sales topped on July.","Sales maxed July.","Sales peaked in July."],"correct":2,"explanation":"To peak."}]'::jsonb) x;
    insert into public.activities(course_id,kind,module,title,body,questions,question_count,position) values(cid,'practice','Unidad 2 · Presentar resultados','Autoevaluación de la unidad 2','Respondé y comprobá.',p,jsonb_array_length(p),3) returning id into aid;
    insert into public.answer_keys values(aid,s);
    insert into public.activities(course_id,kind,module,title,body,position) values(cid,'lesson','Unidad 3 · Negociar y acordar','Frases para negociar','Proponer: What if we…? / We could offer…

Condiciones: We can accept that, provided that you… (siempre que…)

Rechazar con cortesía: I''m afraid we can''t agree to that. (Lamentablemente no podemos aceptar eso.)

Buscar un punto medio: Let''s meet halfway. / Is there any room for flexibility?

Cerrar: So, we have a deal. Let''s put it in writing.

Consejo: usá would y could para suavizar: Would you consider a longer contract?',0);
    insert into public.activities(course_id,kind,module,title,body,cards,position) values(cid,'cards','Unidad 3 · Negociar y acordar','Vocabulario de negociación','Girá cada tarjeta.','[{"front":"Deal","back":"Acuerdo, trato"},{"front":"Provided that…","back":"Siempre que…"},{"front":"To meet halfway","back":"Llegar a un punto medio"},{"front":"Discount","back":"Descuento"},{"front":"Terms and conditions","back":"Términos y condiciones"},{"front":"I''m afraid…","back":"Lamentablemente… (para dar malas noticias)"}]'::jsonb,1);
    select x.prompts,x.solutions into p,s from public.split_items(cid,'[{"prompt":"I''m ___ we can''t accept that price.","options":["sorry that","scared","afraid"],"correct":2,"explanation":"I''m afraid… suaviza un rechazo."},{"prompt":"We can offer a discount, ___ that you pay in advance.","options":["provided","unless","despite"],"correct":0,"explanation":"Provided that = siempre que."},{"prompt":"Let''s meet ___.","options":["middle","halfway","in half"],"correct":1,"explanation":"Meet halfway = punto medio."},{"prompt":"___ you consider a two-year contract?","options":["Will","Do","Would"],"correct":2,"explanation":"Would suaviza la propuesta."}]'::jsonb) x;
    insert into public.activities(course_id,kind,module,title,body,questions,question_count,position,exercise_mode) values(cid,'exercise','Unidad 3 · Negociar y acordar','Completá la negociación','Elegí la opción correcta.',p,jsonb_array_length(p),2,'blanks') returning id into aid;
    insert into public.answer_keys values(aid,s);
    select x.prompts,x.solutions into p,s from public.split_items(cid,'[{"prompt":"«Tenemos un trato» se dice…","options":["We have a treat.","We are deal.","We have a deal."],"correct":2,"explanation":"Deal = trato."},{"prompt":"¿Cuál propuesta suena más cortés?","options":["Give us 10% off.","Could you give us a 10% discount?","10% now."],"correct":1,"explanation":"Could suaviza el pedido."},{"prompt":"Room for flexibility significa…","options":["tiempo libre","margen para negociar","espacio físico"],"correct":1,"explanation":"Si hay margen de cambio."},{"prompt":"Al cerrar el acuerdo conviene decir…","options":["Bye.","We''ll see.","Let''s put it in writing."],"correct":2,"explanation":"Dejarlo por escrito."}]'::jsonb) x;
    insert into public.activities(course_id,kind,module,title,body,questions,question_count,position) values(cid,'practice','Unidad 3 · Negociar y acordar','Autoevaluación de la unidad 3','Respondé y comprobá.',p,jsonb_array_length(p),3) returning id into aid;
    insert into public.answer_keys values(aid,s);
    select x.prompts,x.solutions into p,s from public.split_items(cid,'[{"prompt":"Sales rose ___ 20% to 2 million.","options":["to","of","by"],"correct":2,"explanation":"By = la diferencia."},{"prompt":"Para discrepar con cortesía usás…","options":["I see your point, but…","No way.","Wrong."],"correct":0,"explanation":"Reconocer y luego discrepar."},{"prompt":"Provided that significa…","options":["aunque","siempre que","a pesar de"],"correct":1,"explanation":"Condición."},{"prompt":"«Bruscamente» es…","options":["steadily","sharply","slightly"],"correct":1,"explanation":"Sharply."},{"prompt":"To sum up se usa para…","options":["abrir la reunión","resumir y cerrar","interrumpir"],"correct":1,"explanation":"Resumir."},{"prompt":"I''m afraid we can''t… sirve para…","options":["aceptar","rechazar con cortesía","expresar miedo"],"correct":1,"explanation":"Suaviza el rechazo."}]'::jsonb) x;
    insert into public.activities(course_id,kind,module,title,body,question_count,position) values(cid,'exam','Evaluación final','Examen final','Seis preguntas sobre todo el curso.',jsonb_array_length(p),0) returning id into aid;
    insert into public.exam_items values(aid,p);
    insert into public.answer_keys values(aid,s);
    n := n + 1;
  end if;

  -- Portugués para negocios · Inicial
  if not exists(select 1 from public.courses where owner_id=uid and title='Portugués para negocios · Inicial') then
    insert into public.courses(owner_id,title,summary,intro_body,category,level,hours,enrol_mode,sequential,passing_score,module_order)
      values(uid,'Portugués para negocios · Inicial','Primeros contactos, correos, llamadas y reuniones con clientes y colegas de Brasil.','Portugués práctico para trabajar con Brasil, pensado para hispanohablantes.

Objetivos:
• Presentarte y conocer el trato formal e informal.
• Escribir correos y atender llamadas.
• Participar de reuniones y visitas.
• Evitar los «falsos amigos» más comunes entre el español y el portugués.

Dirigido a: personas sin conocimientos previos de portugués.
Duración estimada: 12 horas, en 3 unidades y un examen final.','Idiomas','Inicial',12,'open',true,60,array['Unidade 1 · Primeiros contatos','Unidade 2 · E-mails e telefone','Unidade 3 · Reuniões e visitas','Avaliação final']::text[])
      returning id into cid;
    insert into public.activities(course_id,kind,module,title,body,position) values(cid,'lesson','Unidade 1 · Primeiros contatos','Saludar y presentarse','Saludos:
• Bom dia / Boa tarde / Boa noite.
• Muito prazer. (Mucho gusto) → O prazer é meu.

Presentarte:
• Eu sou a Laura, trabalho no departamento comercial.
• Sou responsável pelas contas de clientes.

Trato: en Brasil se usa você para casi todo. Con clientes o personas mayores conviene o senhor / a senhora.

Pronunciación: la «ão» es nasal (não, informação). «lh» suena parecido a «ll» (trabalho) y «nh» como «ñ» (amanhã).',0);
    insert into public.activities(course_id,kind,module,title,body,cards,position) values(cid,'cards','Unidade 1 · Primeiros contatos','Falsos amigos','Palabras que parecen españolas pero significan otra cosa. Girá cada tarjeta.','[{"front":"Escritório","back":"Oficina (no «escritorio»)"},{"front":"Ligar","back":"Llamar por teléfono"},{"front":"Exquisito","back":"Raro, extraño (no «delicioso»)"},{"front":"Polvo","back":"Pulpo (no «polvo»)"},{"front":"Pronto","back":"Listo (no «pronto»)"},{"front":"Embaraçada","back":"Avergonzada (no «embarazada»)"}]'::jsonb,1);
    select x.prompts,x.solutions into p,s from public.split_items(cid,'[{"prompt":"Muito ___.","options":["gusto","bom","prazer"],"correct":2,"explanation":"Muito prazer = mucho gusto."},{"prompt":"Eu ___ no departamento financeiro.","options":["trabalho","trabajo","trabalha"],"correct":0,"explanation":"Eu trabalho."},{"prompt":"Bom ___! (a las 9 h)","options":["noite","dia","tarde"],"correct":1,"explanation":"Bom dia hasta el mediodía."},{"prompt":"O relatório está ___. (ya está terminado)","options":["rápido","logo","pronto"],"correct":2,"explanation":"Pronto = listo."}]'::jsonb) x;
    insert into public.activities(course_id,kind,module,title,body,questions,question_count,position,exercise_mode) values(cid,'exercise','Unidade 1 · Primeiros contatos','Completá la presentación','Elegí la palabra correcta.',p,jsonb_array_length(p),2,'blanks') returning id into aid;
    insert into public.answer_keys values(aid,s);
    select x.prompts,x.solutions into p,s from public.split_items(cid,'[{"prompt":"«Escritório» significa…","options":["escritorio","escritura","oficina"],"correct":2,"explanation":"Falso amigo."},{"prompt":"Con un cliente mayor conviene usar…","options":["você","o senhor / a senhora","tu"],"correct":1,"explanation":"Trato formal."},{"prompt":"Respuesta a «Muito prazer»:","options":["De nada.","O prazer é meu.","Obrigado não."],"correct":1,"explanation":"El gusto es mío."},{"prompt":"«Ligar» significa…","options":["unir con hilo","ligar a alguien","llamar por teléfono"],"correct":2,"explanation":"Vou te ligar = te voy a llamar."}]'::jsonb) x;
    insert into public.activities(course_id,kind,module,title,body,questions,question_count,position) values(cid,'practice','Unidade 1 · Primeiros contatos','Autoevaluación de la unidad 1','Respondé y comprobá.',p,jsonb_array_length(p),3) returning id into aid;
    insert into public.answer_keys values(aid,s);
    insert into public.activities(course_id,kind,module,title,body,position) values(cid,'lesson','Unidade 2 · E-mails e telefone','Correos y llamadas','Correo:
• Prezado Sr. Silva, / Prezada Sra. Costa, (formal)
• Olá, Ana, (informal)
• Escrevo para confirmar a reunião de segunda-feira.
• Segue em anexo a proposta. (Adjunto la propuesta.)
• Atenciosamente, (Saludos cordiales)

Teléfono:
• Alô? / Bom dia, Grupo Andes, Laura falando.
• Um momento, por favor.
• Pode repetir, por favor?
• Vou transferir a ligação. (Le paso la llamada.)

Días: segunda-feira (lunes), terça (martes), quarta, quinta, sexta, sábado, domingo.',0);
    insert into public.activities(course_id,kind,module,title,body,cards,position) values(cid,'cards','Unidade 2 · E-mails e telefone','Frases para correos y llamadas','Girá cada tarjeta.','[{"front":"Segue em anexo…","back":"Adjunto…"},{"front":"Atenciosamente","back":"Saludos cordiales"},{"front":"Prezado/a","back":"Estimado/a"},{"front":"Ligação","back":"Llamada"},{"front":"Segunda-feira","back":"Lunes"},{"front":"Prazo","back":"Plazo, fecha límite"}]'::jsonb,1);
    select x.prompts,x.solutions into p,s from public.split_items(cid,'[{"prompt":"___ Sr. Oliveira,","options":["Querido","Estimado de","Prezado"],"correct":2,"explanation":"Prezado = estimado."},{"prompt":"Segue em ___ o orçamento.","options":["anexo","adjunto","junto"],"correct":0,"explanation":"Segue em anexo."},{"prompt":"Bom dia, Pedro ___.","options":["fala","falando","hablando"],"correct":1,"explanation":"Nombre + falando al atender."},{"prompt":"A reunião é na ___-feira, dia 5. (lunes)","options":["primeira","domingo","segunda"],"correct":2,"explanation":"Segunda-feira = lunes."}]'::jsonb) x;
    insert into public.activities(course_id,kind,module,title,body,questions,question_count,position,exercise_mode) values(cid,'exercise','Unidade 2 · E-mails e telefone','Completá el correo','Elegí la opción correcta.',p,jsonb_array_length(p),2,'blanks') returning id into aid;
    insert into public.answer_keys values(aid,s);
    select x.prompts,x.solutions into p,s from public.split_items(cid,'[{"prompt":"Cierre formal de un correo:","options":["Beijos,","Tchau,","Atenciosamente,"],"correct":2,"explanation":"Atenciosamente."},{"prompt":"«Prazo» significa…","options":["plazo","plato","precio"],"correct":0,"explanation":"Prazo = plazo."},{"prompt":"«Pode repetir, por favor?» sirve para…","options":["transferir","pedir que repitan","cortar la llamada"],"correct":1,"explanation":"Pedir repetición."},{"prompt":"Terça-feira es…","options":["tercer día del mes","miércoles","martes"],"correct":2,"explanation":"Terça = martes."}]'::jsonb) x;
    insert into public.activities(course_id,kind,module,title,body,questions,question_count,position) values(cid,'practice','Unidade 2 · E-mails e telefone','Autoevaluación de la unidad 2','Respondé y comprobá.',p,jsonb_array_length(p),3) returning id into aid;
    insert into public.answer_keys values(aid,s);
    insert into public.activities(course_id,kind,module,title,body,position) values(cid,'lesson','Unidade 3 · Reuniões e visitas','Reuniones y visitas a clientes','Empezar: Vamos começar? O objetivo da reunião é…

Opinar:
• Na minha opinião, …
• Concordo. / Não concordo. (Estoy / No estoy de acuerdo.)
• Acho que… (Creo que…)

Acordar próximos pasos:
• Combinado! (¡Trato hecho! / ¡Acordado!)
• Vou enviar a proposta até sexta. (Voy a enviar la propuesta antes del viernes.)

En una visita: Obrigado/a pela recepção. (Gracias por recibirnos.)
Recordá: obrigado si sos varón, obrigada si sos mujer.',0);
    insert into public.activities(course_id,kind,module,title,body,cards,position) values(cid,'cards','Unidade 3 · Reuniões e visitas','Vocabulario de reuniones','Girá cada tarjeta.','[{"front":"Reunião","back":"Reunión"},{"front":"Pauta","back":"Orden del día"},{"front":"Combinado!","back":"¡Acordado!"},{"front":"Orçamento","back":"Presupuesto"},{"front":"Acho que…","back":"Creo que…"},{"front":"Concordo","back":"Estoy de acuerdo"}]'::jsonb,1);
    select x.prompts,x.solutions into p,s from public.split_items(cid,'[{"prompt":"O ___ da reunião é revisar o orçamento.","options":["propósito de","fim","objetivo"],"correct":2,"explanation":"O objetivo da reunião é…"},{"prompt":"Eu ___ com você. (estoy de acuerdo)","options":["concordo","acordo","combino"],"correct":0,"explanation":"Concordar = estar de acuerdo."},{"prompt":"___ que o preço está alto. (creo)","options":["Penso de","Acho","Creio de"],"correct":1,"explanation":"Acho que = creo que."},{"prompt":"Obrigada pela ___. (gracias por recibirnos)","options":["recibida","visita de","recepção"],"correct":2,"explanation":"Recepção."}]'::jsonb) x;
    insert into public.activities(course_id,kind,module,title,body,questions,question_count,position,exercise_mode) values(cid,'exercise','Unidade 3 · Reuniões e visitas','Completá la reunión','Elegí la palabra que falta.',p,jsonb_array_length(p),2,'blanks') returning id into aid;
    insert into public.answer_keys values(aid,s);
    select x.prompts,x.solutions into p,s from public.split_items(cid,'[{"prompt":"«Combinado!» significa…","options":["¡Combinación!","¡Mezclado!","¡Acordado!"],"correct":2,"explanation":"Se usa para cerrar un acuerdo."},{"prompt":"«Orçamento» es…","options":["presupuesto","orden","horario"],"correct":0,"explanation":"Orçamento = presupuesto."},{"prompt":"Una mujer agradece diciendo…","options":["Gracias","Obrigado","Obrigada"],"correct":2,"explanation":"Concuerda con quien habla."},{"prompt":"«Pauta» de una reunión es…","options":["la pausa","la planta","el orden del día"],"correct":2,"explanation":"Pauta = temas."}]'::jsonb) x;
    insert into public.activities(course_id,kind,module,title,body,questions,question_count,position) values(cid,'practice','Unidade 3 · Reuniões e visitas','Autoevaluación de la unidad 3','Respondé y comprobá.',p,jsonb_array_length(p),3) returning id into aid;
    insert into public.answer_keys values(aid,s);
    select x.prompts,x.solutions into p,s from public.split_items(cid,'[{"prompt":"«Escritório» significa…","options":["escritorio","escritura","oficina"],"correct":2,"explanation":"Falso amigo."},{"prompt":"«Adjunto la propuesta» se dice…","options":["Segue em anexo a proposta.","Adjunto a proposta.","Junto proposta."],"correct":0,"explanation":"Segue em anexo."},{"prompt":"Para atender el teléfono decís…","options":["Fala Laura.","Laura falando.","Laura hablando."],"correct":1,"explanation":"Nombre + falando."},{"prompt":"«Concordo» significa…","options":["recuerdo","concurro","estoy de acuerdo"],"correct":2,"explanation":"Concordar."},{"prompt":"Segunda-feira es…","options":["lunes","martes","segundo día"],"correct":0,"explanation":"Segunda = lunes."},{"prompt":"Cierre formal de correo:","options":["Valeu,","Atenciosamente,","Abraços,"],"correct":1,"explanation":"Atenciosamente."}]'::jsonb) x;
    insert into public.activities(course_id,kind,module,title,body,question_count,position) values(cid,'exam','Avaliação final','Examen final','Seis preguntas sobre todo el curso.',jsonb_array_length(p),0) returning id into aid;
    insert into public.exam_items values(aid,p);
    insert into public.answer_keys values(aid,s);
    n := n + 1;
  end if;

  raise notice 'Cursos de idiomas creados: %', n;
end $$;
