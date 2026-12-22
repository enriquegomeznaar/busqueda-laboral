# TrackHire

Web app para seguir una búsqueda laboral propia. Cargás avisos de trabajo y un agente de IA los compara con tu perfil. Más adelante también los va a puntuar y va a redactar la postulación.

> Estado: día 6 de 10. Funcionan el login, el perfil, los avisos y un **agente que responde preguntas** sobre tus avisos y tu perfil. Por ahora solo lee: no modifica datos ni busca en la web.

## Cómo está hecha

- **Next.js** para el front y el back.
- **Supabase** para la base de datos y el login.
- **API de Claude** (Opus 5.6) para el agente. El modelo se cambia en una línea de `src/lib/agente/modelo.ts`.
- **Vercel** para publicarla en una URL pública.

## Cómo correrla en tu compu

1. Instalá las dependencias:
   ```
   npm install
   ```
2. Copiá `.env.example` como `.env.local` y completalo con la URL y la *publishable key* de tu proyecto de Supabase, y con una clave de la API de Claude ([platform.claude.com](https://platform.claude.com)). Sin esa clave la app anda igual, pero el agente avisa que no está configurado.
3. Creá las tablas en Supabase: en *SQL Editor*, pegá y corré cada archivo de `supabase/migrations/` (en orden): crean las tablas de perfil y avisos, protegidas para que cada usuario vea solo lo suyo. Se corre una vez por proyecto, y sirve tanto para local como para Vercel.
4. Levantá la app:
   ```
   npm run dev
   ```
5. Abrí http://localhost:3000.

## Publicarla en Vercel

1. Importá este repo desde Vercel.
2. En *Environment Variables*, cargá `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` y `ANTHROPIC_API_KEY` (secreta). Conviene poner un límite de gasto mensual en la consola de Claude: cualquiera que se registre usa ese saldo.
3. En Supabase, en *Authentication > URL Configuration*, poné la URL de Vercel como *Site URL* y agregá `https://TU-APP.vercel.app/auth/confirm` en *Redirect URLs*.

## Registro del trabajo

El avance día por día está en [LOG.md](LOG.md).

## Tests

```
npm test
```

Corre los tests y muestra cuántos pasan. Prueban:
- **Validación** de avisos y perfil (qué se acepta y qué se rechaza).
- **App y base de acuerdo**: mismos estados, modalidades y límites de largo.
- **Seguridad contra Supabase**: sin sesión no se lee ni escribe nada, y una cuenta no ve, no cambia ni borra lo de otra.
- **Agente con un Claude simulado** (sin gasto): usa sus tools, se detiene cuando debe y no lee datos de otra cuenta.

Las pruebas entre dos cuentas necesitan dos cuentas de prueba: copiá `.env.test.example` como `.env.test.local` y completalo. Si falta, esas pruebas se saltean con un aviso.

```
npm run test:agente
```

Le hace preguntas al agente con el Claude real y muestra las respuestas, el tiempo y el costo. Va aparte porque **gasta saldo de la API**. Usa las mismas cuentas de prueba, y la cuenta B tiene que estar sin avisos ni perfil.
