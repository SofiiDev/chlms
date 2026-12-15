# Cheap LMS

Campus propio en español para un grupo inicial de 100 personas. El cliente estático se publica en Netlify. Supabase Auth gestiona las sesiones y PostgreSQL conserva los cursos, las matrículas y las evaluaciones.

## Configuración del campus

1. En un proyecto de Supabase dedicado al campus, ejecutá `supabase/migrations/001_campus.sql` , `supabase/migrations/002_learning.sql` , `supabase/migrations/003_external_material.sql`, `supabase/migrations/004_drills.sql`, `supabase/migrations/005_progression.sql`, `supabase/migrations/006_assignment_files.sql` `supabase/migrations/007_editing_security.sql` `supabase/migrations/008_test_student.sql` `supabase/migrations/009_retakes_intro_email.sql`, `supabase/migrations/010_step_lock.sql`, `011_certificates.sql`, `012_course_visits.sql`, `013_due_reminders.sql`, `014_forum_only.sql`, `015_question_bank.sql` y `016_lesson_blocks.sql` una vez en el editor SQL. La migración se aplica en una transacción.
2. En Authentication activá el proveedor de correo y contraseña. Configurá Site URL con el dominio del campus y las URL de redirección permitidas. Para altas con confirmación por correo configurá un SMTP propio antes de invitar al grupo.
3. Registrá la primera cuenta docente. En el editor SQL ejecutá la siguiente instrucción con el correo de esa cuenta. El operador de Supabase administra quién puede crear cursos.

```sql
insert into public.teachers(user_id)
select id from auth.users where email = 'docente@tu-dominio.edu'
on conflict do nothing;
```

4. En Netlify conectá este repositorio y definí `SUPABASE_URL` y `SUPABASE_PUBLISHABLE_KEY` en las variables del build. Usá la URL del proyecto y su clave pública. El archivo netlify.toml configura la compilación y la carpeta dist.
5. Para trabajar localmente con Node 22, definí esas dos variables en la terminal, ejecutá `npm ci` y luego `npm start`. Abrí http://localhost:4173.

## Recorrido de prueba

Con una cuenta docente creá un curso, agregá una lección y una tarea a una unidad. Desde una segunda sesión registrá una cuenta de estudiante, inscribila desde el catálogo y enviá la tarea. En la sesión docente abrí Calificaciones y guardá puntaje y devolución. Volvé a la sesión estudiante para leer la corrección. El foro guarda las intervenciones de cada aula.

El catálogo ofrece autoinscripción a cualquier cuenta del campus. Cada curso tiene un docente propietario. Las entregas son individuales, de texto y de un único intento. El cierre se valida en la base de datos.

## Capacidad para 100 usuarios

El diseño usa archivos estáticos, consultas a demanda, índices de curso y matrícula, y paginación en el foro y las calificaciones. Para medir la capacidad del proyecto contratado, prepará una instancia de ensayo con al menos una actividad por curso y 100 estudiantes matriculados. Guardá 100 sesiones de usuarios distintos en load-users.json con la estructura siguiente, usando tokens de prueba vigentes.

```json
[{"access_token":"token de sesión","course_id":"uuid del curso"}]
```

Con k6 instalado y las dos variables públicas de Supabase configuradas, ejecutá `k6 run tests/load.js` desde la raíz. La prueba simula 100 lectores durante dos minutos, con pausas entre catálogo, contenidos y foro. Los objetivos iniciales son menos de 1 % de errores y percentil 95 inferior a 1,5 segundos. Medí también las altas por correo y una jornada de entregas simultáneas antes de una evaluación masiva. El consumo de correo, almacenamiento y transferencia depende del uso y el plan.

## Alcance pendiente

Para extender esta edición hacia Moodle quedan bancos reutilizables de preguntas, archivos adjuntos generales, grupos y cohortes, certificados, rúbricas, calendario, avisos, reportes, copias de cursos, SCORM, LTI y administración avanzada. La versión inicial usa autoinscripción abierta dentro del campus.

## Aula y seguimiento

Cada unidad tiene un índice navegable. Las lecturas y videos se marcan como completados. Las tareas y evaluaciones cuentan al entregarse. Los exámenes se corrigen en el servidor y admiten un intento. Las autoevaluaciones y ejercicios permiten repetir y conservan el mejor puntaje. La vista docente permite probar las preguntas sin registrar entregas. En Agregar actividad, elegí YouTube o Google Drive y pegá un enlace compartido. Los archivos se reproducen o previsualizan desde el proveedor. Las carpetas se abren en Drive. Los permisos de Drive deben incluir a los estudiantes.
En Agregar actividad → Ejercicio, el docente puede crear pares de conceptos, secuencias ordenadas y frases con espacios. Al resolver el reto, Finalizar práctica registra el avance del estudiante.

