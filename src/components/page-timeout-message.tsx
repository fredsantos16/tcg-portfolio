import { DatabaseUnavailableMessage } from "@/components/database-unavailable-message";

export function PageTimeoutMessage() {
  return (
    <DatabaseUnavailableMessage hint="O servidor demorou demasiado a carregar esta página. Tenta de novo." />
  );
}
