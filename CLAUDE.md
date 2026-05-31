# Nido - Memoria del Proyecto y Especificaciones

Este archivo actúa como la memoria técnica y guía de desarrollo para **Nido**, asegurando la continuidad del diseño, la arquitectura y las buenas prácticas del proyecto.

---

## 📋 Información General
*   **Nombre del Proyecto:** Nido
*   **Propósito:** Gestor financiero personal privado e inteligente para rastrear patrimonio neto, ingresos, gastos cotidianos e inversiones.
*   **Filosofía:** 
    *   *Privacidad Absoluta:* Los datos son del usuario y no tocan servidores de terceros.
    *   *Offline-First:* La aplicación es 100% funcional y fluida sin internet.
    *   *Estética Premium:* Diseño de interfaz moderno (modo oscuro, glassmorphism, HSL tailoreado).

---

## 🛠️ Stack Tecnológico
*   **Plataforma:** Web (Vite + Vanilla JS + HTML5 + CSS3).
*   **Capacidad PWA:** Service Worker para caché offline completo y Web App Manifest para instalación en iOS/Android.
*   **Estilo:** CSS puro personalizado con variables HSL, responsive grid, muescas móviles (`viewport-fit=cover`) y micro-animaciones.
*   **Base de Datos Local:** `localStorage` reactivo basado en timestamps para resolver conflictos.
*   **Visualizaciones:** SVG dinámicos integrados en `charts.js` (cero dependencias de librerías de gráficos pesadas).
*   **Sincronización:** Google Drive API (OAuth2) mediante carga/descarga directa de un archivo JSON privado (`nido_backup.json`).

---

## 🚀 Comandos de Desarrollo
*   **Instalar dependencias:** `npm install`
*   **Servidor local:** `npm run dev` (Corre en `http://localhost:3000`)
*   **Compilar para producción:** `npm run build`
*   **Previsualizar compilación:** `npm run preview`

---

## 📐 Decisiones de Arquitectura y Sincronización

### 1. Offline-First e Instalación (PWA)
*   **Caché Estático:** El `sw.js` gestiona una estrategia de caché de "Stale-While-Revalidate" para los componentes estáticos principales de la app.
*   **Persistencia:** La lógica central en `main.js` actualiza el estado en memoria y lo vuelca de forma síncrona en `localStorage` con una clave `lastUpdated` (marca de tiempo en milisegundos).

### 2. Sincronización Serverless (Google Drive)
*   El archivo de respaldo en la nube se nombra `nido_backup.json`.
*   **Resolución de Conflictos:**
    *   Si `cloudState.lastUpdated > financeState.lastUpdated`, el cliente local absorbe los datos remotos.
    *   Si `financeState.lastUpdated > cloudState.lastUpdated`, el cliente local sube su versión y actualiza el archivo en Drive.
    *   Las subidas se realizan utilizando peticiones Fetch multipart (`multipart/related`) para optimizar el tráfico de la API de Drive en peticiones únicas.

### 3. Layout Híbrido Responsivo
*   **Mobile (< 800px):** Barra de navegación fija flotante en la parte inferior de la pantalla (`position: fixed`). Layout de columna única vertical.
*   **Desktop (≥ 800px):** Layout grid de tres áreas principales: Header, Sidebar de navegación lateral izquierdo vertical, y panel de visualización principal derecho multi-columna.

---

## 🎨 Estilo y Convenciones de Código
*   **Clases CSS:** Utilizar el sistema de tokens HSL definidos en `:root` (ej. `hsl(var(--primary))`) para consistencia en efectos de brillo y opacidad.
*   **Iconografía:** Usar iconos vectoriales inline en SVG con la clase `.icon` para permitir transiciones de color de hover nativas (`currentColor`).
*   **HTML Semántico:** Usar etiquetas de contenedores nativos (`<dialog>` para modales, `<main>`, `<section>`, `<header>`, `<nav>`).
*   **Manipulación del DOM:** Seguir la filosofía vanilla declarando funciones claras de renderizado reactivo (`renderTransactionList()`, `renderAssetList()`) disparadas tras mutaciones del estado mediante la función central `saveLocalState()`.