## Avance por unidades, calendario y comunicación

La migración 005 agrega todo lo siguiente. Se configura desde el aula docente:

- **Desbloqueo por unidades.** En «⚙ Reglas de avance» activá «Desbloquear las unidades a medida que se aprueban» y elegí la nota mínima. Una unidad se aprueba al completar todas sus actividades con un promedio igual o mayor a esa nota. Las tareas cuentan cuando están corregidas. Las unidades se ordenan desde el recorrido del curso.
- **Repaso al responder mal.** Los ejercicios, las autoevaluaciones y los exámenes ofrecen «Repasar» cuando hay errores. Por defecto llevan al material anterior de la unidad. En cada actividad el docente puede elegir otra lección.
- **Tarjetas de estudio.** En Agregar actividad → Tarjetas de estudio, cada tarjeta tiene frente, reverso e imagen opcional. Los ejercicios de pares y las preguntas también aceptan imágenes. Se guardan en el bucket privado `course-images`.
- **Tareas con entregable.** Toda tarea acepta un archivo de hasta 20 MB (PDF, Word, Excel, PowerPoint, imagen o ZIP), que se guarda en el bucket privado `submissions`. El comentario es opcional si se adjunta un archivo. El docente lo descarga desde Calificaciones.
- **Calendario.** Muestra entregas, publicaciones programadas, aperturas de unidad y eventos. El docente programa todo desde Calendario → Programación del curso. Cada estudiante puede agendar recordatorios personales.
- **Calificaciones.** Incluye un resumen, una libreta por unidad o por actividad con exportación CSV, una cola de corrección con devoluciones y, para cada estudiante, un boletín con su avance.
- **Foro.** Es el único canal de comunicación del curso: temas con respuestas, y el docente puede destacar o eliminar mensajes. Los mensajes del docente llevan la insignia «Docente». No hay mensajes directos (la migración 014 los bloquea en la base).

El bloqueo de unidades se aplica en la interfaz. Las notas, las entregas y los permisos se siguen validando en la base de datos.

## Edición, videos protegidos y exámenes seguros (migración 007)

- **Edición total:** el docente edita datos, fechas, preguntas y fichas de cualquier actividad; la elimina (escribiendo ELIMINAR); la reordena con ↑↓ dentro de su unidad; renombra unidades y puede eliminar el curso (escribiendo su nombre).
- **Adjuntos:** cualquier actividad acepta archivos (PDF, Office, imágenes, zip, mp3; hasta 50 MB, bucket privado `course-files`) y videos de YouTube (uno por línea).
- **Videos protegidos:** YouTube y los videos propios se ven con controles del campus: no se pueden adelantar más allá de lo ya visto, ni cambiar la velocidad, ni abrir en YouTube o descargar. Con «Exigir ver los videos completos», la actividad solo se marca como completada tras verlos. Es una barrera razonable, no un DRM: alguien con conocimientos técnicos puede obtener el video.
- **Exámenes con tiempo:** las preguntas viven en `exam_items` y solo se entregan al comenzar (`start_exam`). El servidor fija el vencimiento (tiempo límite o cierre, lo que llegue antes) y rechaza entregas tardías. Preguntas y opciones mezcladas por estudiante, marca de agua, bloqueo de copiar/pegar/imprimir, y registro de incidentes (cambiar de pestaña o ventana, salir de pantalla completa). Al llegar al límite configurado se entrega solo. El docente ve todo en **Calificaciones → Integridad de exámenes** y puede permitir rendir de nuevo.
- **Fechas límite:** tareas con cuenta regresiva; después del cierre no se aceptan entregas.
- **Notificaciones (🔔):** cada entrega o examen rendido avisa al docente al instante (trigger `notify_submission` + realtime), y cada corrección avisa al estudiante. También aparecen como notificaciones del navegador si la pestaña está en segundo plano.
- **Bloqueos explicados:** una actividad o unidad bloqueada indica la fecha en que se desbloquea, si depende de una corrección pendiente del docente, de alcanzar el promedio o de completar evaluaciones.

