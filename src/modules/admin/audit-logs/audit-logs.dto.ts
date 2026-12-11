export interface AdminAuditLogDto {
  id: string;
  action: string;
  targetEntity: string;
  targetId: string | null;
  metadata: unknown;
  ipAddress: string | null;
  createdAt: string;
  adminUser: {
    id: string;
    email: string;
    fullName: string;
  };
}
