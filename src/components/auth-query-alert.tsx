import { authQueryErrorMessage } from "@/lib/api-messages-pt";

export function AuthQueryAlert({
  errorCode,
}: {
  errorCode?: string | null;
}) {
  const message = authQueryErrorMessage(errorCode);
  if (!message) {
    return null;
  }
  return (
    <div
      role="alert"
      className="mx-auto mb-4 max-w-md rounded-xl border border-danger/40 bg-danger/10 px-4 py-3 text-sm text-danger"
    >
      {message}
    </div>
  );
}