# Sistema Web de Gestión de Activos TI - CVG Ferrominera Orinoco

Plataforma integral para el registro, control de inventario, asignación de custodias, rotulado mediante códigos QR, digitalización de actas físicas y auditoría de activos informáticos (computadoras de escritorio, laptops y periféricos) en **CVG Ferrominera Orinoco**.

---

## 📋 Tabla de Contenidos
1. [Características Principales](#-características-principales)
2. [Requisitos Previos](#-requisitos-previos)
3. [Tecnologías y Dependencias](#-tecnologías-y-dependencias)
4. [Instalación y Configuración](#-instalación-y-configuración)
5. [Ejecución del Sistema](#-ejecución-del-sistema)
6. [Estructura del Proyecto](#-estructura-del-proyecto)
7. [Módulos del Sistema](#-módulos-del-sistema)
8. [Base de Datos y Almacenamiento](#-base-de-datos-y-almacenamiento)
9. [Roles y Permisos](#-roles-y-permisos)

---

## 🚀 Características Principales

- **Identificación Institucional FMO**: Búsqueda, rotulado y registro por código oficial de Bien Nacional (`FMO-XXXXX`) y serial de fábrica.
- **Flujo Operativo en Dos Fases**:
  1. **Ingreso y Registro de Activo**: Registro técnico del chasis (Tipo, Serial, Código FMO, Marca, Modelo), quedando en estado inicial **Disponible en Taller** con generación inmediata de etiqueta QR física.
  2. **Asignación y Custodia Formal**: Asignación de equipos disponibles a trabajadores mediante número de **Ficha**, Nombre, Gerencia, Solicitud, Fecha de Entrega, Observaciones y selección de periféricos:
     - **Estaciones de Escritorio**: Monitor, Mouse, Teclado, Regleta.
     - **Equipos Portátiles (Laptops)**: Mouse, Bolso, Dispositivo de Red.
- **Rotulado y Lectura QR**: Generación e impresión de etiquetas con código QR y lector integrado mediante cámara web para consulta instantánea.
- **Gestión de Custodias y Devoluciones**: Control de custodio activo único y generación automática de Actas de Entrega en formato PDF formal.
- **Digitalización de Documentos**: Escaneo/captura de actas firmadas mediante cámara o subida de archivos hacia almacenamiento seguro en la nube.
- **Exportación de Reportes**: Descarga de inventario filtrado en formato Microsoft Excel (`.xlsx`) y actas oficiales en PDF (`.pdf`).
- **Seguridad y Auditoría**: Trazabilidad completa de modificaciones, historial de estados y control de acceso basado en roles (**Técnico** y **Supervisor**).

---

## 💻 Requisitos Previos

Antes de ejecutar el proyecto, asegúrese de tener instalado en su equipo:

1. **Node.js**: Versión `18.x`, `20.x` o superior (se recomienda versión LTS actual).  
   *Verificar en consola con:* `node -v`
2. **npm** (o gestor equivalente como `yarn` o `pnpm`).  
   *Verificar en consola con:* `npm -v`
3. **Navegador Web Moderno**: Google Chrome, Microsoft Edge, Mozilla Firefox o Brave (con permisos de cámara habilitados para el escáner QR y el digitalizador).
4. **Acceso a Internet**: Para la sincronización con el servicio de base de datos en la nube (Supabase).

---

## 📦 Tecnologías y Dependencias

### Core & Framework
| Paquete | Versión | Propósito |
| :--- | :--- | :--- |
| **React** | `^19.3.1` | Biblioteca base de interfaz reactiva de componentes. |
| **TypeScript** | `~6.0.3` | Tipado estático y robustez en la manipulación de datos. |
| **Vite** | `^8.3.4` | Entorno de desarrollo ultra rápido y empaquetador de producción. |
| **Tailwind CSS v4** | `^4.3.3` | Motor de estilos utilitarios y diseño institucional (Rojo / Blanco Ferrominera). |

### Dependencias Principales del Sistema
| Dependencia | Función en el Sistema |
| :--- | :--- |
| `@supabase/supabase-js` | Cliente oficial para conexión a la base de datos PostgreSQL, autenticación y storage de Supabase. |
| `lucide-react` | Paquete de iconos vectoriales modernos para la interfaz de usuario. |
| `html5-qrcode` | Motor de lectura y decodificación de códigos QR en tiempo real vía cámara web o móvil. |
| `qrcode.react` | Generación dinámica de etiquetas y códigos QR vectoriales para los activos. |
| `jspdf` | Creación y descarga automatizada de documentos y actas de custodia en formato PDF. |
| `xlsx` | Generación y exportación de hojas de cálculo de inventario general a Excel. |

---

## ⚙️ Instalación y Configuración

### 1. Clonar o acceder a la carpeta del proyecto
Abra su terminal (PowerShell o CMD en Windows, o Bash en Linux/Mac) y navegue a la subcarpeta del sistema:
```bash
cd "c:/Users/Dell/OneDrive/Desktop/Proyecto_Final/Sistema"
```

> 💡 **Nota Importante**: La aplicación y su archivo `package.json` residen dentro de la carpeta `Sistema/`. Si se encuentra en la raíz `Proyecto_Final`, debe ingresar primero con `cd Sistema` antes de ejecutar cualquier comando de `npm` (evitando así el error `ENOENT: no such file or directory`).

### 2. Configurar las Variables de Entorno (`.env`)
En la raíz del proyecto debe existir un archivo llamado `.env`. Si no existe, créelo con los siguientes parámetros de conexión a Supabase:

```env
VITE_SUPABASE_URL=https://qfxlzipilsacyovpcbpc.supabase.co
VITE_SUPABASE_ANON_KEY=eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6InFmeGx6aXBpbHNhY3lvdnBjYnBjIiwicm9sZSI6ImFub24iLCJpYXQiOjE3OTI2MjUwMTgsImV4cCI6MjEwODIwMTAxOH0.YsNJf0j8TpSO1IEgX9GKlR86M5Al1TbXUoPseIWkIQw
```

> ⚠️ **Importante**: Las variables deben iniciar con el prefijo `VITE_` para que Vite las exponga de forma segura en el cliente frontend.

### 3. Instalar Dependencias
Ejecute el siguiente comando para descargar e instalar todas las dependencias definidas en `package.json`:

```bash
npm install
```

---

## ▶️ Ejecución del Sistema

### Modo Desarrollo (Local)
Para iniciar el servidor local con recarga en caliente (Hot Module Replacement):

```bash
npm run dev
```

La consola indicará la dirección local disponible, habitualmente:
```
  VITE v8.x.x  ready in 300 ms

  ➜  Local:   http://localhost:5173/
  ➜  Network: use --host to expose
```
Abra `http://localhost:5173/` en su navegador web.

---

### Modo Compilación para Producción (Build)
Para verificar tipos y generar el paquete optimizado para despliegue:

```bash
npm run build
```
Los archivos estáticos listos para producción se generarán en la carpeta `dist/`.

---

### Modo Previsualización de Producción (Preview)
Para probar localmente el paquete generado en `dist/`:

```bash
npm run preview
```

---

### Verificación de Calidad de Código (Linter)
Para ejecutar el análisis estático de código:

```bash
npm run lint
```

---

## 📁 Estructura del Proyecto

```plaintext
Sistema/
├── public/                      # Recursos estáticos públicos
│   └── logo-ferrominera.png     # Logo oficial institucional CVG Ferrominera Orinoco
├── src/
│   ├── components/              # Módulos y componentes de la aplicación
│   │   ├── FormRegistroActivo.tsx     # Formulario de registro (Escritorio / Laptop + Periféricos + FMO)
│   │   ├── ModuloInventario.tsx       # Inventario de activos, búsqueda FMO/Serial, estados y filtros
│   │   ├── FormAsignacionCustodia.tsx # Asignación de equipos a custodios (Ficha, Gerencia, Acta)
│   │   ├── ModuloAsignaciones.tsx     # Listado de custodias activas, historial y devoluciones
│   │   ├── ModuloLectorQR.tsx         # Escáner de códigos QR mediante cámara web
│   │   ├── ModuloDigitalizacion.tsx   # Captura y subida de actas escaneadas a Supabase Storage
│   │   ├── ModuloReportes.tsx         # Generador de reportes PDF y exportaciones Excel
│   │   ├── ModuloAuditoria.tsx        # Bitácora de eventos y logs (exclusivo para SUPERVISOR)
│   │   ├── ModalAutenticacion.tsx     # Inicio de sesión y registro de operadores técnicos
│   │   ├── ModalCambioEstado.tsx      # Modal para actualización de estatus operativo del activo
│   │   ├── ModalDevolucion.tsx        # Modal de recepción y cierre de custodia
│   │   └── ModalEtiquetaQR.tsx        # Generador e impresor de etiqueta física con QR
│   ├── lib/
│   │   └── supabase.ts          # Inicialización del cliente Supabase con variables de entorno
│   ├── types/
│   │   └── database.ts          # Definiciones TypeScript de tablas, tipos y modelos de datos
│   ├── App.tsx                  # Componente principal con barra de navegación y control de pestañas
│   ├── App.css                  # Estilos complementarios y animaciones
│   ├── index.css                # Configuración principal de Tailwind CSS v4
│   └── main.tsx                 # Punto de entrada de la aplicación React
├── .env                         # Variables de entorno de conexión
├── package.json                 # Declaración de dependencias y scripts de ejecución
├── tsconfig.json                # Configuración de TypeScript
└── vite.config.ts               # Configuración del bundler Vite con plugin Tailwind
```

---

## 🖥️ Módulos del Sistema

### 1. Inventario y Registro de Activos
Permite dar de alta nuevos activos informáticos en el almacén/taller y gestionar el parque tecnológico:
- **Formulario de Registro**:
  - Selector de Tipo: **Computadora de Escritorio** o **Equipo Portátil (Laptop)**.
  - Campos técnicos: **Código FMO (Bien Nacional)**, **Serial de Fábrica**, **Marca** y **Modelo / Case**.
  - Estado inicial automático: `DISPONIBLE EN TALLER`.
  - Generación instantánea de la **Etiqueta QR** para rotulado físico con logo y datos del bien.
- **Tabla de Inventario Central**:
  - Búsqueda en tiempo real por **FMO-XXXXX**, **Serial**, **Marca** o **Modelo**.
  - Filtros dinámicos por tipo y estatus operativo.
  - Opciones de cambio de estado de los equipos y exportación a Excel.

### 2. Asignaciones y Control de Custodia
Formaliza la entrega de un equipo disponible en taller a un custodio de CVG Ferrominera Orinoco:
- **Selección de Activo**: Despliega únicamente los equipos en estado `DISPONIBLE_TALLER`.
- **Datos del Custodio Receptor**: Búsqueda/registro por número de **Ficha**, Nombre Completo y **Gerencia** de adscripción.
- **Kits de Periféricos Diferenciados (Checkboxes)**:
  - *Para Computadoras de Escritorio*: Monitor, Mouse, Teclado, Regleta.
  - *Para Laptops / Portátiles*: Mouse, Bolso, Dispositivo de Red.
- **Datos del Trámite**: N° de Solicitud u Orden de Servicio, Fecha de Entrega y Observaciones.
- **Transición de Estado**: Al asignar, el activo pasa de forma atómica a `ASIGNADO_USUARIO` y se emite el Acta de Custodia.
- **Devoluciones**: Recepción de equipos y reintegro inmediato al stock operativo.

### 3. Lector QR
- Utiliza la cámara web del dispositivo para escanear etiquetas adheridas a los equipos.
- Al detectar un código institucional, despliega de inmediato la ficha técnica completa del activo, su estado actual y su custodio responsable.

### 4. Digitalizador de Actas
- Permite digitalizar las actas de entrega físicas con firmas autógrafas.
- Funcionalidad de captura directa con cámara web o carga de archivos de imagen/PDF.
- Almacenamiento seguro en el bucket de Supabase Storage (`actas-pdf`) enlazado al registro del equipo.

### 5. Reportes y Planillas
- Generación y descarga de **Actas de Entrega y Custodia** en formato PDF institucional con sello de Ferrominera.
- Exportación del padrón completo o filtrado de activos a hojas de cálculo Microsoft Excel (`.xlsx`).

### 6. Auditoría y Trazabilidad
- Bitácora inmutable de todas las acciones ejecutadas en el sistema (registros, asignaciones, cambios de estado, devoluciones).
- Accesible únicamente por usuarios con rol de **SUPERVISOR**.

---

## 🗄️ Base de Datos y Almacenamiento

El sistema se apoya en **PostgreSQL administrado a través de Supabase**:

### Tablas Principales
- **`equipos_ti`**: Almacena los datos técnicos de cada equipo (serial, tipo, marca, modelo, `codigo_bien_nacional` / FMO, estado operativo, identificador QR).
- **`trabajadores_custodios`**: Directorio de trabajadores (ficha, nombres, apellidos, gerencia o departamento).
- **`asignaciones`**: Registro histórico y activo de custodias, incluyendo flags booleanos para cada periférico entregado.
- **`documentos_actas`**: Enlaces y metadatos de las actas de entrega digitalizadas.
- **`historial_estados`**: Línea de tiempo de cambios de condición del equipo con motivo y usuario responsable.
- **`logs_auditoria`**: Registro de auditoría (evento, tabla afectada, usuario, detalles técnicos y fecha).
- **`perfiles_usuarios`**: Operadores del sistema con su correspondiente rol de acceso.

### Storage
- **Bucket `actas-pdf`**: Repositorio en la nube para el almacenamiento de comprobantes y actas digitalizadas.

---

## 🔐 Roles y Permisos

1. **TÉCNICO**:
   - Registro de activos y periféricos.
   - Consulta de inventario y escaneo de códigos QR.
   - Asignación de custodias y devoluciones.
   - Digitalización de actas y descarga de reportes.
2. **SUPERVISOR**:
   - Posee todos los privilegios del rol Técnico.
   - Acceso exclusivo al **Módulo de Auditoría y Bitácora del Sistema**.
   - Autorización para desincorporación definitiva de activos.

---

## 🏢 Identidad Corporativa
- **Institución**: CVG Ferrominera Orinoco
- **Ubicación**: Puerto Ordaz, Estado Bolívar, Venezuela
- **Colores Institucionales**: Rojo Corporativo (`#dc2626` / `#b91c1c`) y Blanco Puro
