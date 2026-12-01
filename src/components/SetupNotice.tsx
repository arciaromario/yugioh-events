export function SetupNotice() {
  return (
    <div className="rounded-xl border border-gold/40 bg-gold/10 p-4 text-sm">
      <p className="font-semibold">Falta configurar Supabase</p>
      <p className="mt-1 text-mute">
        Copia <code>.env.example</code> a <code>.env.local</code> y rellena la URL y la clave pública de tu
        proyecto. Los pasos están en el README.
      </p>
    </div>
  );
}