## Alumno de prueba y examen blindado (migración 008)

- **Modo visible siempre:** el encabezado muestra «👩‍🏫 Modo docente», «🧪 Alumno de prueba» o «👁 Vista rápida», y el aula tiene un selector «Ver como». En modo alumno de prueba todo se tiñe de violeta y una franja fija recuerda dónde estás.
- **Alumno de prueba real:** «🧪 Probar como alumno» crea una cuenta anónima propia del docente, la inscribe y permite entregar tareas, rendir exámenes, escribir en el foro y chatear de verdad. Todo llega al panel docente con notificación. «Saltar bloqueos» abre las unidades sin aprobar las anteriores (solo para probar). «Empezar de cero» borra la cuenta de prueba y todos sus datos.
  - **Requisito:** en Supabase, *Authentication → Sign In / Providers → Allow anonymous sign-ins* activado. Si no lo está, el campus avisa y abre la vista rápida (que no guarda).
- **Examen blindado** (configurable por examen):
  - Al salir del examen (otra pestaña, aplicación o ventana) las preguntas se ocultan hasta volver, y se registra cuánto tiempo estuvo afuera.
  - Tiempo máximo fuera: al superarlo se entrega solo (0 = tolerancia cero).
  - Ventana maximizada obligatoria: si se achica la ventana o se divide la pantalla (por ejemplo, para tener una IA al lado) el examen se bloquea hasta maximizarla. Solo en computadoras.
  - Se registra si hay varias pantallas conectadas (Chrome/Edge).
  - Límite honesto: ningún navegador puede impedir que alguien consulte un celular u otra computadora.

## Recuperatorios, estado de unidades, presentación y emails (migración 009)

