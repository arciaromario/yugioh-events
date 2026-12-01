"use client";

import { startTransition, type FormEvent } from "react";

/**
 * Submits a form to a `useActionState` action **without clearing its fields**.
 * React 19 clears forms with `action={…}` after each submit, even on error, and
 * the user would lose what they typed (email at login, a whole tournament…).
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
