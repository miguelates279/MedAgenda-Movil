import type { DataPolicyDocument } from "../api/types";

export function isDataPolicyDocument(
  value: unknown,
): value is DataPolicyDocument {
  if (!value || typeof value !== "object") return false;
  const data = value as Partial<DataPolicyDocument>;
  return (
    typeof data.version === "string" &&
    data.version.trim().length > 0 &&
    data.version.length <= 32 &&
    typeof data.hash === "string" &&
    /^[a-f0-9]{64}$/.test(data.hash) &&
    typeof data.title === "string" &&
    data.title.trim().length > 0 &&
    typeof data.published_at === "string" &&
    /^\d{4}-\d{2}-\d{2}$/.test(data.published_at) &&
    Number.isFinite(new Date(`${data.published_at}T00:00:00Z`).getTime()) &&
    typeof data.responsible?.name === "string" &&
    data.responsible.name.trim().length > 0 &&
    Array.isArray(data.responsible.contact_emails) &&
    data.responsible.contact_emails.length > 0 &&
    data.responsible.contact_emails.every(
      (email) =>
        typeof email === "string" && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email),
    ) &&
    Array.isArray(data.sections) &&
    data.sections.length > 0 &&
    data.sections.every(
      (section) =>
        typeof section?.title === "string" &&
        section.title.trim().length > 0 &&
        typeof section.body === "string" &&
        section.body.trim().length > 0,
    )
  );
}

export function dataPolicyIdentity(
  policy: DataPolicyDocument | null,
): string | null {
  return policy ? `${policy.version}:${policy.hash}` : null;
}

export function isDataPolicyChangedError(error: unknown): boolean {
  const data = (error as { data?: { code?: unknown } } | null)?.data;
  return data?.code === "DATA_POLICY_CHANGED";
}
