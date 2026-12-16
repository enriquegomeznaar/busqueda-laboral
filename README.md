# TrackHire

Web app para seguir una búsqueda laboral propia. Vas a poder cargar avisos de trabajo y un agente de IA los compara con tu perfil, los prioriza y redacta la postulación.

> Estado: día 1 de 10. Por ahora la app tiene **login** (crear cuenta, entrar y salir). El agente llega en la segunda semana.

## Cómo está hecha

- **Next.js** para el front y el back.
- **Supabase** para la base de datos y el login.
- **Vercel** para publicarla en una URL pública.

## Cómo correrla en tu compu

1. Instalá las dependencias:
   ```
   npm install
   ```
2. Copiá `.env.example` como `.env.local` y completalo con la URL y la *publishable key* de tu proyecto de Supabase.
3. Creá las tablas en Supabase: en *SQL Editor*, pegá y corré cada archivo de `supabase/migrations/` (en orden): crean las tablas de perfil y avisos, protegidas para que cada usuario vea solo lo suyo. Se corre una vez por proyecto, y sirve tanto para local como para Vercel.
4. Levantá la app:
   ```
   npm run dev
   ```
5. Abrí http://localhost:3000.

## Publicarla en Vercel

1. Importá este repo desde Vercel.
2. En *Environment Variables*, cargá `NEXT_PUBLIC_SUPABASE_URL` y `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY`.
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

Las pruebas entre dos cuentas necesitan dos cuentas de prueba: copiá `.env.test.example` como `.env.test.local` y completalo. Si falta, esas pruebas se saltean con un aviso.
