"use client";

import { startTransition, type FormEvent } from "react";

/**
 * Envía un formulario a una acción de `useActionState` **sin vaciar sus campos**.
 * React 19 vacía los formularios con `action={…}` tras cada envío, aunque haya error,
 * y el usuario perdería lo que escribió (el email del login, un torneo entero…).
 *
 *   <form onSubmit={keepValues(action)}>
 */
export function keepValues(action: (data: FormData) => void) {
  return (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const data = new FormData(e.currentTarget);
    startTransition(() => action(data));
  };
}
