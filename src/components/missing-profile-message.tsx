export function MissingProfileMessage() {
  return (
    <div className="space-y-2">
      <h1 className="page-title">Perfil em falta</h1>
      <p className="text-sm text-danger">
        Esta conta ainda não tem perfil — usa um convite válido para te registar.
      </p>
    </div>
  );
}