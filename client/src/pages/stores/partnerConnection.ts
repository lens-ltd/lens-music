import {
  DeliveryPartner,
  DeliveryPartnerKind,
  PartnerConnection,
} from '@/types/models/delivery.types';

export type ConnectionForm = Record<keyof PartnerConnection, string>;

export const CONNECTION_FIELDS: Record<DeliveryPartnerKind, Array<keyof PartnerConnection>> = {
  MANUAL: [],
  DDEX_SFTP: ['host', 'port', 'username', 'basePath', 'ackPath', 'hostKey'],
  REST: ['baseUrl'],
};

export const connectionForm = (partner?: DeliveryPartner): ConnectionForm => ({
  host: partner?.connection.host ?? '',
  port: String(partner?.connection.port ?? ''),
  username: partner?.connection.username ?? '',
  basePath: partner?.connection.basePath ?? '',
  ackPath: partner?.connection.ackPath ?? '',
  hostKey: partner?.connection.hostKey ?? '',
  baseUrl: partner?.connection.baseUrl ?? '',
});

/** Only the settings this kind of partner has. */
export const connectionPayload = (
  kind: DeliveryPartnerKind,
  form: ConnectionForm,
): Partial<PartnerConnection> | undefined => {
  if (!CONNECTION_FIELDS[kind].length) return undefined;
  return Object.fromEntries(
    CONNECTION_FIELDS[kind].map((field) => {
      const value = form[field].trim();
      return [field, field === 'port' ? Number(value || 22) : value];
    }),
  );
};
