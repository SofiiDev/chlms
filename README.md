# Cheap LMS

Campus propio en español para un grupo inicial de 100 personas. El cliente estático se publica en Netlify. Supabase Auth gestiona las sesiones y PostgreSQL conserva los cursos, las matrículas y las evaluaciones.

## Configuración del campus

1. En un proyecto de Supabase dedicado al campus, ejecutá `supabase/migrations/001_campus.sql` , `supabase/migrations/002_learning.sql` , `supabase/migrations/003_external_material.sql` y `supabase/migrations/004_drills.sql` una vez en el editor SQL. La migración se aplica en una transacción.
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