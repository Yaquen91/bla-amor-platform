export const foundationRoute = '/foundation/status';

export interface FoundationStatus {
  service: 'bla-amor-api';
  stage: 'foundation';
}

export async function fetchFoundationStatus(
  baseUrl: string,
): Promise<FoundationStatus> {
  const response = await fetch(new URL(foundationRoute, baseUrl), {
    cache: 'no-store',
  });
  if (!response.ok) throw new Error('La API no está disponible.');
  const data: unknown = await response.json();
  if (
    typeof data !== 'object' ||
    data === null ||
    !('service' in data) ||
    data.service !== 'bla-amor-api' ||
    !('stage' in data) ||
    data.stage !== 'foundation'
  )
    throw new Error('La respuesta de la API no coincide con el contrato.');
  return { service: data.service, stage: data.stage };
}

export interface Administrator {
  id: string;
  email: string;
  role: 'administrator';
  canAuthorizeDelivery?: boolean;
}