- **Recuperatorios:** cada examen admite de 0 a 5 recuperatorios (opcionalmente solo para quien no aprobó). Cada intento muestra las preguntas y las opciones en otro orden, tiene su propio timer e incidentes, y se conserva la mejor nota. El docente recibe «Recuperatorio rendido» y ve cada intento en Integridad.
- **Timer:** si un examen no tiene límite, el formulario lo dice en vez de mostrar 60 min por defecto. El reloj sigue funcionando al retomar un intento.
- **Estado de las unidades:** arriba de Contenido, una tarjeta por unidad con el porcentaje completado (alumno) o el avance promedio de la clase, cuántos aprobaron y entregas por corregir (docente).
- **Presentación del curso:** portada, video de YouTube, texto y archivo PDF/PowerPoint, visibles en el catálogo antes de inscribirse (bucket público `course-showcase`).
- **Avisos por email:** cada notificación también se envía por correo con [Resend](https://resend.com) desde la base de datos (`pg_net`). Cada persona puede desactivarlos desde la 🔔. Para activarlos:
  1. Creá una cuenta en Resend y una API key.
  2. En el editor SQL de Supabase: `select vault.create_secret('TU_API_KEY','resend_api_key');`
  3. Sin dominio propio, Resend solo entrega a la dirección dueña de la cuenta. Con un dominio verificado: `update public.app_config set value='Cheap LMS <avisos@tudominio.com>' where key='email_from';`
  4. Los envíos se pueden revisar en `net._http_response` y en el panel de Resend.

## Avance paso a paso y capturas en exámenes (migración 010)

- **Avance paso a paso:** el alumnado no puede abrir una actividad hasta completar la anterior: marcar la lección, terminar el ejercicio, enviar la entrega o rendir el examen. Viene activado y se desactiva en «⚙ Reglas de avance». Funciona sin la migración; la migración 010 hace falta solo para poder desactivarlo.
- **Capturas de pantalla en exámenes:** con Imprimir pantalla se ocultan las preguntas, se reemplaza el portapapeles y se registra el incidente. Con Windows+Shift (Recortes) o Cmd+Shift (Mac) las preguntas se ocultan antes de la captura. La impresión sale en blanco. Ninguna página web puede impedir del todo una captura: en celulares no se puede detectar, y la marca de agua con el nombre del estudiante sirve como disuasión.

## Certificados, alertas, recordatorios y banco de preguntas (migraciones 011 a 015)

- **Certificado (011):** al aprobar todas las unidades, el alumno escribe su nombre y obtiene un certificado con curso, promedio, fecha y un código. Se descarga en PDF con «Guardar como PDF» al imprimir. El servidor comprueba la aprobación antes de emitirlo. Cualquiera puede verificarlo, sin cuenta, en `https://tu-campus/?cert=CODIGO`.
- **Alumnos que necesitan atención (012):** en Calificaciones el docente ve quién no entra hace más de 7 días (o nunca entró), quién tiene entregas vencidas y quién está desaprobando una unidad. Para escribirles se usa el foro.
- **Recordatorios (013):** cada 30 minutos se avisa (campana y, si está configurado, email) a quien no hizo una entrega o examen que cierra en las próximas 24 h. Hay un solo aviso por actividad. Necesita la extensión **pg_cron**: si la migración falla en `create extension`, activala en Database → Extensions y volvé a correrla. La hora del aviso usa la zona `timezone` de `app_config` (por defecto, Buenos Aires).
- **Sin mensajes directos (014):** toda la comunicación es por el foro. Los mensajes viejos quedan guardados, pero no se pueden enviar nuevos.
- **Banco de preguntas (015):** en el examen, «Banco de preguntas» indica cuántas preguntas recibe cada estudiante. Cada estudiante, y cada recuperatorio, recibe otra selección al azar, y se corrige solo lo que recibió.

## Lecciones por bloques (migración 016)

- **Editor por bloques:** lecciones y tareas se arman con bloques que se arrastran desde la barra (con mouse o con el dedo, desde el ícono ⠿) o se agregan tocándolos. Hay títulos, párrafos (con **negrita** y *cursiva*), listas, destacados, citas, imágenes, videos de YouTube, archivos, documentos de Drive y enlaces. Los bloques **Sección**, **Columnas** y **Desplegable** contienen otros bloques, hasta 3 niveles. Cada bloque tiene ↑ ↓ (también con las flechas del teclado sobre ⠿), duplicar y eliminar. «👁 Vista previa» muestra cómo lo ve el alumnado. Las lecciones viejas se convierten solas a bloques al editarlas.
- **Vista previa al costado:** con «◧ Vista previa al costado» el editor se divide en dos: los bloques a la izquierda y, a la derecha, la lección como la ve el alumnado, que se actualiza mientras se escribe. Al abrirla se contrae el recorrido del curso para dar espacio. En pantallas angostas queda el botón «👁 Vista previa».
- **Secciones temáticas con íconos:** la barra trae secciones listas (Vocabulario, Herramientas, Archivos, Videos, Tareas, Idea clave). Cada sección o desplegable puede llevar uno de 19 íconos propios, uno de 6 colores y un nombre de etiqueta a elección («🎨 Agregar ícono temático»).
- **Documentos sin descargar:** los documentos de Drive se leen dentro de la lección, con botón de pantalla completa. Los PDF subidos se abren en un visor dentro del campus en computadoras; en el celular los abre el visor del sistema.
- **Capturas en el celular:** ningún navegador puede bloquear ni detectar una captura de pantalla en el celular. Por eso el examen muestra una marca de agua con el nombre, el email y la hora del estudiante: cualquier captura que circule identifica quién la sacó y cuándo.

## Recorrido del curso contraíble

En computadora y tablet, el botón ««» del recorrido lo reduce a un riel angosto con la posición (3/11), el avance, los pasos de la unidad actual y las flechas anterior/siguiente; «»» lo vuelve a abrir. El campus recuerda la elección. En el celular el recorrido sigue siendo el desplegable de arriba.

## Vista previa sin Supabase

La carpeta `preview/` sirve para probar el campus con datos de ejemplo en el navegador, sin tocar el proyecto real. Desde la raíz del repositorio ejecutá `python -m http.server 4180` y abrí:

- http://localhost:4180/preview/campus.html: el campus completo. La barra inferior cambia entre docente y alumno, y reinicia los datos.
- http://localhost:4180/preview/: solo los ejercicios interactivos.

## Asistente de escritura con IA (Claude)

En el editor de lecciones, el docente tiene **✨ Escribir con IA**:

- **Panel del asistente**: escribís un pedido (o elegís una idea: Introducción, Vocabulario, Ejemplos, Errores comunes, Resumen, Para reflexionar), elegís dónde va (al final o dentro de una sección) y la extensión. La IA usa el título, la unidad y el contenido actual de la lección para mantener el tema.
- **✨ en cada bloque de texto**: mejorar redacción, más simple, más detallado, más corto, continuar, corregir ortografía.
- **✨ Completar esta sección con IA**: en secciones y desplegables, escribe según la etiqueta (p. ej. «Vocabulario») y el título.
- Todo llega como **propuesta**: Insertar / Reemplazar, Otra versión o Descartar. Nada se guarda hasta que guardás la actividad.

Cómo funciona: el navegador llama a la función `ai-assist` de Supabase (`supabase/functions/ai-assist`), que verifica que seas el docente del curso, aplica un límite por hora y llama a Claude (`claude-opus-5-5`) con salida estructurada en bloques. **La clave de la API nunca llega al navegador.**

Instalación (una vez):

1. Ejecutá `supabase/migrations/017_ai_requests.sql` en el SQL Editor (registro de pedidos para el límite y el consumo).
2. Cargá tu clave como secreto de la función (desde tu terminal, no la pegues en ningún chat ni archivo):
   `supabase secrets set ANTHROPIC_API_KEY=...` (o en el panel: Edge Functions → Secrets).
   Opcional: `AI_REQUESTS_PER_HOUR` (por defecto 40 por docente).
3. Publicá la función: `supabase functions deploy ai-assist`.

Consumo: `select action,count(*),sum(input_tokens),sum(output_tokens) from ai_requests group by 1;`

En la vista previa (`preview/`) el asistente responde con textos de ejemplo, sin llamar a Claude.

## Tipos de pregunta (migración 018)

En el editor de bloques hay un grupo **Preguntas** con cinco componentes:

- **Opción única** (una respuesta correcta) y **Opción múltiple** (hay que marcar exactamente todas las correctas).
- **Verdadero o falso**.
- **Elegir la imagen**: cada opción es una imagen (con texto opcional debajo); puede tener una o varias correctas.
- **Completar la frase**: se escribe la frase con las respuestas entre corchetes, por ejemplo `La capital de Francia es [París / Paris].` (la barra separa formas aceptadas). Al corregir no importan mayúsculas, espacios de más ni tildes; la ñ sí cuenta.

Todas admiten una imagen en el enunciado y una explicación que se muestra al corregir.

- **En una lección** son preguntas de repaso: el alumnado toca «Comprobar», ve si acertó y la explicación. No cuentan para la nota.
- **En autoevaluaciones y exámenes**, las preguntas se arman con el mismo editor (solo con el grupo Preguntas). Las respuestas correctas se guardan aparte y se corrige en el servidor. El ejercicio guiado admite opción única y verdadero o falso.

**Edición de preguntas:** cada pregunta es una tarjeta numerada que se contrae con un clic. Contraída muestra el enunciado, el tipo, la respuesta correcta y si está «✓ Lista» o «⚠ Incompleta». Arriba de la lista están el total, cuántas faltan completar y «Contraer/Expandir todas». Al final, «＋ Agregar pregunta» abre un menú de tipos, y cada tarjeta abierta permite «＋ Agregar pregunta debajo». Al sumar una pregunta, las ya completas se contraen. Se puede cambiar el tipo sin perder enunciado ni opciones, duplicar, mover con ↑↓ o arrastrando, y eliminar con «Deshacer».

**Instrucciones de exámenes y autoevaluaciones:** se escriben libremente. Un desplegable suma indicaciones listas: por tipo de pregunta («Seleccione la respuesta correcta.», «Seleccione la o las respuestas correctas.», «Complete la frase correctamente.», etc.), al responder y condiciones. El botón «✨ Armar según las preguntas y la configuración» redacta todo a partir de los tipos de pregunta cargados y de lo configurado: tiempo, banco de preguntas, incidentes y recuperatorios.

Antes de usarlas, corré `supabase/migrations/018_question_types.sql`. La migración agrega `evaluate_answers` y amplía `split_items`. `evaluate_test` sigue funcionando para lo ya publicado. Sin la migración solo se guardan preguntas de opción única.

## Plataforma empresa (migración 019)

Una empresa ve el avance de su equipo en los cursos del campus. Ejecutá `supabase/migrations/019_organizations.sql` en el editor SQL. Después, el operador del campus da de alta cada empresa y a su responsable (la persona debe tener cuenta en el campus):

```sql
insert into public.organizations(name) values ('Nombre de la empresa') returning id;
insert into public.org_admins(org_id,user_id)
select '<id de la empresa>', id from auth.users where email = 'rrhh@empresa.com'
on conflict do nothing;
```

Al iniciar sesión, el responsable entra directo al **Panel de la empresa**. Desde ahí también puede ir a su propio aprendizaje con «Mi aprendizaje».

- **Empleados:** el avance de cada persona en cada curso, con actividades hechas, promedio, aprobación y último ingreso. Se puede filtrar por área y por estado: sin cuenta, sin cursos, en curso, inactivo (más de 10 días sin entrar) y completó.
- **Cursos:** cuántos empleados hay inscriptos en cada curso, su avance medio y cuántos aprobaron.
- **Nómina:** se cargan empleados pegando una línea por persona con `correo, nombre, área`. Cada persona aparece con su avance cuando se registra en el campus con ese mismo correo.
- **Descargar CSV:** exporta la vista filtrada en una planilla para Excel (separada por punto y coma).

La base de datos solo entrega a la empresa el avance, el promedio, la aprobación y el último ingreso, mediante la función `org_report`. Las respuestas, entregas y mensajes no se comparten. Conviene avisar a los empleados que su empresa ve ese avance.

En la demo, el rol «Empresa» (`/demo/?as=empresa`) muestra la empresa de ejemplo «Grupo Andes».

## Panel de empresa: planes y carga masiva (migración 021)

Correr `021_company_plans.sql` después de la 019 y la 020. Agrega lo siguiente:

- **Diseño compacto:** indicadores en una fila y una tabla densa de avance, con filtros por sector, puesto y estado. Se muestran de a 50 filas y en el celular se reacomoda.
- **Carga masiva:** en la pestaña **Nómina** se sube un CSV (desde Excel, Guardar como CSV) o se pegan filas, con las columnas correo, nombre, sector y puesto.
  - Los encabezados se reconocen solos, también como «Área» o «Cargo».
  - Antes de importar se ven las filas nuevas, las que se actualizan y las que tienen errores (correo inválido o repetido).
  - Se importan hasta 1000 filas por vez y 5000 por empresa.
  - Hay plantilla descargable y se puede exportar la nómina.
- **Planes de capacitación:** cada plan reúne cursos con una fecha límite y se asigna a toda la empresa o a la combinación de sectores, puestos y personas que se elija.
  - Al guardarlo se inscribe a quien ya tiene cuenta.
  - Quien todavía no tiene cuenta queda inscripto automáticamente la primera vez que entra al campus con ese correo (`claim_org_plans`).
  - El detalle muestra una matriz persona × curso: aprobado, en curso con su porcentaje, sin empezar, no inscripto o sin cuenta. Los vencidos aparecen en ámbar.
  - Desde el detalle se puede inscribir a los pendientes, descargar el CSV y editar o eliminar el plan. Al eliminarlo se conserva el avance de cada persona.
- **Seguridad:** todo pasa por funciones que verifican que quien llama sea responsable de la empresa. Un plan solo puede usar cursos con inscripción abierta o dictados por el propio responsable; los cursos cerrados o con clave de otros docentes quedan afuera.

## Catálogo de cursos y cursos de idiomas (migración 023)

Correr `023_course_catalog.sql` después de la 022. Agrega lo siguiente:

- **Datos del curso:** categoría (por ejemplo «Idiomas»), nivel y duración estimada en horas. El docente los carga en el formulario del curso, en el bloque «Catálogo».
- **Pestaña Catálogo del panel de empresa:** reemplaza a «Cursos».
  - Muestra los cursos que la empresa puede usar: los de inscripción abierta y los que dicta el propio responsable.
  - Se puede buscar y filtrar por categoría.
  - Cada curso abre su presentación y su temario: unidades y actividades, sin respuestas ni datos de alumnos.
  - Se tildan varios cursos con «Sumar al plan» y, desde la barra inferior, «Crear plan» abre el formulario con esos cursos ya elegidos.
  - Debajo sigue el avance de la empresa en cada curso.
- **Planes:** los cursos se ordenan con ↑ ↓ en el orden sugerido para cursarlos. El formulario muestra la duración total y el resumen de cada curso para agregar.
- Sin la migración, el catálogo funciona igual pero sin temario, categoría ni duración, y muestra un aviso.

### Cursos de idiomas listos para usar

En `content/idiomas.js` hay tres cursos de idiomas:

- Inglés para el trabajo · Inicial (A1–A2), 12 h.
- Inglés para el trabajo · Intermedio (B1), 16 h.
- Portugués para negocios · Inicial, 12 h.

Cada uno tiene 3 unidades con lección, tarjetas de vocabulario, ejercicio de completar y autoevaluación, más un examen final. La demo ya los incluye.

Para cargarlos en el campus real:

1. Abrí `supabase/seed/cursos_idiomas.sql` y cambiá el correo de la línea `docente` por el de la cuenta docente que los va a dictar.
2. Pegalo en el editor SQL de Supabase y ejecutalo.

Quedan con inscripción abierta y se pueden editar como cualquier curso. Si se corre dos veces, no duplica nada. Si cambiás `content/idiomas.js`, regenerá el script con `node scripts/idiomas-sql.mjs`.

## Administración completa del panel de empresa (migración 022)

Correr `022_company_crud.sql` después de la 021. Agrega lo siguiente:

- **Nómina:**
  - Alta de una persona con un formulario corto; los sectores y puestos existentes aparecen como sugerencias.
  - Edición en la misma fila de todos los datos, también el correo. Si cambia el correo, los planes que la elegían por nombre se actualizan.
  - Selección múltiple para cambiar el sector o el puesto, o para quitar personas en lote.
  - La carga masiva quedó plegada debajo del alta.
- **Pestaña Empresa:**
  - Renombrar la empresa.
  - Sumar responsables por correo (tienen que tener cuenta en el campus) y quitarlos. Siempre queda al menos uno.
  - Renombrar o borrar un sector o puesto en todas las personas y planes a la vez.
  - Eliminar la empresa escribiendo su nombre para confirmar. Se borran la nómina, los responsables y los planes; las cuentas, inscripciones y el avance de cada persona se conservan.
- **Planes:** botón **Duplicar**, que crea una copia y abre su edición.
- Crear empresas sigue siendo tarea del operador del campus (sección «Plataforma empresa»), para que nadie pueda armarse una empresa y ver el avance de correos ajenos.

## Inscripción, grupos y rúbricas (migración 020)

Funciones de gestión al estilo Moodle. Ejecutá `supabase/migrations/020_enrolment_groups_rubrics.sql` en el editor SQL. Usa la extensión `pgcrypto`, que Supabase trae instalada. En el aula, el docente las encuentra en la configuración del curso, en **Participantes, inscripción y grupos**.

- **Método de inscripción:** abierta (como hasta ahora), con clave o cerrada.
  - La clave se guarda cifrada y nadie puede leerla, ni siquiera el docente: si se olvida, se pone otra.
  - Después de 10 intentos fallidos en una hora, esa persona no puede volver a probar en ese curso hasta que pase la hora.
  - En un curso cerrado inscribe solo el docente. El alumno de prueba siempre puede entrar al curso de su docente.
- **Inscribir por correo:** se pegan varios correos a la vez. El resultado indica quién quedó inscripto, quién ya estaba y quién no tiene cuenta en el campus.
- **Dar de baja:** la persona deja de ver el curso. Sus entregas y notas se conservan por si se la vuelve a inscribir.
- **Grupos:** comisiones o equipos dentro del curso; cada estudiante está en un solo grupo. La libreta, la descarga CSV y la cola de corrección se filtran por grupo. Cada estudiante ve solo su propio grupo.
- **Rúbricas:** en una tarea se cargan criterios con niveles y puntos (hasta 12 criterios y 6 niveles por criterio).
  - El estudiante ve la rúbrica antes de entregar.
  - Al corregir, el docente elige un nivel por criterio y la nota sobre 100 se calcula sola; se puede ajustar a mano.
  - El estudiante ve los niveles obtenidos junto con la devolución.
  - Si se cambia la rúbrica después de corregir, las correcciones anteriores conservan su nota.

En la demo, el curso «Introducción al análisis de datos» pide la clave `DATOS`. El curso de ejemplo tiene dos comisiones y la tarea «Tu primer plan» tiene rúbrica.

## Sitio: presentación, campus y demos

El sitio publicado tiene tres partes:

- **`/`, la presentación comercial** (`src/landing.html`): para qué sirve, cómo funciona, recorrido por funciones, personalización, capacidad y la plataforma empresa (próximamente). Para mostrar el botón «Quiero mi campus», completá `CONTACT_EMAIL` al final del archivo.
- **`/campus/`, el campus real**, con Supabase.
- **`/demo/?as=docente` y `/demo/?as=alumno`, las demos públicas.** Son el campus completo sobre el Supabase simulado de `preview/`, con datos de ejemplo que quedan solo en el navegador de cada visitante. La barra inferior cambia de rol, reinicia los datos y vuelve a la presentación.

Los enlaces viejos de verificación de certificados (`/?cert=…`) y los enlaces de confirmación de Supabase que lleguen a `/` se redirigen al campus. En Supabase, en **Authentication → URL Configuration**, conviene poner `https://<tu-sitio>/campus/` como Site URL.

Para probarlo localmente: `npm start` (construye y sirve `/`, `/campus/` y `/demo/` en http://localhost:4173).

## Tramos de video

En una actividad de video de YouTube se puede elegir **Desde** y **Hasta**, por ejemplo `44:00` y `1:06:00`. El alumno ve solo ese tramo, que no se puede adelantar, y la actividad se completa al llegar al final. Así un video largo se reparte entre varias unidades. También se toman `t=`, `start=` y `end=` del enlace. Se guarda en `resource_meta` y no requiere migraciones.

## Guía para crear un curso y agenda en otros calendarios

**Guía interactiva:** resalta partes reales de la pantalla y explica cada paso. No requiere migraciones.

- En **Mis cursos**, el botón «Cómo se crea un curso» recorre la creación: nombre, portada y presentación, y guardar. Desde ahí se puede seguir dentro del aula.
- En el aula docente, «Guía: cómo armar el curso» recorre unidades, actividades, el alumno de prueba, el calendario, las calificaciones, la inscripción y las reglas de avance.
- Se abre sola la primera vez que un docente entra sin cursos propios.
- Se maneja con las flechas del teclado y se cierra con Esc.
- Los pasos están en `homeTour()` y `roomTour()` de `src/app.js`, y el motor en `src/tour.js`.

**Agenda → Google Calendar o iPhone:** en la pestaña Calendario, cada fecha (entregas, publicaciones, aperturas de unidad y eventos) tiene dos botones:

- **Google** abre Google Calendar con el evento listo para guardar.
- **iPhone / Outlook** descarga un `.ics`; en el iPhone se abre «Agregar al calendario».

«Descargar todas (.ics)» exporta las fechas próximas del curso. Las entregas llevan un aviso un día antes y el resto, una hora antes. Si las fechas cambian, se vuelve a descargar el archivo: cada evento tiene un identificador fijo, así que se actualiza en vez de duplicarse. Se genera en el navegador (`src/ics.js`), sin servidor.

## Sistema de diseño

La interfaz no usa emojis: los íconos son SVG de línea definidos en `src/icons.js`. Los textos pueden empezar con un símbolo (por ejemplo `'✎ Editar'` o `'🔒 Siguiente'`) y `el()`/`label()` de `src/ui.js` lo dibujan como ícono (tabla `PREFIX`). En `<option>` y títulos el símbolo se quita.

Al final de `src/style.css` hay variables únicas para color, bordes, radios y alturas (`--brand`, `--line`, `--r`, `--r-lg`…). Con ellas, botones, campos y tarjetas se ven igual en todas las pantallas:

- **Botones:** principal en verde oscuro y secundario con borde. Sobre fondos oscuros, el principal es verde lima.
- **Campos:** 44 px de alto, con el mismo radio y borde en formularios y en el editor.
- **Tarjetas:** un solo radio y color de borde.

## Certificados (pestaña del docente)

En el aula, el docente tiene la pestaña **Certificados** con lo siguiente:

- Cómo se emiten: solos, cuando el estudiante aprueba todas las unidades.
- «👁 Ver cómo queda el certificado», con datos de muestra.
- Cuántos se emitieron y la lista de emitidos, con nombre, nota, fecha y código. Cada uno se puede abrir con «Ver» y tiene «Copiar verificación».
- Quiénes aprobaron y todavía no lo pidieron.

No necesita migraciones nuevas: usa la tabla de la migración 011.

## Edición del curso desde el recorrido (docente)

Todo se edita desde el panel «Recorrido del curso»:

- **✎ junto a cada unidad**: renombrar en el lugar (Enter o ✓ Guardar; Esc cancela). ↑ ↓ cambian el orden de las unidades.
- **✎ junto a cada actividad**: abre la edición en el panel principal; «👁 Ver cómo queda» vuelve a la vista. También está el botón **✎ Editar** arriba de cada actividad.
- **＋ Agregar actividad** al final de cada unidad: abre el formulario en el panel principal con la unidad ya elegida.
- **＋ Nueva unidad** al final del recorrido: la crea vacía (solo la ve el docente hasta que tenga actividades) y abre directamente el formulario para su primera actividad. Una unidad vacía se puede quitar con ✕.
