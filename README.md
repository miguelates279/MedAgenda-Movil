# MedAgenda Móvil

Aplicación de citas médicas para pacientes, consultorios y clínicas. Permite buscar atención, gestionar citas, consultar recetas y coordinar la agenda de cada clínica.

**Equipo:** Samuel Felipe Sánchez Vargas y Miguel Suárez Obando.

El proyecto utiliza Expo SDK 57, React Native 0.86, Expo Router, TypeScript y NativeWind. Consulta la [documentación de Expo SDK 57](https://docs.expo.dev/versions/v57.0.0/) al trabajar con sus módulos nativos.

## APK y backend

- [Descargar MedAgenda-v1.0.apk de la entrega](https://drive.google.com/file/d/14yPtYtOg1QsSHOXsW7pGWazr2jY-9oAR/view). Su acceso depende de los permisos de Drive del curso.
- API desplegada: <https://med-agenda-1-three.vercel.app>.
- [Repositorio del backend](https://github.com/miguelates279/MedAgenda-1), en la subcarpeta `Backend-MedAgenda`.

Para evaluar la aplicación, instala el APK en Android y utiliza las cuentas DEMO del LEEME de la entrega. El APK se conecta al backend desplegado y no necesita Metro. Las contraseñas de prueba y los secretos operativos no se publican en este repositorio.

## Requisitos de desarrollo

- Node.js y npm. Se recomienda **Node 24.x desde 24.3.0**.
- Los paquetes React Native y Metro resueltos en `package-lock.json` admiten `^20.19.4 || ^22.13.0 || ^24.3.0 || >= 25.0.0`.
- Un APK propio para probar el flujo completo de recordatorios, que utiliza el módulo local `modules/medagenda-reminder-access`. Expo Go no incluye ese módulo.
- Android Studio y el SDK de Android si se necesita un emulador o una compilación nativa local. Las herramientas de iOS requieren un entorno compatible de Apple.

## Instalación desde el código

Desde un checkout nuevo, en PowerShell:

```powershell
npm ci
Copy-Item -LiteralPath .env.example -Destination .env
npm start
```

En otros shells, copia `.env.example` a `.env` con el comando equivalente. Conserva la configuración propia si ya existe un `.env`.

### Configuración del API

`EXPO_PUBLIC_API_URL` es la URL base pública del backend:

```dotenv
EXPO_PUBLIC_API_URL=https://med-agenda-1-three.vercel.app
```

El cliente de `src/api/client.ts` también utiliza esa dirección como valor por defecto. No agregues `/api` a la URL base. Para un backend local, el emulador Android habitual accede al computador mediante `http://10.0.2.2:3001`; un teléfono necesita una dirección LAN accesible. El APK de la entrega conserva el servicio desplegado.

Después de modificar la variable, reinicia Metro con `npm run start:clean`. Las variables `EXPO_PUBLIC_*` se incluyen en el cliente: no deben contener contraseñas, claves JWT ni credenciales de base de datos.

## Scripts disponibles

| Comando | Comportamiento |
|---|---|
| `npm start` | Inicia Expo y Metro. |
| `npm run start:clean` | Inicia Metro limpiando su caché. |
| `npm run clean` | Alias de `expo start -c`; no elimina archivos del proyecto. |
| `npm run android` | Ejecuta `expo start --android`: inicia Metro y solicita abrir el cliente Android existente. No compila un APK. |
| `npm run ios` | Ejecuta `expo start --ios` en un entorno compatible. No genera una compilación iOS. |
| `npm run web` | Inicia Expo para web. |
| `npm run typecheck` | Ejecuta `tsc --noEmit`. |
| `npm run test:reminders` | Ejecuta todas las pruebas `tests/*.test.ts` con `tsx --test`, incluidas las de otras funcionalidades. |

## Generar un APK con EAS

Con una cuenta Expo/EAS y acceso a la configuración de compilación del proyecto:

```bash
npx eas-cli build --platform android --profile preview
```

El perfil `preview` de `eas.json` declara `android.buildType: apk`. El perfil `production` genera un `app-bundle` y no es el APK instalable de la entrega. El proyecto no define un script `npm run build` para el frontend.

Los cambios en módulos nativos, permisos o plugins requieren una nueva compilación. Iniciar Metro con `npm run android` no incorpora esos cambios a un APK existente. `app.config.js` combina la configuración de `app.json` con los plugins y los tokens de apariencia.

## Arquitectura

```text
app/                              Rutas y layouts de Expo Router
src/screens/                      Pantallas, hooks y componentes por funcionalidad
src/components/                   Componentes compartidos de interfaz
src/hooks/                        Hooks compartidos
src/context/                      Sesión y modos de uso
src/api/                          Cliente HTTP, contratos y endpoints
src/utils/                        Validaciones, estados y exportación PDF
src/theme/                        Tokens compartidos con Tailwind y código nativo
modules/medagenda-reminder-access/ Acceso nativo a alarmas exactas en Android
tests/                            Pruebas ejecutadas con node:test y tsx
```

Las rutas componen las pantallas de `src`; los hooks coordinan sus datos y acciones, y `src/api` se comunica con el backend NestJS/MySQL. La disponibilidad, los permisos por clínica y las transiciones de citas se validan en el servidor. La interfaz utiliza las acciones y los plazos que devuelve el API.

## Roles y permisos

Los modos de navegación son paciente, médico y administración. Desde Perfil se cambia entre los modos disponibles. Propietario, administrador y empleado son membresías con permisos distintos dentro de cada clínica; no constituyen cinco modos de navegación independientes.

| Rol o capacidad | Alcance |
|---|---|
| Invitado | Buscar clínicas y médicos, iniciar sesión o registrarse. |
| Paciente (`patient`) | Agendar, consultar, reprogramar y cancelar sus citas; activar recordatorios y consultar sus recetas. |
| Médico (`doctor`) | Consultar su agenda e historial, realizar las acciones de atención permitidas y gestionar las recetas que emite. |
| Propietario (`Owner`) | Gestionar su clínica, reglas y equipo; administrar roles y solicitar su eliminación cuando se cumplen las restricciones del backend. |
| Administrador (`Admin`) | Gestionar las clínicas y los miembros permitidos por su membresía. No adquiere los permisos exclusivos del propietario. |
| Recepción (`Employee`) | Acceder al despacho de su clínica desde la sección de recepción del inicio de paciente y registrar llegada o llamado según el estado de la cita. No obtiene administración general. |

Crear una clínica establece su propietario; esto no permite administrar clínicas ajenas. El acceso administrativo a una clínica tampoco concede por sí solo acceso a cualquier receta.

## Citas y recordatorios locales

El backend exige una anticipación mínima global de **60 minutos** para agendar, cancelar o reprogramar. Cada clínica configura su horario de atención, duración de los turnos y descansos; esos ajustes no cambian el mínimo global. La app muestra el plazo y las acciones autorizadas por el backend para cada cita.

Los recordatorios utilizan `expo-notifications` y el módulo nativo de acceso a alarmas exactas en Android:

1. Al agendar o actualizar las citas del paciente, se sincronizan los avisos locales de **24 h y 1 h** antes del inicio. Solo se programan horarios futuros, con un máximo de 64 avisos pendientes.
2. La app explica el permiso en contexto. Elegir «Ahora no» permite seguir utilizando la agenda. Para recibir avisos, deben estar habilitadas las notificaciones y el acceso de alarmas exactas cuando Android lo solicite.
3. El aviso identifica la cita y su horario de Colombia, sin incluir síntomas ni notas clínicas. Al tocarlo se abre la cita exacta; si hace falta iniciar sesión, la navegación continúa después con la cuenta correspondiente.
4. Reprogramar actualiza los avisos pendientes. Cancelar o salir de los estados programada/confirmada los retira. Al cerrar sesión se limpian los recordatorios de esa cuenta.

La sincronización se repite al volver al primer plano y mientras la app permanece activa. Los cambios hechos desde otro dispositivo requieren que este cliente vuelva a sincronizarse: este flujo local no es un servicio push que actualice una app cerrada a distancia. Los avisos cuya hora ya pasó no se entregan retroactivamente.

## Recetas en PDF

El paciente puede guardar o compartir sus recetas; el autor puede exportar las que emitió. El backend comprueba el acceso y devuelve los datos autorizados; la app genera el archivo PDF a partir de esa respuesta.

- **Guardar PDF** abre el selector nativo de carpeta y guarda el archivo en la ubicación que autorice el usuario.
- **Compartir PDF** abre el menú nativo para elegir una aplicación de destino. No envía el archivo automáticamente a un destinatario.
- Cancelar el selector o cambiar de sesión interrumpe la operación correspondiente. La exportación comprueba que la receta recibida coincide con la solicitada.

La generación usa `expo-print`, `expo-file-system` y `expo-sharing` desde `src/utils/prescriptionPdf.ts`. Guardar y compartir son funciones de las plataformas nativas; la versión web no ofrece esa exportación.

## Diseño de interfaz

La interfaz utiliza Claymorphism con NativeWind: superficies redondeadas, sombras suaves y estados de control derivados de tokens. Se conservan los colores de MedAgenda y los componentes compartidos.

La fuente de valores vigente es [src/theme/design-tokens.js](src/theme/design-tokens.js). Allí se definen colores, tipografía, espaciado, radios, sombras, tamaños de controles y estilos de las barras del sistema. [src/theme/tokens.ts](src/theme/tokens.ts) los expone al código TypeScript, y [tailwind.config.js](tailwind.config.js) los transforma en clases de NativeWind/Tailwind, incluidas las utilidades `clay-*`.

Los colores actuales incluyen primario `#1d7369`, fondo `#ffffff` y texto principal `#171717`. Los cambios visuales deben partir de esos archivos y de los componentes existentes para mantener la misma apariencia entre pantallas, modales y formularios.

## Validación y límites

```bash
npm run typecheck
npm run test:reminders
```

Las pruebas automatizadas verifican lógica y contratos; la instalación, permisos, entrega de avisos y acciones PDF requieren además probar el APK en Android.

La aceptación física de la entrega se realizó en Redmi Note8 con Android 11 por Wi-Fi. Incluyó primer plano, segundo plano, arranque desde una notificación con el proceso ausente, reprogramación/cancelación y guardado/compartir PDF. Esto no acredita pruebas físicas en iOS, datos móviles, otros fabricantes ni reproducción de sonido bajo cualquier configuración del sistema.

El registro exige aceptar la política canónica de tratamiento de datos que entrega el API, identificada por versión y hash. La política también puede consultarse desde Perfil. Los recibos de aceptación y los permisos clínicos se validan en el backend.
